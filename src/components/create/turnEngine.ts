import type { Spread } from "@/lib/book/spreads";
import {
  centerShift,
  dragProgress,
  leafPose,
  nextSegment,
  paperEase,
  releaseCompletes,
  releaseSpeed,
  settleEase,
  slotsOf,
  TURN_MS,
  turnMs,
  viewAt,
  viewKey,
  type Placed,
  type View,
} from "@/lib/book/turn";

/** How the customer turned the page, for `reveal_flip`. */
export type TurnVia = "button" | "key" | "swipe" | "tap" | "drag";

/** A horizontal swipe this long, and more sideways than down, turns the page (reduced motion, or mid-turn). */
const SWIPE_PX = 40;
/** A press that moves less than this is a tap, not a drag. */
const DRAG_SLOP_PX = 8;
/** How far the corner of the next page lifts to show it can be turned. */
const INVITE_LIFT = { spread: 0.1, page: 0.14 } as const;
const INVITE_MS = 1150;
const RESTING = 1e-4;

/** The parts of a drawn side that a turn moves and lights, frame by frame. */
export type SideParts = { root?: HTMLElement | null; shade?: HTMLElement | null; cast?: HTMLElement | null };

/** What the engine is told by the book each render. */
export type EngineSetup = {
  spreads: readonly Spread[];
  single: boolean;
  motion: boolean;
  invite: boolean;
  closed: boolean;
  onTurn: (delta: 1 | -1, via: TurnVia) => void;
  onOpen: () => void;
  /** A leaf lifted or landed: what is drawn has to change. */
  onView: (view: View) => void;
  onSparkle: () => void;
  onInvite: () => void;
};

/** A leaf easing from `start` to `goal` (positions in spreads). */
type Segment = { start: number; goal: number; t0: number; ms: number; ease: (t: number) => number };

/** A finger or the mouse on the book. */
type Press = {
  id: number;
  x0: number;
  y0: number;
  /** The spread the book lay open at when it was pressed. */
  s: number;
  /** -1 back, 1 on, 0 not a turn (nothing that way); null until it has moved enough to tell. */
  dir: -1 | 0 | 1 | null;
  /** The leaf follows it, rather than it being read as a swipe when let go. */
  live: boolean;
  progress: number;
  samples: { t: number; progress: number }[];
  /** The spine's x (a phone page's left edge) and a page's width, in screen pixels. */
  spine: number;
  width: number;
};

/**
 * The moving part of `FlipBook`, kept out of React.
 *
 * It holds where the book is (`x`, in spreads: `lib/book/turn`) and where it
 * is going, eases it there a frame at a time, and writes the result straight
 * onto the handful of elements in play as transforms and opacity. React is
 * only told when a leaf lifts or lands (`onView`), which is when the set of
 * sides drawn changes; the 60 frames in between never re-render a page.
 */
export class TurnEngine {
  x: number;
  private target: number;
  private segment: Segment | null = null;
  private frame = 0;
  private opening = false;
  private wasClosed: boolean;
  private peek: { s: number; t0: number; lift: number } | null = null;
  private touched = false;
  private press: Press | null = null;
  /** The click a drag or swipe ends with is not also a tap on half of the book. */
  private dragged = false;
  private restedAt: number;
  private shown: View;
  private placed: readonly Placed[] = [];
  private setup!: EngineSetup;

  private book: HTMLElement | null = null;
  private ground: HTMLElement | null = null;
  private edgeLeft: HTMLElement | null = null;
  private edgeRight: HTMLElement | null = null;
  private parts = new Map<string, SideParts>();

  constructor(start: number, count: number, closed: boolean) {
    this.x = start;
    this.target = start;
    this.restedAt = start;
    this.wasClosed = closed;
    this.shown = viewAt(start, count);
  }

  /* ---------------------------- hooked up by the book ---------------------------- */

  configure(setup: EngineSetup): void {
    this.setup = setup;
  }

  /** What is now drawn, after React has drawn it; puts it where the book is. */
  drawn(view: View, placed: readonly Placed[]): void {
    this.shown = view;
    this.placed = placed;
    this.paint(this.x);
  }

  /** The book, its shadow on the table, and the page block's two edges. */
  attach(part: "book" | "ground" | "edgeLeft" | "edgeRight", node: HTMLElement | null): void {
    this[part] = node;
  }
  readonly register = (key: string, part: keyof SideParts, node: HTMLElement | null): void => {
    const entry = this.parts.get(key) ?? {};
    entry[part] = node;
    if (!entry.root && !entry.shade && !entry.cast) this.parts.delete(key);
    else this.parts.set(key, entry);
  };

  /** A different book, or the phone turned: start again where it should be. */
  reset(at: number): void {
    this.stopFrame();
    this.segment = null;
    this.peek = null;
    this.x = at;
    this.target = at;
    this.restedAt = at;
    this.paint(at);
  }

  /** Turned (a tap, a key, a button, or the bar), or opened: ease there. */
  goTo(index: number): void {
    const { closed, motion } = this.setup;
    if (closed) return;
    if (this.wasClosed) {
      this.wasClosed = false;
      // The front board swinging open, slower, as a moment.
      if (motion && this.x < 1) this.opening = true;
    }
    this.target = index;
    this.drive();
  }

  /** The corner of the next page lifts once, if nobody has touched the book. */
  invite(): void {
    const count = this.setup.spreads.length;
    if (!this.setup.motion || this.touched || this.segment || this.press) return;
    const s = Math.round(this.x);
    if (Math.abs(this.x - s) > RESTING || s >= count - 1) return;
    this.peek = { s, t0: performance.now(), lift: this.setup.single ? INVITE_LIFT.page : INVITE_LIFT.spread };
    this.schedule();
  }

  dispose(): void {
    this.stopFrame();
  }

  /* ----------------------------------- moving ----------------------------------- */

  /** Moves the book toward its target, from wherever it is, unless a finger has it. */
  private drive(): void {
    if (this.press?.live) return;
    this.peek = null;
    if (!this.setup.motion) {
      this.segment = null;
      this.x = this.target;
      this.paint(this.x);
      return;
    }
    const run = this.segment;
    if (run) {
      // Still heading the same way: this leaf finishes, and the next ones follow.
      if (Math.sign(run.goal - run.start) === Math.sign(this.target - this.x)) return;
      this.segment = null;
    }
    if (this.plan(performance.now())) this.schedule();
    else this.paint(this.x);
  }

  /** Starts the next leaf toward the target, if there is one to turn. */
  private plan(now: number): boolean {
    const step = nextSegment(this.x, this.target);
    if (!step) return false;
    this.x = step.start;
    const fromRest = Math.abs(step.start - Math.round(step.start)) < RESTING;
    const full = this.opening ? TURN_MS.open : turnMs(Math.abs(this.target - step.start), this.setup.single);
    this.segment = {
      start: step.start,
      goal: step.goal,
      t0: now,
      ms: Math.max(160, full * Math.abs(step.goal - step.start)),
      ease: fromRest ? paperEase : settleEase,
    };
    return true;
  }

  private schedule(): void {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private stopFrame(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    const lifting = this.peek;
    if (lifting) {
      const t = Math.min(1, (now - lifting.t0) / INVITE_MS);
      this.x = t >= 1 ? lifting.s : lifting.s + lifting.lift * Math.sin(Math.PI * paperEase(t));
      if (t >= 1) this.peek = null;
      this.paint(this.x);
      if (this.peek) this.schedule();
      return;
    }
    const run = this.segment;
    if (!run) return;
    const t = run.ms > 0 ? Math.min(1, (now - run.t0) / run.ms) : 1;
    this.x = run.start + (run.goal - run.start) * run.ease(t);
    if (t >= 1) {
      this.x = run.goal;
      this.segment = null;
      if (!this.plan(now)) this.arrived(this.x);
    }
    this.paint(this.x);
    if (this.segment) this.schedule();
  };

  /** Arrived where it was sent: the invitation after opening, the sparkle at the back cover. */
  private arrived(at: number): void {
    const count = this.setup.spreads.length;
    if (this.opening) {
      this.opening = false;
      if (this.setup.invite && !this.touched && at < count - 1) this.setup.onInvite();
    }
    // Arriving at the back, not settling back onto it.
    if (at >= count - 1 && count > 1 && this.restedAt < count - 1) this.setup.onSparkle();
    this.restedAt = at;
  }

  /* ---------------------------------- painting ---------------------------------- */

  /**
   * Puts the book at position `at`: the leaf's angle, its light and shadow,
   * the book's slide to centre a closed board, the tilt of a shut book and
   * the page block's edges. Transforms and opacity only.
   */
  private paint(at: number): void {
    if (!this.setup) return;
    const { spreads, single, motion, closed } = this.setup;
    const count = spreads.length;
    const next = viewAt(at, count);
    if (viewKey(next) !== viewKey(this.shown)) {
      // A leaf lifting or landing: what is drawn changes first, and `drawn`
      // paints this position once it has been.
      this.shown = next;
      this.setup.onView(next);
      return;
    }
    const tilt = motion && (closed || this.opening) ? Math.max(0, 1 - at) : 0;
    const turning = next.kind === "turn";
    const a = turning ? next.a : next.s;
    const p = turning ? at - next.a : 0;

    const shiftFrom = centerShift(spreads[a], single);
    const shift = turning ? shiftFrom + (centerShift(spreads[a + 1], single) - shiftFrom) * p : shiftFrom;
    if (this.book) {
      this.book.style.transform =
        tilt > 0
          ? `translate3d(${shift * 100}%,0,0) rotateX(${(4 * tilt).toFixed(3)}deg) rotateY(${(-14 * tilt).toFixed(3)}deg) scale(${(1 - 0.07 * tilt).toFixed(4)})`
          : shift !== 0
            ? `translate3d(${shift * 100}%,0,0)`
            : "";
    }
    if (this.ground) {
      const visible = (spread: Spread | undefined): number => {
        const slots = slotsOf(spread, single);
        return single || (slots.left && slots.right) ? 1 : 0.5;
      };
      const fromWidth = visible(spreads[a]);
      const width = turning ? fromWidth + (visible(spreads[a + 1]) - fromWidth) * p : fromWidth;
      this.ground.style.transform = `translate3d(${shift * 100}%,0,0) scaleX(${(width * (1 - 0.1 * tilt)).toFixed(4)})`;
    }
    // The page block's edges: thicker on the side already read, and only
    // where a side of the book is lying (not beside a closed board).
    const read = count > 1 ? Math.min(Math.max(at / (count - 1), 0), 1) : 0;
    const lying = (side: "left" | "right"): number => {
      const has = (spread: Spread | undefined): number => (slotsOf(spread, single)[side] ? 1 : 0);
      const from = has(spreads[a]);
      return turning ? from + (has(spreads[a + 1]) - from) * p : from;
    };
    if (this.edgeLeft) this.edgeLeft.style.transform = `scaleX(${single ? 0 : (read * lying("left")).toFixed(4)})`;
    if (this.edgeRight) this.edgeRight.style.transform = `scaleX(${((1 - read) * lying("right")).toFixed(4)})`;

    const roles = new Map(this.placed.map((entry) => [entry.leaf.key, entry]));
    const pose = leafPose(p, single);
    for (const [key, side] of this.parts) {
      const entry = roles.get(key);
      const role = turning ? entry?.role : "static";
      if (side.root) {
        side.root.style.transform =
          role === "front"
            ? `rotateY(${pose.angle.toFixed(3)}deg) translateZ(1px)`
            : role === "back"
              ? `rotateY(${(180 + pose.angle).toFixed(3)}deg) translateZ(1px)`
              : "";
      }
      if (side.shade) {
        side.shade.style.opacity =
          role === "front" ? pose.frontShade.toFixed(3) : role === "back" ? pose.backShade.toFixed(3) : "0";
      }
      const cast = side.cast;
      if (!cast) continue;
      if (role === "under" && entry?.half === "left") {
        cast.style.opacity = pose.castLand.toFixed(3);
        cast.style.transform = `translate3d(${(-pose.landAt * 100).toFixed(2)}%,0,0)`;
      } else if (role === "under") {
        cast.style.opacity = pose.castUnder.toFixed(3);
        cast.style.transform = `translate3d(${(pose.castAt * 100).toFixed(2)}%,0,0)`;
      } else if (role === "front" || role === "back") {
        // The light catching the curve of the leaf as it stands up.
        cast.style.opacity = (pose.shine * 0.9).toFixed(3);
        cast.style.transform = "";
      } else {
        cast.style.opacity = "0";
        cast.style.transform = "";
      }
    }
  }

  /* ------------------------------ taps, drags, keys ------------------------------ */

  /** The arrow keys. */
  key(key: string): void {
    this.touched = true;
    if (this.setup.closed) {
      if (key === "ArrowRight") this.setup.onOpen();
      return;
    }
    if (key === "ArrowLeft") this.setup.onTurn(-1, "key");
    if (key === "ArrowRight") this.setup.onTurn(1, "key");
  }

  /** Someone opened it another way (the button under it). */
  noteTouched(): void {
    this.touched = true;
  }

  pointerDown(event: { pointerId: number; pointerType: string; button: number; clientX: number; clientY: number }): void {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    this.touched = true;
    this.dragged = false;
    if (this.peek) {
      // A hand on the book: the invitation steps aside.
      this.peek = null;
      this.x = Math.round(this.x);
      this.paint(this.x);
    }
    const single = this.setup.single;
    const box = this.book?.getBoundingClientRect();
    const width = box ? (single ? box.width : box.width / 2) : 1;
    this.press = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      s: Math.round(this.x),
      dir: null,
      live: false,
      progress: 0,
      samples: [],
      spine: box ? (single ? box.left : box.left + box.width / 2) : 0,
      width: Math.max(width, 1),
    };
  }

  /** True when the leaf has just been taken hold of, so the caller captures the pointer. */
  pointerMove(event: { pointerId: number; clientX: number; clientY: number }): boolean {
    const state = this.press;
    if (!state || state.id !== event.pointerId) return false;
    const dx = event.clientX - state.x0;
    const dy = event.clientY - state.y0;
    let grabbed = false;
    if (state.dir === null) {
      if (Math.hypot(dx, dy) < DRAG_SLOP_PX) return false;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) {
        // Scrolling the page, not turning it.
        this.press = null;
        return false;
      }
      this.dragged = true;
      const count = this.setup.spreads.length;
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const resting = !this.segment && Math.abs(this.x - state.s) < RESTING;
      const room = this.setup.closed ? dir > 0 : dir > 0 ? state.s < count - 1 : state.s > 0;
      state.dir = room ? dir : 0;
      state.live = this.setup.motion && room && resting;
      grabbed = state.live;
    }
    if (!state.live || !state.dir) return grabbed;
    const progress = this.progressOf(state, event.clientX);
    state.progress = progress;
    const now = performance.now();
    state.samples.push({ t: now, progress });
    while (state.samples.length > 2 && now - state.samples[0]!.t > 100) state.samples.shift();
    this.x = state.s + state.dir * progress;
    this.paint(this.x);
    return grabbed;
  }

  private progressOf(state: Press, clientX: number): number {
    const dir = state.dir ?? 0;
    if (this.setup.single) return dragProgress({ single: true, dx: (state.x0 - clientX) * dir, width: state.width });
    const grab = ((state.x0 - state.spine) * dir) / state.width;
    const at = ((clientX - state.spine) * dir) / state.width;
    return dragProgress({ single: false, grab, at });
  }

  pointerUp(event: { pointerId: number; clientX: number }): void {
    const state = this.press;
    if (!state || state.id !== event.pointerId) return;
    this.press = null;
    if (state.dir === null) return;
    if (!state.live) {
      // A swipe: read from where it went down to where it came up.
      if (!state.dir || Math.abs(event.clientX - state.x0) < SWIPE_PX) return;
      if (this.setup.closed) this.setup.onOpen();
      else this.setup.onTurn(state.dir, "swipe");
      return;
    }
    const { complete, flick } = releaseCompletes(state.progress, releaseSpeed(state.samples, performance.now()));
    if (complete && state.dir) {
      this.target = state.s + state.dir;
      if (this.setup.closed) {
        // Dragged open: the board carries on over, and the book is open.
        this.opening = this.setup.motion;
        this.wasClosed = false;
        this.setup.onOpen();
      } else {
        this.setup.onTurn(state.dir, flick ? "swipe" : "drag");
      }
    } else {
      this.target = state.s;
    }
    this.drive();
  }

  pointerCancel(event: { pointerId: number }): void {
    const state = this.press;
    if (!state || state.id !== event.pointerId) return;
    this.press = null;
    if (state.live) {
      this.target = state.s;
      this.drive();
    }
  }

  /** Whether a click is the end of a drag or swipe (and so not a tap), clearing it. */
  takeDragged(): boolean {
    const was = this.dragged;
    this.dragged = false;
    if (!was) this.touched = true;
    return was;
  }
}
