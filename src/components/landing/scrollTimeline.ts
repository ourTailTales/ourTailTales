/**
 * The landing book's scroll story (`ScrollBook`), as numbers: where the
 * book, the camera and the light are at every point of the scroll. Pure, so
 * it can be tested and so the frame loop only ever looks things up.
 *
 * Positions along the scroll are in "beats". The whole story is
 * `timeline.beats` long, and `ScrollBook` maps the scroll onto it.
 *
 * 1. Open: the book comes into view shut, a board of plain rose cloth, small
 *    under the heading, and its cover swings up and over in a burst of light.
 * 2. Gather: photos and bits of scrapbook fly in on arcs and sink into its
 *    pages while the light and sparkles pour out of it.
 * 3. Close: the cover swings shut on the light, which flares and goes out.
 *    The book stands up to face the camera, which pushes in, and a wave of
 *    golden light sweeps across the plain cloth, leaving Biscuit's printed
 *    cover behind it (`reveal`).
 * 4. Spin: shut, the book stands up and turns once round its upright axis,
 *    front, fore-edge, back, spine and front again, as the camera moves in,
 *    starting slowly. As the spine comes round its cover is already
 *    swinging open, and it lies back into its reading pose open on its
 *    first page: one movement. Then a page per stretch of scroll, with a
 *    rest on each spread.
 * 5. End: the back cover closes, the camera eases back, and the stage lets go.
 *
 * The book's spreads (`book` values) are: 0 shut, 1 the title spread (what
 * the keepsakes fly into, and the first page read), on to the last spread,
 * then the back cover.
 */

/**
 * A value at a beat. Between two keys the value eases from one to the other,
 * by the later key's own ease if it has one.
 */
export type Key = readonly [beat: number, value: number, ease?: (t: number) => number];

export type Timeline = {
  beats: number;
  /** The book's position (`TurnEngine` spreads: 0 shut, 1 open on the title spread, last the back cover). */
  book: readonly Key[];
  /** How far the camera has come in: 0 the far shot under the heading, 1 the reading shot (centred, full size). */
  camera: readonly Key[];
  /** The lens on top of that: under 1 wider, over 1 closer (the wide opening shot, the push in on the cover). */
  zoom: readonly Key[];
  /** The camera easing back as the book closes for good: 0 not at all, 1 fully. */
  pullBack: readonly Key[];
  /** How far through its turn round the book is (0 to 1); read it with `spinAt`, which starts it slowly. */
  spin: readonly Key[];
  /** How far the book has stood up out of its lying pose to turn round (0 lying back, 1 upright). */
  upright: readonly Key[];
  /** How far the wave of light has swept across the shut cover, leaving the printed one behind (0 to 1). */
  reveal: readonly Key[];
  /** The camera's move round the book as the keepsakes fly in: orbit, dolly in, crane up (0 to 1). */
  gatherMove: readonly Key[];
  /** The golden light pouring out of the open book. */
  glow: readonly Key[];
  /** A flash: as the cover first opens, as it shuts on the light, and softer as the back closes. */
  flare: readonly Key[];
  /** The heading above the gathering book: 1 shown, 0 gone. */
  heading: readonly Key[];
  /** The margin notes, the buttons under the book: 1 shown. */
  reading: readonly Key[];
  /**
   * How far the book has tipped toward the reader while its pages turn (0 the
   * pose it settles into from its turn round, 1 tipped so more of the pages
   * face the camera): in once it has settled, back out before it closes.
   */
  pages: readonly Key[];
  /** The decoration behind the book: none as it opens and gathers, in from its printed cover, gone as the stage lets go. */
  backdrop: readonly Key[];
  /** Where the flying things are: from `gather[0]` to `gather[1]`. */
  gather: readonly [number, number];
  /** The beat at which each spread rests, by spread: where the buttons scroll to. */
  rests: readonly number[];
};

/** How long each part takes, in beats. A phone's are a little shorter. */
const PACE = {
  wide: { open: 1.1, gather: 1.8, close: 0.6, reveal: 1.0, spin: 2.1, firstRest: 0.4, turn: 0.6, rest: 0.4, last: 0.65, tail: 0.5 },
  narrow: { open: 0.95, gather: 1.5, close: 0.5, reveal: 0.85, spin: 1.8, firstRest: 0.3, turn: 0.5, rest: 0.3, last: 0.55, tail: 0.4 },
} as const;

/** The scroll each beat takes, as a share of the screen's height. */
export const BEAT_SCREENS = { wide: 0.5, narrow: 0.42 } as const;
/**
 * How much of the story plays as the stage scrolls up into place, before it
 * pins, as a share of the screen's height.
 */
export const LEAD_SCREENS = 0.6;

/**
 * The story for a book of `count` spreads (positions 0 to `count - 1`: the
 * front cover, the title spread, the pages, the back cover), on a narrow
 * screen or wider.
 */
export function timelineFor(count: number, narrow: boolean): Timeline {
  const pace = narrow ? PACE.narrow : PACE.wide;
  const last = Math.max(count - 1, 3);

  // Shut until the stage is nearly in place (the lead is about a beat), then it opens.
  const openAt = 0.8;
  const openedAt = openAt + pace.open;
  const gatherAt = openedAt - 0.05;
  const gatheredAt = gatherAt + pace.gather;
  const closeAt = gatheredAt - 0.05;
  const shutAt = closeAt + pace.close;
  // Shut, it stands up to face the camera and its cover becomes the printed one.
  const revealAt = shutAt + 0.15;
  const revealedAt = revealAt + pace.reveal;
  const spinAt = revealedAt + 0.05;
  const spunAt = spinAt + pace.spin;
  // The cover starts to swing open as the back has come round, on its way to the spine, and
  // is open on the first page just as the book settles.
  const reopenAt = spinAt + pace.spin * SPINE_COMES_ROUND;
  const reopenedAt = spunAt + 0.1;

  const book: Key[] = [
    [0, 0],
    [openAt, 0],
    [openedAt, 1],
    [closeAt, 1],
    [shutAt, 0],
    [reopenAt, 0],
    // Under way at once, so the cover is visibly opening as the book comes round to face us.
    [reopenedAt, 1, swingOpen],
  ];
  const rests: number[] = [0];
  let at = reopenedAt;
  rests.push(at + pace.firstRest / 2);
  at += pace.firstRest;
  // Every turn up to the last spread is reading; the one after it is the close.
  for (let s = 1; s < last - 1; s += 1) {
    book.push([at, s], [at + pace.turn, s + 1]);
    at += pace.turn;
    rests.push(at + pace.rest / 2);
    at += pace.rest;
  }
  const endAt = at;
  const closedAt = endAt + pace.last;
  book.push([endAt, last - 1], [closedAt, last]);
  rests.push(closedAt + pace.tail / 2);
  const beats = closedAt + pace.tail;
  book.push([beats, last]);

  return {
    beats,
    book,
    // In on the cover as it changes, and the rest of the way as it turns round.
    // Wide as the cover opens; dollying in through the gather until the spread nearly fills the
    // stage; easing back a little as it shuts; in close on the cover as it changes; and settling
    // to the reading shot as it turns round.
    camera: [
      [0, 0],
      [gatherAt + pace.gather * 0.25, 0],
      [gatheredAt, 1],
      [shutAt, 0.75],
      [revealAt + pace.reveal * 0.35, 1],
      [spunAt, 1],
    ],
    // A little wider as the cover first opens, pushing on past the reading shot as the keepsakes
    // land; in on the cover as it changes; and in a little on the back cover as it closes, so the
    // shut book at the end is as big as the open one read.
    // (On a wide screen the book seen from above at the end of the gather, its cover standing,
    // is nearly as tall as the screen: it stops a little short of the reading shot there.)
    zoom: [
      [0, 1],
      [openAt + pace.open * 0.5, 0.9],
      [gatherAt + pace.gather * 0.25, narrow ? 0.9 : 0.8],
      [gatheredAt, narrow ? 1.06 : 0.92],
      [shutAt, 1],
      [revealAt + pace.reveal * 0.35, 1.18],
      [revealedAt, 1.22],
      [spunAt, 1],
      [endAt, 1],
      [closedAt, 1.1],
    ],
    // Only once it is shut for good, as the stage lets go.
    pullBack: [
      [0, 0],
      [closedAt, 0],
      [beats, 1],
    ],
    spin: [
      [0, 0],
      [spinAt, 0],
      [spunAt, 1],
    ],
    upright: [
      [0, 0],
      [shutAt - pace.close * 0.3, 0],
      [revealAt + 0.1, 1],
      [spunAt - pace.spin * 0.25, 1],
      [spunAt, 0],
    ],
    reveal: [
      [0, 0],
      [revealAt, 0],
      [revealedAt, 1],
    ],
    gatherMove: [
      [0, 0],
      [openAt + pace.open * 0.5, 0],
      [gatheredAt, 1],
    ],
    glow: [
      [0, 0],
      [openAt + pace.open * 0.3, 0],
      [openedAt, 0.75],
      [gatherAt + pace.gather * 0.4, 1],
      [closeAt, 0.95],
      [shutAt, 0],
      // A warm light behind the cover as it changes.
      [revealAt, 0],
      [revealAt + pace.reveal * 0.5, 0.45],
      [revealedAt + 0.2, 0],
    ],
    flare: [
      [0, 0],
      [openAt + pace.open * 0.2, 0],
      [openAt + pace.open * 0.6, 0.8],
      [openedAt + 0.3, 0],
      // Shutting on the light.
      [shutAt - pace.close * 0.3, 0],
      [shutAt - 0.02, 1],
      [shutAt + 0.3, 0],
      // A glow as the printed cover is left behind.
      [revealedAt - pace.reveal * 0.35, 0],
      [revealedAt, 0.4],
      [revealedAt + 0.35, 0],
      // A softer one as the back cover lands.
      [closedAt - pace.last * 0.25, 0],
      [closedAt - 0.02, 0.45],
      [closedAt + pace.tail * 0.6, 0],
    ],
    // Gone before the camera dollies in during the gather, so the book never meets it.
    heading: [
      [0, 1],
      [gatherAt + pace.gather * 0.1, 1],
      [gatherAt + pace.gather * 0.3, 0],
    ],
    reading: [
      [0, 0],
      [reopenAt, 0],
      [reopenedAt, 1],
    ],
    pages: [
      [0, 0],
      [reopenedAt - 0.1, 0],
      [reopenedAt + pace.firstRest, 1],
      [endAt, 1],
      [endAt + pace.last * 0.6, 0],
    ],
    backdrop: [
      [0, 0],
      [revealAt + pace.reveal * 0.45, 0],
      [spinAt + pace.spin * 0.35, 1],
      [closedAt, 1],
      [closedAt + pace.tail * 0.8, 0],
    ],
    gather: [gatherAt, gatheredAt - pace.gather * 0.06],
    rests,
  };
}

/** Slow out, slow in. */
export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** A board swinging open: moving straight away, slowing as it comes to rest. */
export function swingOpen(t: number): number {
  return 0.5 * t * t * (3 - 2 * t) + 0.5 * (1 - Math.pow(1 - t, 2.4));
}

/** Slower out and slower in: a turn that gathers itself before it goes. */
export function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

/** Where in the scroll (as a share of the spin's span) the cover starts to open: as the back has come round (`easeInOutQuart` at 0.5), on its way to the spine. */
const SPINE_COMES_ROUND = 0.5;

/** How far round the book is at `beat` (0 to 1): slow to start, fast through the middle, slow to settle. */
export function spinAt(plan: Timeline, beat: number): number {
  return valueAt(plan.spin, beat, easeInOutQuart);
}

/** The value at `beat`, eased between the keys either side of it, held past the ends. */
export function valueAt(keys: readonly Key[], beat: number, ease: (t: number) => number = easeInOut): number {
  if (keys.length === 0) return 0;
  const first = keys[0]!;
  if (beat <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i += 1) {
    const [b1, v1, own] = keys[i]!;
    if (beat <= b1) {
      const [b0, v0] = keys[i - 1]!;
      if (b1 <= b0) return v1;
      return v0 + (v1 - v0) * (own ?? ease)((beat - b0) / (b1 - b0));
    }
  }
  return keys[keys.length - 1]![1];
}

/** Where along its flight (0 to 1) a flying thing is, given its window within the gather. */
export function flightAt(beat: number, gather: readonly [number, number], start: number, length: number): number {
  const span = gather[1] - gather[0];
  const from = gather[0] + span * start;
  const to = from + span * length;
  if (beat <= from) return 0;
  if (beat >= to) return 1;
  return (beat - from) / (to - from);
}

/** A point on a quadratic curve from `a` through control `c` to `b`. */
export function arc(a: number, c: number, b: number, t: number): number {
  const u = 1 - t;
  return u * u * a + 2 * u * t * c + t * t * b;
}
