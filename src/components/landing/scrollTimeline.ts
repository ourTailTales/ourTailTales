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
 * 4. Spin: shut, the book stands up and turns once round its upright axis,
 *    front, spine, back, fore-edge and front again, as the camera moves in.
 * 5. Read: it lies back into its reading pose and opens on its first page;
 *    then a page per stretch of scroll, with a rest on each spread.
 * 6. End: the back cover closes, the camera eases back, and the stage lets go.
 *
 * The book's spreads (`book` values) are: 0 shut, 1 the title spread (what
 * the keepsakes fly into, and the first page read), on to the last spread,
 * then the back cover.
 */

/** A value at a beat. Between two keys the value eases from one to the other. */
export type Key = readonly [beat: number, value: number];

export type Timeline = {
  beats: number;
  /** The book's position (`TurnEngine` spreads: 0 shut, 1 open on the title spread, last the back cover). */
  book: readonly Key[];
  /** How far the camera has come in: 0 far (gathering), 1 close (reading). */
  camera: readonly Key[];
  /** The camera easing back as the book closes for good: 0 not at all, 1 fully. */
  pullBack: readonly Key[];
  /** How far through its turn round the book is, shut (0 to 1). */
  spin: readonly Key[];
  /** How far the book has stood up out of its lying pose to turn round (0 lying back, 1 upright). */
  upright: readonly Key[];
  /** The golden light pouring out of the open book. */
  glow: readonly Key[];
  /** A flash: as the cover first opens, as it shuts on the light, and softer as the back closes. */
  flare: readonly Key[];
  /** The heading above the gathering book: 1 shown, 0 gone. */
  heading: readonly Key[];
  /** The margin notes, the buttons under the book: 1 shown. */
  reading: readonly Key[];
  /** Where the flying things are: from `gather[0]` to `gather[1]`. */
  gather: readonly [number, number];
  /** The beat at which each spread rests, by spread: where the buttons scroll to. */
  rests: readonly number[];
};

/** How long each part takes, in beats. A phone's are a little shorter. */
const PACE = {
  wide: { open: 0.7, gather: 1.6, close: 0.6, spin: 1.5, reopen: 0.7, firstRest: 0.4, turn: 0.6, rest: 0.4, last: 0.65, tail: 0.5 },
  narrow: { open: 0.6, gather: 1.3, close: 0.5, spin: 1.25, reopen: 0.6, firstRest: 0.3, turn: 0.5, rest: 0.3, last: 0.55, tail: 0.4 },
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
  const openAt = 0.7;
  const openedAt = openAt + pace.open;
  const gatherAt = openedAt - 0.05;
  const gatheredAt = gatherAt + pace.gather;
  const closeAt = gatheredAt - 0.05;
  const shutAt = closeAt + pace.close;
  const spinAt = shutAt + 0.05;
  const spunAt = spinAt + pace.spin;
  // It lies back down as the turn round ends, and opens as it settles.
  const reopenAt = spunAt - pace.spin * 0.12;
  const reopenedAt = reopenAt + pace.reopen;

  const book: Key[] = [
    [0, 0],
    [openAt, 0],
    [openedAt, 1],
    [closeAt, 1],
    [shutAt, 0],
    [reopenAt, 0],
    [reopenedAt, 1],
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
    camera: [
      [0, 0],
      [spinAt, 0],
      [spunAt, 1],
    ],
    pullBack: [
      [0, 0],
      [endAt, 0],
      [closedAt + pace.tail * 0.3, 1],
    ],
    spin: [
      [0, 0],
      [spinAt, 0],
      [spunAt, 1],
    ],
    upright: [
      [0, 0],
      [spinAt - 0.05, 0],
      [spinAt + pace.spin * 0.25, 1],
      [spunAt - pace.spin * 0.25, 1],
      [spunAt, 0],
    ],
    glow: [
      [0, 0],
      [openAt + pace.open * 0.3, 0],
      [openedAt, 0.75],
      [gatherAt + pace.gather * 0.4, 1],
      [closeAt, 0.95],
      [shutAt, 0],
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
      // A softer one as the back cover lands.
      [closedAt - pace.last * 0.25, 0],
      [closedAt - 0.02, 0.45],
      [closedAt + pace.tail * 0.6, 0],
    ],
    heading: [
      [0, 1],
      [spinAt, 1],
      [spinAt + pace.spin * 0.35, 0],
    ],
    reading: [
      [0, 0],
      [reopenAt, 0],
      [reopenedAt, 1],
    ],
    gather: [gatherAt, gatheredAt - pace.gather * 0.06],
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
