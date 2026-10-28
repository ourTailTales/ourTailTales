"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import styles from "@/components/book3d/book3d.module.css";
import type { CurlParts } from "@/components/create/turnEngine";
import { stripOffsets } from "@/lib/book/turn";

/**
 * The pieces of a book held up in space, shared by the landing page's
 * sample (`PeekBook`) and the revealed book (`FlipBook`). The engine that
 * moves them is `TurnEngine`; these only draw.
 *
 * - `BookStage`: the space the book floats in. A perspective, a slow drift
 *   and sway, its soft shadow below breathing with it, and on a desktop a
 *   gentle lean toward the pointer.
 * - `BookBase` and `PageBlock`: the book lying open, as one flat surface:
 *   the pages, and under each half the edges of the paper and the rim of the
 *   cloth board, slid out by the engine as the book is read.
 * - `CurlLeaf`: a leaf in the air, as hinged strips from the spine to the
 *   edge so the paper bends, each with its slice of the page on the front
 *   and of the next page on the back, and their light. The only 3D in the
 *   book, hinged just above the base, so the two can never cut through each
 *   other however the book is tilted.
 *
 * Everything moves by transform and opacity, written by the engine.
 */

/** Sideways and up-down lean toward the pointer, in degrees, at most. */
const PARALLAX = { x: 5, y: 3.5 } as const;
/** How far a strip's faces reach under the next strip, in pixels. */
const SEAM_PX = 1.5;

export function BookStage({
  motion,
  single,
  className = "",
  style,
  attachGround,
  children,
  under,
  perspective,
}: {
  motion: boolean;
  single: boolean;
  /** The perspective, if not the usual one for a page or a spread. */
  perspective?: string;
  className?: string;
  style?: CSSProperties;
  attachGround: (node: HTMLElement | null) => void;
  children: ReactNode;
  /** Laid over the book, outside its 3D (a wall, a sparkle). */
  under?: ReactNode;
}) {
  const lean = useRef<HTMLDivElement>(null);

  // On a desktop the book leans a little toward the pointer, eased; never
  // while a button is down (it is being turned), never on a touch screen.
  useEffect(() => {
    const node = lean.current?.parentElement;
    if (!motion || !node || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    const goal = { x: 0, y: 0 };
    const now = { x: 0, y: 0 };
    const step = (): void => {
      frame = 0;
      now.x += (goal.x - now.x) * 0.08;
      now.y += (goal.y - now.y) * 0.08;
      if (lean.current) {
        lean.current.style.transform = `rotateX(${(-now.y * PARALLAX.y).toFixed(3)}deg) rotateY(${(now.x * PARALLAX.x).toFixed(3)}deg)`;
      }
      if (Math.abs(goal.x - now.x) > 0.001 || Math.abs(goal.y - now.y) > 0.001) frame = requestAnimationFrame(step);
    };
    const kick = (): void => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    const onMove = (event: PointerEvent): void => {
      if (event.pointerType !== "mouse") return;
      if (event.buttons) {
        goal.x = now.x;
        goal.y = now.y;
        return;
      }
      const box = node.getBoundingClientRect();
      goal.x = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
      goal.y = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1));
      kick();
    };
    const onLeave = (): void => {
      goal.x = 0;
      goal.y = 0;
      kick();
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerleave", onLeave);
    return () => {
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [motion]);

  return (
    <div className={`relative ${styles.stage} ${className}`} style={{ ...style, perspective: motion ? (perspective ?? (single ? "1600px" : "2600px")) : undefined }}>
      {/* The book's shadow below it, breathing as it floats. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[6%] top-[100%] h-[16%] -translate-y-[35%]">
        <div ref={attachGround} className="h-full w-full">
          <div className={`h-full w-full ${styles.ground} ${motion ? styles.groundFloat : ""}`} />
        </div>
      </div>
      <div ref={lean} className="absolute inset-0 [transform-style:preserve-3d]">
        <div className={`absolute inset-0 [transform-style:preserve-3d] ${motion ? styles.float : ""}`}>{children}</div>
      </div>
      {under}
    </div>
  );
}

/**
 * The book lying open: one flat surface holding the page block under each
 * half (`children` draws the pages on top). Nothing in it is 3D on its own,
 * so the browser paints it as a single plane and nothing in it can ever cut
 * through anything else, at any tilt; only the leaf in the air (`CurlLeaf`)
 * is 3D, and it hinges just above this surface, so it is always in front.
 */
export function BookBase({ children }: { children: ReactNode }) {
  return <div className={styles.base}>{children}</div>;
}

/**
 * How far a board stands out past the pages it covers (the "squares"), at
 * the head, the foot and the fore-edge, as a share of a page. A board is
 * flush with the pages only at the spine.
 */
export const SQUARE = 0.012;

const pct = (share: number): string => `${(share * 100).toFixed(3)}%`;

/** Where a board lies on its half: the page, grown by the squares on its three outer sides. */
function boardBox(outer: "left" | "right"): CSSProperties {
  return { top: pct(-SQUARE), bottom: pct(-SQUARE), [outer]: pct(-SQUARE), [outer === "left" ? "right" : "left"]: 0 };
}

/**
 * Where a cover board lying shut sits on its half of the book (`outer` is
 * its free edge, away from the spine): the page grown by the squares, so it
 * overhangs the pages under it just as the cloth board of the open book does.
 */
export function boardFaceStyle(outer: "left" | "right"): CSSProperties {
  return { position: "absolute", ...boardBox(outer) };
}

/**
 * The printed cover on a board: square, as tall as the board, out to its
 * free edge (the printed wrap; the sliver at the spine folds into the hinge).
 */
export function BoardArt({ outer, children }: { outer: "left" | "right"; children: ReactNode }) {
  return <div className={`${styles.boardArt} ${outer === "left" ? styles.boardArtLeft : styles.boardArtRight}`}>{children}</div>;
}

/**
 * The finish over a board's printed face, the same lying shut and swinging:
 * the cloth rolling round the spine at its binding edge, the hinge groove
 * pressed in beside it where the board bends open, and a soft sheen.
 */
export function BoardFinish({ spine }: { spine: "left" | "right" }) {
  return (
    <>
      <span aria-hidden className={`${styles.hinge} ${spine === "left" ? styles.hingeLeft : styles.hingeRight}`} />
      <span aria-hidden className={styles.sheen} />
    </>
  );
}

/**
 * The inside of a board: the endpaper (`children`, a page's size) pasted
 * down on it, and round it the cloth turned in over the board's edges, as the
 * open book shows it.
 */
function BoardInside({ outer, children }: { outer: "left" | "right"; children: ReactNode }) {
  const inset: CSSProperties = {
    top: pct(SQUARE / (1 + 2 * SQUARE)),
    bottom: pct(SQUARE / (1 + 2 * SQUARE)),
    [outer]: pct(SQUARE / (1 + SQUARE)),
    [outer === "left" ? "right" : "left"]: 0,
  };
  return (
    <div className={`absolute inset-0 ${styles.cloth}`}>
      <div className="absolute overflow-hidden" style={inset}>
        {children}
      </div>
    </div>
  );
}

/**
 * The book under one half, drawn on the flat `BookBase` the way a hardcover
 * is built, from the bottom up: the cloth board (its face standing out past
 * the pages by the squares, its edge below that), the block of pages on it
 * (their edges, fine lines, along the fore-edge and the foot) and, while a
 * cover board lies shut on top, that board's own edge, the shadow it casts
 * into the recess where the pages sit back from it, and the cloth of the
 * spine closing the foot at the binding.
 *
 * The thickness is drawn, not modelled: the engine slides the board and the
 * pages (`stack`) out from under the side lying on top, down and away from
 * the spine, by as thick as that half is, and shows the shut board's edge
 * (`board`) only while a board lies there. It stays one flat plane however
 * the book is tilted.
 */
export function PageBlock({
  side,
  attach,
  single,
}: {
  side: "left" | "right";
  attach: (node: HTMLElement | null) => void;
  single: boolean;
}) {
  const left = side === "left" && !single;
  const outer = left ? "left" : "right";
  return (
    <div
      ref={attach}
      aria-hidden
      className={`pointer-events-none absolute inset-y-0 ${single ? "inset-x-0" : left ? "left-0 w-1/2" : "left-1/2 w-1/2"}`}
    >
      <div data-part="stack" className={`absolute inset-0 ${styles.edge}`}>
        <div className={`${styles.case} ${left ? styles.caseLeft : styles.caseRight}`} style={boardBox(outer)} />
        <div className={`${styles.block} ${left ? styles.blockLeft : styles.blockRight}`} />
      </div>
      <div
        data-part="board"
        className={`${styles.boardEdge} ${left ? styles.boardEdgeLeft : styles.boardEdgeRight}`}
        style={{ ...boardBox(outer), opacity: 0 }}
      >
        <span className={`${styles.spineFoot} ${left ? styles.spineFootLeft : styles.spineFootRight}`} />
      </div>
    </div>
  );
}

/**
 * A leaf in the air (or ready to be): the leaf after spread `a`, bending
 * over the spine as the engine says. `front` is the side lying on the right
 * before it turns, `back` the side it shows once over (the next spread's left
 * page; on a phone, the plain back of the paper). `shown` is false while it
 * is only drawn ahead, ready for the next turn.
 */
export function CurlLeaf({
  a,
  widths,
  single,
  shown,
  board,
  front,
  back,
  register,
  rim,
}: {
  a: number;
  widths: readonly number[];
  single: boolean;
  shown: boolean;
  /**
   * Which side of it is a cover board, if it is one: the front cover opening
   * (`"front"`) or the back closing (`"back"`). A board does not bend, is a
   * board's size, and its other side is its inside: the endpaper, with the
   * cloth turned in round it.
   */
  board: "front" | "back" | null;
  front: ReactNode;
  back: ReactNode;
  register: (a: number, parts: CurlParts | null) => void;
  /**
   * A board's thickness, in pixels, drawn as the cloth edge along its free
   * side as it swings (off unless asked for). Centred on the board, so it
   * stays clear of the pages it lies a few pixels in front of at either end.
   */
  rim?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  // The elements the engine writes to, gathered as they mount.
  const [nodes] = useState(() => ({
    strips: [] as HTMLElement[],
    frontShades: [] as HTMLElement[],
    backShades: [] as HTMLElement[],
    shines: [] as HTMLElement[],
  }));
  const offsets = stripOffsets(widths);
  const stiff = board !== null;
  // Unturned, the front side has the spine on its left, the back on its right.
  const frontSide =
    board === "front" ? (
      <>
        <BoardArt outer="right">{front}</BoardArt>
        <BoardFinish spine="left" />
      </>
    ) : board === "back" ? (
      <BoardInside outer="right">{front}</BoardInside>
    ) : (
      front
    );
  const backSide =
    board === "back" ? (
      <>
        <BoardArt outer="left">{back}</BoardArt>
        <BoardFinish spine="right" />
      </>
    ) : board === "front" ? (
      <BoardInside outer="left">{back}</BoardInside>
    ) : (
      back
    );

  useLayoutEffect(() => {
    if (!root.current) return;
    register(a, { root: root.current, ...nodes, stiff });
    return () => register(a, null);
  }, [a, register, stiff, nodes]);

  const keep = useCallback(
    (list: HTMLElement[], i: number) => (node: HTMLElement | null) => {
      if (node) list[i] = node;
    },
    [],
  );

  const strip = (i: number): ReactNode => {
    if (i >= widths.length) return null;
    const width = widths[i]!;
    const offset = offsets[i]!;
    const last = i === widths.length - 1;
    // Each strip is exactly its share of the page; only its faces reach a
    // hair past its far edge, under the next strip, so no seam of light
    // shows through the bend. The page drawn in a face is sized from the
    // strip's own width (the face's, less that hair), so every strip shows
    // exactly its slice and the slices meet without a step.
    const share = i === 0 ? width * 100 : (width / widths[i - 1]!) * 100;
    const hair = last ? 0 : SEAM_PX;
    const page = `calc((100% - ${hair}px) * ${(1 / width).toFixed(6)})`;
    const frontAt = `calc((100% - ${hair}px) * ${(-offset / width).toFixed(6)})`;
    const backAt = `calc(${hair}px - (100% - ${hair}px) * ${((1 - offset - width) / width).toFixed(6)})`;
    return (
      <div
        ref={keep(nodes.strips, i)}
        className={`absolute top-0 h-full [transform-style:preserve-3d] ${styles.strip}`}
        style={{ left: i === 0 ? 0 : "100%", width: `${share}%` }}
      >
        <div
          className={`${styles.face} ${last ? styles.faceEdgeFront : ""} ${i === 0 && !stiff ? styles.faceSpineFront : ""}`}
          style={{ right: -hair }}
        >
          <div className="absolute top-0 h-full" style={{ width: page, left: frontAt }}>
            {frontSide}
          </div>
          <div ref={keep(nodes.frontShades, i)} className={styles.shade} style={{ opacity: 0 }} />
          <div ref={keep(nodes.shines, i)} className={styles.shine} style={{ opacity: 0 }} />
        </div>
        <div className={`${styles.face} ${styles.faceBack} ${last ? styles.faceEdgeBack : ""}`} style={{ right: -hair }}>
          <div className="absolute top-0 h-full" style={{ width: page, left: backAt }}>
            {backSide}
          </div>
          <div ref={keep(nodes.backShades, i)} className={styles.shade} style={{ opacity: 0 }} />
        </div>
        {last && stiff && rim ? (
          <div className={styles.boardRim} style={{ width: rim, transform: `translateZ(${(rim / 2).toFixed(2)}px) rotateY(90deg)` }} />
        ) : null}
        {strip(i + 1)}
      </div>
    );
  };

  return (
    <div
      ref={root}
      aria-hidden
      // Copies of pages drawn to bend: never read, never focused.
      inert
      className={`pointer-events-none absolute top-0 h-full [transform-style:preserve-3d] ${single ? "left-0 w-full" : "left-1/2 w-1/2"}`}
      style={{
        visibility: shown ? "visible" : "hidden",
        // A board is the page grown by the squares, hinged at the spine.
        ...(stiff
          ? {
              top: pct(-SQUARE),
              height: `calc(100% + ${pct(2 * SQUARE)})`,
              width: single ? `calc(100% + ${pct(SQUARE)})` : `calc(50% + ${pct(SQUARE / 2)})`,
            }
          : null),
      }}
    >
      {strip(0)}
    </div>
  );
}

const SPARKS = Array.from({ length: 16 }, (_, at) => {
  const angle = (at / 16) * Math.PI * 2 + (at % 2) * 0.3;
  const reach = 30 + ((at * 29) % 16);
  return {
    at,
    x: `${50 + Math.round(Math.cos(angle) * reach * 0.62)}%`,
    y: `${50 + Math.round(Math.sin(angle) * reach)}%`,
    size: 10 + ((at * 7) % 10),
    delay: `${(at % 5) * 70}ms`,
    color: ["var(--color-butter)", "var(--color-blush)", "#ffffff", "var(--color-peach)"][at % 4]!,
  };
});

/** A little sparkle round the book as it closes on its back cover. Decoration only. */
export function Sparkles() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-30 block">
      {SPARKS.map((spark) => (
        <svg
          key={spark.at}
          viewBox="0 0 24 24"
          className={`absolute ${styles.spark}`}
          style={
            {
              width: spark.size,
              height: spark.size,
              left: `calc(${spark.x} - ${spark.size / 2}px)`,
              top: `calc(${spark.y} - ${spark.size / 2}px)`,
              color: spark.color,
              "--delay": spark.delay,
            } as CSSProperties
          }
        >
          <path fill="currentColor" d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" />
        </svg>
      ))}
    </span>
  );
}
