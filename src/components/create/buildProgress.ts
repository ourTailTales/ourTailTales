import { chapterPileLabel, placeName, possessive, seasonLabel } from "@/components/create/labels";
import { THEME_OPTIONS, resolveTheme, suggestTheme } from "@/lib/book/design";
import { legacyTheme } from "@/lib/book/design/theme";
import {
  STORY_STOPPED_MESSAGE,
  type StoryClock,
} from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { ThemeId } from "@/types/theme";

/**
 * Everything the "your book is being made" screen says, worked out from the
 * book as it stands.
 *
 * Kept apart from the screen so every sentence on it can be tested against
 * the data it claims to describe: nothing here is invented, rounded up or
 * animated towards. A step is done when the store says it is done, a place is
 * named once the geocoder has named it, and the time left is measured from the
 * chapters actually written so far.
 */

/* ------------------------------ timing ------------------------------ */

/**
 * Chapters written side by side. Mirrors `STORY_CONCURRENCY` in `Funnel`,
 * which is what decides it; this only uses it to say how long is left.
 */
export const WRITERS = 2;

/** What a chapter usually takes, until this book has written one of its own. */
export const CHAPTER_PRIOR_MS = 6_000;

/** What the profile look usually takes. */
export const PROFILE_PRIOR_MS = 3_000;

/** The pause `Funnel` takes before trying a failed chapter once more. */
export const RETRY_PAUSE_MS = 5_000;

/** Putting the pages together once the words are in. */
const BINDING_MS = 1_000;

/* ------------------------------ the album ------------------------------ */

export type AlbumFacts = {
  /** Photographs that can go in the book: usable and not a near-duplicate. */
  count: number;
  /** Of those, how many carry the date the camera wrote. */
  cameraDated: number;
  /** How many carry no date at all, not even the file's own. */
  undated: number;
  firstYear: number | null;
  lastYear: number | null;
  /** How many know where they were taken. */
  withGps: number;
};

export function albumFacts(photos: readonly PhotoAsset[]): AlbumFacts {
  const placeable = photos.filter((photo) => photo.usable && !photo.isDuplicate);
  const years = placeable
    .filter((photo) => photo.dateSource === "exif" && typeof photo.capturedAt === "number")
    .map((photo) => new Date(photo.capturedAt!).getFullYear())
    .filter((year) => Number.isFinite(year))
    .sort((a, b) => a - b);
  return {
    count: placeable.length,
    cameraDated: years.length,
    undated: placeable.filter((photo) => photo.capturedAt === null).length,
    firstYear: years.at(0) ?? null,
    lastYear: years.at(-1) ?? null,
    withGps: placeable.filter(
      (photo) => typeof photo.lat === "number" && typeof photo.lng === "number",
    ).length,
  };
}

/** "Found 214 photos from 2016 to 2023", or what the album could say. */
export function photosLine(facts: AlbumFacts): string {
  const found = `Found ${facts.count} ${facts.count === 1 ? "photo" : "photos"}`;
  if (facts.firstYear !== null && facts.lastYear !== null) {
    return facts.firstYear === facts.lastYear
      ? `${found} from ${facts.firstYear}`
      : `${found} from ${facts.firstYear} to ${facts.lastYear}`;
  }
  // Screenshots, downloads and photos sent over a chat app lose the date the
  // camera wrote. The book still has an order; it is just not the calendar.
  return facts.undated === facts.count
    ? `${found}. They don't say when they were taken, so they stay in the order they came`
    : `${found}. They don't say when they were taken, so we went by the dates on the files`;
}

/* ------------------------------ the run ------------------------------ */

export type BuildInput = {
  petName: string;
  /** The writer is at work (`ai_generating`), rather than the album still being sorted. */
  writing: boolean;
  /** Everything is written and the book is about to be shown. */
  ready: boolean;
  chapters: readonly Chapter[];
  pages: readonly BookPage[];
  meta: BookMeta;
  album: AlbumFacts;
  clock: StoryClock;
};

type ChapterState = "done" | "writing" | "retrying" | "waiting" | "failed" | "gaveUp" | "stopped";

function stateOf(chapter: Chapter, clock: StoryClock, writing: boolean): ChapterState {
  if (chapter.aiStatus === "done") return "done";
  const attempts = clock.attempts[chapter.id] ?? 0;
  if (chapter.aiStatus === "error") {
    if (chapter.aiError === STORY_STOPPED_MESSAGE) return "stopped";
    // The run tries every chapter that failed on its first go once more.
    return writing && attempts < 2 ? "failed" : "gaveUp";
  }
  if (chapter.aiStatus === "pending" && clock.pickedUpAt[chapter.id] !== undefined) {
    return attempts >= 2 ? "retrying" : "writing";
  }
  return "waiting";
}

/** Nothing more will happen to it in this run. */
function settled(state: ChapterState): boolean {
  return state === "done" || state === "gaveUp" || state === "stopped";
}

/**
 * The profile look has been and gone: it came back, or the writer has moved
 * on to the chapters without it (it is awaited first, so a chapter being
 * picked up means it is over).
 */
export function profileSettled(input: Pick<BuildInput, "meta" | "clock" | "chapters">): boolean {
  return (
    Boolean(input.meta.petProfile) ||
    Object.keys(input.clock.pickedUpAt).length > 0 ||
    Object.keys(input.clock.doneAt).length > 0
  );
}

/* ------------------------------ theme ------------------------------ */

export type ThemeChoice = {
  id: ThemeId;
  name: string;
  /** Why the book chose it, in the book's own words; null when the owner did. */
  reason: string | null;
};

export function themeChoice(meta: BookMeta, chapters: readonly Chapter[]): ThemeChoice {
  const id = resolveTheme(meta, chapters);
  const name = THEME_OPTIONS.find((option) => option.id === id)?.name ?? "Garden Party";
  if (meta.themeId || legacyTheme(meta.designId)) return { id, name, reason: null };
  const suggestion = suggestTheme(meta, chapters);
  return { id, name, reason: suggestion.id === id ? suggestion.reason : null };
}

function lowerFirst(text: string): string {
  return text ? text[0]!.toLowerCase() + text.slice(1) : text;
}

/**
 * The theme the book moved to when this chapter was written, or null when it
 * did not move. A chapter's places and scene arrive with its words, and they
 * can tip the book from Garden Party to Seaside Summer; that is worth saying
 * out loud, because the pages on screen change with it.
 */
export function themeShiftFrom(
  meta: BookMeta,
  chapters: readonly Chapter[],
  chapterId: string,
): ThemeChoice | null {
  if (meta.themeId) return null;
  const before = chapters.map((chapter) =>
    chapter.id === chapterId
      ? { ...chapter, scene: undefined, places: [], aiStatus: "pending" as const }
      : chapter,
  );
  const now = themeChoice(meta, chapters);
  return now.reason && themeChoice(meta, before).id !== now.id ? now : null;
}

/** "We chose Garden Party: soft florals suit almost every book." */
export function themeLine(choice: ThemeChoice): string {
  return choice.reason
    ? `We chose ${choice.name}: ${lowerFirst(choice.reason)}.`
    : `It's in ${choice.name}, the look you chose.`;
}

/** Cut at a word, for a line a phone shows in two or three lines. */
export function clip(text: string, max: number): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[,;:]$/, "").trimEnd()}…`;
}

/**
 * What the one look at the pet came back with, in a sentence or two: what
 * they look like, how they come across, and the look the book is in.
 */
export function profileLines(input: Pick<BuildInput, "petName" | "meta" | "chapters">): string[] {
  const name = input.petName.trim() || "Your pet";
  const profile = input.meta.petProfile;
  const lines: string[] = [];
  const appearance = profile?.appearance?.trim();
  if (appearance) lines.push(`${name} looks like ${clip(appearance.replace(/[.]+$/, ""), 110)}.`);
  const vibe = profile?.vibe;
  if (vibe) lines.push(`${name} comes across as ${vibe.personality} and ${vibe.energy}.`);
  const palette = profile?.palettes?.[input.meta.paletteIndex ?? 0];
  const choice = themeChoice(input.meta, input.chapters);
  lines.push(
    palette?.name
      ? `${themeLine(choice)} Colours: ${clip(palette.name, 50)}.`
      : themeLine(choice),
  );
  return lines;
}

/* ------------------------------ steps ------------------------------ */

export type StepState = "done" | "active" | "waiting" | "trouble";

export type BuildStep = {
  id: "photos" | "chapters" | "look" | "writing" | "places" | "binding";
  label: string;
  state: StepState;
  /** What was learned, or what is happening, in plain words. */
  detail: string[];
};

/** Every place the written chapters name, most photographed first within each, in book order. */
export function placesSoFar(chapters: readonly Chapter[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const chapter of chapters) {
    for (const place of chapter.places ?? []) {
      const name = placeName([place]);
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        names.push(name);
      }
    }
  }
  return names;
}

/** "Portland, Cannon Beach, Mount Hood…" */
export function listPlaces(names: readonly string[], max = 3): string {
  return names.length > max ? `${names.slice(0, max).join(", ")}…` : names.join(", ");
}

function photoPagesOf(pages: readonly BookPage[], chapterId: string): BookPage[] {
  return pages.filter((page) => page.chapterId === chapterId && page.kind === "photos");
}

/** "chapter 3", "chapters 3 and 4", "chapters 2, 3 and 5". */
export function chapterList(numbers: readonly number[]): string {
  if (numbers.length === 1) return `chapter ${numbers[0]}`;
  return `chapters ${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;
}

export function buildSteps(input: BuildInput): BuildStep[] {
  const { chapters, clock, writing, ready, album, pages } = input;
  const name = input.petName.trim();
  const states = chapters.map((chapter) => stateOf(chapter, clock, writing));
  const written = states.filter((state) => state === "done").length;
  const allSettled = chapters.length > 0 && states.every(settled);
  const lookSettled = profileSettled(input);

  const steps: BuildStep[] = [
    { id: "photos", label: "Read your photos", state: "done", detail: [`${photosLine(album)}.`] },
  ];

  // Chapters.
  if (chapters.length === 0) {
    steps.push({ id: "chapters", label: "Sorting them into chapters", state: "active", detail: [] });
  } else {
    const dated = album.cameraDated > 0;
    const ranges = dated
      ? chapters.map((chapter) => seasonLabel(chapter.startAt, chapter.endAt)).filter(Boolean)
      : [];
    steps.push({
      id: "chapters",
      label: `Made ${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`,
      state: "done",
      detail: [
        dated
          ? `One for each stretch of ${possessive(name)} life${ranges.length > 0 ? `: ${ranges.join(", ")}` : ""}.`
          : "Without dates to go by, the chapters follow the order the photos came in.",
      ],
    });
  }

  // The look: cover, theme and colours.
  const petLabel = name || "your pet";
  if (!writing && !ready) {
    steps.push({ id: "look", label: `Getting to know ${petLabel}`, state: "waiting", detail: [] });
  } else if (!lookSettled) {
    steps.push({
      id: "look",
      label: `Getting to know ${petLabel}`,
      state: "active",
      detail: ["Looking at a few photos to choose the cover, the book's look and its colours."],
    });
  } else if (input.meta.petProfile) {
    steps.push({ id: "look", label: "Chose the cover and the look", state: "done", detail: profileLines(input) });
  } else {
    const choice = themeChoice(input.meta, chapters);
    steps.push({
      id: "look",
      label: "Chose the cover and the look",
      state: "done",
      detail: [
        `We couldn't get a good look at ${petLabel} this time, so the cover is a favourite from the album. ${themeLine(choice)}`,
      ],
    });
  }

  // The chapters themselves.
  const writingNow = chapters
    .map((chapter, index) => ({ chapter, state: states[index]! }))
    .filter((entry) => entry.state === "writing" || entry.state === "retrying");
  const failing = states.some((state) => state === "failed" || state === "retrying");
  if (ready || allSettled) {
    const captioned = chapters
      .filter((chapter) => chapter.aiStatus === "done")
      .flatMap((chapter) => photoPagesOf(pages, chapter.id))
      .filter((page) => page.caption?.trim() || page.notes?.some((note) => note?.trim())).length;
    const missing = chapters.length - written;
    steps.push({
      id: "writing",
      label: missing > 0 ? `Wrote ${written} of ${chapters.length} chapters` : `Wrote all ${chapters.length} chapters`,
      state: missing > 0 ? "trouble" : "done",
      detail: [
        captioned > 0
          ? `Titles, introductions and captions for ${captioned} ${captioned === 1 ? "page" : "pages"}.`
          : "Titles and introductions for every chapter.",
        ...(missing > 0
          ? [`${missing === 1 ? "One chapter" : `${missing} chapters`} couldn't be written this time. You can try again from the book.`]
          : []),
      ],
    });
  } else if (!writing || !lookSettled) {
    steps.push({ id: "writing", label: "Writing the chapters", state: "waiting", detail: [] });
  } else {
    const detail = [`${written} of ${chapters.length} written.`];
    if (writingNow.length > 0) {
      const aboutPages = writingNow.reduce(
        (sum, entry) => sum + photoPagesOf(pages, entry.chapter.id).length,
        0,
      );
      detail.push(
        `Now writing ${chapterList(writingNow.map((entry) => entry.chapter.index + 1))}: ${
          writingNow.length === 1 ? "a title, an introduction" : "titles, introductions"
        }${aboutPages > 0 ? ` and captions for about ${aboutPages} ${aboutPages === 1 ? "page" : "pages"}` : ""}.`,
      );
    }
    steps.push({
      id: "writing",
      label: "Writing the chapters",
      state: failing ? "trouble" : "active",
      detail,
    });
  }

  // Places, only for an album that knows where it was.
  if (album.withGps > 0) {
    const names = placesSoFar(chapters);
    if (ready || allSettled) {
      steps.push({
        id: "places",
        label: names.length > 0 ? "Named the places" : "Places",
        state: "done",
        detail: [
          names.length > 0
            ? `${names.length} ${names.length === 1 ? "place" : "places"}: ${listPlaces(names)}`
            : "We couldn't name the places this time, so the chapters go by their dates.",
        ],
      });
    } else {
      steps.push({
        id: "places",
        label: "Naming the places",
        state: writing && lookSettled ? "active" : "waiting",
        detail: [
          `${album.withGps} ${album.withGps === 1 ? "photo knows" : "photos know"} where ${
            album.withGps === 1 ? "it was" : "they were"
          } taken.${names.length > 0 ? ` So far: ${listPlaces(names, 4)}` : " Each place is named as its chapter is written."}`,
        ],
      });
    }
  }

  steps.push({
    id: "binding",
    label: ready ? "Your book is ready" : "Putting the book together",
    state: ready ? "done" : allSettled && writing ? "active" : "waiting",
    detail: ready ? [`${written} chapters, ${pages.length + 1} pages.`] : [],
  });

  return steps;
}

/* ------------------------------ chapter rows ------------------------------ */

export type ChapterRow = {
  id: string;
  number: number;
  /** "Summer 2021 · Cannon Beach", or the dates the writer gave it. */
  when: string;
  title: string | null;
  state: ChapterState;
  /** What is happening to it, kindly. */
  note: string;
};

export function chapterRows(input: Pick<BuildInput, "chapters" | "clock" | "writing" | "album">): ChapterRow[] {
  // Without the camera's dates a chapter's "when" is the day the files were
  // copied, which would label every chapter of a lifetime with this autumn.
  const dated = input.album.cameraDated > 0;
  return input.chapters.map((chapter) => {
    const state = stateOf(chapter, input.clock, input.writing);
    const note = {
      done: "Written",
      writing: "Writing…",
      retrying: "Trying this one again…",
      waiting: "Waiting its turn",
      failed: "Didn't come out right. We'll try it once more",
      gaveUp: "Couldn't be written this time. You can try again from the book",
      stopped: "Stopped. You can write it later",
    }[state];
    return {
      id: chapter.id,
      number: chapter.index + 1,
      when: dated ? chapterPileLabel(chapter) || chapter.dateLabel : placeName(chapter.places),
      title: state === "done" ? chapter.title : null,
      state,
      note,
    };
  });
}

/* ------------------------------ the status line ------------------------------ */

/** "Biscuit's book is ready — 5 chapters, 28 pages". */
export function readyLine(input: Pick<BuildInput, "petName" | "chapters" | "pages">): string {
  const name = input.petName.trim();
  const written = input.chapters.filter((chapter) => chapter.aiStatus === "done").length;
  const total = input.chapters.length;
  const chapters = written === total ? `${total} ${total === 1 ? "chapter" : "chapters"}` : `${written} of ${total} chapters`;
  const head = name ? `${possessive(name)} book is ready` : "Your book is ready";
  return `${head} — ${chapters}, ${input.pages.length + 1} pages`;
}

/**
 * The one sentence that says what just happened: what the status line shows
 * and what a screen reader hears. It changes only when something does, never
 * on a timer, so it can be announced without talking over the person.
 */
export function statusLine(input: BuildInput): string {
  const name = input.petName.trim();
  const { chapters, clock, writing } = input;
  if (input.ready) return `${readyLine(input)}.`;
  if (!writing) return `Sorting ${possessive(name)} photos into chapters`;

  const states = chapters.map((chapter) => stateOf(chapter, clock, writing));
  if (chapters.length > 0 && states.every(settled)) {
    const written = states.filter((state) => state === "done").length;
    return written === chapters.length
      ? `All ${chapters.length} chapters are written. Putting the book together.`
      : `${written} of ${chapters.length} chapters are written. Putting the book together.`;
  }

  type Event = { at: number; text: string };
  const events: Event[] = [];
  if (clock.profileAt !== null && input.meta.petProfile) {
    const choice = themeChoice(input.meta, chapters);
    events.push({ at: clock.profileAt, text: `Cover chosen. The book is in ${choice.name}.` });
  }
  chapters.forEach((chapter, index) => {
    const n = chapter.index + 1;
    const state = states[index]!;
    const doneAt = clock.doneAt[chapter.id];
    if (state === "done" && doneAt !== undefined) {
      const written = `Chapter ${n} of ${chapters.length} is written: ${chapter.title}`;
      const shift = themeShiftFrom(input.meta, chapters, chapter.id);
      events.push({
        at: doneAt,
        text: shift ? `${written}. The book is now in ${shift.name}: ${lowerFirst(shift.reason ?? "")}.` : written,
      });
    }
    const failedAt = clock.failedAt[chapter.id];
    if (state === "failed" && failedAt !== undefined) {
      events.push({ at: failedAt, text: `Chapter ${n} didn't come out right. We'll try it once more in a moment.` });
    }
    const pickedUp = clock.pickedUpAt[chapter.id];
    if (state === "retrying" && pickedUp !== undefined) {
      events.push({ at: pickedUp, text: `Trying chapter ${n} again` });
    }
  });
  const latest = events.sort((a, b) => b.at - a.at)[0];
  if (latest) return latest.text;
  if (!profileSettled(input)) {
    return `Getting to know ${name || "your pet"}: choosing the cover and the look`;
  }
  const writingNow = chapters.filter((_, index) => states[index] === "writing").map((chapter) => chapter.index + 1);
  return writingNow.length > 0 ? `Writing ${chapterList(writingNow)}` : "Writing the chapters";
}

/* ------------------------------ time left ------------------------------ */

/**
 * Seconds until the book is written, or null when there is nothing to time.
 *
 * Measured from this book: the average of the chapters it has written so
 * far (a sensible guess until the first one is in), with two being written at
 * a time, each chapter in hand already partly done, and the pause before a
 * failed one is tried again. It moves when the facts move, and only then.
 */
export function estimateSecondsLeft(
  input: Pick<BuildInput, "chapters" | "clock" | "writing" | "meta">,
  now: number,
): number | null {
  const { chapters, clock, writing } = input;
  if (!writing || chapters.length === 0) return null;

  const took = chapters
    .map((chapter) => {
      const done = clock.doneAt[chapter.id];
      const start = clock.pickedUpAt[chapter.id];
      return done !== undefined && start !== undefined && done >= start ? done - start : null;
    })
    .filter((ms): ms is number => ms !== null);
  const average = took.length > 0 ? took.reduce((sum, ms) => sum + ms, 0) / took.length : CHAPTER_PRIOR_MS;

  const lanes: number[] = [];
  let queued = 0;
  let retryPause = 0;
  for (const chapter of chapters) {
    const state = stateOf(chapter, clock, writing);
    if (settled(state)) continue;
    if (state === "writing" || state === "retrying") {
      const elapsed = now - (clock.pickedUpAt[chapter.id] ?? now);
      // A slow one is nearly done, not overdue forever.
      lanes.push(Math.max(average - elapsed, Math.min(average * 0.25, 3_000)));
    } else {
      queued += 1;
      if (state === "failed") retryPause = RETRY_PAUSE_MS;
    }
  }
  while (lanes.length < WRITERS) lanes.push(0);
  lanes.sort((a, b) => a - b);
  for (let index = 0; index < queued; index += 1) {
    lanes[0]! += average;
    lanes.sort((a, b) => a - b);
  }
  const writingLeft = Math.max(...lanes);

  const profileLeft = profileSettled(input)
    ? 0
    : Math.max(1_000, PROFILE_PRIOR_MS - (now - (clock.startedAt ?? now)));

  const total = profileLeft + retryPause + writingLeft + BINDING_MS;
  return Math.max(1, Math.ceil(total / 1000));
}

/** "About 20 seconds left": the shape of the wait, not a stopwatch. */
export function describeTimeLeft(seconds: number): string {
  if (seconds <= 4) return "Almost there";
  if (seconds < 15) return "About 10 seconds left";
  if (seconds < 55) return `About ${Math.round(seconds / 10) * 10} seconds left`;
  if (seconds < 100) return "About a minute left";
  return `About ${Math.round(seconds / 60)} minutes left`;
}

/* ------------------------------ pages ------------------------------ */

export type TrailPage = { key: string; photoId: string | null; ready: boolean };

/**
 * The whole book as a row of little pages, cover first: filled in once its
 * words are written, waiting while they are not.
 */
export function pageTrail(
  input: Pick<BuildInput, "chapters" | "pages" | "meta" | "clock" | "ready" | "writing">,
): TrailPage[] {
  const done = new Set(input.chapters.filter((chapter) => chapter.aiStatus === "done").map((chapter) => chapter.id));
  const allDone = input.chapters.length > 0 && done.size === input.chapters.length;
  const cover = profileSettled(input) || input.ready;
  return [
    { key: "cover", photoId: input.meta.coverPhotoId, ready: cover },
    ...input.pages.map((page) => ({
      key: page.id,
      photoId: page.photoIds[0] ?? null,
      ready:
        page.kind === "title"
          ? cover
          : page.chapterId
            ? done.has(page.chapterId)
            : allDone || input.ready,
    })),
  ];
}

/** A written chapter's first two pages: its opener and its first page of photographs. */
export function chapterSpread(pages: readonly BookPage[], chapterId: string): BookPage[] {
  const own = pages.filter((page) => page.chapterId === chapterId);
  const opener = own.find((page) => page.kind === "chapter-opener");
  const first = own.find((page) => page.kind === "photos");
  return [opener, first].filter((page): page is BookPage => Boolean(page));
}

/** Written chapters in the order they were finished in this run. */
export function finishedOrder(chapters: readonly Chapter[], clock: StoryClock): string[] {
  return chapters
    .filter((chapter) => chapter.aiStatus === "done" && clock.doneAt[chapter.id] !== undefined)
    .sort((a, b) => clock.doneAt[a.id]! - clock.doneAt[b.id]!)
    .map((chapter) => chapter.id);
}

/* ------------------------------ the trail of places ------------------------------ */

export type TrailStop = {
  x: number;
  y: number;
  /** The place name, once a chapter that went there is written. */
  label: string | null;
  /** The year the first of its chapters starts in, when the camera said. */
  year: number | null;
  /** 1-based chapter numbers that happened here, in a row. */
  chapters: number[];
  written: boolean;
  /** Which row of the trail it sits on, from 0. */
  row: number;
};

export type PlaceTrail = {
  width: number;
  height: number;
  /** In the order the chapters visit them. */
  stops: TrailStop[];
};

/** Roughly a couple of kilometres: closer than this is the same place. */
const SAME_PLACE_DEGREES = 0.03;

const TRAIL_WIDTH = 320;
const TRAIL_PAD = 42;
const ROW_HEIGHT = 84;
const PER_ROW = 4;

/**
 * Where the book goes, as a little trail: one stop for each stretch of the
 * book spent in one place, in chapter order, snaking across the card.
 *
 * Stylised on purpose. A real map of a dog who lived in Oregon and holidayed
 * once in California is a crowd of labels in one corner; a trail reads at a
 * glance on a phone and says the thing that matters, which is the order of a
 * life. Which chapters are in one place is worked out from the photographs'
 * own locations, in the browser; the names are the ones the geocoder already
 * gave the written chapters. Null when no chapter knows where it was.
 */
export function placeTrail(
  chapters: readonly Chapter[],
  photos: ReadonlyMap<string, PhotoAsset>,
): PlaceTrail | null {
  type Leg = { lat: number; lng: number; chapters: Chapter[] };
  const legs: Leg[] = [];
  for (const chapter of chapters) {
    const located = chapter.candidateIds
      .map((id) => photos.get(id))
      .filter((photo): photo is PhotoAsset => typeof photo?.lat === "number" && typeof photo?.lng === "number");
    if (located.length === 0) continue;
    const lat = located.reduce((sum, photo) => sum + photo.lat!, 0) / located.length;
    const lng = located.reduce((sum, photo) => sum + photo.lng!, 0) / located.length;
    const last = legs.at(-1);
    if (last && Math.hypot(last.lat - lat, last.lng - lng) < SAME_PLACE_DEGREES) {
      last.chapters.push(chapter);
    } else {
      legs.push({ lat, lng, chapters: [chapter] });
    }
  }
  if (legs.length === 0) return null;

  const rows = Math.ceil(legs.length / PER_ROW);
  const perRow = Math.ceil(legs.length / rows);
  const stops = legs.map((leg, index) => {
    const row = Math.floor(index / perRow);
    const inRow = Math.min(perRow, legs.length - row * perRow);
    const column = index % perRow;
    // Left to right, then back again: a trail, not a table.
    const slot = row % 2 === 0 ? column : inRow - 1 - column;
    const span = TRAIL_WIDTH - TRAIL_PAD * 2;
    const x = inRow === 1 ? TRAIL_WIDTH / 2 : TRAIL_PAD + (span * slot) / (inRow - 1);
    const named = leg.chapters.find((chapter) => chapter.aiStatus === "done" && placeName(chapter.places));
    const first = leg.chapters[0]!;
    return {
      x: round(x),
      y: round(24 + row * ROW_HEIGHT + (index % 2 === 0 ? 0 : 10)),
      label: named ? placeName(named.places) : null,
      year: first.startAt === null ? null : new Date(first.startAt).getFullYear(),
      chapters: leg.chapters.map((chapter) => chapter.index + 1),
      written: leg.chapters.some((chapter) => chapter.aiStatus === "done"),
      row,
    };
  });
  return { width: TRAIL_WIDTH, height: rows * ROW_HEIGHT + 8, stops };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * A hand-drawn-looking path through the stops: a gentle bow between two on
 * one row, a wide swing round the edge of the card down to the next row.
 */
export function trailPath(trail: PlaceTrail): string {
  const points = trail.stops;
  if (points.length < 2) return "";
  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!;
    const to = points[index]!;
    if (from.row === to.row) {
      const bow = index % 2 === 0 ? 14 : -14;
      path += ` Q ${round((from.x + to.x) / 2)} ${round((from.y + to.y) / 2 + bow)} ${to.x} ${to.y}`;
    } else {
      const edge = from.x > trail.width / 2 ? trail.width - 4 : 4;
      path += ` C ${edge} ${from.y} ${edge} ${to.y} ${to.x} ${to.y}`;
    }
  }
  return path;
}

/** A place name in at most two lines, broken where it already has a space or a hyphen. */
export function labelLines(name: string, max = 12): string[] {
  if (name.length <= max) return [name];
  const breaks = [...name.matchAll(/[ -]/g)].map((match) => match.index!);
  const middle = name.length / 2;
  const at = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  if (at === undefined) return [name];
  const keepHyphen = name[at] === "-";
  return [name.slice(0, keepHyphen ? at + 1 : at), name.slice(at + 1)];
}
