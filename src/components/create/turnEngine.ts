import type { Spread } from "@/lib/book/spreads";
import {
  centerShift,
  curlAngles,
  CURL_STRIPS,
  CURL_STRIPS_PAGE,
  dragProgress,
  leafPose,
  nextSegment,
  paperEase,
  releaseCompletes,
  releaseSpeed,
  settleEase,
  slotsOf,
  stripLight,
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

/** The book under one half (`PageBlock`): the board and pages slid out from under it, and a shut board's edge. */
type EdgeParts = { stack: HTMLElement | null; board: HTMLElement | null };

/** A bending leaf (`CurlLeaf`): its strips, spine to edge, and the light on each face of each. */
export type CurlParts = {
  root: HTMLElement;
  strips: HTMLElement[];
  frontShades: HTMLElement[];
  backShades: HTMLElement[];
  shines: HTMLElement[];
  /** A board: turns as one piece, without bending. */
  stiff: boolean;
};

/** The strips a leaf is drawn in: a page on a phone, a spread's leaf otherwise. */
export function curlStrips(single: boolean): readonly number[] {
  return single ? CURL_STRIPS_PAGE : CURL_STRIPS;
}

/** How far a phone page swings away before it has left the screen, in degrees. */
const PAGE_MAX_TURN = 168;
/** How quickly a leaf changes which edge leads when it changes direction, per frame at 60fps. */
const LEAN_RATE = 0.16;
/** How far a full page block shows past a page's outer edge and its foot, as a share of the page. */
const EDGE_OUT = 2.6;
const EDGE_DOWN = 3.2;
/** A board's thickness as drawn, in pixels (its edge in `book3d.module.css`): the pages sink under a shut board by as much. */
const BOARD_PX = { x: 2.4, y: 3 } as const;
/** The share of a turn over which a board's edge goes as it lifts, or comes as it lands. */
const BOARD_EDGE_FADE = 0.06;
/** A shut book is held up turned this far, showing its fore-edge and foot, in degrees. */
const SHUT_POSE = { lean: 16, leanPage: 10, turn: 24, roll: 2.5, shrink: 0.08 } as const;
/** How far in front of the flat book the leaf in the air hinges: always in front, never through it. */
const LEAF_LIFT_PX = 3;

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
  /** How far an open book leans back from the reader, in degrees: it floats rather than lies flat. */
  restTilt?: number;
  /**
   * How far a leaf turns over, spine to spine, in degrees: 180 for a book
   * lying open flat (the default), less for one held open at an angle, whose
   * halves its holder tilts up (the landing page's scroll book, at 135).
   */
  sweep?: number;
  /** Whether a shut book is turned to show its fore-edge (the default); off when its holder poses it. */
  shutTilt?: boolean;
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
  private edgeLeft: EdgeParts | null = null;
  private edgeRight: EdgeParts | null = null;
  private parts = new Map<string, SideParts>();
  private curls = new Map<number, CurlParts>();
  /** Which way the leaf in the air is going: 1 on, -1 back, eased between when it changes. */
  private lean = 1;
  private lastX: number;

  constructor(start: number, count: number, closed: boolean) {
    this.x = start;
    this.target = start;
    this.restedAt = start;
    this.lastX = start;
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

  /**
   * The book, its shadow on the table, and the page block under each half
   * (slid out as that half grows thicker).
   */
  attach(
    part: "book" | "ground" | "edgeLeft" | "edgeRight",
    node: HTMLElement | null,
  ): void {
    if (part === "edgeLeft" || part === "edgeRight") {
      // `PageBlock`: the board and pages that slide, and a shut board's edge.
      this[part] = node
        ? { stack: node.querySelector<HTMLElement>('[data-part="stack"]'), board: node.querySelector<HTMLElement>('[data-part="board"]') }
        : null;
      return;
    }
    this[part] = node;
  }

  /** The bending leaf after spread `a`, drawn (or gone). */
  readonly registerCurl = (a: number, parts: CurlParts | null): void => {
    if (parts) this.curls.set(a, parts);
    else this.curls.delete(a);
    this.paint(this.x);
  };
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

  /**
   * Puts the book straight at position `at`, for a book moved by something
   * outside it (the landing page's scroll). No easing, nothing of its own
   * follows: whoever calls this calls it every frame it wants the book to
   * move. Only used there; `FlipBook` never calls it.
   */
  scrub(at: number): void {
    if (!this.setup) return;
    const count = this.setup.spreads.length;
    const x = Math.min(Math.max(at, 0), Math.max(count - 1, 0));
    this.stopFrame();
    this.segment = null;
    this.peek = null;
    this.opening = false;
    if (x === this.x && x === this.target) return;
    this.x = x;
    this.target = x;
    this.restedAt = x;
    this.paint(x);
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
    const { spreads, single, motion } = this.setup;
    const count = spreads.length;
    const next = viewAt(at, count);
    if (viewKey(next) !== viewKey(this.shown)) {
      // A leaf lifting or landing: what is drawn changes first, and `drawn`
      // paints this position once it has been.
      this.shown = next;
      this.setup.onView(next);
      return;
    }
    // Shut on either cover, the book is held up turned to show its fore-edge
    // and foot, and it turns to that as its cover closes. A back cover on a
    // spread lies on the left, its fore-edge on the left: turned the other way.
    const frontShut = motion ? Math.max(0, 1 - at) : 0;
    const backShut = motion && !frontShut && count > 2 ? Math.max(0, at - (count - 2)) : 0;
    const tilt = this.setup.shutTilt === false ? 0 : frontShut + backShut;
    const yaw = backShut > 0 && !single ? 1 : -1;
    const rest = motion ? (this.setup.restTilt ?? 0) : 0;
    // Which way a leaf is going, for which edge leads its bend.
    const moved = at - this.lastX;
    this.lastX = at;
    const heading = this.press?.live && this.press.dir ? this.press.dir : this.segment ? Math.sign(this.segment.goal - this.segment.start) : Math.sign(moved);
    if (heading) this.lean += (heading - this.lean) * LEAN_RATE;
    const turning = next.kind === "turn";
    const a = turning ? next.a : next.s;
    const p = turning ? at - next.a : 0;

    const shiftFrom = centerShift(spreads[a], single);
    const shift = turning ? shiftFrom + (centerShift(spreads[a + 1], single) - shiftFrom) * p : shiftFrom;
    if (this.book) {
      // Shut, it is held up toward the reader at an angle that shows the
      // thickness of its boards and pages; open, it leans back a little.
      const lean = rest + (single ? SHUT_POSE.leanPage : SHUT_POSE.lean) * tilt;
      this.book.style.transform =
        tilt > 0 || rest
          ? `translate3d(${shift * 100}%,0,0) rotateX(${lean.toFixed(3)}deg) rotateY(${(yaw * SHUT_POSE.turn * tilt).toFixed(3)}deg) rotateZ(${(-yaw * SHUT_POSE.roll * tilt).toFixed(3)}deg) scale(${(1 - SHUT_POSE.shrink * tilt).toFixed(4)})`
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
      // Under the book wherever it lies: the slide that centres a shut board
      // brings what shows of the book to the middle, so its shadow stays there.
      this.ground.style.transform = `scaleX(${(width * (1 - 0.1 * tilt)).toFixed(4)})`;
    }
    // Something there only before or only after a turn is a board, or what
    // lies under one: it goes with the board as soon as it lifts, and comes
    // as it lands, not faded across the whole swing.
    const comesOrGoes = (from: boolean, to: boolean): number => {
      if (!turning || from === to) return from ? 1 : 0;
      return from ? Math.max(0, 1 - p / BOARD_EDGE_FADE) : Math.max(0, (p - 1 + BOARD_EDGE_FADE) / BOARD_EDGE_FADE);
    };
    // The page block's edges: thicker on the side already read, and only
    // where a side of the book is lying (not beside a closed board).
    const read = count > 1 ? Math.min(Math.max(at / (count - 1), 0), 1) : 0;
    const lying = (side: "left" | "right"): number =>
      comesOrGoes(Boolean(slotsOf(spreads[a], single)[side]), Boolean(slotsOf(spreads[a + 1], single)[side]));
    // A cover board lying shut on a half: the whole book is under it.
    const isBoard = (spread: Spread | undefined, side: "left" | "right"): boolean => {
      const kind = slotsOf(spread, single)[side]?.kind;
      return kind === "front" || kind === "back";
    };
    // How thick a half is: what has been read (or not) of the book, or all
    // of it under a shut board; between the two as a board comes or goes.
    const thickness = (side: "left" | "right", share: number): number => {
      const from = isBoard(spreads[a], side) ? 1 : share;
      return turning ? from + ((isBoard(spreads[a + 1], side) ? 1 : share) - from) * p : from;
    };
    // A shut board's own edge goes with it: gone as it lifts, there once it lands.
    const boardOn = (side: "left" | "right"): number => comesOrGoes(isBoard(spreads[a], side), isBoard(spreads[a + 1], side));
    // The board and pages under each half, slid out past the page's outer
    // and bottom edges by how thick that half is (never quite nothing: the
    // board's own thickness still shows under the last page), and under a
    // shut board by its thickness too. Drawn flat on the base: a 2D slide.
    const place = (edge: EdgeParts | null, side: "left" | "right", share: number, lie: number, out: 1 | -1): void => {
      if (!edge) return;
      const k = Math.max(0.12, thickness(side, share));
      const board = boardOn(side);
      if (edge.stack) {
        edge.stack.style.transform = `translate3d(calc(${(out * k * EDGE_OUT).toFixed(3)}% + ${(out * board * BOARD_PX.x).toFixed(2)}px),calc(${(k * EDGE_DOWN).toFixed(3)}% + ${(board * BOARD_PX.y).toFixed(2)}px),0)`;
        edge.stack.style.opacity = lie.toFixed(3);
      }
      if (edge.board) edge.board.style.opacity = board.toFixed(3);
    };
    // A half with nothing left lying on it (the last leaf turning onto the
    // back cover, the cover onto the first page) fades as the leaf goes.
    if (!single) place(this.edgeLeft, "left", read, lying("left"), -1);
    place(this.edgeRight, "right", 1 - read, lying("right"), 1);

    this.paintCurls(turning ? a : -1, p);

    const roles = new Map(this.placed.map((entry) => [entry.leaf.key, entry]));
    const pose = leafPose(p, single);
    for (const [key, side] of this.parts) {
      const entry = roles.get(key);
      const role = turning ? entry?.role : "static";
      // The leaf in the air is drawn bending (`paintCurls`); its flat sides wait, hidden.
      if (side.root) side.root.style.transform = "";
      if (side.shade) side.shade.style.opacity = "0";
      const cast = side.cast;
      if (!cast) continue;
      if (role === "under" && entry?.half === "left") {
        cast.style.opacity = pose.castLand.toFixed(3);
        cast.style.transform = `translate3d(${(-pose.landAt * 100).toFixed(2)}%,0,0)`;
      } else if (role === "under") {
        cast.style.opacity = pose.castUnder.toFixed(3);
        cast.style.transform = `translate3d(${(pose.castAt * 100).toFixed(2)}%,0,0)`;
      } else {
        cast.style.opacity = "0";
        cast.style.transform = "";
      }
    }
  }

  /**
   * The bending leaf after spread `a`, `p` of the way over: every strip's
   * turn and the light on both its faces. Leaves not in the air lie flat.
   */
  private paintCurls(a: number, p: number): void {
    const single = this.setup.single;
    const widths = curlStrips(single);
    for (const [at, curl] of this.curls) {
      const live = at === a;
      const turn = single ? PAGE_MAX_TURN : (this.setup.sweep ?? 180);
      const angles = !live
        ? widths.map(() => 0)
        : curl.stiff
          ? widths.map(() => -turn * p)
          : curlAngles(p, widths, this.lean, turn);
      let before = 0;
      angles.forEach((angle, i) => {
        const strip = curl.strips[i];
        // A leaf lying flat (drawn ahead, waiting) carries no turn at all.
        if (strip) strip.style.transform = live ? `rotateY(${(angle - before).toFixed(3)}deg)` : "";
        before = angle;
        const light = stripLight(angle);
        const front = curl.frontShades[i];
        const back = curl.backShades[i];
        const shine = curl.shines[i];
        if (front) front.style.opacity = light.frontShade.toFixed(3);
        if (back) back.style.opacity = light.backShade.toFixed(3);
        if (shine) shine.style.opacity = light.shine.toFixed(3);
      });
      // A phone page leaving the screen fades as it goes.
      curl.root.style.opacity = live && single ? Math.min(1, Math.max(0, (1 - p) / 0.3)).toFixed(3) : "1";
      curl.root.style.transform = `translateZ(${LEAF_LIFT_PX}px)`;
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
