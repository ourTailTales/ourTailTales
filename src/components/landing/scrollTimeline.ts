/**
 * The landing book's scroll story (`ScrollBook`), as numbers: where the
 * book, the camera and the light are at every point of the scroll. Pure, so
 * it can be tested and so the frame loop only ever looks things up.
 *
 * Positions along the scroll are in "beats". The whole story is
 * `timeline.beats` long, and `ScrollBook` maps the scroll onto it.
 *
 * 1. Gather: the book lies open, small, under the heading. Photos and bits
 *    of scrapbook fly in on arcs and sink into its pages; golden light and
 *    sparkles pour out of it.
 * 2. Close: the cover swings shut on it, the light flaring as it closes.
 * 3. Push: the camera moves in, the book coming up and forward to fill the
 *    stage, and the cover swings open again.
 * 4. Read: a page per stretch of scroll, with a rest on each spread.
 * 5. End: the back cover closes, the camera eases back, and the stage lets go.
 */

/** A value at a beat. Between two keys the value eases from one to the other. */
export type Key = readonly [beat: number, value: number];

export type Timeline = {
  beats: number;
  /** The book's position (`TurnEngine` spreads: 0 shut, 1 open on the first spread, last the back cover). */
  book: readonly Key[];
  /** How far the camera has come in: 0 far (gathering), 1 close (reading). */
  camera: readonly Key[];
  /** The camera easing back as the book closes for good: 0 not at all, 1 fully. */
  pullBack: readonly Key[];
  /** The golden light pouring out of the open book. */
  glow: readonly Key[];
  /** A flash as a cover closes on the light. */
  flare: readonly Key[];
  /** The heading above the gathering book: 1 shown, 0 gone. */
  heading: readonly Key[];
  /** The margin notes, the buttons under the book: 1 shown. */
  reading: readonly Key[];
  /** Where the flying things are: from `gather[0]` to `gather[1]`. */
  gather: readonly [number, number];
  /** The beat at the middle of each spread's rest, by spread: where the buttons scroll to. */
  rests: readonly number[];
};

/** How long each part takes, in beats. A phone has a page per spread, so more turns, each shorter. */
const PACE = {
  wide: { gather: 1.9, close: 0.65, push: 0.8, openAt: 0.6, open: 0.7, firstRest: 0.4, turn: 0.6, rest: 0.4, last: 0.65, tail: 0.5 },
  narrow: { gather: 1.5, close: 0.55, push: 0.7, openAt: 0.55, open: 0.6, firstRest: 0.3, turn: 0.5, rest: 0.3, last: 0.55, tail: 0.4 },
} as const;

/** The scroll each beat takes, as a share of the screen's height. */
export const BEAT_SCREENS = { wide: 0.56, narrow: 0.46 } as const;
/**
 * How much of the story plays as the stage scrolls up into place, before it
 * pins, as a share of the screen's height: the flying starts as it comes into view.
 */
export const LEAD_SCREENS = 0.6;

/**
 * The story for a book of `count` spreads (positions 0 to `count - 1`), on a
 * phone (`single`, one page at a time) or wider.
 */
export function timelineFor(count: number, single: boolean): Timeline {
  const pace = single ? PACE.narrow : PACE.wide;
  const last = Math.max(count - 1, 1);
  // The last turn (onto the back cover) is the close; the ones before it are reading.
  const readTurns = Math.max(last - 2, 0);

  const closeAt = pace.gather;
  const shutAt = closeAt + pace.close;
  const pushAt = shutAt - 0.1;
  const pushedAt = pushAt + pace.push;
  const openAt = pushAt + pace.openAt;
  const openedAt = openAt + pace.open;

  const book: Key[] = [
    [0, 1],
    [closeAt, 1],
    [shutAt, 0],
    [openAt, 0],
    [openedAt, 1],
  ];
  const rests: number[] = [shutAt + (openAt - shutAt) / 2];
  let at = openedAt;
  rests.push(at + pace.firstRest / 2);
  at += pace.firstRest;
  for (let i = 0; i < readTurns; i += 1) {
    at += pace.turn;
    book.push([at - pace.turn, 1 + i], [at, 2 + i]);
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
    camera: [
      [0, 0],
      [pushAt, 0],
      [pushedAt, 1],
    ],
    pullBack: [
      [0, 0],
      [endAt, 0],
      [closedAt + pace.tail * 0.3, 1],
    ],
    glow: [
      [0, 0],
      [pace.gather * 0.18, 0.35],
      [pace.gather * 0.85, 1],
      [closeAt + pace.close * 0.55, 0.9],
      [shutAt + 0.15, 0],
    ],
    flare: [
      [0, 0],
      [shutAt - pace.close * 0.25, 0],
      [shutAt - 0.02, 1],
      [shutAt + 0.3, 0],
      // A softer one as the back cover lands.
      [closedAt - pace.last * 0.25, 0],
      [closedAt - 0.02, 0.45],
      [closedAt + pace.tail * 0.6, 0],
    ],
    heading: [
      [0, 1],
      [closeAt + pace.close * 0.4, 1],
      [pushAt + pace.push * 0.45, 0],
    ],
    reading: [
      [0, 0],
      [pushAt + pace.push * 0.5, 0],
      [openAt + pace.open * 0.4, 1],
    ],
    gather: [0, pace.gather * 0.92],
    rests,
  };
}

/** Slow out, slow in. */
export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** The value at `beat`, eased between the keys either side of it, held past the ends. */
export function valueAt(keys: readonly Key[], beat: number, ease: (t: number) => number = easeInOut): number {
  if (keys.length === 0) return 0;
  const first = keys[0]!;
  if (beat <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i += 1) {
    const [b1, v1] = keys[i]!;
    if (beat <= b1) {
      const [b0, v0] = keys[i - 1]!;
      if (b1 <= b0) return v1;
      return v0 + (v1 - v0) * ease((beat - b0) / (b1 - b0));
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
