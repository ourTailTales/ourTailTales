"use client";

import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";

import { BookStage, CurlLeaf, PageBlock } from "@/components/book3d/Book3D";
import { CoverCanvas, PageCanvas } from "@/components/book-viewer/PageCanvas";
import { curlStrips, TurnEngine, type SideParts, type TurnVia } from "@/components/create/turnEngine";
import styles from "@/components/create/warm.module.css";
import { editLabel, leafLocked, spreadLabel, type Leaf, type Spread } from "@/lib/book/spreads";
import { curlsOf, slotsOf, stageOf, viewAt, type Half, type Placed, type View } from "@/lib/book/turn";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

export type { TurnVia } from "@/components/create/turnEngine";

/** Below this a spread's pages are each under 300px: one page at a time reads better. */
const NARROW_QUERY = "(max-width: 639px)";

/** How long after the book has opened the corner of the next page lifts, if nobody has touched it yet. */
const INVITE_AFTER_MS = 900;

function subscribeNarrow(onChange: () => void): () => void {
  const list = window.matchMedia(NARROW_QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * Whether the screen is phone-narrow. Server-rendered as wide; the reveal is
 * only ever opened in the browser, after a book has been made in it.
 */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

/**
 * The revealed book, turned a leaf at a time: on a laptop as two pages and
 * the leaf between them turning over at the spine, on a phone as one page
 * lifting away from its left edge onto the next.
 *
 * A turn is real paper, not a slide. The book is held up in the air
 * (`Book3D`): a hardcover with the thickness of its pages and its cloth
 * board, drifting, its shadow breathing below it. The leaf bends over the
 * spine in hinged strips (`CurlLeaf`), its edge leading, each strip lit by
 * its own angle, its other side (the next spread's left page) coming round
 * as it goes, and the page underneath appearing in its shadow. It can be dragged: the leaf follows the finger or the mouse,
 * and let go past halfway (or thrown) it turns over, otherwise it falls back.
 * A tap, an arrow, the arrow keys all turn it the whole way. Taps that come
 * faster than the turns are caught up with, quicker, a leaf at a time, and a
 * long way ahead is jumped to rather than played through.
 *
 * The whole book is one position (`lib/book/turn`), moved frame by frame
 * with transforms and opacity straight onto the few elements in play, so a
 * turn never re-renders a page. React redraws only when a leaf lifts or
 * lands, and then only the spread shown, the one either side of it when
 * lying open, or the two a leaf is between when it is in the air.
 *
 * Before it opens (`closed`) it is the hardcover lying shut, tilted towards
 * the reader with its page block showing; opening swings the front board over
 * onto the first spread. Once open, if nobody has touched it, the corner of
 * the next page lifts once to show that it turns. The page block's edge
 * thins on one side and thickens on the other as the book is read, and
 * turning onto the back cover sets off a little sparkle.
 *
 * Each printed side lying open carries a pencil that opens the editor on that
 * page (`onEdit`); a side in the air never does. The counter under the book is
 * announced as it changes, straight away, while the leaf is still turning.
 *
 * Without an account the pages past the free preview are locked exactly as
 * the editor locks them (`leafLocked`): drawn blurred and without their
 * photographs, with no pencil, and the editor's wall (`wall`) laid over them
 * once the book is lying still. A tap on the blurred page outside the wall
 * asks for the account too. The book still turns, and the bar under it still
 * orders, on a locked page.
 *
 * With reduced motion there is no 3D at all: the spread simply changes, and
 * nothing moves by itself.
 */
export function FlipBook({
  spreads,
  index,
  single,
  reducedMotion,
  onTurn,
  onEdit,
  unlocked,
  wall,
  onUnlock,
  meta,
  chapters,
  photoMap,
  photoList,
  closed = false,
  onOpen,
  invite = false,
}: {
  spreads: readonly Spread[];
  index: number;
  single: boolean;
  reducedMotion: boolean;
  onTurn: (delta: 1 | -1, via: TurnVia) => void;
  onEdit: (leaf: Leaf) => void;
  /** Whether there is an account, and so no page is locked. */
  unlocked: boolean;
  /** The wall laid over a locked page (`LockedWall`), and the account it asks for. */
  wall: ReactNode;
  onUnlock: () => void;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
  /** Shut: the front cover alone, waiting to be opened (`onOpen`). */
  closed?: boolean;
  onOpen?: () => void;
  /** Lift the next page's corner once after opening, to show it turns. */
  invite?: boolean;
}) {
  const count = spreads.length;
  const atStart = index <= 0;
  const atEnd = index >= count - 1;
  const unit = single ? "page" : "spread";
  const motion = !reducedMotion;

  /* ------------------------------ where the book is ------------------------------ */

  // Where the book is and how it moves live outside React (`TurnEngine`);
  // React draws which sides are in play, and hears only when that changes.
  const [engine] = useState(() => new TurnEngine(closed ? 0 : index, count, closed));
  const [view, setView] = useState<View>(() => viewAt(closed ? 0 : index, count));
  // What a lift or a landing needs is drawn at once; the spreads beyond it
  // (hidden, ready for the next turn) follow in a render that yields to the
  // animation, so a page being drawn never holds up a frame of the turn.
  const ahead = useDeferredValue(view);
  const placed = useMemo(() => {
    const needed = stageOf(spreads, view, single, false);
    const drawn = new Set(needed.map((entry) => entry.leaf.key));
    const ready = stageOf(spreads, ahead, single, true)
      .filter((entry) => !drawn.has(entry.leaf.key))
      .map((entry) => ({ ...entry, role: "hidden" as const }));
    return [...ready, ...needed];
  }, [spreads, view, ahead, single]);
  const [sparkle, setSparkle] = useState(0);
  const [invited, setInvited] = useState(0);
  const attachBook = useCallback((node: HTMLElement | null) => engine.attach("book", node), [engine]);
  const attachGround = useCallback((node: HTMLElement | null) => engine.attach("ground", node), [engine]);
  const attachEdgeLeft = useCallback((node: HTMLElement | null) => engine.attach("edgeLeft", node), [engine]);
  const attachEdgeRight = useCallback((node: HTMLElement | null) => engine.attach("edgeRight", node), [engine]);
  const attachSpineLeft = useCallback((node: HTMLElement | null) => engine.attach("spineLeft", node), [engine]);
  const attachSpineRight = useCallback((node: HTMLElement | null) => engine.attach("spineRight", node), [engine]);
  // The leaf in the air is drawn bending; the next one on is drawn ahead, hidden.
  const curls = useMemo(() => (motion ? curlsOf(spreads, view, ahead, single) : []), [motion, spreads, view, ahead, single]);
  const register = useCallback(
    (key: string, part: keyof SideParts, node: HTMLElement | null) => engine.register(key, part, node),
    [engine],
  );

  useLayoutEffect(() => {
    engine.configure({
      spreads,
      single,
      motion,
      invite,
      closed,
      onTurn,
      onOpen: () => onOpen?.(),
      onView: setView,
      onSparkle: () => setSparkle((before) => before + 1),
      onInvite: () => setInvited((before) => before + 1),
      // Open, it leans back a little in the air rather than lying flat.
      restTilt: 6,
    });
  }, [engine, spreads, single, motion, invite, closed, onTurn, onOpen]);

  // A different book, or the phone turned: start again where it should be.
  const [drawnFor, setDrawnFor] = useState(spreads);
  if (drawnFor !== spreads) {
    setDrawnFor(spreads);
    setView(viewAt(closed ? 0 : index, count));
  }
  useLayoutEffect(() => {
    engine.reset(closed ? 0 : Math.min(index, count - 1));
    // Only for a different set of spreads; turning is `goTo`'s.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, spreads]);

  // What is drawn has changed (a leaf lifted or landed): put it where the book is.
  useLayoutEffect(() => {
    engine.drawn(view, placed);
  }, [engine, view, placed]);

  // Turned (a tap, a key, a button, or the bar), or opened: ease there.
  useEffect(() => {
    if (!closed) engine.goTo(index);
  }, [engine, index, closed]);

  // Once open, the corner of the next page lifts, if nobody has touched the book.
  useEffect(() => {
    if (!invited) return;
    const timer = window.setTimeout(() => engine.invite(), INVITE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [engine, invited]);

  useEffect(() => () => engine.dispose(), [engine]);

  /* ------------------------------ keys, taps, drags ------------------------------ */

  // The arrow keys, anywhere on the page except where they type or choose.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const node = event.target as HTMLElement | null;
      if (node && (/^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) || node.isContentEditable)) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") engine.key(event.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine]);

  const onTapBook = (event: MouseEvent<HTMLDivElement>): void => {
    if (engine.takeDragged()) return;
    if (closed) {
      onOpen?.();
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    onTurn(event.clientX < box.left + box.width / 2 ? -1 : 1, "tap");
  };

  /** The blurred page tapped outside its wall: the account, unless that was a drag. */
  const onVeil = (event: MouseEvent<HTMLDivElement>): void => {
    // Never also a tap on that half of the book.
    event.stopPropagation();
    if (engine.takeDragged()) return;
    if (event.target === event.currentTarget) onUnlock();
  };

  /* ---------------------------------- drawing ---------------------------------- */

  const spread = spreads[index];
  // On a phone the wall is taller than a page is wide, so a locked page is
  // given a little more height to sit in rather than the wall spilling over
  // the counter. Only past the preview; every free page stays square.
  const tall = single && !closed && Boolean(spread && wholeSpreadLocked(spread, unlocked));
  const label = spread ? spreadLabel(spread) : "";
  const progress = count > 1 ? index / (count - 1) : 1;

  // The wall goes on once the book is lying still, where the locked side is.
  // Lying open where it was sent: not shut, not mid-turn, and not about to turn on.
  const resting = !closed && view.kind === "idle" && view.s === index;
  const still = resting && view.kind === "idle" ? spreads[view.s] : undefined;
  const wallAt = !closed && still && !unlocked ? wallPlace(still, single) : null;

  return (
    <div className="flex w-full flex-col items-center [overflow-x:clip]">
      {/* The book. Taps, drags and swipes only: the buttons below do the
          same for a keyboard and a screen reader, so this is not a control itself. */}
      <div
        className={`relative w-full cursor-pointer select-none touch-pan-y ${
          single ? (tall ? "aspect-[4/5]" : "aspect-square") : "aspect-[2/1]"
        } ${closed && motion ? styles.bookIn : ""}`}
        style={{
          // Kept short enough that the counter and the buy bar fit under it
          // on a laptop screen, rather than the book running off the bottom.
          maxWidth: single ? "min(100%, calc(100svh - 24rem))" : "min(100%, calc((100svh - 27rem) * 2))",
        }}
        onPointerDown={(event) => engine.pointerDown(event)}
        onPointerMove={(event) => {
          if (!engine.pointerMove(event)) return;
          // The leaf is held: it follows the pointer even off the book.
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // A pointer that has already gone; the drag still works while over the book.
          }
        }}
        onPointerUp={(event) => engine.pointerUp(event)}
        onPointerCancel={(event) => engine.pointerCancel(event)}
        onDragStart={(event) => event.preventDefault()}
        onClick={onTapBook}
      >
        {/* The book held up in the air (`Book3D`): its shadow below, drifting
            and swaying, leaning toward the pointer on a desktop. */}
        <BookStage
          motion={motion}
          single={single}
          attachGround={attachGround}
          className={`!absolute inset-x-0 ${single ? `aspect-square ${tall ? "top-[10%]" : "top-0"}` : "inset-y-0"}`}
        >
          <div ref={attachBook} className={`absolute inset-0 ${motion ? "[transform-style:preserve-3d]" : ""}`}>
            {/* The paper and the cloth board under each half: thinning on the
                right and thickening on the left as the book is read. */}
            {motion ? (
              <>
                {single ? null : <PageBlock side="left" single={single} attach={attachEdgeLeft} attachSpine={attachSpineLeft} />}
                <PageBlock side="right" single={single} attach={attachEdgeRight} attachSpine={attachSpineRight} />
              </>
            ) : null}

            {placed.map((entry) => (
              <Side
                key={entry.leaf.key}
                placed={entry}
                still={resting}
                register={register}
                onEdit={onEdit}
                unlocked={unlocked}
                meta={meta}
                chapters={chapters}
                photoMap={photoMap}
                photoList={photoList}
              />
            ))}

            {/* The leaf in the air, bending; the next one on, ready and hidden. */}
            {curls.map((curl) => (
              <CurlLeaf
                key={`curl-${curl.a}`}
                a={curl.a}
                widths={curlStrips(single)}
                single={single}
                shown={curl.shown}
                stiff={isBoard(curl.front) || isBoard(curl.back)}
                front={curl.front ? <Face leaf={curl.front} unlocked={unlocked} meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} /> : null}
                back={
                  curl.back ? (
                    <Face leaf={curl.back} unlocked={unlocked} meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
                  ) : (
                    <div aria-hidden className="size-full bg-[#f8f3ec]" />
                  )
                }
                register={engine.registerCurl}
              />
            ))}
          </div>
        </BookStage>

        {wallAt ? (
          <Veil onClick={onVeil} place={wallAt}>
            {wall}
          </Veil>
        ) : null}

        {sparkle > 0 && motion ? <Sparkles key={sparkle} /> : null}
      </div>

      <div className="relative mt-4 flex w-full max-w-md items-center justify-between gap-3">
        <div className={`contents ${closed ? "[&>*]:invisible" : ""}`}>
          <button
            type="button"
            onClick={() => onTurn(-1, "button")}
            disabled={atStart || closed}
            aria-label={`Previous ${unit}`}
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-(--ott-line) bg-white text-(--ott-rose-deep) transition-colors hover:enabled:border-(--ott-blush) disabled:opacity-40"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p aria-live="polite" aria-atomic="true" className="text-base font-semibold leading-6 text-(--ott-ink)">
              {closed ? null : single ? (
                <>
                  {label}
                  <span className="sr-only">, {index + 1} of {count}</span>
                </>
              ) : (
                <>
                  Spread {index + 1} of {count}
                  <span className="sr-only">, {label}</span>
                </>
              )}
            </p>
            <p aria-hidden className="text-sm leading-5 text-(--ott-ink-soft)">
              {single ? `${index + 1} of ${count}` : label}
            </p>
            <span aria-hidden className="mx-auto mt-1.5 block h-1 w-28 overflow-hidden rounded-full bg-(--ott-blush-wash)">
              <span
                className="block h-full origin-left rounded-full bg-(--ott-rose) transition-transform duration-500"
                style={{ transform: `scaleX(${Math.max(0.06, progress)})` }}
              />
            </span>
          </div>
          <button
            type="button"
            onClick={() => onTurn(1, "button")}
            disabled={atEnd || closed}
            aria-label={`Next ${unit}`}
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-(--ott-line) bg-white text-(--ott-rose-deep) transition-colors hover:enabled:border-(--ott-blush) disabled:opacity-40"
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
        {closed ? (
          <button
            type="button"
            onClick={() => {
              engine.noteTouched();
              onOpen?.();
            }}
            aria-label="Open the book"
            className="absolute inset-0 m-auto inline-flex h-12 w-fit items-center gap-1 rounded-full px-5 text-base font-semibold text-(--ott-rose-deep) transition-colors hover:bg-(--ott-blush-wash)"
          >
            Open it <ChevronRight aria-hidden className="size-4" />
          </button>
        ) : null}
      </div>
      <p className={`mt-2 inline-flex items-center gap-1.5 text-sm text-(--ott-ink-soft) ${closed ? "invisible" : ""}`}>
        <Pencil aria-hidden className="size-3.5" />
        Tap the pencil on a page to change it
      </p>
    </div>
  );
}

/** Whether every printed side of a spread is past the free preview. */
function wholeSpreadLocked(spread: Spread, unlocked: boolean): boolean {
  const printed = spread.leaves.filter((leaf) => leaf.kind !== "blank");
  return printed.length > 0 && printed.every((leaf) => leafLocked(leaf, unlocked));
}

/** Where the wall goes on a spread lying open: over the locked side, or the whole book. */
function wallPlace(spread: Spread, single: boolean): "all" | "left" | "right" | null {
  const locked = spread.leaves.map((leaf) => leafLocked(leaf, false));
  if (!locked.some(Boolean)) return null;
  if (single) return "all";
  const { left, right } = slotsOf(spread, single);
  if (!left || !right) return "all";
  // Every printed side locked: the wall goes over the whole book rather than
  // one page, where there is no room for it.
  if (wholeSpreadLocked(spread, false)) return "all";
  return leafLocked(left, false) ? "left" : "right";
}

const HALF_PLACE: Record<Half, string> = {
  left: "left-0 w-1/2 origin-right",
  right: "left-1/2 w-1/2 origin-left",
  full: "left-0 w-full origin-left",
};

/** One side of a leaf, placed on its half of the open book, doing what `placed.role` says. */
function Side({
  placed,
  still,
  register,
  onEdit,
  unlocked,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  placed: Placed;
  /** The book is open and lying still, not shut and not mid-turn. */
  still: boolean;
  register: (key: string, part: keyof SideParts, node: HTMLElement | null) => void;
  onEdit: (leaf: Leaf) => void;
  unlocked: boolean;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  const { leaf, half, role } = placed;
  const key = leaf.key;
  const locked = leafLocked(leaf, unlocked);
  const board = leaf.kind === "front" || leaf.kind === "back";
  // The leaf in the air is drawn bending (`CurlLeaf`); its flat sides wait under it, hidden.
  const shown = role === "static" || role === "under";
  const reading = role === "static" && still;
  const editable = reading && !locked && leaf.kind !== "blank" && !(leaf.kind === "page" && leaf.page.kind === "imprint");
  // The spine is on the inside edge: the right of a left page, the left of a right one.
  const spineRight = half === "left";
  const corners = board
    ? spineRight
      ? "rounded-[12px_4px_4px_12px]"
      : "rounded-[4px_12px_12px_4px]"
    : half === "left"
      ? "rounded-l-[10px]"
      : half === "right"
        ? "rounded-r-[10px]"
        : "rounded-[4px_10px_10px_4px]";

  return (
    <div
      ref={(node) => register(key, "root", node)}
      data-leaf={key}
      data-role={role}
      className={`absolute top-0 h-full ${HALF_PLACE[half]} ${styles.side} ${shown ? "" : "invisible"}`}
      aria-hidden={!reading}
      inert={!reading}
    >
      <div className={`relative h-full overflow-hidden bg-white ${corners} ${styles.paper}`}>
        {locked ? (
          // As the editor shows a locked page: blurred, its photographs
          // not even loaded, under a soft veil.
          <>
            <div className="blur-[7px] saturate-50">
              <LeafView leaf={leaf} locked meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
            </div>
            <div aria-hidden className="absolute inset-0 bg-white/40" />
          </>
        ) : (
          <LeafView leaf={leaf} meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
        )}
        {board ? (
          <>
            <span aria-hidden className={spineRight ? styles.boardSpineRight : styles.boardSpine} />
            <span aria-hidden className={styles.gloss} />
          </>
        ) : (
          // The gutter: the paper curving down into the binding.
          <span aria-hidden className={spineRight ? styles.gutterRight : half === "full" ? styles.gutterSoft : styles.gutterLeft} />
        )}
        <div
          ref={(node) => register(key, "shade", node)}
          aria-hidden
          className={`${spineRight ? styles.shadeLeftPage : styles.shadeRightPage}`}
        />
        <div
          ref={(node) => register(key, "cast", node)}
          aria-hidden
          className={spineRight ? styles.castLeftPage : styles.castRightPage}
        />
      </div>
      {editable ? (
        <button
          type="button"
          onClick={(event) => {
            // A pencil, not a tap on that half of the book.
            event.stopPropagation();
            onEdit(leaf);
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
          aria-label={editLabel(leaf)}
          className={`absolute top-2 z-10 inline-flex size-10 items-center justify-center rounded-full bg-white/95 text-(--ott-rose-deep) shadow-[0_4px_12px_-4px_rgb(90_40_55/0.5)] ring-1 ring-(--ott-line) transition-colors hover:bg-(--ott-blush-wash) ${
            half === "left" ? "left-2" : "right-2"
          }`}
        >
          <Pencil aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function isBoard(leaf: Leaf | null): boolean {
  return leaf?.kind === "front" || leaf?.kind === "back";
}

/**
 * One face of a bending leaf: the side as `Side` draws it, locked or not,
 * without its pencil or its light (each strip of the leaf has its own).
 */
function Face({
  leaf,
  unlocked,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  leaf: Leaf;
  unlocked: boolean;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  if (!leafLocked(leaf, unlocked)) {
    return <LeafView leaf={leaf} meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />;
  }
  return (
    <>
      <div className="blur-[7px] saturate-50">
        <LeafView leaf={leaf} locked meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
      </div>
      <div aria-hidden className="absolute inset-0 bg-white/40" />
    </>
  );
}

/**
 * One side of a leaf, drawn the way it prints. Kept from redrawing when only
 * what the side is doing changes (lifting, landing), which is every turn.
 */
const LeafView = memo(function LeafView({
  leaf,
  locked = false,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  leaf: Leaf;
  /** Past the free preview: the design without its photographs. */
  locked?: boolean;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  // The original files, as the editor's open page uses: these fill most of
  // the screen, and a 256px browsing thumbnail would print-preview blurry.
  // Only the few sides drawn at a time ever ask for them.
  if (leaf.kind === "front") return <CoverCanvas meta={meta} photos={photoList} full />;
  if (leaf.kind === "back") return <CoverCanvas meta={meta} photos={photoList} surface="back" />;
  if (leaf.kind === "page") {
    return <PageCanvas page={leaf.page} meta={meta} chapters={chapters} photos={photoMap} placeholder={locked} full={!locked} />;
  }
  // Paper: the inside of the front board, or the back of the last page.
  return <div aria-hidden className="aspect-square w-full bg-[#fbf8f3]" />;
});

const VEIL_PLACE = {
  all: "inset-0",
  left: "inset-y-0 left-0 w-1/2",
  right: "inset-y-0 right-0 w-1/2",
} as const;

/**
 * Where a locked page's wall sits: over the blurred page, centred, taking
 * the taps the page would (`onClick` decides which ones ask for the account).
 * A drag that starts on the blurred page still turns it; one on the wall
 * itself is left to the wall's own buttons.
 */
function Veil({
  onClick,
  place,
  children,
}: {
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  place: keyof typeof VEIL_PLACE;
  children: ReactNode;
}) {
  return (
    <div
      className={`absolute z-20 flex cursor-pointer items-center justify-center p-2 sm:p-6 ${VEIL_PLACE[place]} ${styles.veilIn}`}
      onClick={onClick}
    >
      <div className="w-full max-w-md cursor-auto sm:max-w-xl" onPointerDown={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

const SPARKS = Array.from({ length: 14 }, (_, at) => {
  const angle = (at / 14) * Math.PI * 2 + (at % 2) * 0.3;
  const reach = 30 + ((at * 29) % 16);
  return {
    at,
    x: `${50 + Math.round(Math.cos(angle) * reach * 0.62)}%`,
    y: `${50 + Math.round(Math.sin(angle) * reach)}%`,
    size: 10 + ((at * 7) % 10),
    delay: `${(at % 5) * 70}ms`,
    color: ["var(--ott-butter)", "var(--ott-blush)", "#ffffff", "var(--ott-peach)"][at % 4]!,
  };
});

/** A little sparkle round the book as it closes on its back cover. Decoration only. */
function Sparkles() {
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
