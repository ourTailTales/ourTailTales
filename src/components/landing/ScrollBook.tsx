"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, PawPrint } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { useNarrowScreen } from "@/components/create/FlipBook";
import type { BookScene, Flight, FlyerSpec } from "@/components/landing/bookScene";
import { Orn, type OrnName } from "@/components/landing/Orn";
import { NOTES } from "@/components/landing/peekPages";
import css from "@/components/landing/scrollBook.module.css";
import { BEAT_SCREENS, flightAt, LEAD_SCREENS, spinAt, timelineFor, valueAt, type Timeline } from "@/components/landing/scrollTimeline";

/**
 * Biscuit's book, told by the scroll: the landing page's "peek inside".
 *
 * The section is several screens tall and its stage stays pinned while it
 * scrolls past, the scroll playing the story (`scrollTimeline`) like a film
 * being scrubbed, both ways:
 *
 * 1. The book comes into view shut, a board of plain rose cloth, and its
 *    cover swings open in a burst of golden light.
 * 2. Photos, washi tape, stickers and a luggage tag fly in on arcs and land
 *    on its pages in a ring of light, while light and sparkles pour up out
 *    of it and the camera moves round it.
 * 3. It shuts, its cover becomes the printed one, and it turns once round,
 *    front, fore-edge, back, spine, opening as the spine comes round.
 * 4. A page per stretch of scroll, each with its note in the margin.
 * 5. The back cover closes, the camera eases back, and the page scrolls on.
 *
 * The book is a real 3D model, drawn with WebGL (`bookScene`, its geometry
 * in `bookModel`): boards, spine and a block of pages with thickness, the
 * boards hinged to the spine, open at 135 degrees. It is loaded only as the
 * section comes close. The words, the buttons and the light round the book
 * stay in the page.
 *
 * Anyone who asked for less motion, or whose browser cannot draw WebGL,
 * gets `fallback` instead: the book standing still, turned by its buttons.
 */

/** The book's spreads: the cover, the title spread, the sample pages, the empty page waiting for theirs, the back. */
const SPREAD_COUNT = 6;

/** The note in the margin for each spread. */
const SPREAD_NOTES: readonly string[] = [
  "a cloth hardcover, made to keep",
  "their name on the very first page",
  NOTES["peek-opener"]!,
  NOTES["peek-mornings"]!,
  NOTES["peek-yours"]!,
  NOTES["back-cover"]!,
];

/**
 * How the book is held, in degrees, as CSS would turn it: tipped back
 * (`pitch`: the pages look up, the open halves read as a V) and turned
 * (`yaw`, negative: the pages facing off to the left). Shut, it stands
 * nearly upright (`upright`) to turn once round its upright axis.
 */
const POSE = {
  /** As the keepsakes fly in the camera moves: from low and to one side, round and up to look down into the pages. */
  gather: { from: { pitch: 15, yaw: -50, roll: -3 }, to: { pitch: 60, yaw: 35, roll: 2.5 } },
  read: { pitch: 34, yaw: -16 },
  /**
   * While its pages turn: tipped a little toward the reader and turned a
   * little less, so more of each page faces the camera, still open in its V
   * and still in depth (`plan.pages` eases it in and back out).
   */
  pages: { pitch: 21, yaw: -10 },
  /** Shut and standing, its cover square to the camera (the shut book lies on the right half, tilted 22.5). */
  upright: { pitch: 6, yaw: 22.5 },
} as const;
/** As it turns round, the camera rises to look down on it a little and comes round with it (degrees, at the middle of the turn). */
const SPIN_CAMERA = { rise: 14, round: 16, roll: 2 } as const;
/** A camera that is alive but never shakes: a slow drift, scrubbed by the scroll (degrees, pixels), gone by the time a page is read. */
const DRIFT = { yaw: 2.2, pitch: 1.4, x: 10, y: 6 } as const;

/* ------------------------------- the flying things ------------------------------- */

type Look =
  | { kind: "photo"; src: string; tape: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "tape"; color: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "sticker"; orn: OrnName; size: number }
  | { kind: "tag"; text: string };

type Flyer = FlyerSpec & { look: Look; phone: boolean };

const PHOTO_W = 150;

/** In the order they fly. `from`: a share of the stage from its middle. `to`: a share of the open book from its middle. */
const FLYERS: readonly Flyer[] = [
  { look: { kind: "photo", src: "/marketing/photos/cover-smile.webp", tape: "var(--color-sage)", pattern: "gingham" }, from: [-0.74, -0.12], to: [-0.25, -0.06], lift: 0.22, spin: [-34, -7], tumble: 50, phone: true },
  { look: { kind: "tape", color: "var(--color-sage)", pattern: "gingham" }, from: [0.72, -0.6], to: [0.21, -0.33], lift: 0.12, spin: [55, -9], tumble: 70, phone: false },
  { look: { kind: "photo", src: "/marketing/photos/puppy-flowers.webp", tape: "var(--color-blush)", pattern: "dots" }, from: [0.78, 0.08], to: [0.27, 0.04], lift: 0.26, spin: [38, 6], tumble: -55, phone: true },
  { look: { kind: "sticker", orn: "heart", size: 74 }, from: [-0.68, 0.58], to: [-0.1, 0.24], lift: 0.3, spin: [-60, -12], tumble: 80, phone: true },
  { look: { kind: "photo", src: "/marketing/photos/trail-ferns.webp", tape: "var(--color-butter)", pattern: "stripes" }, from: [-0.62, -0.7], to: [-0.38, 0.18], lift: 0.08, spin: [-20, 5], tumble: -40, phone: false },
  { look: { kind: "sticker", orn: "daisy", size: 70 }, from: [-0.3, -0.75], to: [-0.4, -0.3], lift: 0.06, spin: [90, 15], tumble: 60, phone: false },
  { look: { kind: "tag", text: "Hollyhock Lane" }, from: [-0.78, 0.32], to: [-0.2, 0.3], lift: 0.24, spin: [-28, -4], tumble: 45, phone: true },
  { look: { kind: "sticker", orn: "butterfly", size: 82 }, from: [0.42, -0.78], to: [0.12, -0.18], lift: 0.1, spin: [40, -8], tumble: -70, phone: true },
  { look: { kind: "photo", src: "/marketing/photos/beach-doodle.webp", tape: "var(--color-lilac)", pattern: "gingham" }, from: [0.66, -0.72], to: [0.36, 0.2], lift: 0.06, spin: [26, -5], tumble: 50, phone: true },
  { look: { kind: "sticker", orn: "peony", size: 84 }, from: [0.7, 0.62], to: [0.4, -0.28], lift: 0.34, spin: [-50, 10], tumble: -60, phone: false },
  { look: { kind: "tape", color: "var(--color-blush)", pattern: "dots" }, from: [-0.78, -0.42], to: [-0.27, -0.36], lift: 0.14, spin: [-48, 7], tumble: 65, phone: false },
  { look: { kind: "sticker", orn: "forget-me-not", size: 52 }, from: [0.8, -0.24], to: [0.06, 0.32], lift: 0.2, spin: [70, 0], tumble: 40, phone: false },
  { look: { kind: "sticker", orn: "bow", size: 92 }, from: [0.02, -0.82], to: [0.02, -0.38], lift: 0.04, spin: [-30, 0], tumble: 75, phone: true },
  { look: { kind: "sticker", orn: "sparkle", size: 56 }, from: [-0.48, 0.74], to: [-0.03, 0.06], lift: 0.18, spin: [120, 20], tumble: -45, phone: true },
];

/**
 * Keepsakes passing close in front of the lens, not landing: big, a little
 * out of focus, crossing the frame, for depth as the camera moves. Drawn in
 * the page, over the 3D book.
 */
type PassingFlyer = {
  look: Look;
  from: readonly [number, number];
  to: readonly [number, number];
  /** When it passes, as shares of the gather, and for how long. */
  start: number;
  length: number;
  /** How much bigger than the ones landing, and how far its path bows up (share of the stage's height). */
  size: number;
  lift: number;
  spin: readonly [number, number];
  phone: boolean;
};

const PASSING: readonly PassingFlyer[] = [
  { look: { kind: "photo", src: "/marketing/photos/puppy-flowers.webp", tape: "var(--color-blush)", pattern: "dots" }, from: [-0.8, 0.62], to: [0.9, -0.15], start: 0.12, length: 0.3, size: 2.3, lift: 0.12, spin: [-22, 14], phone: true },
  { look: { kind: "sticker", orn: "peony", size: 84 }, from: [0.85, 0.5], to: [-0.9, 0.1], start: 0.4, length: 0.28, size: 2.7, lift: 0.08, spin: [40, -30], phone: false },
  { look: { kind: "tape", color: "var(--color-sage)", pattern: "gingham" }, from: [-0.85, -0.4], to: [0.9, 0.4], start: 0.62, length: 0.3, size: 2.2, lift: -0.06, spin: [-35, 20], phone: true },
];

/* ---------------------------------- the backdrop ---------------------------------- */

/**
 * The scrapbook round the book once it has its printed cover: snaps of the
 * sample pet, flowers, paws, a gingham swatch and washi tape, scattered
 * round the edges of the stage, faint, behind the book. Two layers, the far
 * one fainter and slower, for depth as the camera moves. Nothing of it is
 * there as the book first opens.
 */
type Deco = {
  what: Look | { kind: "paw"; size: number } | { kind: "gingham"; w: number; h: number };
  /** Where its middle is, in percent of the stage. */
  x: number;
  y: number;
  rotate: number;
  /** Its size, as a share of the keepsakes' (photos, tape), or 1. */
  scale?: number;
  far?: boolean;
};

const SAGE = "var(--color-sage)";
const BLUSH = "var(--color-blush)";
const BUTTER = "var(--color-butter)";
const LILAC = "var(--color-lilac)";
const snap = (src: string, tape: string, pattern: "gingham" | "dots" | "stripes"): Look => ({ kind: "photo", src, tape, pattern });
const flower = (orn: OrnName, size: number): Look => ({ kind: "sticker", orn, size });

const DECO_WIDE: readonly Deco[] = [
  { what: flower("peony", 130), x: 5, y: 15, rotate: -14, far: true },
  { what: { kind: "gingham", w: 150, h: 112 }, x: 95, y: 13, rotate: 7, far: true },
  { what: { kind: "paw", size: 52 }, x: 12, y: 79, rotate: -18, far: true },
  { what: flower("forget-me-not", 56), x: 92, y: 57, rotate: 0, far: true },
  { what: flower("sprig", 58), x: 2.5, y: 50, rotate: 16, far: true },
  { what: flower("heart", 46), x: 96.5, y: 87, rotate: 12, far: true },
  { what: flower("daisy", 50), x: 30, y: 5, rotate: 0, far: true },
  { what: { kind: "paw", size: 40 }, x: 68, y: 5, rotate: 22, far: true },
  { what: snap("/marketing/photos/cover-smile.webp", SAGE, "gingham"), x: 6.5, y: 33, rotate: -9, scale: 0.95 },
  { what: snap("/marketing/photos/trail-ferns.webp", BUTTER, "stripes"), x: 93.5, y: 35, rotate: 7, scale: 0.85 },
  { what: snap("/marketing/photos/beach-doodle.webp", LILAC, "gingham"), x: 91, y: 78, rotate: -6, scale: 0.8 },
  { what: snap("/marketing/photos/puppy-flowers.webp", BLUSH, "dots"), x: 5, y: 64, rotate: 6, scale: 0.78 },
  { what: { kind: "tape", color: SAGE, pattern: "gingham" }, x: 14, y: 93, rotate: -14 },
  { what: { kind: "tape", color: BLUSH, pattern: "dots" }, x: 83, y: 3, rotate: 9 },
  { what: flower("butterfly", 70), x: 80, y: 13, rotate: 10 },
  { what: { kind: "paw", size: 38 }, x: 86, y: 95, rotate: 25 },
  { what: flower("sparkle", 36), x: 19, y: 9, rotate: 0 },
];

const DECO_NARROW: readonly Deco[] = [
  { what: flower("peony", 64), x: 89, y: 6, rotate: -10, far: true },
  { what: { kind: "paw", size: 26 }, x: 60, y: 9, rotate: 15, far: true },
  { what: flower("forget-me-not", 30), x: 36, y: 4, rotate: 0, far: true },
  { what: flower("heart", 26), x: 7, y: 96, rotate: -12, far: true },
  { what: { kind: "gingham", w: 74, h: 54 }, x: 93, y: 94, rotate: 8, far: true },
  { what: { kind: "paw", size: 24 }, x: 4, y: 70, rotate: -20, far: true },
  { what: snap("/marketing/photos/cover-smile.webp", SAGE, "gingham"), x: 13, y: 9, rotate: -8, scale: 0.5 },
  { what: flower("butterfly", 40), x: 74, y: 13, rotate: 10 },
  { what: { kind: "tape", color: BLUSH, pattern: "dots" }, x: 30, y: 97, rotate: -8, scale: 0.6 },
  { what: flower("sparkle", 22), x: 96, y: 71, rotate: 0 },
];

/** How far each layer drifts as the camera moves round and the pages turn (px), the far one less. */
const BACKDROP_DRIFT = { far: { round: 18, x: 10, y: 14 }, near: { round: 44, x: 22, y: 34 } } as const;

function Backdrop({ narrow, far, near }: { narrow: boolean; far: React.Ref<HTMLDivElement>; near: React.Ref<HTMLDivElement> }) {
  const items = narrow ? DECO_NARROW : DECO_WIDE;
  const layer = (isFar: boolean, ref: React.Ref<HTMLDivElement>) => (
    <div ref={ref} aria-hidden className={`${css.backdrop} ${isFar ? css.backdropFar : ""} ${css.moving}`} style={{ opacity: 0.001 }}>
      {items
        .filter((item) => Boolean(item.far) === isFar)
        .map((item, i) => (
          <span
            key={i}
            className={css.deco}
            style={
              {
                left: `${item.x}%`,
                top: `${item.y}%`,
                "--k": item.scale ?? 1,
                transform: `translate(-50%,-50%) rotate(${item.rotate}deg)`,
              } as CSSProperties
            }
          >
            <DecoLook what={item.what} />
          </span>
        ))}
    </div>
  );
  return (
    <>
      {layer(true, far)}
      {layer(false, near)}
    </>
  );
}

function DecoLook({ what }: { what: Deco["what"] }): ReactNode {
  if (what.kind === "paw") return <PawPrint className="text-rose" style={{ width: what.size, height: what.size }} strokeWidth={1.8} />;
  if (what.kind === "gingham") return <span className={css.gingham} style={{ width: what.w, height: what.h }} />;
  return <FlyerLook look={what} />;
}

/** When each flies, as shares of the gather: its start, staggered, and how long it is in the air. */
const AIR = 0.38;
function windowOf(i: number, total: number): number {
  return total > 1 ? 0.01 + (i / (total - 1)) * (1 - AIR - 0.02) : 0;
}

/* ----------------------------------- the stage ----------------------------------- */

/**
 * The camera as the book first comes into view and opens, under the
 * heading: at most this big a share of the book at its closest (over 1 on a
 * phone, whose book is small), and smaller if that is what it takes to sit
 * in the room left under the heading.
 */
const FAR_SCALE = { wide: 0.85, narrow: 1.1, least: 0.36 } as const;
/** How much smaller, and how far up, the book eases as the stage lets it go, shut for good. */
const PULL = { scale: 0.12, up: 0.02 } as const;
/**
 * Shut, before it first opens, the book is turned this much further round
 * (degrees) to show its cover in three quarters, not end on; the turn goes as
 * the cover swings open.
 */
const SHUT_TURN = 36;
/** How far lower the book is framed as the camera looks down into it at the end of the gather, as a share of its height. */
const GATHER_FRAME_DOWN = 0.12;
/** How quickly the shown story catches up with the scroll: a time constant, in ms. Touch scrolling is smooth already. */
const CATCH_UP_MS = { fine: 120, touch: 60 } as const;
/** The perspective the book is seen in, in px (as a CSS `perspective`), for a book `wideBook` px wide on a wide screen. */
const PERSPECTIVE = { wide: 1500, narrow: 820, wideBook: 880 } as const;

/** One element's last-written styles, so a frame writes only what changed. */
const written = new WeakMap<HTMLElement, Record<string, string>>();
function put(node: HTMLElement | null | undefined, prop: "transform" | "opacity" | "visibility", value: string): void {
  if (!node) return;
  let last = written.get(node);
  if (!last) {
    last = {};
    written.set(node, last);
  }
  if (last[prop] === value) return;
  last[prop] = value;
  node.style[prop] = value;
}

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number): number => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** A flight: away fast, slowing to settle into the page. */
const flightEase = (t: number): number => 0.4 * t * t * (3 - 2 * t) + 0.6 * (1 - Math.pow(1 - t, 2.3));

type Metrics = {
  start: number;
  end: number;
  stageW: number;
  stageH: number;
  /** The book's box at its closest: its middle in the stage, its size. */
  boxX: number;
  boxY: number;
  bookW: number;
  bookH: number;
  /** The camera far off: the book's scale, and how far down it is moved (px) to sit under the heading. */
  farScale: number;
  farDown: number;
  /** How far below the book's place the middle of the stage is (px): where it sits close up while the words under it are away. */
  toMiddle: number;
};

export function ScrollBook({ fallback }: { fallback?: ReactNode }) {
  const narrow = useNarrowScreen();
  const count = SPREAD_COUNT;
  const plan = useMemo(() => timelineFor(count, narrow), [count, narrow]);
  const flyers = useMemo(() => FLYERS.filter((flyer) => !narrow || flyer.phone), [narrow]);
  const passing = useMemo(() => PASSING.filter((flyer) => !narrow || flyer.phone), [narrow]);
  const screens = plan.beats * (narrow ? BEAT_SCREENS.narrow : BEAT_SCREENS.wide) - LEAD_SCREENS + 1;

  /* Everything the loop writes to. */
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const backLightRef = useRef<HTMLDivElement>(null);
  const decoFarRef = useRef<HTMLDivElement>(null);
  const decoNearRef = useRef<HTMLDivElement>(null);
  const frontLightRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const raysRef = useRef<HTMLDivElement>(null);
  const washRef = useRef<HTMLDivElement>(null);
  const flareRef = useRef<HTMLDivElement>(null);
  const underRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLAnchorElement>(null);
  const smallPrintRef = useRef<HTMLParagraphElement>(null);
  const noteRefs = useRef<(HTMLElement | null)[]>([]);
  const dotRefs = useRef<(HTMLElement | null)[]>([]);
  const passRefs = useRef<(HTMLElement | null)[]>([]);
  const flyLayerRef = useRef<HTMLDivElement>(null);
  const metrics = useRef<Metrics | null>(null);
  /** The beat the scroll is at, and the beat shown (catching up with it). */
  const beat = useRef({ target: 0, shown: -1 });

  /** Close enough to load the 3D book, and draw the passing keepsakes. */
  const [near, setNear] = useState(false);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [book, setBook] = useState<BookScene | null>(null);
  const [failed, setFailed] = useState(false);

  /* The 3D book, loaded as the section comes close. */
  useEffect(() => {
    if (!near || !canvas) return;
    let alive = true;
    let made: BookScene | null = null;
    import("@/components/landing/bookScene")
      .then(async ({ canDraw, createBookScene }) => {
        if (!alive) return;
        if (!canDraw()) throw new Error("no WebGL2");
        made = createBookScene(canvas, { count, narrow, flyers });
        await made.ready;
        if (!alive) return;
        // For checking the book's geometry in a browser while developing.
        if (process.env.NODE_ENV !== "production") Object.assign(window, { __scrollBook: made, __scrollBookPlan: plan });
        setBook(made);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      made?.dispose();
      setBook(null);
    };
  }, [near, canvas, count, narrow, flyers, plan]);

  /* The frame loop. */
  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const camera = cameraRef.current;
    if (!section || !stage || !camera) return;

    const touch = window.matchMedia("(pointer: coarse)").matches;
    const catchUp = touch ? CATCH_UP_MS.touch : CATCH_UP_MS.fine;
    let frame = 0;
    let last = 0;
    let onScreen = false;
    let restAt = -1;
    let alive = false;

    const measure = (): void => {
      const box = section.getBoundingClientRect();
      const top = box.top + window.scrollY;
      const stageH = stage.clientHeight;
      const stageW = stage.clientWidth;
      const bookW = camera.offsetWidth;
      const bookH = camera.offsetHeight;
      // The room under the heading, and the book sized and set in the middle of it.
      const heading = headingRef.current;
      const headingBottom = heading ? heading.offsetTop + heading.offsetHeight : 0;
      const gap = stageH * 0.035 + 8;
      const room = Math.max(1, stageH - headingBottom - gap - stageH * 0.07);
      const farScale = Math.max(FAR_SCALE.least, Math.min(narrow ? FAR_SCALE.narrow : FAR_SCALE.wide, room / (bookH * 1.08)));
      const farDown = headingBottom + gap + room / 2 - (camera.offsetTop + bookH / 2);
      // The light round the book sits where its box is.
      for (const layer of [backLightRef.current, frontLightRef.current]) {
        if (!layer) continue;
        layer.style.left = `${camera.offsetLeft}px`;
        layer.style.top = `${camera.offsetTop}px`;
        layer.style.width = `${bookW}px`;
        layer.style.height = `${bookH}px`;
      }
      metrics.current = {
        toMiddle: stageH / 2 - (camera.offsetTop + bookH / 2),
        farScale,
        farDown,
        start: top - LEAD_SCREENS * stageH,
        end: top + section.offsetHeight - stageH,
        stageW,
        stageH,
        boxX: camera.offsetLeft + bookW / 2,
        boxY: camera.offsetTop + bookH / 2,
        bookW,
        bookH,
      };
      book?.layout({
        stageW,
        stageH,
        boxX: camera.offsetLeft + bookW / 2,
        boxY: camera.offsetTop + bookH / 2,
        bookW,
        // A bigger book is seen from further off, so it keeps the same depth (not a wider-angle lens).
        perspective: narrow ? PERSPECTIVE.narrow : PERSPECTIVE.wide * Math.max(1, bookW / PERSPECTIVE.wideBook),
      });
    };

    const scrolled = (m: Metrics, story: Timeline): number => {
      const span = Math.max(1, m.end - m.start);
      return clamp01((window.scrollY - m.start) / span) * story.beats;
    };

    /** Draws the story at `at`; true if the book wants drawing again anyway (its sparkles). */
    const render = (at: number, m: Metrics, now: number): boolean => {
      const x = valueAt(plan.book, at);

      // The camera: a slow dolly in as the keepsakes land, in on the cover as it changes, the
      // rest of the way as it turns round, back out as it closes for good; and a drift that
      // keeps the shot alive until there is a page to read.
      const move = valueAt(plan.gatherMove, at);
      const nearBy = valueAt(plan.camera, at);
      const pull = valueAt(plan.pullBack, at);
      const reading = valueAt(plan.reading, at);
      const living = 1 - reading;
      const zoom = valueAt(plan.zoom, at);
      const scale = (m.farScale + (1 - m.farScale) * nearBy) * zoom * (1 - PULL.scale * pull);
      const drift = (k: number, rate: number, phase: number): number => k * living * Math.sin(at * rate + phase);
      // Looking down into the gathered book, its cover rises well above its box: framed a little
      // lower then, until it stands up to change its cover.
      const lookingDown = move * (1 - valueAt(plan.upright, at)) * (1 - spinAt(plan, at));
      const down =
        m.farDown * (1 - nearBy) +
        m.toMiddle * nearBy * living -
        PULL.up * pull * m.stageH +
        GATHER_FRAME_DOWN * m.bookH * scale * lookingDown +
        drift(DRIFT.y, 1.3, 0.6);
      const across = drift(DRIFT.x, 0.9, 0);
      const lens = `translate3d(${across.toFixed(2)}px,${down.toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
      put(backLightRef.current, "transform", lens);
      put(frontLightRef.current, "transform", lens);

      // How it is held. Gathering, the camera orbits round it and cranes up to look down into
      // its pages; shut, it stands to face the camera, then turns once round its upright axis
      // (front, fore-edge, back, spine, front), opening as the spine comes round, and lies
      // back into its reading pose.
      const spin = spinAt(plan, at);
      const upright = valueAt(plan.upright, at);
      const orbitPitch = POSE.gather.from.pitch + (POSE.gather.to.pitch - POSE.gather.from.pitch) * move;
      const orbitYaw = POSE.gather.from.yaw + (POSE.gather.to.yaw - POSE.gather.from.yaw) * move;
      // Read, it tips toward the reader while its pages turn, and back as it closes.
      const leafing = valueAt(plan.pages, at);
      const readPitch = POSE.read.pitch + (POSE.pages.pitch - POSE.read.pitch) * leafing;
      const readYaw = POSE.read.yaw + (POSE.pages.yaw - POSE.read.yaw) * leafing;
      const lyingPitch = orbitPitch + (readPitch - orbitPitch) * spin;
      const lyingYaw = orbitYaw + (readYaw - orbitYaw) * spin;
      const turning = Math.sin(Math.PI * spin);
      const pitch = lyingPitch + (POSE.upright.pitch - lyingPitch) * upright + SPIN_CAMERA.rise * turning + drift(DRIFT.pitch, 1.1, 1.9);
      // Shut at the start, its cover is turned toward us; it turns away as the cover swings open.
      const firstShut = at < plan.gather[0] ? 1 - smooth(0, 0.75, x) : 0;
      const yaw =
        lyingYaw +
        (POSE.upright.yaw - lyingYaw) * upright -
        360 * spin +
        SPIN_CAMERA.round * turning +
        SHUT_TURN * firstShut +
        drift(DRIFT.yaw, 0.75, 0.3);
      const gatherRoll = POSE.gather.from.roll + (POSE.gather.to.roll - POSE.gather.from.roll) * move;
      const roll = gatherRoll * (1 - spin) * (1 - upright) + SPIN_CAMERA.roll * Math.sin(2 * Math.PI * spin);

      // The scrapbook behind it: in from the printed cover, drifting as the camera comes round
      // and the pages turn (the far layer less), gone as the stage lets go.
      const backdrop = valueAt(plan.backdrop, at);
      const decoShown = backdrop > 0.001;
      const revealAt = plan.reveal[1]?.[0] ?? 0;
      const since = clamp01((at - revealAt) / Math.max(0.001, plan.beats - revealAt));
      const leaves = clamp01((x - 1) / Math.max(1, count - 3));
      for (const [node, drift] of [
        [decoFarRef.current, BACKDROP_DRIFT.far],
        [decoNearRef.current, BACKDROP_DRIFT.near],
      ] as const) {
        // Never hidden outright, only all but transparent: so it is drawn ahead, while the book
        // opens, and costs nothing new on the frame it starts to show.
        put(node, "opacity", Math.max(0.001, backdrop).toFixed(3));
        if (!decoShown) continue;
        const dx = -drift.round * spin - drift.x * leaves;
        const dy = -drift.y * since;
        // Moved only, never scaled: a layer scaled frame by frame is drawn again each time.
        put(node, "transform", `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0)`);
      }

      // The light round the book.
      const glow = valueAt(plan.glow, at);
      const flare = valueAt(plan.flare, at);
      const lit = glow > 0.001 || flare > 0.001;
      put(haloRef.current, "opacity", Math.min(1, glow * 0.9 + flare * 0.6).toFixed(3));
      put(haloRef.current, "transform", `scale(${(0.8 + 0.22 * glow + 0.15 * flare).toFixed(4)})`);
      // The beams and the light on the pages pour out of the open book: none once its cover is
      // shut on them (they would lie over the cover), and standing shut, only its halo.
      const open = (1 - upright) * smooth(0.15, 0.8, Math.min(1, x));
      put(raysRef.current, "opacity", (glow * 0.85 * open).toFixed(3));
      put(raysRef.current, "transform", `scaleY(${(0.55 + 0.45 * glow).toFixed(4)})`);
      put(washRef.current, "opacity", (glow * 0.5 * open).toFixed(3));
      put(flareRef.current, "opacity", flare.toFixed(3));
      put(flareRef.current, "transform", `scale(${(0.5 + 0.7 * flare).toFixed(4)})`);
      for (const node of [haloRef.current, raysRef.current, washRef.current, flareRef.current]) {
        put(node, "visibility", lit ? "visible" : "hidden");
      }

      // The words.
      const heading = valueAt(plan.heading, at);
      put(headingRef.current, "opacity", heading.toFixed(3));
      put(headingRef.current, "transform", `translate3d(0,${(-(1 - heading) * 36).toFixed(2)}px,0)`);
      put(headingRef.current, "visibility", heading > 0.001 ? "visible" : "hidden");
      put(underRef.current, "opacity", reading.toFixed(3));
      put(underRef.current, "transform", `translate3d(0,${((1 - reading) * 14).toFixed(2)}px,0)`);
      noteRefs.current.forEach((node, s) => {
        const weight = clamp01(1 - Math.abs(x - s) * 2.4);
        put(node, "opacity", weight.toFixed(3));
        put(node, "transform", `translate3d(${((s - x) * 26).toFixed(2)}px,0,0)`);
      });
      // The empty page's button, while it is open.
      const yours = clamp01(1 - Math.abs(x - (count - 2)) * 2.4);
      put(ctaRef.current, "opacity", yours.toFixed(3));
      put(ctaRef.current, "visibility", yours > 0.05 ? "visible" : "hidden");
      put(smallPrintRef.current, "opacity", (1 - yours).toFixed(3));
      const rest = Math.round(x);
      if (rest !== restAt) {
        restAt = rest;
        dotRefs.current.forEach((node, s) => {
          if (!node) return;
          if (s === rest) node.setAttribute("data-on", "");
          else node.removeAttribute("data-on");
        });
      }

      // The keepsakes landing: where each is along its flight, and its ring of light.
      const span = plan.gather[1] - plan.gather[0];
      const flights: Flight[] = flyers.map((_, i) => {
        const start = windowOf(i, flyers.length);
        const t = flightAt(at, plan.gather, start, AIR);
        const landed = plan.gather[0] + span * (start + AIR);
        const since = at - landed;
        const ring = since < -0.1 ? 0 : since < 0 ? (since + 0.1) / 0.1 : Math.max(0, 1 - since / 0.22);
        return { t, e: flightEase(t), ring, grow: 0.35 + clamp01((since + 0.1) / 0.32) * 0.9 };
      });
      const more = book
        ? book.frame({ x, reveal: valueAt(plan.reveal, at), pitch, yaw, roll, lensX: across, lensY: down, lensScale: scale, glow, flights, time: now })
        : false;

      // Keepsakes passing close to the lens: across the frame on a shallow bow, big and soft.
      const layer = flyLayerRef.current;
      const flying = at < plan.gather[1] + 0.3;
      put(layer, "visibility", flying ? "visible" : "hidden");
      passing.forEach((flyer, i) => {
        const node = passRefs.current[i];
        if (!node) return;
        const t = flightAt(at, plan.gather, flyer.start, flyer.length);
        if (!flying || t <= 0 || t >= 1) {
          put(node, "visibility", "hidden");
          return;
        }
        const e = t * t * (3 - 2 * t);
        const px = (flyer.from[0] + (flyer.to[0] - flyer.from[0]) * e) * m.stageW;
        const py = (flyer.from[1] + (flyer.to[1] - flyer.from[1]) * e) * m.stageH - Math.sin(Math.PI * e) * flyer.lift * m.stageH;
        const fade = smooth(0, 0.12, t) * (1 - smooth(0.85, 1, t));
        const turn = flyer.spin[0] + (flyer.spin[1] - flyer.spin[0]) * e;
        put(node, "visibility", "visible");
        put(node, "opacity", (fade * 0.92).toFixed(3));
        put(
          node,
          "transform",
          `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translate(-50%,-50%) rotate(${turn.toFixed(2)}deg) scale(${flyer.size.toFixed(3)})`,
        );
      });
      return more;
    };

    const tick = (now: number): void => {
      frame = 0;
      const m = metrics.current;
      if (!m) return;
      const state = beat.current;
      state.target = scrolled(m, plan);
      if (state.shown < 0) {
        state.shown = state.target;
      } else {
        const dt = Math.min(64, Math.max(0, now - (last || now)));
        state.shown += (state.target - state.shown) * (1 - Math.exp(-dt / catchUp));
        if (Math.abs(state.target - state.shown) < 0.0008) state.shown = state.target;
      }
      last = now;
      alive = render(state.shown, m, now);
      if (onScreen && (state.shown !== state.target || alive)) frame = requestAnimationFrame(tick);
      else last = 0;
    };
    const kick = (): void => {
      if (onScreen && !frame) frame = requestAnimationFrame(tick);
    };

    measure();
    beat.current.shown = -1;
    // Where the page already is (a reload halfway down), without catching up to it.
    if (metrics.current) {
      const m = metrics.current;
      beat.current.shown = scrolled(m, plan);
      render(beat.current.shown, m, performance.now());
    }

    const visible = new IntersectionObserver(
      ([entry]) => {
        onScreen = Boolean(entry?.isIntersecting);
        if (onScreen) kick();
      },
      { rootMargin: "10% 0px" },
    );
    visible.observe(section);
    const approach = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true);
          approach.disconnect();
        }
      },
      { rootMargin: "150% 0px" },
    );
    approach.observe(section);

    const resized = new ResizeObserver(() => {
      measure();
      kick();
    });
    resized.observe(section);
    resized.observe(stage);
    const onScroll = (): void => kick();
    const onResize = (): void => {
      measure();
      kick();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      visible.disconnect();
      approach.disconnect();
      resized.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (frame) cancelAnimationFrame(frame);
    };
    // `near`: the passing keepsakes were just drawn; `book`: the 3D book is ready. Start again so they are put in place at once.
  }, [plan, narrow, flyers, passing, near, count, book]);

  /** The buttons: scroll to the rest on the spread before or after the one showing. */
  const go = (delta: 1 | -1): void => {
    const m = metrics.current;
    if (!m) return;
    const now = beat.current.target;
    const rests = plan.rests;
    let goal: number | undefined;
    if (delta > 0) goal = rests.slice(1).find((rest) => rest > now + 0.05);
    else goal = [...rests.slice(1)].reverse().find((rest) => rest < now - 0.05);
    if (goal === undefined) goal = delta > 0 ? plan.beats : 0;
    const top = m.start + (goal / plan.beats) * (m.end - m.start);
    window.scrollTo({ top: Math.round(top), behavior: "smooth" });
  };

  if (failed && fallback) return <>{fallback}</>;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="peek-heading"
      className={`${css.section} ${narrow ? css.single : ""}`}
      style={{ "--screens": screens.toFixed(3) } as CSSProperties}
    >
      <div ref={stageRef} className={css.stage}>
        <div ref={headingRef} className={`${css.heading} ${css.moving}`}>
          <p className="ott-eyebrow">Peek inside</p>
          <h2 id="peek-heading" className="mx-auto mt-2 max-w-2xl text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Flip through Biscuit&rsquo;s book
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-base leading-7 text-ink-soft sm:text-lg">
            Every book is laid out like a hand-made scrapbook: real pages, ready to print. Yours will be all about your pet.
          </p>
        </div>

        {/* Far behind the book, once it has its printed cover: the scrapbook round it. */}
        {near ? <Backdrop narrow={narrow} far={decoFarRef} near={decoNearRef} /> : null}

        {/* Behind the book: its halo. */}
        <div ref={backLightRef} aria-hidden className={`${css.lightLayer} ${css.moving}`}>
          <div ref={haloRef} className={`${css.halo} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
        </div>

        {/* The book, in 3D. */}
        <canvas key={narrow ? "narrow" : "wide"} ref={setCanvas} aria-hidden className={`${css.canvas} ${book ? css.canvasOn : ""}`} />

        {/* In front of it: the light pouring out of it. */}
        <div ref={frontLightRef} aria-hidden className={`${css.lightLayer} ${css.lightFront} ${css.moving}`}>
          <div ref={washRef} className={`${css.wash} ${css.fading}`} style={{ opacity: 0, visibility: "hidden" }} />
          <div ref={raysRef} className={`${css.rays} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
          <div ref={flareRef} className={`${css.flare} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
        </div>

        <div className={css.column}>
          {/* Where the book is at its closest: the box the camera moves from. */}
          <div
            ref={cameraRef}
            role="img"
            aria-label="Biscuit’s book, a rose cloth hardcover, opening and turning its pages as you scroll. Use the buttons under it to move between spreads."
            className={`${css.camera} ${narrow ? css.cameraNarrow : ""}`}
          />

          <div ref={underRef} className={`${css.under} ${css.moving}`} style={{ opacity: 0 }}>
            <div aria-hidden className={`${css.notes} ott-hand text-[1.3rem] leading-tight text-rose sm:text-[1.6rem]`}>
              {SPREAD_NOTES.map((note, s) => (
                <p
                  key={note}
                  ref={(node) => {
                    noteRefs.current[s] = node;
                  }}
                  className={`${css.note} ${css.moving}`}
                >
                  <Orn name="forget-me-not" className="size-5 shrink-0" />
                  {note}
                </p>
              ))}
            </div>
            <div className="mt-3 flex w-full max-w-xs items-center justify-between gap-3">
              <button type="button" onClick={() => go(-1)} aria-label="Previous spread" className="ott-btn-soft size-11 shrink-0 p-0">
                <ChevronLeft aria-hidden className="size-5" />
              </button>
              <span aria-hidden className="flex items-center gap-2">
                {SPREAD_NOTES.map((note, s) => (
                  <span
                    key={note}
                    ref={(node) => {
                      dotRefs.current[s] = node;
                    }}
                    className={css.dot}
                  />
                ))}
              </span>
              <button type="button" onClick={() => go(1)} aria-label="Next spread" className="ott-btn-soft size-11 shrink-0 p-0">
                <ChevronRight aria-hidden className="size-5" />
              </button>
            </div>
            {/* The empty page's button takes the small print's place while it is open, so neither takes room from the book. */}
            <div className="relative mt-3 flex w-full justify-center">
              <p ref={smallPrintRef} className="text-center text-xs leading-5 text-ink-faint">
                Sample pages from our Garden Party design, shown with stand-in photos.
              </p>
              {/* Centred by a box over the small print, not by moving the button (its own styles move it). */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <Link
                  ref={ctaRef}
                  href="/create"
                  className="ott-btn ott-btn-sm ott-cta pointer-events-auto whitespace-nowrap"
                  style={{ opacity: 0, visibility: "hidden" }}
                >
                  <PawPrint aria-hidden className="size-4 shrink-0 -rotate-12" />
                  Start their book
                </Link>
              </div>
            </div>
          </div>
        </div>

        {near ? (
          <div ref={flyLayerRef} aria-hidden className={css.fly} style={{ visibility: "hidden" }}>
            {passing.map((flyer, i) => (
              <span
                key={`pass-${i}`}
                ref={(node) => {
                  passRefs.current[i] = node;
                }}
                className={`${css.flyer} ${css.passing} ${css.moving}`}
                style={{ visibility: "hidden" }}
              >
                <FlyerLook look={flyer.look} />
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function FlyerLook({ look }: { look: Look }): ReactNode {
  switch (look.kind) {
    case "photo":
      return (
        <span className={`relative block ${css.print}`} style={{ "--w": `${PHOTO_W}px` } as CSSProperties}>
          <span aria-hidden className={`ott-tape ott-tape--${look.pattern} ${css.printTape}`} style={{ "--tape": look.tape } as CSSProperties} />
          <Image src={look.src} alt="" width={520} height={600} sizes="160px" draggable={false} />
        </span>
      );
    case "tape":
      return (
        <span className={css.tape}>
          <span className={`ott-tape ott-tape--${look.pattern}`} style={{ "--tape": look.color, position: "absolute" } as CSSProperties} />
        </span>
      );
    case "sticker":
      return <Orn name={look.orn} className={css.sticker} style={{ "--w": `${look.size}px` } as CSSProperties} />;
    case "tag":
      return (
        <span className={css.tag}>
          <span className={`ott-hand ${css.tagText}`}>{look.text}</span>
        </span>
      );
  }
}
