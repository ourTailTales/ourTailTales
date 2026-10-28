"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { BoardFinish, BookStage, CurlLeaf, PageBlock, SQUARE } from "@/components/book3d/Book3D";
import { useNarrowScreen } from "@/components/create/FlipBook";
import { curlStrips, TurnEngine, type SideParts } from "@/components/create/turnEngine";
import { Orn, type OrnName } from "@/components/landing/Orn";
import { isBoard, NOTES, PaperBack, PlainCover, Side, SideArt } from "@/components/landing/peekPages";
import css from "@/components/landing/scrollBook.module.css";
import {
  arc,
  BEAT_SCREENS,
  flightAt,
  LEAD_SCREENS,
  spinAt,
  timelineFor,
  valueAt,
  type Timeline,
} from "@/components/landing/scrollTimeline";
import type { Leaf, Spread } from "@/lib/book/spreads";
import { curlsOf, stageOf, viewAt, type View } from "@/lib/book/turn";

/**
 * Biscuit's book, told by the scroll: the landing page's "peek inside".
 *
 * The section is several screens tall and its stage stays pinned while it
 * scrolls past, the scroll playing the story (`scrollTimeline`) like a film
 * being scrubbed, both ways:
 *
 * 1. The book comes into view shut, a board of plain rose cloth, and its
 *    cover swings open in a burst of golden light.
 * 2. Photos, washi tape, stickers and a luggage tag fly in on arcs, each
 *    sinking into the pages in a ring of light, while the light and
 *    sparkles pour up out of it.
 * 3. It turns once round, clockwise, as the camera moves in, settling into
 *    the pose it is read in and opening on its first page.
 * 4. A page per stretch of scroll, each with its note in the margin. The
 *    last is the empty page waiting for their pet, with the button on it.
 * 5. The back cover closes, the camera eases back, and the page scrolls on.
 *
 * Open, it is never flat: like a book held in two hands, its halves are open
 * at 135 degrees, and it is turned so the pages face off to the left and
 * look up a little. Each half is one flat plane tilted up from the spine
 * (`HALF_TILT`); the two meet only along the spine, so they never cut through
 * each other, and a leaf in the air turns from one half's angle to the
 * other's (`sweep`), hinged just in front of them, as in `Book3D`.
 *
 * It is the same book as the reveal's (`Book3D`'s pieces, moved by
 * `TurnEngine`), put where the scroll says by `TurnEngine.scrub`. One frame
 * loop does it all, writing transforms and opacities straight onto the
 * elements: React draws again only when a leaf lifts or lands, as for a turn
 * by hand. The loop runs only while the section is on screen, and the
 * flying things and sparkles are not even drawn until it is close, so the
 * hero above loads as before.
 *
 * Anyone who asked for less motion never sees this: `BookPeek` shows them the
 * book still, turned by its buttons (`PeekBook`).
 */

/* ------------------------------------ the book ------------------------------------ */

const leaf = (key: string): Leaf => ({ key, kind: "blank", page: null });
const solo = (one: Leaf): Spread => ({ key: one.key, leaves: [one] });
const facing = (left: Leaf, right: Leaf): Spread => ({ key: `${left.key}|${right.key}`, leaves: [left, right] });

/**
 * The scroll book's spreads: a plain cloth cover (nothing on it), the title
 * spread the keepsakes fly into, the sample pages, the empty page waiting for
 * theirs, and the back. Two pages to a spread on every screen: held at an
 * angle, one page alone would not read as a book open in the air.
 */
const SPREADS: readonly Spread[] = [
  // Drawn as plain cloth (`PlainCover`).
  solo({ key: "cover", kind: "front", page: null }),
  facing(leaf("blank-inside-front"), leaf("peek-title")),
  facing(leaf("peek-opener"), leaf("peek-photos")),
  facing(leaf("peek-mornings"), leaf("peek-favorites")),
  facing(leaf("peek-yours"), leaf("blank-inside-back")),
  solo({ key: "back-cover", kind: "back", page: null }),
];

/** The note in the margin for each spread. */
const SPREAD_NOTES: readonly string[] = [
  "a cloth hardcover, made to keep",
  "their name on the very first page",
  NOTES["peek-opener"]!,
  NOTES["peek-mornings"]!,
  NOTES["peek-yours"]!,
  NOTES["back-cover"]!,
];

/** How far each half of the open book is tilted up from flat, in degrees: open at 180 - 2 * 22.5 = 135. */
const HALF_TILT = 22.5;
/** So a leaf turns from lying on one half to lying on the other. */
const SWEEP = 180 - 2 * HALF_TILT;
/**
 * How the book is held, in degrees: tipped well back (`pitch`, like a book
 * lying on a table seen from in front of it: the pages look up, the open
 * halves read as a V, and a board swinging open stands up above the book)
 * and turned (`yaw`, negative: the pages facing off to the left), as it
 * gathers and as it is read. Shut, it stands nearly upright (`upright`) to
 * turn once round its upright axis between the two.
 */
const POSE = {
  /** As the keepsakes fly in the camera moves: from low and to one side, round and up to look down into the pages. */
  gather: { from: { pitch: 15, yaw: -50, roll: -3 }, to: { pitch: 60, yaw: 35, roll: 2.5 } },
  read: { pitch: 34, yaw: -16 },
  /** Shut and standing, its cover square to the camera (the shut book lies on the right half, tilted `HALF_TILT`). */
  upright: { pitch: 6, yaw: 22.5 },
} as const;
/** As it turns round, the camera rises to look down on it a little and comes round with it (degrees, at the middle of the turn). */
const SPIN_CAMERA = { rise: 14, round: 16, roll: 2 } as const;
/** A camera that is alive but never shakes: a slow drift, scrubbed by the scroll (degrees, pixels), gone by the time a page is read. */
const DRIFT = { yaw: 2.2, pitch: 1.4, x: 10, y: 6 } as const;
/** How thick the shut book is, as a share of a page's width. */
const THICKNESS = 0.085;
/** A swinging board's own thickness, in pixels: less than twice the gap between a leaf and the half it lies on. */
const BOARD_RIM_PX = 3;
/** The wave of light across the cover as it becomes the printed one: its width, as a share of the cover. */
const REVEAL_BAND = 0.42;


/* ------------------------------- the flying things ------------------------------- */

type Look =
  | { kind: "photo"; src: string; tape: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "tape"; color: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "sticker"; orn: OrnName; size: number }
  | { kind: "tag"; text: string };

type Flyer = {
  look: Look;
  /** Where it comes from: off the stage, as a share of its width and height from the middle. */
  from: readonly [number, number];
  /** Where it lands: on the open book, as a share of the book's width and height from its middle. */
  to: readonly [number, number];
  /** How high its arc rises above the straight line, as a share of the stage's height. */
  lift: number;
  /** Its turn as it leaves and as it lands, in degrees, and how far it tumbles over in between. */
  spin: readonly [number, number];
  tumble: number;
  /** Whether a phone gets it too (it gets fewer). */
  phone: boolean;
};

const PHOTO_W = 150;

/** In the order they fly. */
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
 * out of focus, crossing the frame, for depth as the camera moves.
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

/** When each flies, as shares of the gather: its start, staggered, and how long it is in the air. */
const AIR = 0.38;
function windowOf(i: number, total: number): number {
  return total > 1 ? 0.01 + (i / (total - 1)) * (1 - AIR - 0.02) : 0;
}

/* --------------------------------- the sparkles --------------------------------- */

/** A stable scatter, the same on the server and in the browser. */
function scatter(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const SPARK_COLORS = ["#ffd56b", "#fff3c4", "#f6b94a", "#ffffff", "#ffe08a"] as const;

function sparksFor(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const r = (k: number) => scatter(i * 7 + k);
    return {
      i,
      style: {
        "--x": `${(50 + (r(1) - 0.5) * 84).toFixed(1)}%`,
        "--y": `${(46 + (r(2) - 0.4) * 40).toFixed(1)}%`,
        "--s": `${Math.round(7 + r(3) * 13)}px`,
        "--dx": `${Math.round((r(4) - 0.5) * 90)}px`,
        "--rise": `${Math.round(-90 - r(5) * 170)}px`,
        "--dur": `${(2.2 + r(6) * 2.2).toFixed(2)}s`,
        "--delay": `${(-r(7) * 4).toFixed(2)}s`,
        "--c": SPARK_COLORS[i % SPARK_COLORS.length],
      } as CSSProperties,
    };
  });
}

const SPARKS_WIDE = sparksFor(26);
const SPARKS_NARROW = sparksFor(12);

/* ----------------------------------- the stage ----------------------------------- */

/**
 * The camera far off, as the book gathers: at most this small a share of the
 * book at its closest, and smaller still if that is what it takes to sit in
 * the room left under the heading (measured, so no screen has them overlap).
 */
const FAR_SCALE = { wide: 0.56, narrow: 0.8, least: 0.36 } as const;
/** How much smaller, and how far up, the book eases as it closes for good. */
const PULL = { scale: 0.34, up: 0.03 } as const;
/** How quickly the shown story catches up with the scroll: a time constant, in ms. Touch scrolling is smooth already. */
const CATCH_UP_MS = { fine: 120, touch: 60 } as const;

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
  /** The book's middle, from the stage's middle, at its closest. */
  bookX: number;
  bookY: number;
  bookW: number;
  bookH: number;
  /** The camera far off: the book's scale, and how far down it is moved (px) to sit under the heading. */
  farScale: number;
  farDown: number;
  /** How far below the book's place the middle of the stage is (px): where it sits close up while the words under it are away. */
  toMiddle: number;
};

export function ScrollBook() {
  const narrow = useNarrowScreen();
  // Always two pages to a spread (see `SPREADS`).
  const single = false;
  const spreads = SPREADS;
  const count = spreads.length;
  const plan = useMemo(() => timelineFor(count, narrow), [count, narrow]);
  const flyers = useMemo(() => FLYERS.filter((flyer) => !narrow || flyer.phone), [narrow]);
  const passing = useMemo(() => PASSING.filter((flyer) => !narrow || flyer.phone), [narrow]);
  const sparks = narrow ? SPARKS_NARROW : SPARKS_WIDE;
  const screens = plan.beats * (narrow ? BEAT_SCREENS.narrow : BEAT_SCREENS.wide) - LEAD_SCREENS + 1;

  /* The book, as `PeekBook` draws it, but moved only by the scroll. */
  const [engine] = useState(() => new TurnEngine(0, count, false));
  const [view, setView] = useState<View>(() => viewAt(0, count));
  const ahead = useDeferredValue(view);
  const placed = useMemo(() => {
    const needed = stageOf(spreads, view, single, false);
    const drawn = new Set(needed.map((entry) => entry.leaf.key));
    const ready = stageOf(spreads, ahead, single, true)
      .filter((entry) => !drawn.has(entry.leaf.key))
      .map((entry) => ({ ...entry, role: "hidden" as const }));
    return [...ready, ...needed];
  }, [spreads, view, ahead, single]);
  const curls = useMemo(() => curlsOf(spreads, view, ahead, single), [spreads, view, ahead, single]);
  const widths = curlStrips(single);

  const bookRef = useRef<HTMLElement | null>(null);
  const attachBook = useCallback(
    (node: HTMLElement | null) => {
      bookRef.current = node;
      engine.attach("book", node);
    },
    [engine],
  );
  const attachGround = useCallback((node: HTMLElement | null) => engine.attach("ground", node), [engine]);
  const attachEdgeLeft = useCallback((node: HTMLElement | null) => engine.attach("edgeLeft", node), [engine]);
  const attachEdgeRight = useCallback(
    (node: HTMLElement | null) => {
      edgeRightRef.current = node;
      engine.attach("edgeRight", node);
    },
    [engine],
  );
  const register = useCallback(
    (key: string, part: keyof SideParts, node: HTMLElement | null) => engine.register(key, part, node),
    [engine],
  );

  useLayoutEffect(() => {
    engine.configure({
      spreads,
      single,
      motion: true,
      invite: false,
      closed: false,
      // Held and posed by this book (`POSE`), not tilted by the engine.
      restTilt: 0,
      shutTilt: false,
      sweep: SWEEP,
      onTurn: () => {},
      onOpen: () => {},
      onView: setView,
      onSparkle: () => {},
      onInvite: () => {},
    });
  }, [engine, spreads, single]);

  useLayoutEffect(() => {
    engine.reset(0);
  }, [engine, spreads]);
  useLayoutEffect(() => {
    engine.drawn(view, placed);
  }, [engine, view, placed]);
  useEffect(() => () => engine.dispose(), [engine]);

  /* Everything the loop writes to. */
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const poseRef = useRef<HTMLDivElement>(null);
  const solidRef = useRef<HTMLDivElement>(null);
  const solidFrontRef = useRef<HTMLDivElement>(null);
  const solidBodyRefs = useRef<(HTMLElement | null)[]>([]);
  const revealClipRef = useRef<HTMLDivElement>(null);
  const revealInnerRef = useRef<HTMLDivElement>(null);
  const revealBandRef = useRef<HTMLDivElement>(null);
  const edgeRightRef = useRef<HTMLElement | null>(null);
  /** Whether the cover has become the printed one: what the open book's front board shows. */
  const [printed, setPrinted] = useState(false);
  const printedRef = useRef(false);
  const shadeLeftRef = useRef<HTMLDivElement>(null);
  const shadeRightRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const raysRef = useRef<HTMLDivElement>(null);
  const washRef = useRef<HTMLDivElement>(null);
  const flareRef = useRef<HTMLDivElement>(null);
  const sparksRef = useRef<HTMLDivElement>(null);
  const underRef = useRef<HTMLDivElement>(null);
  const noteRefs = useRef<(HTMLElement | null)[]>([]);
  const dotRefs = useRef<(HTMLElement | null)[]>([]);
  const flyRefs = useRef<(HTMLElement | null)[]>([]);
  const trailRefs = useRef<(HTMLElement | null)[]>([]);
  const flashRefs = useRef<(HTMLElement | null)[]>([]);
  const passRefs = useRef<(HTMLElement | null)[]>([]);
  const flyLayerRef = useRef<HTMLDivElement>(null);
  const metrics = useRef<Metrics | null>(null);
  /** The beat the scroll is at, and the beat shown (catching up with it). */
  const beat = useRef({ target: 0, shown: -1 });

  /** Close enough to start drawing the flying things and sparkles. */
  const [near, setNear] = useState(false);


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
      // The shut book's thickness, and the middle of it, which is what it turns round: it lies
      // on the right half (slid to the middle of the stage), tilted up `HALF_TILT` from the spine.
      const page = bookW / 2;
      const thick = THICKNESS * page;
      solidRef.current?.style.setProperty("--t", `${thick.toFixed(2)}px`);
      const tilt = (HALF_TILT * Math.PI) / 180;
      const along = (page * (1 + SQUARE)) / 2;
      const middleX = bookW / 4 + along * Math.cos(tilt) + (thick / 2) * Math.sin(tilt);
      const middleZ = along * Math.sin(tilt) - (thick / 2) * Math.cos(tilt);
      if (poseRef.current) poseRef.current.style.transformOrigin = `${middleX.toFixed(1)}px 50% ${middleZ.toFixed(1)}px`;
      metrics.current = {
        toMiddle: stageH / 2 - (camera.offsetTop + bookH / 2),
        farScale,
        farDown,
        start: top - LEAD_SCREENS * stageH,
        end: top + section.offsetHeight - stageH,
        stageW,
        stageH,
        bookX: camera.offsetLeft + bookW / 2 - stageW / 2,
        bookY: camera.offsetTop + bookH / 2 - stageH / 2,
        bookW,
        bookH,
      };
    };

    const scrolled = (m: Metrics, story: Timeline): number => {
      const span = Math.max(1, m.end - m.start);
      return clamp01((window.scrollY - m.start) / span) * story.beats;
    };

    const render = (at: number, m: Metrics): void => {
      // The book: shut, it is the solid (`ClosedBook`); open, the engine's.
      const x = valueAt(plan.book, at);
      engine.scrub(x);
      // As the front board lifts the engine's book takes over, but the solid's spine, back and
      // edges stay (its own front board goes), so the book keeps its real thickness as it opens,
      // fading as the open book's drawn thickness takes over.
      const shut = x <= 0;
      put(solidRef.current, "visibility", x < 1 ? "visible" : "hidden");
      put(bookRef.current, "visibility", shut ? "hidden" : "visible");
      put(solidFrontRef.current, "visibility", shut ? "visible" : "hidden");
      const body = (1 - smooth(0.45, 0.95, x)).toFixed(3);
      for (const face of solidBodyRefs.current) put(face, "opacity", body);
      put(edgeRightRef.current, "visibility", x > 0 && x < 0.5 ? "hidden" : "visible");

      // The cover becoming the printed one: a wave of light sweeping across it.
      const reveal = valueAt(plan.reveal, at);
      put(revealClipRef.current, "transform", `translate3d(${((reveal - 1) * 100).toFixed(2)}%,0,0)`);
      put(revealInnerRef.current, "transform", `translate3d(${((1 - reveal) * 100).toFixed(2)}%,0,0)`);
      put(revealBandRef.current, "transform", `translate3d(${(reveal * (100 / REVEAL_BAND) - 50).toFixed(2)}%,0,0) skewX(-14deg)`);
      put(revealBandRef.current, "opacity", Math.sin(Math.PI * reveal).toFixed(3));
      const isPrinted = reveal >= 0.5;
      if (isPrinted !== printedRef.current) {
        printedRef.current = isPrinted;
        setPrinted(isPrinted);
      }
      // Each half's shading only where something lies on it: not on the left until the front
      // board lands there, not on the right once the back board has lifted off it.
      const leftLies = x < 1 ? smooth(0.94, 1, x) : 1;
      const rightLies = x <= count - 2 ? 1 : 1 - smooth(count - 2, count - 1.94, x);
      put(shadeLeftRef.current, "opacity", leftLies.toFixed(3));
      put(shadeRightRef.current, "opacity", rightLies.toFixed(3));

      // The camera: a slow dolly in as the keepsakes land, in on the cover as it changes, the
      // rest of the way as it turns round, back out as it closes for good; and a drift that
      // keeps the shot alive until there is a page to read.
      const move = valueAt(plan.gatherMove, at);
      const near = valueAt(plan.camera, at);
      const pull = valueAt(plan.pullBack, at);
      const reading = valueAt(plan.reading, at);
      const alive = 1 - reading;
      const zoom = valueAt(plan.zoom, at);
      const scale = (m.farScale + (1 - m.farScale) * near) * zoom * (1 - PULL.scale * pull);
      const drift = (k: number, rate: number, phase: number): number => k * alive * Math.sin(at * rate + phase);
      // Close up with nothing under it yet (no note, no buttons), the book sits in the middle of the stage.
      const down = m.farDown * (1 - near) + m.toMiddle * near * alive - PULL.up * pull * m.stageH + drift(DRIFT.y, 1.3, 0.6);
      put(
        camera,
        "transform",
        `translate3d(${drift(DRIFT.x, 0.9, 0).toFixed(2)}px,${down.toFixed(2)}px,0) scale(${scale.toFixed(4)})`,
      );

      // How it is held. Gathering, the camera orbits round it and cranes up to look down into
      // its pages; shut, it stands to face the camera, then turns once round its upright axis
      // (front, fore-edge, back, spine, front), slowly at first, opening as the spine comes
      // round, and lies back into its reading pose.
      const spin = spinAt(plan, at);
      const upright = valueAt(plan.upright, at);
      const orbitPitch = POSE.gather.from.pitch + (POSE.gather.to.pitch - POSE.gather.from.pitch) * move;
      const orbitYaw = POSE.gather.from.yaw + (POSE.gather.to.yaw - POSE.gather.from.yaw) * move;
      const lyingPitch = orbitPitch + (POSE.read.pitch - orbitPitch) * spin;
      const lyingYaw = orbitYaw + (POSE.read.yaw - orbitYaw) * spin;
      // Turning round, the camera rises and comes round with it, and leans a touch.
      const turning = Math.sin(Math.PI * spin);
      const pitch =
        lyingPitch + (POSE.upright.pitch - lyingPitch) * upright + SPIN_CAMERA.rise * turning + drift(DRIFT.pitch, 1.1, 1.9);
      const yaw =
        lyingYaw + (POSE.upright.yaw - lyingYaw) * upright - 360 * spin + SPIN_CAMERA.round * turning + drift(DRIFT.yaw, 0.75, 0.3);
      const gatherRoll = POSE.gather.from.roll + (POSE.gather.to.roll - POSE.gather.from.roll) * move;
      const roll = gatherRoll * (1 - spin) * (1 - upright) + SPIN_CAMERA.roll * Math.sin(2 * Math.PI * spin);
      put(
        poseRef.current,
        "transform",
        `rotateZ(${roll.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`,
      );

      // The light.
      const glow = valueAt(plan.glow, at);
      const flare = valueAt(plan.flare, at);
      const lit = glow > 0.001 || flare > 0.001;
      put(haloRef.current, "opacity", (Math.min(1, glow * 0.9 + flare * 0.6)).toFixed(3));
      put(haloRef.current, "transform", `scale(${(0.8 + 0.22 * glow + 0.15 * flare).toFixed(4)})`);
      // The beams and the light on the pages are the open book's; standing shut, only its halo.
      const open = 1 - valueAt(plan.upright, at);
      put(raysRef.current, "opacity", (glow * 0.85 * open).toFixed(3));
      put(raysRef.current, "transform", `scaleY(${(0.55 + 0.45 * glow).toFixed(4)})`);
      put(washRef.current, "opacity", (glow * 0.75 * open).toFixed(3));
      put(flareRef.current, "opacity", flare.toFixed(3));
      put(flareRef.current, "transform", `scale(${(0.5 + 0.7 * flare).toFixed(4)})`);
      for (const node of [haloRef.current, raysRef.current, washRef.current, flareRef.current]) {
        put(node, "visibility", lit ? "visible" : "hidden");
      }
      const sparksNode = sparksRef.current;
      if (sparksNode) {
        put(sparksNode, "opacity", glow.toFixed(3));
        put(sparksNode, "visibility", glow > 0.01 ? "visible" : "hidden");
        const on = glow > 0.01;
        if (on !== sparksNode.hasAttribute("data-on")) sparksNode.toggleAttribute("data-on", on);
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
      const rest = Math.round(x);
      if (rest !== restAt) {
        restAt = rest;
        dotRefs.current.forEach((node, s) => {
          if (!node) return;
          if (s === rest) node.setAttribute("data-on", "");
          else node.removeAttribute("data-on");
        });
      }

      // The flying things.
      const layer = flyLayerRef.current;
      const flying = at < plan.gather[1] + 0.3;
      put(layer, "visibility", flying ? "visible" : "hidden");
      if (!flying) {
        // Each piece says `visible` for itself, which a hidden layer does not override: hide them all.
        for (const list of [flyRefs.current, trailRefs.current, flashRefs.current, passRefs.current]) {
          for (const node of list) put(node, "visibility", "hidden");
        }
        return;
      }
      const total = flyers.length;
      const span = plan.gather[1] - plan.gather[0];
      flyers.forEach((flyer, i) => {
        const node = flyRefs.current[i];
        const trail = trailRefs.current[i];
        const flash = flashRefs.current[i];
        if (!node) return;
        const start = windowOf(i, total);
        const t = flightAt(at, plan.gather, start, AIR);
        const ax = flyer.from[0] * m.stageW;
        const ay = flyer.from[1] * m.stageH;
        // The pages are turned away a little (`POSE`), so they land a little in from the edges.
        const bx = m.bookX + flyer.to[0] * 0.82 * m.bookW * scale;
        const by = m.bookY + down + flyer.to[1] * 0.7 * m.bookH * scale;
        // The arc's control point: above the middle of the way, so it rises and drops in.
        const cx = (ax + bx) / 2 + (bx - ax) * 0.1;
        const cy = Math.min(ay, by) - flyer.lift * m.stageH;

        // Its ring of light, just as it lands and a little after.
        const landed = plan.gather[0] + span * (start + AIR);
        const since = at - landed;
        const ring = since < -0.1 ? 0 : since < 0 ? (since + 0.1) / 0.1 : Math.max(0, 1 - since / 0.22);
        if (flash) {
          put(flash, "opacity", (ring * 0.95).toFixed(3));
          put(flash, "visibility", ring > 0.001 ? "visible" : "hidden");
          if (ring > 0.001) {
            const grow = 0.35 + clamp01((since + 0.1) / 0.32) * 0.9;
            put(flash, "transform", `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0) scale(${grow.toFixed(3)})`);
          }
        }

        if (t <= 0 || t >= 1) {
          put(node, "visibility", "hidden");
          put(trail, "visibility", "hidden");
          return;
        }
        const e = flightEase(t);
        const px = arc(ax, cx, bx, e);
        const py = arc(ay, cy, by, e);
        // How fast it is going, for its tail: the way it went over the last little stretch.
        const back = flightEase(Math.max(0, t - 0.03));
        const vx = px - arc(ax, cx, bx, back);
        const vy = py - arc(ay, cy, by, back);
        const speed = Math.hypot(vx, vy);
        const sink = smooth(0.62, 1, t);
        const size = (1 + 0.1 * Math.sin(Math.PI * t)) * (1 - sink * (1 - scale * 0.55));
        const fade = clamp01(t / 0.08) * (1 - smooth(0.8, 0.995, t));
        const turn = flyer.spin[0] + (flyer.spin[1] - flyer.spin[0]) * e;
        const tumble = flyer.tumble * (1 - e) * (1 - e);
        put(node, "visibility", "visible");
        put(node, "opacity", fade.toFixed(3));
        put(
          node,
          "transform",
          `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translate(-50%,-50%) perspective(700px) rotateX(${(tumble * 0.4).toFixed(2)}deg) rotateY(${tumble.toFixed(2)}deg) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(4)})`,
        );
        if (trail) {
          const stretch = clamp01(speed / (m.stageW * 0.03));
          const shown = stretch * fade * (1 - sink);
          put(trail, "visibility", shown > 0.01 ? "visible" : "hidden");
          put(trail, "opacity", (shown * 0.9).toFixed(3));
          if (shown > 0.01) {
            const angle = (Math.atan2(vy, vx) * 180) / Math.PI;
            put(
              trail,
              "transform",
              `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translateX(-100%) rotate(${angle.toFixed(2)}deg) scaleX(${(0.3 + stretch * 0.9).toFixed(3)})`,
            );
          }
        }
      });

      // Keepsakes passing close to the lens: across the frame on a shallow bow, big and soft.
      passing.forEach((flyer, i) => {
        const node = passRefs.current[i];
        if (!node) return;
        const t = flightAt(at, plan.gather, flyer.start, flyer.length);
        if (t <= 0 || t >= 1) {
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
      render(state.shown, m);
      if (state.shown !== state.target) frame = requestAnimationFrame(tick);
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
      render(beat.current.shown, m);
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
      { rootMargin: "120% 0px" },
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
    // `near`: the flying things and sparkles were just drawn; start again so they are put in place at once.
  }, [engine, plan, narrow, flyers, passing, near, count]);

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

        <div className={css.column}>
          <div ref={cameraRef} className={`${css.camera} ${narrow ? css.cameraNarrow : ""} ${css.moving}`}>
            <div ref={haloRef} aria-hidden className={`${css.halo} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
            <div
              role="group"
              aria-roledescription="book"
              aria-label="Biscuit’s book. Scroll to turn its pages, or use the buttons under it."
              className="absolute inset-0 select-none"
            >
              <PlainCover.Provider value={!printed}>
              <BookStage
                motion
                single={false}
                perspective={narrow ? "820px" : "1500px"}
                className="h-full w-full"
                attachGround={attachGround}
              >
                <div ref={poseRef} className={`absolute inset-0 [transform-style:preserve-3d] ${css.posed}`}>
                  <div ref={attachBook} className="absolute inset-0 [transform-style:preserve-3d]">
                    {/* Each half one flat plane, tilted up from the spine; the two meet only along it. */}
                    <div className={`${css.half} ${css.halfLeft}`} style={{ transform: `rotateY(${HALF_TILT}deg)` }}>
                      <div className={css.halfInner}>
                      <PageBlock side="left" single={single} attach={attachEdgeLeft} />
                      {placed
                        .filter((entry) => entry.half === "left")
                        .map((entry) => (
                          <Side key={entry.leaf.key} placed={entry} still={view.kind === "idle"} register={register} single={single} />
                        ))}
                      {/* Facing away from the light: in a little shadow, deepest in the gutter. */}
                      <div ref={shadeLeftRef} aria-hidden className={css.shadeLeftHalf} style={{ opacity: 0 }} />
                      </div>
                    </div>
                    <div className={`${css.half} ${css.halfRight}`} style={{ transform: `rotateY(${-HALF_TILT}deg)` }}>
                      <div className={css.halfInner}>
                      <PageBlock side="right" single={single} attach={attachEdgeRight} />
                      {placed
                        .filter((entry) => entry.half !== "left")
                        .map((entry) => (
                          <Side key={entry.leaf.key} placed={entry} still={view.kind === "idle"} register={register} single={single} />
                        ))}
                      {/* Facing the light, but still falling into the gutter. */}
                      <div ref={shadeRightRef} aria-hidden className={css.shadeRightHalf} />
                      </div>
                    </div>
                    {/* The leaf in the air, hinged in the right half's tilt and turning to the left's. */}
                    <div className={css.leaves} style={{ transform: `rotateY(${-HALF_TILT}deg)` }}>
                      {curls.map((curl) => (
                        <CurlLeaf
                          key={`curl-${curl.a}`}
                          a={curl.a}
                          widths={widths}
                          single={single}
                          shown={curl.shown}
                          board={isBoard(curl.front) ? "front" : isBoard(curl.back) ? "back" : null}
                          front={curl.front ? <SideArt leafKey={curl.front.key} single={single} /> : null}
                          back={curl.back ? <SideArt leafKey={curl.back.key} single={single} /> : <PaperBack />}
                          register={engine.registerCurl}
                          rim={BOARD_RIM_PX}
                        />
                      ))}
                    </div>
                  </div>
                  <ClosedBook
                    root={solidRef}
                    front={solidFrontRef}
                    body={solidBodyRefs}
                    revealClip={revealClipRef}
                    revealInner={revealInnerRef}
                    revealBand={revealBandRef}
                  />
                </div>
              </BookStage>
              </PlainCover.Provider>
            </div>
            <div ref={washRef} aria-hidden className={`${css.wash} ${css.fading}`} style={{ opacity: 0, visibility: "hidden" }} />
            <div ref={raysRef} aria-hidden className={`${css.rays} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
            {near ? (
              <div ref={sparksRef} aria-hidden className={`${css.sparks} ${css.fading}`} style={{ opacity: 0, visibility: "hidden" }}>
                {sparks.map((spark) => (
                  <span key={spark.i} className={css.spark} style={spark.style}>
                    <svg viewBox="0 0 24 24">
                      <path fill="currentColor" d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" />
                    </svg>
                  </span>
                ))}
              </div>
            ) : null}
            <div ref={flareRef} aria-hidden className={`${css.flare} ${css.moving}`} style={{ opacity: 0, visibility: "hidden" }} />
          </div>

          <div ref={underRef} className={`${css.under} ${css.moving}`} style={{ opacity: 0 }}>
            <div aria-hidden className={`${css.notes} ott-hand text-[1.3rem] leading-tight text-rose sm:text-[1.6rem]`}>
              {SPREAD_NOTES.map((note, s) => (
                <p
                  key={spreads[s]!.key}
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
                {spreads.map((spread, s) => (
                  <span
                    key={spread.key}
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
            <p className="mt-3 text-center text-xs leading-5 text-ink-faint">
              Sample pages from our Garden Party design, shown with stand-in photos.
            </p>
          </div>
        </div>

        {near ? (
          <div ref={flyLayerRef} aria-hidden className={css.fly} style={{ visibility: "hidden" }}>
            {flyers.map((flyer, i) => (
              <FlyerParts
                key={i}
                flyer={flyer}
                trail={(node) => {
                  trailRefs.current[i] = node;
                }}
                body={(node) => {
                  flyRefs.current[i] = node;
                }}
                flash={(node) => {
                  flashRefs.current[i] = node;
                }}
              />
            ))}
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

/** One flying thing: its tail, itself, and the ring of light it lands in. */
function FlyerParts({
  flyer,
  trail,
  body,
  flash,
}: {
  flyer: Flyer;
  trail: (node: HTMLElement | null) => void;
  body: (node: HTMLElement | null) => void;
  flash: (node: HTMLElement | null) => void;
}) {
  return (
    <>
      <span ref={flash} className={`${css.flash} ${css.moving}`} style={{ visibility: "hidden" }} />
      <span ref={trail} className={`${css.trail} ${css.moving}`} style={{ visibility: "hidden" }} />
      <span ref={body} className={`${css.flyer} ${css.moving}`} style={{ visibility: "hidden" }}>
        <FlyerLook look={flyer.look} />
      </span>
    </>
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

/**
 * The book shut, as a solid: the front board, the back board, the spine and
 * the three edges of the page block, each its own face at the surface of the
 * box, meeting the others only at their edges and hidden from behind. It
 * lies where the engine's shut book lies (on the right half, slid to the
 * middle, tilted up from the spine) and is shown instead of it whenever the
 * book is shut, so it can turn round and show every side. Its thickness is
 * `--t`, set when the stage is measured.
 */
function ClosedBook({
  root,
  front,
  body,
  revealClip,
  revealInner,
  revealBand,
}: {
  root: React.Ref<HTMLDivElement>;
  front: React.Ref<HTMLDivElement>;
  body: React.RefObject<(HTMLElement | null)[]>;
  revealClip: React.Ref<HTMLDivElement>;
  revealInner: React.Ref<HTMLDivElement>;
  revealBand: React.Ref<HTMLDivElement>;
}) {
  const keep = (i: number) => (node: HTMLElement | null) => {
    body.current[i] = node;
  };
  return (
    <div ref={root} aria-hidden className={css.solid} style={{ visibility: "hidden" }}>
      <div className={css.solidFrame} style={{ transform: `rotateY(${-HALF_TILT}deg)` }}>
        <div ref={front} className={`${css.solidFace} ${css.solidFront}`}>
          {/* Plain cloth, and over it the printed cover, uncovered by a wave of light. */}
          <PlainCover.Provider value>
            <SideArt leafKey="cover" single={false} />
          </PlainCover.Provider>
          <div ref={revealClip} className={css.revealClip} style={{ transform: "translate3d(-100%,0,0)" }}>
            <div ref={revealInner} className={css.revealInner} style={{ transform: "translate3d(100%,0,0)" }}>
              <PlainCover.Provider value={false}>
                <SideArt leafKey="cover" single={false} />
              </PlainCover.Provider>
            </div>
          </div>
          <div ref={revealBand} className={css.revealBand} style={{ opacity: 0 }} />
          <BoardFinish spine="left" />
        </div>
        <div ref={keep(0)} className={`${css.solidFace} ${css.solidBack}`}>
          <SideArt leafKey="back-cover" single={false} />
          <BoardFinish spine="left" />
        </div>
        <div ref={keep(1)} className={`${css.solidFace} ${css.solidSpine}`} />
        <div ref={keep(2)} className={`${css.solidFace} ${css.solidFore}`} />
        <div ref={keep(3)} className={`${css.solidFace} ${css.solidTop}`} />
        <div ref={keep(4)} className={`${css.solidFace} ${css.solidBottom}`} />
      </div>
    </div>
  );
}

