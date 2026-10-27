import {
  compareChronologically,
  hammingHex,
  selectablePhotos,
} from "@/lib/photo/dedupe";
import {
  BASE_CHAPTERS,
  DEFAULT_CHAPTER_CAP,
  MIN_PHOTOS_PER_CHAPTER,
  PHOTOS_PER_CHAPTER_TARGET,
  maxSupportedChapters,
} from "@/lib/pricing";
import { photoFactsOf, planPages } from "@/lib/book/page-plan";
import { knownDates } from "@/lib/photo/dates";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

const TIME_WEIGHT = 0.65;
const DISTANCE_WEIGHT = 0.35;

/** Never select more than the configured 30-photo chapter maximum. */
const SELECTION_TARGET = PHOTOS_PER_CHAPTER_TARGET.max;

/** dHash distance under which a photo adds nothing new to the chapter. */
const REDUNDANT_BITS = 12;

/**
 * Builds the chapter timeline deterministically. The AI never decides
 * chronology; it only names and summarizes what this produces.
 */
export function proposeChapters(
  photos: PhotoAsset[],
  chapterCount: number,
  options: {
    /**
     * Photographs no chapter may open on: the cover, which the title page
     * prints too, so a chapter opening on it shows the same picture twice.
     */
    avoid?: readonly (string | null | undefined)[];
  } = {},
): Chapter[] {
  const ordered = selectablePhotos(photos).sort(compareChronologically);
  if (ordered.length === 0 || chapterCount < 1) return [];

  const segments = splitIntoSegments(ordered, chapterCount);
  const avoid = new Set(options.avoid?.filter((id): id is string => Boolean(id)));
  let previousHero: PhotoAsset | undefined;

  return segments.map((segment, index) => {
    const selected = selectRepresentatives(segment, SELECTION_TARGET);
    const hero = pickHero(selected, { avoid, previous: previousHero });
    previousHero = hero;
    // The chapter's dates as the book may print them: the camera's, never
    // the files' own. The files' dates still ordered and grouped the album
    // above; a chapter mostly without the camera's has no date at all.
    const known = knownDates(segment);
    const startAt = known?.startAt ?? null;
    const endAt = known?.endAt ?? null;

    return {
      id: `chapter-${index + 1}`,
      index,
      photoIds: selected.map((photo) => photo.id),
      // Grouped by when and where they were taken until the chapter is
      // written, at which point the model's own grouping replaces this.
      pagePlan: planPages(
        selected.filter((photo) => photo.id !== hero?.id).map(photoFactsOf),
      ),
      candidateIds: segment.map((photo) => photo.id),
      startAt,
      endAt,
      title: `Chapter ${index + 1}`,
      dateLabel: formatDateLabel(startAt, endAt),
      blurb: "",
      places: [],
      heroPhotoId: hero?.id ?? null,
      aiStatus: "idle",
    };
  });
}

/**
 * A gap long enough to be a different part of the animal's life.
 *
 * A fortnight with no pictures at all is not a quiet week in the same outing;
 * it is the album moving on. Shorter than this and a chapter break falls in
 * the middle of a holiday.
 */
export const SEAM_DAYS = 14;

/**
 * A gap in distance that is a seam however short the gap in time is.
 *
 * Seams were read off the calendar alone, which misses the most obvious
 * chapter break an album has: the week away. A fortnight in another country,
 * photographed every day, has no quiet fortnight anywhere in it, so it was
 * folded into the same chapter as the garden it left and came back to — the
 * one stretch of the album with an obvious story of its own, told as part of
 * somebody's spring.
 *
 * Seventy-five kilometres is far enough that it cannot be the next street or
 * the usual park, and near enough to catch a weekend away. Photographs with
 * no coordinates give zero here and are decided on their dates alone, exactly
 * as before.
 */
export const SEAM_KM = 75;

/**
 * How many chapters this album is actually made of.
 *
 * Every book came out at exactly five chapters, whatever was dropped in: the
 * recommendation asked for `min(5, photos / 15)` and was then clamped up to a
 * floor of five, so the two bounds met at five and nothing in between could
 * ever be returned. A hundred photographs spanning four years came out as five
 * chapters of twenty, which is not the shape of those four years.
 *
 * The album says how many it holds. Consecutive photographs a fortnight or
 * more apart are a seam — the camera stopped and started again — and the
 * stretches between the seams are the periods this animal's life actually
 * falls into. Stretches too thin to fill a chapter are folded into the one
 * before them, so a single stray picture between two holidays does not become
 * a chapter of its own.
 *
 * Then the bounds, which are the product's rather than the album's: never
 * fewer than the base book, never more than the photographs can fill at five
 * to a chapter, never more than the printer's cap. An album with no dates at
 * all — no EXIF, nothing — has no seams to find and comes out at the base.
 */
export function chaptersForAlbum(photos: PhotoAsset[]): number {
  return albumChapterRange(photos).recommended;
}

export type ChapterRange = {
  /** What the book is proposed at, and what the price is quoted from. */
  recommended: number;
  /** Everything the album has periods for, if the customer wants it all. */
  available: number;
  /** The fewest this album can be made into, which is the base book. */
  least: number;
};

/**
 * How long this album's book should be, and how long it could be.
 *
 * Two numbers rather than one, because they answer different questions. The
 * album's periods decide what is *available*; `DEFAULT_CHAPTER_CAP` decides
 * what is *proposed*, because a two-hundred-outing camera roll has fifty
 * chapters in it and quoting $274 unasked is an ambush rather than an offer.
 * Past the cap the longer book is offered in words and taken deliberately.
 */
export function albumChapterRange(photos: PhotoAsset[]): ChapterRange {
  const ordered = selectablePhotos(photos).sort(compareChronologically);
  const supported = maxSupportedChapters(ordered.length);
  const base = { recommended: BASE_CHAPTERS, available: BASE_CHAPTERS, least: BASE_CHAPTERS };
  if (ordered.length === 0) return base;

  const periods = runsBetweenSeams(ordered).length;
  const available = Math.min(Math.max(periods, BASE_CHAPTERS), supported);
  return {
    recommended: Math.min(available, DEFAULT_CHAPTER_CAP),
    available,
    least: BASE_CHAPTERS,
  };
}

/**
 * The album split at its seams, with runs too thin to be a chapter folded
 * back into the one before them.
 */
function runsBetweenSeams(ordered: PhotoAsset[]): number[] {
  const runs: number[] = [];
  let run = 0;

  ordered.forEach((photo, index) => {
    const previous = ordered[index - 1];
    if (previous && isSeam(previous, photo)) {
      runs.push(run);
      run = 0;
    }
    run += 1;
  });
  if (run > 0) runs.push(run);

  // Runs are gathered until there are enough photographs for a chapter, and
  // then a new one is started. Folding every short run into the one before it
  // instead would put a whole album of brief outings into a single chapter:
  // thirty visits of two photographs are not one period, they are ten
  // chapters of six.
  const kept: number[] = [];
  for (const size of runs) {
    const open = kept.at(-1);
    if (open !== undefined && open < MIN_PHOTOS_PER_CHAPTER) {
      kept[kept.length - 1] = open + size;
    } else {
      kept.push(size);
    }
  }

  // A last run still short of a chapter joins the one before it rather than
  // printing a thin page at the end of the book.
  if (kept.length > 1 && kept.at(-1)! < MIN_PHOTOS_PER_CHAPTER) {
    const short = kept.pop()!;
    kept[kept.length - 1] += short;
  }
  return kept;
}

/** The camera stopped and started again: a long quiet, or a long way. */
function isSeam(previous: PhotoAsset, photo: PhotoAsset): boolean {
  return daysBetween(previous, photo) >= SEAM_DAYS || kmBetween(previous, photo) >= SEAM_KM;
}

/* -------------------------------- boundaries -------------------------------- */

function splitIntoSegments(
  ordered: PhotoAsset[],
  chapterCount: number,
): PhotoAsset[][] {
  const floor = Math.max(
    1,
    Math.min(MIN_PHOTOS_PER_CHAPTER, Math.floor(ordered.length / chapterCount)),
  );

  const breakpoints = pickBreakpoints(ordered, chapterCount, floor);
  const segments =
    breakpoints.length === chapterCount - 1
      ? sliceAt(ordered, breakpoints)
      : evenSegments(ordered, chapterCount);

  // A chapter thinner than the floor would produce padded or empty pages.
  if (segments.some((segment) => segment.length < floor)) {
    return evenSegments(ordered, chapterCount);
  }
  return segments;
}

/**
 * How much an uneven split costs, against the strength of the seams it is
 * cut at (each worth up to 1).
 *
 * Taking the strongest seams one by one made sense of every album with one
 * kind of break, and none of an album with two. A long drive scores high on
 * distance at every stop, so a road trip, a summer visit and a lake week
 * took the four cuts of a five-chapter book between them, and the months at
 * home either side went into two chapters of seventeen photographs each:
 * a first chapter that ran from the sofa through the woods to the snow, and
 * a last one that went from the car to the prairie to a new house — written,
 * as it had to be, about the weather. Balance is a tie-breaker between
 * seams of about the same strength, never a reason to cut a run of one day.
 */
const BALANCE_WEIGHT = 0.3;

/** How many of the strongest seams the split chooses among. */
const CANDIDATE_SEAMS = 60;

/**
 * Scores every adjacent pair by time gap and location change, then chooses
 * the set of breaks that together are strongest, less a cost for leaving
 * chapters much bigger or smaller than the rest, and that still leave every
 * chapter above the floor.
 */
function pickBreakpoints(
  ordered: PhotoAsset[],
  chapterCount: number,
  floor: number,
): number[] {
  const wanted = chapterCount - 1;
  if (wanted <= 0) return [];

  const gaps = ordered.slice(0, -1).map((photo, index) => {
    const next = ordered[index + 1];
    return {
      /** Break happens between index and index + 1. */
      at: index + 1,
      days: daysBetween(photo, next),
      km: kmBetween(photo, next),
    };
  });

  const maxLogDays = Math.max(...gaps.map((gap) => Math.log1p(gap.days)), 1e-6);
  const maxLogKm = Math.max(...gaps.map((gap) => Math.log1p(gap.km)), 1e-6);

  const candidates = gaps
    .map((gap) => ({
      at: gap.at,
      score:
        (Math.log1p(gap.days) / maxLogDays) * TIME_WEIGHT +
        (Math.log1p(gap.km) / maxLogKm) * DISTANCE_WEIGHT,
    }))
    // The strongest seams, then in album order; a tie keeps the earlier one.
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, Math.max(CANDIDATE_SEAMS, wanted * 4))
    .sort((a, b) => a.at - b.at);

  const total = ordered.length;
  const average = total / chapterCount;
  const unevenness = (size: number): number => BALANCE_WEIGHT * ((size - average) / average) ** 2;

  // best[j][c]: the most a split with j + 1 cuts, the last at candidate c,
  // is worth so far; from[j][c] the cut before it.
  const best: number[][] = [];
  const from: number[][] = [];
  for (let j = 0; j < wanted; j += 1) {
    best.push(new Array<number>(candidates.length).fill(-Infinity));
    from.push(new Array<number>(candidates.length).fill(-1));
    candidates.forEach((cut, c) => {
      if (j === 0) {
        if (cut.at >= floor) best[0]![c] = cut.score - unevenness(cut.at);
        return;
      }
      for (let p = 0; p < c; p += 1) {
        const size = cut.at - candidates[p]!.at;
        if (size < floor || best[j - 1]![p] === -Infinity) continue;
        const value = best[j - 1]![p]! + cut.score - unevenness(size);
        if (value > best[j]![c]!) {
          best[j]![c] = value;
          from[j]![c] = p;
        }
      }
    });
  }

  let last = -1;
  let top = -Infinity;
  candidates.forEach((cut, c) => {
    const rest = total - cut.at;
    const value = best[wanted - 1]![c]!;
    if (rest < floor || value === -Infinity) return;
    if (value - unevenness(rest) > top) {
      top = value - unevenness(rest);
      last = c;
    }
  });
  if (last === -1) return [];

  const accepted: number[] = [];
  for (let j = wanted - 1, c = last; j >= 0 && c !== -1; j -= 1) {
    accepted.unshift(candidates[c]!.at);
    c = from[j]![c]!;
  }
  return accepted.length === wanted ? accepted : [];
}

function sliceAt(ordered: PhotoAsset[], breakpoints: number[]): PhotoAsset[][] {
  const bounds = [0, ...breakpoints, ordered.length];
  const segments: PhotoAsset[][] = [];
  for (let i = 0; i < bounds.length - 1; i += 1) {
    segments.push(ordered.slice(bounds[i], bounds[i + 1]));
  }
  return segments;
}

function evenSegments(ordered: PhotoAsset[], count: number): PhotoAsset[][] {
  const segments: PhotoAsset[][] = [];
  const base = Math.floor(ordered.length / count);
  let remainder = ordered.length % count;
  let cursor = 0;

  for (let i = 0; i < count; i += 1) {
    const size = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    segments.push(ordered.slice(cursor, cursor + size));
    cursor += size;
  }
  return segments;
}

/* ------------------------------- representatives ------------------------------ */

/**
 * How close together two photographs have to be to be the same occasion: the
 * same day out, the same visit, the same afternoon in the garden.
 *
 * Shorter and less far than a chapter seam, because this divides the inside
 * of a chapter rather than the album. A day is the unit an owner thinks in
 * ("the day at the lake"), and twenty-five kilometres separates a trip out
 * from the usual streets without splitting a walk in half.
 */
const OCCASION_HOURS = 20;
const OCCASION_KM = 25;

/**
 * Picks the photos that actually get placed.
 *
 * By occasion, not by the calendar. Even slices of a chapter's span sound
 * fair and are not: a chapter holding one heavily photographed weekend and
 * eight quiet visits gives the weekend a single slice — it is short — and
 * spreads the other twenty-nine over the empty months around it, so the two
 * days the album is really about come out as one picture. Worse, a visit
 * that falls entirely inside one slice competes with the whole slice and can
 * be left out of the book altogether.
 *
 * So the chapter is split where it actually breaks — a day apart, or a drive
 * away — and the places are shared out between those occasions: one each
 * first, so nothing the owner photographed is missing from the chapter, and
 * the rest by how much of the chapter each occasion is. Within an occasion
 * the picks are spread across it and chosen on quality, and the top-up pass
 * then favors quality, fresh content, and orientation variety as before.
 */
export function selectRepresentatives(
  segment: PhotoAsset[],
  target: number,
): PhotoAsset[] {
  if (segment.length <= target) return [...segment];

  const occasions = occasionsIn(segment);
  const quota = shareOut(
    occasions.map((occasion) => occasion.length),
    target,
  );

  const picked: PhotoAsset[] = [];
  const pickedIds = new Set<string>();

  occasions.forEach((occasion, index) => {
    for (const photo of bestSpread(occasion, quota[index] ?? 0)) {
      if (pickedIds.has(photo.id)) continue;
      picked.push(photo);
      pickedIds.add(photo.id);
    }
  });

  if (picked.length < target) {
    const remaining = segment.filter((photo) => !pickedIds.has(photo.id));
    remaining.sort(
      (a, b) => topUpScore(b, picked) - topUpScore(a, picked),
    );
    for (const photo of remaining) {
      if (picked.length >= target) break;
      picked.push(photo);
      pickedIds.add(photo.id);
    }
  }

  return picked.sort(compareChronologically);
}

/** The chapter split where it breaks: a day apart, or a drive away. */
function occasionsIn(segment: PhotoAsset[]): PhotoAsset[][] {
  const occasions: PhotoAsset[][] = [];
  for (const photo of segment) {
    const open = occasions.at(-1);
    const previous = open?.at(-1);
    const broke =
      previous !== undefined &&
      (daysBetween(previous, photo) * 24 >= OCCASION_HOURS ||
        kmBetween(previous, photo) >= OCCASION_KM);
    if (!open || broke) occasions.push([photo]);
    else open.push(photo);
  }
  return occasions;
}

/**
 * How many of the chapter's places each occasion gets.
 *
 * One each to start with, largest first, so an occasion is only left out
 * altogether when there are more occasions than places in the chapter. The
 * rest go by highest averages — an occasion with twice the photographs earns
 * its second place before one with half of them earns its first — and an
 * occasion never gets more places than it has photographs.
 */
function shareOut(sizes: readonly number[], target: number): number[] {
  const quota = sizes.map(() => 0);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  let left = Math.min(target, total);

  const biggestFirst = sizes
    .map((size, index) => ({ size, index }))
    .sort((a, b) => b.size - a.size || a.index - b.index);
  for (const { index } of biggestFirst) {
    if (left === 0) break;
    quota[index] = 1;
    left -= 1;
  }

  while (left > 0) {
    let best = -1;
    let bestClaim = -Infinity;
    for (let index = 0; index < sizes.length; index += 1) {
      if (quota[index]! >= sizes[index]!) continue;
      const claim = sizes[index]! / (quota[index]! + 1);
      if (claim > bestClaim) {
        bestClaim = claim;
        best = index;
      }
    }
    if (best === -1) break;
    quota[best]! += 1;
    left -= 1;
  }
  return quota;
}

/** The best `count` of one occasion, spread across the time it covers. */
function bestSpread(occasion: PhotoAsset[], count: number): PhotoAsset[] {
  if (count <= 0) return [];
  if (occasion.length <= count) return [...occasion];
  return binByTime(occasion, count).flatMap((bin) =>
    bin.length === 0
      ? []
      : [
          bin.reduce((winner, photo) =>
            photo.qualityScore > winner.qualityScore ? photo : winner,
          ),
        ],
  );
}

function binByTime(segment: PhotoAsset[], binCount: number): PhotoAsset[][] {
  const bins: PhotoAsset[][] = Array.from({ length: binCount }, () => []);
  const dated = segment
    .map((photo) => photo.capturedAt)
    .filter((value): value is number => value !== null);

  const first = dated.at(0) ?? null;
  const last = dated.at(-1) ?? null;
  const span = first !== null && last !== null ? last - first : 0;

  segment.forEach((photo, index) => {
    const bin =
      span > 0 && photo.capturedAt !== null
        ? Math.min(
            binCount - 1,
            Math.floor(((photo.capturedAt - first!) / span) * binCount),
          )
        : Math.min(
            binCount - 1,
            Math.floor((index / segment.length) * binCount),
          );
    bins[bin].push(photo);
  });

  return bins;
}

function topUpScore(photo: PhotoAsset, picked: PhotoAsset[]): number {
  let score = photo.qualityScore;

  const redundant = picked.some(
    (other) => hammingHex(photo.dHash, other.dHash) <= REDUNDANT_BITS,
  );
  if (redundant) score -= 0.35;

  const sameOrientation = picked.filter(
    (other) => other.orientation === photo.orientation,
  ).length;
  const share = picked.length > 0 ? sameOrientation / picked.length : 0;
  if (share > 0.7) score -= 0.12;

  if (photo.lat !== undefined) {
    const nearby = picked.filter(
      (other) => other.lat !== undefined && kmBetween(photo, other) < 0.25,
    ).length;
    if (nearby >= 3) score -= 0.1;
  }

  return score;
}

/** The opener slot is landscape, so a strong landscape photo wins ties. */
/**
 * The photograph a chapter opens on.
 *
 * The album knows nothing about what is in a photograph beyond how sharp and
 * well exposed it is, so this picks on that, and the writer — which sees
 * every photograph of the chapter — may name a better one when the chapter is
 * written (`StoryDraft.opener`). What this can make sure of is what it must
 * never pick: the cover, which the title page prints on the page before the
 * first opener; and the previous chapter's opener or a near copy of it —
 * the same scene shot twice either side of a chapter break opens two chapters
 * on one picture.
 */
export function pickHero(
  selected: readonly PhotoAsset[],
  options: { avoid?: ReadonlySet<string>; previous?: PhotoAsset } = {},
): PhotoAsset | undefined {
  if (selected.length === 0) return undefined;
  const allowed = selected.filter(
    (photo) =>
      !options.avoid?.has(photo.id) &&
      !(options.previous && (photo.id === options.previous.id || nearCopy(photo, options.previous))),
  );
  // A chapter of nothing but the cover and its near copies still needs an opener.
  const pool = allowed.length > 0 ? allowed : selected;
  return pool.reduce((winner, photo) => (heroScore(photo) > heroScore(winner) ? photo : winner));
}

function heroScore(photo: PhotoAsset): number {
  return photo.qualityScore + (photo.orientation === "landscape" ? 0.08 : 0);
}

function nearCopy(a: PhotoAsset, b: PhotoAsset): boolean {
  return Boolean(a.dHash && b.dHash) && hammingHex(a.dHash, b.dHash) <= REDUNDANT_BITS;
}

/**
 * The cover a book starts with before anybody chooses one: the best
 * photograph of the album that opens no chapter, so the title page and the
 * first chapter's opener are two different pictures.
 */
export function pickCover(photos: readonly PhotoAsset[], chapters: readonly Chapter[]): string | null {
  const heroes = new Set(chapters.map((chapter) => chapter.heroPhotoId).filter(Boolean));
  const inBook = new Set(chapters.flatMap((chapter) => chapter.photoIds));
  const candidates = selectablePhotos([...photos]).filter(
    (photo) => inBook.has(photo.id) && !heroes.has(photo.id),
  );
  if (candidates.length === 0) return chapters[0]?.heroPhotoId ?? null;
  return candidates.reduce((winner, photo) => (heroScore(photo) > heroScore(winner) ? photo : winner)).id;
}

/* ---------------------------------- geometry --------------------------------- */

export function daysBetween(a: PhotoAsset, b: PhotoAsset): number {
  if (a.capturedAt === null || b.capturedAt === null) return 0;
  return Math.abs(b.capturedAt - a.capturedAt) / 86_400_000;
}

export function kmBetween(
  a: Pick<PhotoAsset, "lat" | "lng">,
  b: Pick<PhotoAsset, "lat" | "lng">,
): number {
  if (
    a.lat === undefined ||
    a.lng === undefined ||
    b.lat === undefined ||
    b.lng === undefined
  ) {
    return 0;
  }

  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function formatDateLabel(
  startAt: number | null,
  endAt: number | null,
): string {
  if (startAt === null) return "";
  const startYear = new Date(startAt).getFullYear();
  const endYear = endAt !== null ? new Date(endAt).getFullYear() : startYear;
  return startYear === endYear ? `${startYear}` : `${startYear}–${endYear}`;
}
