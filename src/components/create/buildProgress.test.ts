import { describe, expect, it } from "vitest";

import {
  CHAPTER_PRIOR_MS,
  albumFacts,
  buildSteps,
  chapterList,
  chapterRows,
  chapterSpread,
  clip,
  coverShown,
  describeTimeLeft,
  estimateSecondsLeft,
  finishedOrder,
  listPlaces,
  pageTrail,
  photosLine,
  placeTrail,
  placesSoFar,
  profileLines,
  readyLine,
  statusLine,
  themeChoice,
  labelLines,
  trailPath,
  type BuildInput,
} from "@/components/create/buildProgress";
import {
  EMPTY_STORY_CLOCK,
  STORY_STOPPED_MESSAGE,
  clockFor,
  type StoryClock,
} from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter, PlaceLabel } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { PetProfile } from "@/types/story";

// Midday, so the day (and year) is the same in every time zone the tests run in.
const at = (iso: string): number => new Date(`${iso}T12:00:00Z`).getTime();

function photo(id: string, patch: Partial<PhotoAsset> = {}): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 1000,
    capturedAt: at("2019-06-01"),
    dateSource: "exif",
    width: 1200,
    height: 900,
    orientation: "landscape",
    qualityScore: 0.8,
    dHash: "0",
    fingerprint: id,
    usable: true,
    isDuplicate: false,
    thumbUrl: `blob:${id}`,
    ...patch,
  };
}

function chapter(index: number, patch: Partial<Chapter> = {}): Chapter {
  return {
    id: `chapter-${index + 1}`,
    index,
    photoIds: [`p${index}a`, `p${index}b`],
    candidateIds: [`p${index}a`, `p${index}b`],
    startAt: at(`${2016 + index}-03-01`),
    endAt: at(`${2017 + index}-02-01`),
    title: `Chapter ${index + 1}`,
    dateLabel: `${2016 + index}`,
    blurb: "",
    places: [],
    heroPhotoId: `p${index}a`,
    aiStatus: "pending",
    ...patch,
  };
}

const PROFILE: PetProfile = {
  appearance: "a golden retriever with a soft caramel coat and one ear that never quite stands up",
  accessories: [{ item: "collar", color: "red" }],
  motifs: ["tennis balls"],
  palettes: [
    {
      name: "Golden coat, red collar",
      reason: "Her coat and her collar.",
      paper: "#fbf6ec",
      ink: "#3b2a20",
      accent: "#c0392b",
      tape: ["#f2c6b4"],
      scraps: ["#f6e3c3"],
      doodle: "#c0392b",
    },
  ],
  vibe: { personality: "sweet", energy: "lively", suggestedTheme: "garden" },
};

const META: BookMeta = {
  petName: "Biscuit",
  birthYear: "",
  deathYear: "",
  coverPhotoId: "p0a",
  species: "dog",
};

/** The book as it is once its cover has been shown: its own look pinned in. */
const PINNED: BookMeta = {
  ...META,
  petProfile: PROFILE,
  themeId: "garden",
  themePick: { id: "garden", reason: "Soft florals suit almost every book" },
};

function pagesFor(chapters: Chapter[], perChapter = 3): BookPage[] {
  const pages: BookPage[] = [{ id: "page-title", kind: "title", pageNumber: 1, layoutId: null, photoIds: ["p0a"] }];
  for (const entry of chapters) {
    pages.push({
      id: `page-opener-${entry.id}`,
      kind: "chapter-opener",
      pageNumber: pages.length + 1,
      layoutId: "chapter-opener",
      photoIds: [entry.heroPhotoId ?? ""],
      chapterId: entry.id,
      chapterIndex: entry.index,
    });
    for (let page = 0; page < perChapter; page += 1) {
      pages.push({
        id: `page-${entry.id}-${page}`,
        kind: "photos",
        pageNumber: pages.length + 1,
        layoutId: null,
        photoIds: [entry.photoIds[1] ?? ""],
        chapterId: entry.id,
        chapterIndex: entry.index,
        chapterPageIndex: page,
        ...(entry.aiStatus === "done" ? { caption: "Ears up" } : {}),
      });
    }
  }
  pages.push({ id: "page-closing", kind: "closing", pageNumber: pages.length + 1, layoutId: null, photoIds: [] });
  return pages;
}

function input(patch: Partial<BuildInput> & { chapters: Chapter[] }): BuildInput {
  return {
    petName: "Biscuit",
    writing: true,
    ready: false,
    pages: pagesFor(patch.chapters),
    meta: META,
    album: { count: 214, cameraDated: 214, undated: 0, firstYear: 2016, lastYear: 2023, withGps: 120 },
    clock: { ...EMPTY_STORY_CLOCK, startedAt: 1_000 },
    ...patch,
  };
}

function clockOf(events: [string, Chapter["aiStatus"], number][], base: StoryClock = { ...EMPTY_STORY_CLOCK, startedAt: 0 }): StoryClock {
  return events.reduce((clock, [id, status, now]) => clockFor(clock, id, status, now), base);
}

describe("clockFor", () => {
  it("times a chapter from when the writer picks it up", () => {
    const clock = clockOf([
      ["chapter-1", "pending", 100],
      ["chapter-1", "done", 5_100],
    ]);
    expect(clock.pickedUpAt["chapter-1"]).toBe(100);
    expect(clock.doneAt["chapter-1"]).toBe(5_100);
    expect(clock.attempts["chapter-1"]).toBe(1);
  });

  it("counts a second pick-up as a retry", () => {
    const clock = clockOf([
      ["chapter-2", "pending", 100],
      ["chapter-2", "error", 900],
      ["chapter-2", "pending", 6_000],
    ]);
    expect(clock.attempts["chapter-2"]).toBe(2);
    expect(clock.failedAt["chapter-2"]).toBe(900);
  });
});

describe("the album", () => {
  it("says how many photos and the years they span", () => {
    const facts = albumFacts([
      photo("a", { capturedAt: at("2016-05-01"), lat: 45.5, lng: -122.6 }),
      photo("b", { capturedAt: at("2023-01-01") }),
      photo("c", { isDuplicate: true }),
      photo("d", { usable: false }),
    ]);
    expect(facts).toMatchObject({ count: 2, firstYear: 2016, lastYear: 2023, withGps: 1 });
    expect(photosLine(facts)).toBe("Found 2 photos from 2016 to 2023");
  });

  it("does not claim years the camera never wrote", () => {
    const facts = albumFacts([
      photo("a", { dateSource: "lastModified", capturedAt: at("2026-10-01") }),
      photo("b", { dateSource: "lastModified", capturedAt: at("2026-10-01") }),
    ]);
    expect(facts.firstYear).toBeNull();
    expect(photosLine(facts)).toBe(
      "Found 2 photos. They don't say when they were taken, so the book leaves dates off its pages",
    );
    expect(photosLine({ ...facts, undated: 2 })).toContain("stay in the order they came");
  });

  it("says one year once", () => {
    expect(photosLine({ count: 1, cameraDated: 1, undated: 0, firstYear: 2020, lastYear: 2020, withGps: 0 })).toBe(
      "Found 1 photo from 2020",
    );
  });
});

describe("buildSteps", () => {
  it("ticks off what is done and says what was learned", () => {
    const chapters = [0, 1, 2, 3, 4].map((index) => chapter(index));
    const steps = buildSteps(input({ chapters, writing: false }));
    expect(steps.map((step) => [step.id, step.state])).toEqual([
      ["photos", "done"],
      ["chapters", "done"],
      ["look", "waiting"],
      ["writing", "waiting"],
      ["places", "waiting"],
      ["binding", "waiting"],
    ]);
    expect(steps[0]!.detail[0]).toBe("Found 214 photos from 2016 to 2023.");
    expect(steps[1]!.label).toBe("Made 5 chapters");
    expect(steps[1]!.detail[0]).toMatch(/^One for each stretch of Biscuit’s life: 2016–2017, 2017–2018/);
  });

  it("is getting to know the pet until the look comes back", () => {
    const chapters = [chapter(0), chapter(1)];
    const look = buildSteps(input({ chapters })).find((step) => step.id === "look")!;
    expect(look.state).toBe("active");
    expect(look.label).toBe("Getting to know Biscuit");
  });

  it("says what the look found, and why the book is in its theme", () => {
    const chapters = [chapter(0), chapter(1)];
    const meta = { ...PINNED, paletteIndex: 0 };
    const look = buildSteps(input({ chapters, meta, clock: { ...EMPTY_STORY_CLOCK, startedAt: 0, profileAt: 1 } })).find(
      (step) => step.id === "look",
    )!;
    expect(look.state).toBe("done");
    expect(look.detail).toEqual([
      "Biscuit looks like a golden retriever with a soft caramel coat and one ear that never quite stands up.",
      "Biscuit comes across as sweet and lively.",
      "We chose Garden Party: soft florals suit almost every book. Colours: Golden coat, red collar.",
    ]);
  });

  it("is kind when the look never came back", () => {
    const chapters = [chapter(0), chapter(1)];
    const clock = clockOf([["chapter-1", "pending", 10]]);
    const look = buildSteps(input({ chapters, clock })).find((step) => step.id === "look")!;
    expect(look.state).toBe("done");
    expect(look.detail[0]).toMatch(/^We couldn't get a good look at Biscuit this time/);
  });

  it("names the chapters in hand and the pages they will caption", () => {
    const chapters = [chapter(0, { aiStatus: "done", title: "Salt, Sand & Sea Air" }), chapter(1), chapter(2), chapter(3)];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-1", "done", 5_000],
      ["chapter-2", "pending", 0],
      ["chapter-3", "pending", 5_000],
    ]);
    const writing = buildSteps(input({ chapters, clock })).find((step) => step.id === "writing")!;
    expect(writing.state).toBe("active");
    expect(writing.detail).toEqual([
      "1 of 4 written.",
      "Now writing chapters 2 and 3: titles, introductions and captions for about 6 pages.",
    ]);
  });

  it("says when a chapter needs another go, and keeps going", () => {
    const chapters = [chapter(0, { aiStatus: "error", aiError: "Busy" }), chapter(1)];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-1", "error", 4_000],
      ["chapter-2", "pending", 4_000],
    ]);
    const writing = buildSteps(input({ chapters, clock })).find((step) => step.id === "writing")!;
    expect(writing.state).toBe("trouble");
    expect(chapterRows(input({ chapters, clock }))[0]!.note).toBe("Didn't come out right. We'll try it once more");
  });

  it("names the places as they are found, and sums them up at the end", () => {
    const place = (city: string): PlaceLabel => ({ city, region: "Oregon", country: "United States" });
    const chapters = [
      chapter(0, { aiStatus: "done", places: [place("Portland")] }),
      chapter(1, { aiStatus: "done", places: [place("Cannon Beach"), place("Portland")] }),
      chapter(2),
    ];
    const clock = clockOf([["chapter-3", "pending", 0]]);
    const during = buildSteps(input({ chapters, clock })).find((step) => step.id === "places")!;
    expect(during.detail[0]).toBe("120 photos know where they were taken. So far: Portland, Cannon Beach");

    const finished = [...chapters.slice(0, 2), chapter(2, { aiStatus: "done", places: [place("Mount Hood")] }), chapter(3, { aiStatus: "done", places: [place("Seattle")] })];
    const done = buildSteps(input({ chapters: finished, clock })).find((step) => step.id === "places")!;
    expect(done.state).toBe("done");
    expect(done.detail[0]).toBe("4 places: Portland, Cannon Beach, Mount Hood…");
  });

  it("leaves places out of an album with no locations", () => {
    const steps = buildSteps(input({ chapters: [chapter(0)], album: { count: 30, cameraDated: 30, undated: 0, firstYear: 2016, lastYear: 2023, withGps: 0 } }));
    expect(steps.some((step) => step.id === "places")).toBe(false);
  });

  it("does not date chapters the camera never dated", () => {
    const steps = buildSteps(input({ chapters: [chapter(0), chapter(1)], album: { count: 30, cameraDated: 0, undated: 30, firstYear: null, lastYear: null, withGps: 0 } }));
    expect(steps[1]!.detail[0]).toBe("Without dates to go by, the chapters follow the order the photos came in.");
    const undated = { count: 30, cameraDated: 0, undated: 0, firstYear: null, lastYear: null, withGps: 0 };
    const rows = chapterRows(input({ chapters: [chapter(0, { places: [{ city: "Portland" }] }), chapter(1)], album: undated }));
    expect(rows.map((row) => row.when)).toEqual(["Portland", ""]);
  });

  it("ends on the finished book", () => {
    const chapters = [0, 1, 2, 3, 4].map((index) => chapter(index, { aiStatus: "done" }));
    const steps = buildSteps(input({ chapters, writing: false, ready: true, meta: { ...META, petProfile: PROFILE } }));
    expect(steps.every((step) => step.state === "done")).toBe(true);
    expect(steps.find((step) => step.id === "writing")!.detail[0]).toBe("Titles, introductions and captions for 15 pages.");
    expect(steps.at(-1)!.detail[0]).toBe("5 chapters, 23 pages.");
  });
});

describe("statusLine", () => {
  it("says what happened last", () => {
    const chapters = [chapter(0), chapter(1, { aiStatus: "done", title: "Salt, Sand & Sea Air" })];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-2", "pending", 0],
      ["chapter-2", "done", 4_000],
    ]);
    expect(statusLine(input({ chapters, clock }))).toBe("Chapter 2 of 2 is written: Salt, Sand & Sea Air");
  });

  it("announces the cover and the theme when the look lands", () => {
    const meta = PINNED;
    const clock = { ...EMPTY_STORY_CLOCK, startedAt: 0, profileAt: 1_500 };
    expect(statusLine(input({ chapters: [chapter(0)], meta, clock }))).toBe("Cover chosen. The book is in Garden Party.");
  });

  it("says a retry is a retry", () => {
    const chapters = [chapter(0), chapter(1, { aiStatus: "done" })];
    const clock = clockOf([
      ["chapter-2", "pending", 0],
      ["chapter-2", "done", 3_000],
      ["chapter-1", "pending", 0],
      ["chapter-1", "error", 2_000],
      ["chapter-1", "pending", 8_000],
    ]);
    expect(statusLine(input({ chapters, clock }))).toBe("Trying chapter 1 again");
  });

  it("is waiting on the look before any chapter is picked up", () => {
    expect(statusLine(input({ chapters: [chapter(0)] }))).toBe(
      "Getting to know Biscuit: choosing the cover and the look",
    );
  });

  it("is putting it together once every chapter is settled", () => {
    const chapters = [chapter(0, { aiStatus: "done" }), chapter(1, { aiStatus: "error", aiError: STORY_STOPPED_MESSAGE })];
    expect(statusLine(input({ chapters }))).toBe("1 of 2 chapters are written. Putting the book together.");
  });

  it("says the book is ready, with its size", () => {
    const chapters = [0, 1, 2, 3, 4].map((index) => chapter(index, { aiStatus: "done" }));
    const pages = pagesFor(chapters, 4).slice(0, 27);
    expect(readyLine({ petName: "Biscuit", chapters, pages })).toBe("Biscuit’s book is ready — 5 chapters, 28 pages");
    expect(
      readyLine({ petName: "Biscuit", chapters: [chapters[0]!, chapter(1, { aiStatus: "error" })], pages }),
    ).toBe("Biscuit’s book is ready — 1 of 2 chapters, 28 pages");
  });
});

describe("estimateSecondsLeft", () => {
  it("is nothing to time before the writer starts", () => {
    expect(estimateSecondsLeft(input({ chapters: [chapter(0)], writing: false }), 0)).toBeNull();
  });

  it("guesses from the usual chapter until this book has written one", () => {
    const chapters = [0, 1, 2, 3].map((index) => chapter(index));
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-2", "pending", 0],
    ]);
    // Two in hand, two queued: two rounds of the usual chapter, plus binding.
    const seconds = estimateSecondsLeft(input({ chapters, clock, meta: { ...META, petProfile: PROFILE } }), 0)!;
    expect(seconds).toBe(Math.ceil((CHAPTER_PRIOR_MS * 2 + 1_000) / 1000));
  });

  it("measures from the chapters actually written", () => {
    const chapters = [chapter(0, { aiStatus: "done" }), chapter(1, { aiStatus: "done" }), chapter(2), chapter(3), chapter(4)];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-1", "done", 10_000],
      ["chapter-2", "pending", 0],
      ["chapter-2", "done", 10_000],
      ["chapter-3", "pending", 10_000],
      ["chapter-4", "pending", 10_000],
    ]);
    // Ten seconds each: the two in hand are 4s in, then chapter 5 after one of them.
    expect(estimateSecondsLeft(input({ chapters, clock }), 14_000)).toBe(17);
  });

  it("does not run below a few seconds for a chapter that is slow", () => {
    const chapters = [chapter(0)];
    const clock = clockOf([["chapter-1", "pending", 0]]);
    expect(estimateSecondsLeft(input({ chapters, clock }), 60_000)).toBe(3);
  });

  it("adds the pause before a failed chapter is tried again", () => {
    const chapters = [chapter(0, { aiStatus: "error", aiError: "Busy" })];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-1", "error", 1_000],
    ]);
    expect(estimateSecondsLeft(input({ chapters, clock }), 1_000)).toBe(Math.ceil((5_000 + CHAPTER_PRIOR_MS + 1_000) / 1000));
  });

  it("reads as a wait, not a stopwatch", () => {
    expect(describeTimeLeft(3)).toBe("Almost there");
    expect(describeTimeLeft(12)).toBe("About 10 seconds left");
    expect(describeTimeLeft(24)).toBe("About 20 seconds left");
    expect(describeTimeLeft(70)).toBe("About a minute left");
    expect(describeTimeLeft(170)).toBe("About 3 minutes left");
  });
});

describe("the theme", () => {
  it("gives the book's own reason", () => {
    expect(themeChoice(PINNED, [chapter(0)])).toEqual({
      id: "garden",
      name: "Garden Party",
      reason: "Soft florals suit almost every book",
    });
  });

  it("stays where it was pinned when the chapters say where they were", () => {
    const beach = (index: number) => chapter(index, { aiStatus: "done", scene: "beach" });
    const choice = themeChoice(PINNED, [beach(0), beach(1), chapter(2)]);
    expect(choice).toEqual({ id: "garden", name: "Garden Party", reason: "Soft florals suit almost every book" });
  });

  it("keeps following the chapters only in a book saved before looks were pinned", () => {
    const beach = (index: number) => chapter(index, { aiStatus: "done", scene: "beach" });
    const choice = themeChoice({ ...META, petProfile: PROFILE }, [beach(0), beach(1), chapter(2)]);
    expect(choice.id).toBe("seaside");
    expect(choice.reason).toBe("2 of 3 chapters are by the water");
  });

  it("says when the owner chose it", () => {
    const choice = themeChoice({ ...META, themeId: "winter" }, [chapter(0)]);
    expect(choice).toEqual({ id: "winter", name: "Cozy Winter", reason: null });
    expect(profileLines({ petName: "Biscuit", meta: { ...META, themeId: "winter" }, chapters: [] })).toEqual([
      "It's in Cozy Winter, the look you chose.",
    ]);
  });
});

describe("small words", () => {
  it("lists chapters and places as a person would", () => {
    expect(chapterList([3])).toBe("chapter 3");
    expect(chapterList([3, 4])).toBe("chapters 3 and 4");
    expect(chapterList([2, 3, 5])).toBe("chapters 2, 3 and 5");
    expect(listPlaces(["A", "B", "C", "D"])).toBe("A, B, C…");
    expect(listPlaces(["A", "B"])).toBe("A, B");
  });

  it("clips at a word", () => {
    expect(clip("a golden retriever with a soft caramel coat", 20)).toBe("a golden retriever…");
    expect(clip("short", 20)).toBe("short");
  });

  it("collects each place once, in book order", () => {
    expect(
      placesSoFar([
        chapter(0, { places: [{ city: "Portland" }] }),
        chapter(1, { places: [{ city: "portland" }, { region: "Oregon" }] }),
      ]),
    ).toEqual(["Portland", "Oregon"]);
  });
});

describe("pages", () => {
  it("fills in the cover and each chapter's pages as they are ready", () => {
    const chapters = [chapter(0, { aiStatus: "done" }), chapter(1)];
    const clock = { ...EMPTY_STORY_CLOCK, startedAt: 0, profileAt: 1 };
    const trail = pageTrail({ chapters, pages: pagesFor(chapters, 2), meta: PINNED, clock, ready: false, writing: true });
    expect(trail.map((page) => page.ready)).toEqual([true, true, true, true, true, false, false, false, false]);
  });

  it("keeps the cover blank until the book's look is settled", () => {
    const chapters = [chapter(0)];
    const clock = { ...EMPTY_STORY_CLOCK, startedAt: 0, profileAt: 1 };
    const unsettled = { ...META, petProfile: PROFILE };
    expect(coverShown({ chapters, meta: unsettled, clock, ready: false })).toBe(false);
    expect(pageTrail({ chapters, pages: pagesFor(chapters, 1), meta: unsettled, clock, ready: false, writing: true })[0]!.ready).toBe(false);
    expect(coverShown({ chapters, meta: PINNED, clock, ready: false })).toBe(true);
    // A look the owner chose is settled too; the finished book always shows.
    expect(coverShown({ chapters, meta: { ...unsettled, themeId: "winter" }, clock, ready: false })).toBe(true);
    expect(coverShown({ chapters, meta: unsettled, clock: EMPTY_STORY_CLOCK, ready: true })).toBe(true);
  });

  it("turns to a chapter's opener and its first page of photos", () => {
    const chapters = [chapter(0)];
    expect(chapterSpread(pagesFor(chapters), "chapter-1").map((page) => page.id)).toEqual([
      "page-opener-chapter-1",
      "page-chapter-1-0",
    ]);
  });

  it("shows chapters in the order they were finished", () => {
    const chapters = [chapter(0, { aiStatus: "done" }), chapter(1, { aiStatus: "done" }), chapter(2, { aiStatus: "done" })];
    const clock = clockOf([
      ["chapter-2", "done", 1],
      ["chapter-1", "done", 2],
    ]);
    // Chapter 3 was written before this run (a longer book): not shown again.
    expect(finishedOrder(chapters, clock)).toEqual(["chapter-2", "chapter-1"]);
  });
});

describe("placeTrail", () => {
  const located = (id: string, lat: number, lng: number) => photo(id, { lat, lng });
  const map = new Map(
    [
      located("p0a", 45.52, -122.68),
      located("p0b", 45.53, -122.67),
      located("p1a", 45.89, -123.96),
      located("p1b", 45.89, -123.96),
      located("p2a", 45.89, -123.96),
      located("p3a", 45.52, -122.68),
      located("p4a", 36.55, -121.92),
      located("p5a", 47.6, -122.33),
      photo("p3b"),
    ].map((entry) => [entry.id, entry]),
  );

  it("draws one stop per stretch in one place, in chapter order", () => {
    const chapters = [
      chapter(0, { aiStatus: "done", places: [{ city: "Portland" }] }),
      chapter(1),
      chapter(2, { candidateIds: ["p2a"] }),
      chapter(3, { candidateIds: ["p3a"] }),
    ];
    const trail = placeTrail(chapters, map)!;
    expect(trail.stops.map((stop) => stop.chapters)).toEqual([[1], [2, 3], [4]]);
    expect(trail.stops[0]).toMatchObject({ label: "Portland", year: 2016, written: true, row: 0 });
    expect(trail.stops[1]).toMatchObject({ label: null, written: false });
    // Evenly across one row, left to right, inside the card.
    expect(trail.stops.map((stop) => stop.x)).toEqual([42, 160, 278]);
    expect(trailPath(trail)).toMatch(/^M [\d.]+ [\d.]+( Q [\d.-]+ [\d.-]+ [\d.]+ [\d.]+){2}$/);
  });

  it("snakes back along a second row for a book of many places", () => {
    const chapters = [0, 1, 2, 3, 4, 5].map((index) =>
      chapter(index, { candidateIds: [["p0a", "p1a", "p4a", "p5a", "p4a", "p0a"][index]!] }),
    );
    const trail = placeTrail(chapters, map)!;
    expect(trail.stops.map((stop) => stop.row)).toEqual([0, 0, 0, 1, 1, 1]);
    // The second row runs right to left.
    expect(trail.stops[3]!.x).toBeGreaterThan(trail.stops[5]!.x);
    expect(trailPath(trail)).toContain(" C ");
    expect(trail.height).toBeGreaterThan(trail.stops.at(-1)!.y);
  });

  it("is one stop, centred, for a book that stayed home", () => {
    const trail = placeTrail([chapter(0), chapter(3, { candidateIds: ["p3a"] })], map)!;
    expect(trail.stops).toHaveLength(1);
    expect(trail.stops[0]!.x).toBe(160);
    expect(trailPath(trail)).toBe("");
  });

  it("is nothing without locations", () => {
    expect(placeTrail([chapter(5, { candidateIds: ["p3b"] })], map)).toBeNull();
  });

  it("breaks a long place name where it has a break", () => {
    expect(labelLines("Portland")).toEqual(["Portland"]);
    expect(labelLines("Carmel-by-the-Sea")).toEqual(["Carmel-by-", "the-Sea"]);
    expect(labelLines("Cannon Beach Village")).toEqual(["Cannon Beach", "Village"]);
  });
});

describe("a theme that never moves on its own", () => {
  const beach = (index: number) => chapter(index, { aiStatus: "done", scene: "beach" as const });

  it("says nothing about the look as the chapters land, whatever they say", () => {
    const chapters = [beach(0), beach(1), chapter(2)];
    const clock = clockOf([
      ["chapter-1", "pending", 0],
      ["chapter-2", "pending", 0],
      ["chapter-2", "done", 3_000],
      ["chapter-1", "done", 4_000],
    ]);
    const status = statusLine(input({ chapters, meta: PINNED, clock }));
    expect(status).toBe("Chapter 1 of 3 is written: Chapter 1");
    expect(status).not.toMatch(/now in|Seaside/);
  });

  it("names the same look on every line of the screen, from the cover to the end", () => {
    const steps = (chapters: Chapter[]) => buildSteps(input({ chapters, meta: PINNED, clock: { ...EMPTY_STORY_CLOCK, startedAt: 0, profileAt: 1 } }));
    const looks = [
      [chapter(0), chapter(1), chapter(2)],
      [beach(0), chapter(1), chapter(2)],
      [beach(0), beach(1), beach(2)],
    ].map((chapters) => steps(chapters).find((step) => step.id === "look")!.detail.at(-1));
    expect(new Set(looks).size).toBe(1);
    expect(looks[0]).toMatch(/^We chose Garden Party/);
  });
});
