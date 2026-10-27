import { beforeEach, describe, expect, it } from "vitest";

import { albumFacts, chapterRows, photosLine } from "@/components/create/buildProgress";
import { photoLabel } from "@/components/studio/controls/PhotoPicker";
import { designContext, seasonOfChapter } from "@/lib/book/design";
import { placeFacts } from "@/lib/book/design/designs/sheet";
import { placesVisited } from "@/lib/book/design/designs/scrapbook";
import { paginateBook } from "@/lib/book/pagination";
import { proposeChapters } from "@/lib/photo/cluster";
import { cameraDate, knownDates } from "@/lib/photo/dates";
import { checkDraft, supportedDateLabel } from "@/lib/story/guard";
import { EMPTY_STORY_CLOCK, useOurTailTalesStore, withCameraDates, withDistinctTitle } from "@/store/useOurTailTalesStore";
import type { Chapter } from "@/types/book";
import type { DateSource, PhotoAsset } from "@/types/photo";
import type { StoryRequest } from "@/types/story";

/**
 * A file's own date (`lastModified`) may order photographs and group them
 * into chapters, and nothing else: never printed, never sent to the writer
 * as a date, never a season or a year.
 */

const DAY = 86_400_000;
/** The day the files were copied. */
const COPIED = Date.UTC(2026, 9, 14);
/** Any year or season word, the way a reader would spot one. */
const DATE_WORDS = /\b(19|20)\d{2}\b|\b(spring|summer|autumn|fall|winter|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

let serial = 0;
function photo(at: number | null, dateSource: DateSource = "exif"): PhotoAsset {
  serial += 1;
  return {
    id: `photo-${serial}`,
    fileName: `${serial}.jpg`,
    fileSize: 2_000_000,
    capturedAt: at,
    dateSource: at === null ? "unknown" : dateSource,
    width: 4032,
    height: 3024,
    orientation: "landscape",
    qualityScore: 0.7,
    dHash: serial.toString(16).padStart(16, "0"),
    fingerprint: `f-${serial}`,
    isDuplicate: false,
    usable: true,
    thumbUrl: "",
  };
}

/** Forty photographs copied off a phone on one October afternoon, a few minutes apart. */
const copiedAlbum = (): PhotoAsset[] =>
  Array.from({ length: 40 }, (_, index) => photo(COPIED + index * 60_000, "lastModified"));

/** Ten-photo runs from the camera, years apart. */
// From mid-June at midday, so every photo's month is June in any time zone.
const datedRun = (year: number, count = 10): PhotoAsset[] =>
  Array.from({ length: count }, (_, index) => photo(Date.UTC(year, 5, 10, 12) + index * DAY));

describe("the camera's dates and the files' own", () => {
  it("only ever takes the camera's", () => {
    expect(cameraDate(photo(COPIED, "lastModified"))).toBeNull();
    expect(cameraDate(photo(null))).toBeNull();
    expect(cameraDate(photo(Date.UTC(2019, 5, 1)))).toBe(Date.UTC(2019, 5, 1));
  });

  it("knows a group's dates only when at least half of it was dated by the camera", () => {
    const dated = datedRun(2019, 4);
    const copied = copiedAlbum().slice(0, 5);
    expect(knownDates(copied)).toBeNull();
    // Mostly copied: unknown, whatever the dated few say.
    expect(knownDates([...dated.slice(0, 2), ...copied])).toBeNull();
    // Mostly dated: the camera's range, never stretched to the copy date.
    expect(knownDates([...dated, ...copied.slice(0, 2)])).toEqual({
      startAt: Date.UTC(2019, 5, 10, 12),
      endAt: Date.UTC(2019, 5, 13, 12),
    });
  });
});

describe("an album of copied files", () => {
  const photos = copiedAlbum();
  const chapters = proposeChapters(photos, 5);
  const byId = new Map(photos.map((entry) => [entry.id, entry]));

  it("is still put in order and grouped into chapters", () => {
    expect(chapters).toHaveLength(5);
    expect(chapters.flatMap((chapter) => chapter.candidateIds)).toHaveLength(40);
  });

  it("gives its chapters no dates and no date line", () => {
    for (const chapter of chapters) {
      expect(chapter.startAt).toBeNull();
      expect(chapter.endAt).toBeNull();
      expect(chapter.dateLabel).toBe("");
      expect(seasonOfChapter(chapter)).toBeNull();
      const facts = placeFacts(chapter);
      expect(facts.when).toBe("");
      expect(facts.month).toBeNull();
      expect(facts.year).toBeNull();
    }
  });

  it("prints no date under a photograph", () => {
    const context = designContext({ meta: META, chapter: chapters[0], photos: byId, chapters });
    for (const id of chapters[0]!.photoIds) expect(context.captionOf(id)).toBeNull();
    // Nor on the cover, which has no chapter of its own.
    const cover = designContext({ meta: META, chapter: undefined, photos: byId, chapters });
    expect(cover.captionOf(chapters[0]!.photoIds[0]!)).toBeNull();
    expect(photoLabel(photos[0]!, 0)).toBe("Photo 1");
  });

  it("puts no year on the back cover's places", () => {
    const placed = chapters.map((chapter) => ({ ...chapter, places: [{ city: "Portland", region: "Oregon" }] }));
    expect(placesVisited(placed)).toEqual([{ name: "Portland", region: "Oregon", years: "" }]);
  });

  it("says on the screen that the photos carry no dates, without naming the copy year", () => {
    const facts = albumFacts(photos);
    expect(facts.firstYear).toBeNull();
    expect(photosLine(facts)).not.toMatch(DATE_WORDS);
    const rows = chapterRows({ chapters, clock: EMPTY_STORY_CLOCK, writing: true, album: facts });
    for (const row of rows) expect(row.when).not.toMatch(DATE_WORDS);
  });

  it("lets no date the writer sends back stand", () => {
    const request: Partial<StoryRequest> = { dateLabel: "", datesUnknown: true, photos: [] };
    for (const label of ["October 2026", "Autumn 2026", "Summer", "2026"]) {
      expect(supportedDateLabel(label, request)).toBe("");
    }
    const check = checkDraft({ title: "Little Adventures", dateLabel: "Fall 2026", blurb: "Words about a dog." }, request);
    expect(check.draft.dateLabel).toBe("");
  });

  it("keeps the store from printing a date line the writer made up", () => {
    useOurTailTalesStore.setState({
      meta: META,
      photos,
      chapters,
      pages: paginateBook(META, chapters),
      originalBook: null,
    });
    const store = useOurTailTalesStore.getState();
    store.applyChapterStory(chapters[0]!.id, { title: "Little Adventures", dateLabel: "October 2026", blurb: "Words." });
    expect(useOurTailTalesStore.getState().chapters[0]!.dateLabel).toBe("");
  });
});

describe("two chapters with one title, and no dates to tell them apart", () => {
  const undated = (index: number, title: string): Chapter => ({
    id: `chapter-${index + 1}`,
    index,
    photoIds: [],
    candidateIds: [],
    startAt: null,
    endAt: null,
    title,
    dateLabel: "",
    blurb: "",
    places: [],
    heroPhotoId: null,
    aiStatus: "done",
  });

  it("calls the later one \"Again\", never by a year", () => {
    const book = [undated(0, "The Quiet Years"), undated(1, "Little Adventures"), undated(2, "Little Adventures")];
    const titles = withDistinctTitle(book, "chapter-3").map((chapter) => chapter.title);
    expect(titles).toEqual(["The Quiet Years", "Little Adventures", "Little Adventures, Again"]);
  });

  it("renames the later chapter even when the earlier one was written second", () => {
    // Chapter 4 finished first; chapter 3 came back with its title.
    const book = [undated(0, "The Quiet Years"), undated(1, "Home"), undated(2, "Little Adventures"), undated(3, "Little Adventures")];
    const titles = withDistinctTitle(book, "chapter-3").map((chapter) => chapter.title);
    expect(titles).toEqual(["The Quiet Years", "Home", "Little Adventures", "Little Adventures, Again"]);
    expect(titles.join(" ")).not.toMatch(DATE_WORDS);
  });

  it("leaves a later title the owner wrote alone, and still prints no year", () => {
    const book = [undated(0, "Little Adventures"), undated(1, "Little Adventures")];
    const titles = withDistinctTitle(book, "chapter-1", new Set(["chapter-2"])).map((chapter) => chapter.title);
    expect(titles[1]).toBe("Little Adventures");
    expect(titles[0]).not.toBe("Little Adventures");
    expect(titles[0]).not.toMatch(DATE_WORDS);
  });
});

describe("a mixed album", () => {
  // Two years from the camera, then a stretch of downloads, then a third year.
  const photos = [...datedRun(2017), ...datedRun(2019), ...copiedAlbum().slice(0, 10), ...datedRun(2021)];
  const byId = new Map(photos.map((entry) => [entry.id, entry]));

  it("dates the dated chapters by the camera alone, and leaves the copied one undated", () => {
    const chapters = proposeChapters(photos, 4);
    const labels = chapters.map((chapter) => chapter.dateLabel);
    expect(labels).toContain("2017");
    expect(labels).toContain("2019");
    expect(labels).toContain("2021");
    expect(labels.join(" ")).not.toMatch(/2026/);
    const copied = chapters.find((chapter) => chapter.candidateIds.every((id) => byId.get(id)!.dateSource !== "exif"))!;
    expect(copied.startAt).toBeNull();
    expect(copied.dateLabel).toBe("");
  });

  it("treats a chapter that is mostly copied files as undated, even with a few dated ones", () => {
    const mostly = [...datedRun(2018, 3), ...copiedAlbum().slice(0, 7)];
    const [chapter] = proposeChapters(mostly, 1);
    expect(chapter!.startAt).toBeNull();
    expect(chapter!.dateLabel).toBe("");
    const context = designContext({ meta: META, chapter, photos: new Map(mostly.map((entry) => [entry.id, entry])), chapters: [chapter!] });
    for (const id of chapter!.photoIds) expect(context.captionOf(id)).toBeNull();
  });

  it("prints a dated photograph's own month in a dated chapter, and nothing for a copied one in it", () => {
    const some = [...datedRun(2019, 8), ...copiedAlbum().slice(0, 2)];
    const [chapter] = proposeChapters(some, 1);
    expect(chapter!.dateLabel).toBe("2019");
    const context = designContext({ meta: META, chapter, photos: new Map(some.map((entry) => [entry.id, entry])), chapters: [chapter!] });
    expect(context.captionOf(some[0]!.id)).toBe("June 2019");
    expect(context.captionOf(some[9]!.id)).toBeNull();
  });

  it("says the camera's years on the screen, not the copy year", () => {
    expect(photosLine(albumFacts(photos))).toBe("Found 40 photos from 2017 to 2021");
  });
});

describe("a book saved before only the camera's dates were printed", () => {
  it("loses the copy dates and the date line made from them, and keeps what the owner wrote", () => {
    const photos = copiedAlbum().slice(0, 6);
    const old: Chapter = {
      id: "chapter-1",
      index: 0,
      photoIds: photos.map((entry) => entry.id),
      candidateIds: photos.map((entry) => entry.id),
      startAt: COPIED,
      endAt: COPIED,
      title: "Little Adventures",
      dateLabel: "October 2026",
      blurb: "",
      places: [],
      heroPhotoId: null,
      aiStatus: "done",
    };
    const [fixed] = withCameraDates([old], photos);
    expect(fixed).toMatchObject({ startAt: null, endAt: null, dateLabel: "" });
    // Changed by the owner since it was written: theirs, and kept.
    const [owners] = withCameraDates([{ ...old, dateLabel: "The year we moved" }], photos, [old]);
    expect(owners!.dateLabel).toBe("The year we moved");
    // Already right: the same array back.
    const right = [{ ...old, startAt: null, endAt: null, dateLabel: "" }];
    expect(withCameraDates(right, photos)).toBe(right);
  });
});

const META = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null, species: "dog" };

beforeEach(() => {
  useOurTailTalesStore.setState({ editsNotice: null });
});
