import type { Leaf, Spread } from "@/lib/book/spreads";

/**
 * The arithmetic of turning a page in the revealed book (`FlipBook`).
 *
 * Where the book is open is one number, `x`, counted in spreads: 3 is lying
 * open at the fourth spread, 3.4 is the leaf between the fourth and fifth
 * spreads part-way over. Every way of turning moves that number: a tap or a
 * button sets where it should end up and it is eased there one leaf at a
 * time, a drag sets it straight from the finger, and letting go eases it on
 * or back. Nothing here touches the page; it is all plain numbers, so the
 * rules (when a drag completes, how a burst of taps catches up) are tested
 * without a browser.
 */

/** Where a page sits on the open book: either half of a spread, or the whole width on a phone. */
export type Half = "left" | "right" | "full";

/**
 * What a side is doing right now.
 *
 * - `static`: lying open, readable, with its pencil.
 * - `front`: the face of the leaf in the air, turning over at the spine.
 * - `back`: the other face of that same leaf.
 * - `under`: the page the leaf is uncovering, or landing on.
 * - `hidden`: drawn but not shown, so it is ready the moment it is turned to.
 */
export type Role = "static" | "front" | "back" | "under" | "hidden";

export type Placed = { leaf: Leaf; half: Half; role: Role };

/** The two sides of an opening, as they lie: a board on its own has an empty side. */
export type Slots = { left: Leaf | null; right: Leaf | null };

/** What is drawn: the book lying open at a spread, or the leaf after spread `a` part-way over. */
export type View = { kind: "idle"; s: number } | { kind: "turn"; a: number };

/** A bound book's opening: the front board lies on the right, the back board on the left. */
export function slotsOf(spread: Spread | undefined, single: boolean): Slots {
  if (!spread) return { left: null, right: null };
  const [first, second] = spread.leaves;
  if (single) return { left: null, right: first ?? null };
  if (second) return { left: first ?? null, right: second };
  if (first?.kind === "back") return { left: first, right: null };
  return { left: null, right: first ?? null };
}

/**
 * How far the book slides sideways, as a share of its width, so that a
 * closed board sits in the middle rather than on one half of an open book.
 */
export function centerShift(spread: Spread | undefined, single: boolean): number {
  if (single) return 0;
  const { left, right } = slotsOf(spread, single);
  if (!left && right) return -0.25;
  if (left && !right) return 0.25;
  return 0;
}

const EPSILON = 1e-4;

/** Which view a position is: lying open, or a leaf in the air. */
export function viewAt(x: number, count: number): View {
  const clamped = Math.min(Math.max(x, 0), Math.max(count - 1, 0));
  const nearest = Math.round(clamped);
  if (Math.abs(clamped - nearest) < EPSILON) return { kind: "idle", s: nearest };
  return { kind: "turn", a: Math.floor(clamped) };
}

/** A view's identity, to tell whether what is drawn has to change. */
export function viewKey(view: View): string {
  return view.kind === "idle" ? `i${view.s}` : `t${view.a}`;
}

/**
 * Every side to draw for a view, and what it is doing.
 *
 * A leaf in the air between spreads `a` and `a + 1` is the right-hand side
 * of `a` on its front and the left-hand side of `a + 1` on its back; under
 * it lie the left of `a` (which it lands on) and the right of `a + 1` (which
 * it uncovers). On a phone the leaf is the single page `a`, and under it the
 * next. Turning back is the same leaf going the other way.
 *
 * With `preload`, the spreads either side are drawn too, hidden, so a turn
 * finds its pages and photographs ready: either side of the open spread, or
 * either side of the two a leaf is between (so the next leaf of a run of
 * taps is ready before this one lands). Nothing further away is drawn.
 */
export function stageOf(spreads: readonly Spread[], view: View, single: boolean, preload: boolean): Placed[] {
  const placed: Placed[] = [];
  const put = (leaf: Leaf | null, half: Half, role: Role): void => {
    if (leaf) placed.push({ leaf, half, role });
  };
  const halves = (spread: Spread | undefined, role: Role): void => {
    const { left, right } = slotsOf(spread, single);
    put(left, "left", role);
    put(right, single ? "full" : "right", role);
  };

  if (view.kind === "idle") {
    halves(spreads[view.s], "static");
    if (preload) {
      halves(spreads[view.s - 1], "hidden");
      halves(spreads[view.s + 1], "hidden");
    }
    return dedupe(placed);
  }

  const from = slotsOf(spreads[view.a], single);
  const to = slotsOf(spreads[view.a + 1], single);
  if (preload) {
    halves(spreads[view.a - 1], "hidden");
    halves(spreads[view.a + 2], "hidden");
  }
  if (single) {
    put(to.right, "full", "under");
    put(from.right, "full", "front");
    return dedupe(placed);
  }
  // The pages lying flat first and the leaf last: a browser that flattens
  // 3D (some do, to save power) paints in this order, and the leaf in the
  // air has to be over the pages it is turning across.
  put(from.left, "left", "under");
  put(to.right, "right", "under");
  put(to.left, "left", "back");
  put(from.right, "right", "front");
  return dedupe(placed);
}

/** A side is drawn once; the first role given to it wins (the shown spread before its neighbours). */
function dedupe(placed: Placed[]): Placed[] {
  const seen = new Set<string>();
  return placed.filter((entry) => {
    if (seen.has(entry.leaf.key)) return false;
    seen.add(entry.leaf.key);
    return true;
  });
}

/* ------------------------------ easing it there ------------------------------ */

/** A burst of taps further ahead than this is jumped to, not turned through page by page. */
export const MAX_BEHIND = 3;

/** One full turn from rest: long enough to read as paper, short enough not to keep anyone waiting. */
export const TURN_MS = { spread: 760, page: 640, open: 1350 } as const;

/**
 * How long a leaf takes, given how many are still to turn. Taps that pile up
 * are caught up with quicker turns rather than a queue that plays on long
 * after the finger has stopped.
 */
export function turnMs(remaining: number, single: boolean): number {
  const full = single ? TURN_MS.page : TURN_MS.spread;
  if (remaining <= 1) return full;
  if (remaining <= 2) return Math.round(full * 0.6);
  return Math.round(full * 0.4);
}

/**
 * The next stretch to ease over toward `target`: from `x` to the next whole
 * spread in that direction. A leaf part-way over finishes (or falls back)
 * before the next one lifts. From rest, a target more than `MAX_BEHIND`
 * spreads away is jumped to that distance first.
 */
export function nextSegment(x: number, target: number): { start: number; goal: number } | null {
  if (Math.abs(target - x) < EPSILON) return null;
  const dir = target > x ? 1 : -1;
  let start = x;
  const resting = Math.abs(x - Math.round(x)) < EPSILON;
  if (resting) {
    start = Math.round(x);
    if (Math.abs(target - start) > MAX_BEHIND) start = target - dir * MAX_BEHIND;
  }
  const goal = dir > 0 ? Math.floor(start + EPSILON) + 1 : Math.ceil(start - EPSILON) - 1;
  return { start, goal: dir > 0 ? Math.min(goal, target) : Math.max(goal, target) };
}

/** A CSS-style cubic Bézier timing curve, as a function of 0..1. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (t: number): number => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number): number => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number): number => (3 * ax * t + 2 * bx) * t + cx;
  return (progress: number): number => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    // Newton's method, falling back to bisection where the slope is flat.
    let t = progress;
    for (let step = 0; step < 6; step += 1) {
      const error = sampleX(t) - progress;
      const slope = slopeX(t);
      if (Math.abs(error) < 1e-5) return sampleY(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0;
    let high = 1;
    t = progress;
    for (let step = 0; step < 20; step += 1) {
      const value = sampleX(t);
      if (Math.abs(value - progress) < 1e-5) break;
      if (value < progress) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return sampleY(t);
  };
}

/** A page lifted from rest: a slow lift, a quicker swing, and a long soft settle onto the other side. */
export const paperEase = cubicBezier(0.5, 0.02, 0.18, 1);
/** A leaf already moving (let go of, or turned back mid-air): straight on, then settle. */
export const settleEase = cubicBezier(0.2, 0.75, 0.3, 1);

/* ---------------------------------- a drag ---------------------------------- */

/**
 * How far over a dragged leaf is, 0..1.
 *
 * On a spread the leaf's free edge follows the finger: grabbed `grab` page
 * widths from the spine and now `at` page widths from it (on the side it
 * started), it has turned through the angle whose cosine is their ratio.
 * Halfway is the leaf standing straight up, the finger at the spine. A grab
 * close to the spine counts as one further out, so a short reach still turns.
 *
 * On a phone, with no spine to reach across to, it is the share of the page
 * width dragged, a little under the full width being all the way.
 */
export function dragProgress(
  input: { single: true; dx: number; width: number } | { single: false; grab: number; at: number },
): number {
  if (input.single) {
    if (input.width <= 0) return 0;
    return clamp01(input.dx / (input.width * 0.9));
  }
  const grab = Math.min(Math.max(input.grab, 0.35), 1);
  const ratio = Math.min(Math.max(input.at / grab, -1), 1);
  return Math.acos(ratio) / Math.PI;
}

/** Fast enough, in turns per second (progress per second), that letting go throws the page over. */
export const FLICK_SPEED = 1.1;
/** A flick has to have lifted the page at least this far, so a twitch is not a turn. */
export const FLICK_MIN = 0.06;

/**
 * Whether a leaf let go of completes its turn: past halfway, or thrown
 * (`speed` in turns per second, positive in the direction of the turn).
 * A throw the other way always lets it fall back.
 */
export function releaseCompletes(progress: number, speed: number): { complete: boolean; flick: boolean } {
  if (speed <= -FLICK_SPEED) return { complete: false, flick: false };
  if (speed >= FLICK_SPEED && progress >= FLICK_MIN) return { complete: true, flick: progress < 0.5 };
  return { complete: progress >= 0.5, flick: false };
}

/** Only the last moment of a drag says whether it was thrown. */
export const FLICK_WINDOW_MS = 100;

/**
 * How fast a dragged leaf was moving as it was let go, in turns per second,
 * from `(time, progress)` samples. A finger that stopped and then lifted was
 * not throwing it, however fast it moved before.
 */
export function releaseSpeed(samples: readonly { t: number; progress: number }[], now: number): number {
  const recent = samples.filter((sample) => now - sample.t <= FLICK_WINDOW_MS);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || last.t <= first.t) return 0;
  return ((last.progress - first.progress) / (last.t - first.t)) * 1000;
}

/* ------------------------------- the leaf's look ------------------------------ */

/**
 * Everything drawn about a leaf `p` of the way over, beyond where it is:
 * how it catches the light and where its shadow falls.
 *
 * - `angle`: the front face's turn about the spine, in degrees (negative is
 *   towards the left). On a phone a page turns away only until it is edge
 *   on, past which there is nothing of it left to see on a narrow screen.
 * - `frontShade`, `backShade`: how dark each face is, darkest as it turns
 *   edge-on to the light.
 * - `shine`: the band of light across the curve of the paper.
 * - `castUnder`: the leaf's shadow on the page it uncovers; `castAt` is where
 *   that shadow's edge is, as a share of the page from the spine.
 * - `castLand`: its shadow on the page it is about to land on.
 */
export function leafPose(p: number, single: boolean): {
  angle: number;
  frontShade: number;
  backShade: number;
  shine: number;
  castUnder: number;
  castAt: number;
  castLand: number;
  landAt: number;
} {
  const q = clamp01(p);
  const angle = single ? -110 * q : -180 * q;
  const radians = (-angle * Math.PI) / 180;
  const lift = Math.sin(Math.min(radians, Math.PI));
  const edge = Math.cos(Math.min(radians, Math.PI));
  return {
    angle,
    frontShade: clamp01(edge > 0 ? (1 - edge) * 0.55 : 0.55),
    backShade: clamp01(edge < 0 ? (1 + edge) * 0.5 : 0.5),
    shine: lift,
    castUnder: edge > 0 ? lift * 0.85 : Math.max(0, lift * 0.45),
    castAt: Math.max(0, edge),
    castLand: edge < 0 ? lift * 0.6 : 0,
    landAt: Math.max(0, -edge),
  };
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/* ------------------------------- a bending leaf ------------------------------- */

/**
 * A leaf in the air is not a stiff card: it is drawn as a chain of hinged
 * strips from the spine to the free edge (`CurlLeaf`), each turned a little
 * further than the one before, so the paper bows the way a page does when it
 * is lifted by its edge. These are the strips' widths, as shares of the page,
 * narrowing toward the edge where the bend is tightest.
 */
export const CURL_STRIPS = [0.3, 0.2, 0.15, 0.13, 0.12, 0.1] as const;
/** On a phone a page is narrower, and five strips bend it as well. */
export const CURL_STRIPS_PAGE = [0.32, 0.22, 0.17, 0.15, 0.14] as const;

/** Where each strip starts, from the spine, as a share of the page. */
export function stripOffsets(widths: readonly number[]): number[] {
  const offsets: number[] = [];
  let at = 0;
  for (const width of widths) {
    offsets.push(at);
    at += width;
  }
  return offsets;
}

/**
 * The angle of every strip of a leaf `p` of the way over, from the spine
 * strip to the edge strip, in degrees about the spine (negative toward the
 * left). Cumulative: strip `i` is turned by the difference from strip `i - 1`.
 *
 * The edge leads: lifted by its edge, the paper there is further over than
 * the paper at the binding, which catches up as the leaf lands. `lean` is
 * which way it is being turned (1 on, -1 back, in between while it changes
 * its mind), so a page turned back leads with its edge the other way. Every
 * strip is flat at 0 and at 1, so a leaf at rest is a plain page.
 *
 * On a phone (`single`) the page swings away from its left edge only as far
 * as `maxTurn` degrees, past which it has left the screen.
 */
export function curlAngles(
  p: number,
  widths: readonly number[],
  lean: number,
  maxTurn = 180,
): number[] {
  const q = clamp01(p);
  const forward = (1 + Math.max(-1, Math.min(1, lean))) / 2;
  const offsets = stripOffsets(widths);
  return widths.map((width, i) => {
    // The middle of the strip, from the spine (0) to the edge (1).
    const t = Math.min(1, offsets[i]! + width / 2);
    const g = 1.55 - 1.1 * t;
    const on = Math.pow(q, g);
    const back = 1 - Math.pow(1 - q, g);
    return -maxTurn * (forward * on + (1 - forward) * back);
  });
}

/**
 * How a strip at `angle` catches the light: `shade` darkens a face turned
 * away from it, `shine` is the bright band where the curve faces the lamp
 * (up and to the left of the reader). Front faces are seen from 0 to -90
 * degrees, back faces from -90 to -180.
 */
export function stripLight(angle: number): { frontShade: number; backShade: number; shine: number } {
  const radians = (-angle * Math.PI) / 180;
  const facing = Math.cos(radians);
  const glint = Math.exp(-(((-angle - 52) / 22) ** 2)) + 0.6 * Math.exp(-(((-angle - 128) / 22) ** 2));
  return {
    frontShade: clamp01((1 - Math.max(facing, 0)) * 0.5),
    backShade: clamp01((1 - Math.max(-facing, 0)) * 0.45),
    shine: clamp01(glint * 0.42),
  };
}

/** A bending leaf to draw: the one after spread `a`, its two faces, and whether it is in the air. */
export type Curl = { a: number; front: Leaf | null; back: Leaf | null; shown: boolean };

/**
 * The bending leaves to draw: the one in the air, if a leaf is, and the
 * leaves either side of where the book lies (`ready`, the view drawn ahead),
 * hidden, so a turn on or back finds its strips already made rather than
 * drawing them as it lifts.
 */
export function curlsOf(spreads: readonly Spread[], view: View, ready: View, single: boolean): Curl[] {
  const leaf = (a: number, shown: boolean): Curl | null => {
    if (a < 0 || a >= spreads.length - 1) return null;
    const front = slotsOf(spreads[a], single).right;
    const back = single ? null : slotsOf(spreads[a + 1], single).left;
    return { a, front, back, shown };
  };
  const out: Curl[] = [];
  const live = view.kind === "turn" ? leaf(view.a, true) : null;
  if (live) out.push(live);
  // Lying open at `s`, the leaf on is `s` and the leaf back is `s - 1`;
  // in the air after `a`, the ones beyond it either way.
  const near = ready.kind === "idle" ? [ready.s, ready.s - 1] : [ready.a + 1, ready.a - 1];
  for (const a of near) {
    const ahead = leaf(a, false);
    if (ahead && !out.some((curl) => curl.a === a)) out.push(ahead);
  }
  return out;
}
