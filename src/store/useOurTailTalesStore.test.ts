import { beforeEach, describe, expect, it } from "vitest";

import {
  advanceBatchProgress,
  beginBatchProgress,
  bookIsWritten,
  extensionImpact,
  replanChapters,
  secondsRemaining,
  STORY_STOPPED_MESSAGE,
  storyProgress,
  swapPhotosAcrossChapters,
  useOurTailTalesStore,
} from "@/store/useOurTailTalesStore";
import { proposeChapters } from "@/lib/photo/cluster";
import { chapterBodyIds } from "@/lib/story/client";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

describe("upload batch progress", () => {
  it("starts each additive upload as a fresh batch", () => {
    expect(beginBatchProgress(14, 1_000)).toEqual({
      processed: 0,
      total: 14,
      phase: "reading",
      failed: 0,
      startedAt: 1_000,
    });
  });

  it("counts successful and failed files as completed work", () => {
    const started = beginBatchProgress(5, 1_000);
    const photos = advanceBatchProgress(started, 3);
    const finished = advanceBatchProgress(photos, 2, 1);

    expect(finished).toEqual({
      processed: 5,
      total: 5,
      phase: "reading",
      failed: 1,
      // Carried through, so the rate is measured from when the batch began.
      startedAt: 1_000,
    });
  });

  it("never advances beyond the selected batch", () => {
    expect(advanceBatchProgress(beginBatchProgress(2), 8).processed).toBe(2);
  });
});

describe("how much longer the album has", () => {
  const reading = (processed: number, total: number) => ({
    ...beginBatchProgress(total, 0),
    processed,
  });

  it("says nothing until enough has been read to mean anything", () => {
    // Four photographs in, the rate is whatever the first four happened to
    // cost, which for an album of four thousand is a wild guess.
    expect(secondsRemaining(reading(4, 4000), 1_000)).toBeNull();
  });

  it("measures the rate from what has actually been read", () => {
    // 100 photos in 2 seconds, 3900 to go → about 78 seconds.
    expect(secondsRemaining(reading(100, 4000), 2_000)).toBe(78);
  });

  it("says nothing once there is nothing left", () => {
    expect(secondsRemaining(reading(4000, 4000), 90_000)).toBeNull();
  });

  it("never promises less than a second", () => {
    expect(secondsRemaining(reading(999, 1000), 1_000)).toBe(1);
  });
});

describe("saving a book to the account", () => {
  const store = (): ReturnType<typeof useOurTailTalesStore.getState> =>
    useOurTailTalesStore.getState();

  beforeEach(() => {
    useOurTailTalesStore.setState({
      claim: null,
      claimAttemptedFor: [],
      localDraftId: null,
    });
  });

  it("records the attempt against the book, once", () => {
    store().setLocalDraftId("book-1");
    store().beginClaim("book-1");
    store().beginClaim("book-1");
    expect(store().claim).toEqual({ draftId: "book-1", phase: "saving" });
    expect(store().claimAttemptedFor).toEqual(["book-1"]);
  });

  it("clears the status when the save works, and keeps a failure", () => {
    store().setLocalDraftId("book-1");
    store().beginClaim("book-1");
    store().endClaim("book-1", "claimed");
    expect(store().claim).toBeNull();

    store().beginClaim("book-1");
    store().endClaim("book-1", "failed");
    expect(store().claim).toEqual({ draftId: "book-1", phase: "failed" });
    // Still counted as tried, so it is not tried again in a loop.
    expect(store().claimAttemptedFor).toEqual(["book-1"]);
  });

  it("does not report a failure for a book that is no longer on screen", () => {
    store().setLocalDraftId("book-1");
    store().beginClaim("book-1");
    store().setLocalDraftId("book-2");
    store().endClaim("book-1", "failed");
    expect(store().claim).toBeNull();
  });

  it("leaves another book's status alone", () => {
    store().setLocalDraftId("book-2");
    store().beginClaim("book-2");
    store().endClaim("book-1", "failed");
    expect(store().claim).toEqual({ draftId: "book-2", phase: "saving" });
  });

  it("lets the next book be saved after starting over", () => {
    store().setLocalDraftId("book-1");
    store().beginClaim("book-1");
    store().endClaim("book-1", "failed");

    store().reset();
    expect(store().localDraftId).toBeNull();
    expect(store().claimAttemptedFor).toEqual([]);
    expect(store().claim).toBeNull();
  });

  it("lets a save that is still running finish after starting over", () => {
    store().setLocalDraftId("book-1");
    store().beginClaim("book-1");
    store().reset();
    expect(store().claim).toEqual({ draftId: "book-1", phase: "saving" });
    store().endClaim("book-1", "abandoned");
    expect(store().claim).toBeNull();
  });
});

describe("photos added after the size is agreed", () => {
  const YEAR = 365.25 * 24 * 60 * 60 * 1000;
  /** A spread of distinct photographs across `years`, none near-duplicates. */
  const album = (count: number, years: number): PhotoAsset[] =>
    Array.from({ length: count }, (_, index) => {
      // A different 64-bit hash for every photo, far apart from each other.
      const half = (salt: number): string =>
        (Math.imul(index + 1, salt) ^ Math.imul(index + 7, 0x27d4eb2d))
          .toString(16)
          .replace("-", "")
          .padStart(8, "0")
          .slice(-8);
      const hex = half(0x9e3779b1) + half(0x85ebca77);
      return {
        id: `p${index}`,
        fileName: `p${index}.jpg`,
        fileSize: 1000 + index,
        capturedAt: Date.UTC(2010, 0, 1) + (index / (count - 1)) * years * YEAR,
        dateSource: "exif",
        width: 3000,
        height: 2000,
        orientation: "landscape",
        qualityScore: 0.9,
        dHash: hex,
        fingerprint: `${1000 + index}:3000x2000:${index}`,
        isDuplicate: false,
        usable: true,
        thumbUrl: "",
      };
    });

  beforeEach(() => {
    useOurTailTalesStore.setState({
      photos: album(100, 11.5),
      chapters: [],
      chapterCount: 5,
      sizeConfirmed: false,
    });
  });

  it("suggests a length from the album before one is chosen", () => {
    useOurTailTalesStore.getState().finishProcessing();
    expect(useOurTailTalesStore.getState().chapterCount).toBe(12);
  });

  it("leaves the chosen length, and so the price, alone", () => {
    useOurTailTalesStore.getState().chooseBookSize(8);
    expect(useOurTailTalesStore.getState().chapterCount).toBe(8);
    useOurTailTalesStore.getState().finishProcessing();
    expect(useOurTailTalesStore.getState().chapterCount).toBe(8);
  });

  it("leaves a written book's length alone even when the size flag is not set", () => {
    // A restored book: chapters exist, so it was sized long ago.
    useOurTailTalesStore.setState({
      chapterCount: 7,
      chapters: [{ id: "c1" } as Chapter],
    });
    useOurTailTalesStore.getState().finishProcessing();
    expect(useOurTailTalesStore.getState().chapterCount).toBe(7);
  });
});

describe("how much of the story is written", () => {
  const chapter = (id: string, aiStatus: Chapter["aiStatus"], aiError?: string): Chapter =>
    ({ id, aiStatus, aiError }) as Chapter;

  it("counts what failed, what was stopped, and why", () => {
    const progress = storyProgress([
      chapter("a", "done"),
      chapter("b", "error", STORY_STOPPED_MESSAGE),
      chapter("c", "error", "Our writer is very busy right now."),
      chapter("d", "pending"),
    ]);
    expect(progress).toEqual({
      total: 4,
      written: 1,
      missing: 2,
      stopped: 1,
      missingIds: ["b", "c"],
      reason: "Our writer is very busy right now.",
    });
  });

  it("calls a book written only when every chapter is", () => {
    expect(bookIsWritten([])).toBe(false);
    expect(bookIsWritten([chapter("a", "done"), chapter("b", "error")])).toBe(false);
    expect(bookIsWritten([chapter("a", "done"), chapter("b", "done")])).toBe(true);
  });
});

/* --------------------------- the reworked flow --------------------------- */

const DAY = 24 * 60 * 60 * 1000;

/**
 * Six outings of ten photographs, separated by quiet spells that shrink from
 * the first to the last, so the album's strongest breaks are unambiguous: a
 * five-chapter book cuts at the four longest, and a six-chapter one adds the
 * fifth.
 */
function outings(): PhotoAsset[] {
  const gaps = [0, 400, 300, 200, 100, 50];
  const photos: PhotoAsset[] = [];
  let day = 0;
  gaps.forEach((gap, outing) => {
    day += gap;
    for (let shot = 0; shot < 10; shot += 1) {
      const index = outing * 10 + shot;
      const hex = (Math.imul(index + 3, 0x9e3779b1) >>> 0).toString(16).padStart(8, "0");
      photos.push({
        id: `o${index}`,
        fileName: `o${index}.jpg`,
        fileSize: 2000 + index,
        capturedAt: Date.UTC(2015, 0, 1) + (day + shot * 0.5) * DAY,
        dateSource: "exif",
        width: 3000,
        height: 2000,
        orientation: "landscape",
        qualityScore: 0.9,
        dHash: hex + hex.split("").reverse().join(""),
        fingerprint: `${2000 + index}:3000x2000:${index}`,
        isDuplicate: false,
        usable: true,
        thumbUrl: "",
      });
    }
    day += 5;
  });
  return photos;
}

describe("a chapter's story arriving", () => {
  it("records where the model judged the chapter happened", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({ photos, chapters, meta: { ...useOurTailTalesStore.getState().meta } });
    useOurTailTalesStore.getState().applyChapterStory(chapters[0]!.id, {
      title: "Sand Between Our Toes",
      dateLabel: "Summer 2015",
      blurb: "She met the sea.",
      scene: "beach",
    });
    const written = useOurTailTalesStore.getState().chapters[0]!;
    expect(written.scene).toBe("beach");
    expect(written.aiStatus).toBe("done");
  });

  it("never touches the owner's own choice of scene", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5).map((chapter, index) =>
      index === 0 ? { ...chapter, sceneOverride: "forest" as const } : chapter,
    );
    useOurTailTalesStore.setState({ photos, chapters });
    useOurTailTalesStore.getState().applyChapterStory(chapters[0]!.id, {
      title: "T",
      dateLabel: "",
      blurb: "",
      scene: "beach",
    });
    expect(useOurTailTalesStore.getState().chapters[0]!.sceneOverride).toBe("forest");
  });
});

describe("the closing page's line", () => {
  beforeEach(() => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({
      photos,
      chapters,
      meta: { ...useOurTailTalesStore.getState().meta, closingLine: undefined },
    });
  });

  it("is taken from the book's last chapter", () => {
    const last = useOurTailTalesStore.getState().chapters.at(-1)!;
    useOurTailTalesStore.getState().applyChapterStory(last.id, {
      title: "T",
      dateLabel: "",
      blurb: "",
      closingLine: "First to every door, still",
    });
    expect(useOurTailTalesStore.getState().meta.closingLine).toBe("First to every door, still");
  });

  it("is ignored from any other chapter, which was never asked for one", () => {
    const first = useOurTailTalesStore.getState().chapters[0]!;
    useOurTailTalesStore.getState().applyChapterStory(first.id, {
      title: "T",
      dateLabel: "",
      blurb: "",
      closingLine: "Not the last chapter's line",
    });
    expect(useOurTailTalesStore.getState().meta.closingLine).toBeUndefined();
  });

  it("carries a page's note onto the page plan, anchored to its photograph", () => {
    const chapter = useOurTailTalesStore.getState().chapters[0]!;
    useOurTailTalesStore.getState().applyChapterStory(chapter.id, {
      title: "T",
      dateLabel: "",
      blurb: "",
      pages: [{ photos: [1, 2], caption: "Hat on", note: "The decorations did not survive." }],
    });
    const plan = useOurTailTalesStore.getState().chapters[0]!.pagePlan!;
    const withNote = plan.find((page) => page.notes?.length);
    expect(withNote?.notes).toEqual([{ photo: withNote!.photos[1], text: "The decorations did not survive." }]);
  });
});

describe("the profile's cover pick", () => {
  const profile = (coverIndex?: number) => ({
    appearance: "a golden dog",
    accessories: [],
    motifs: [],
    palettes: [],
    coverIndex,
  });

  beforeEach(() => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({
      photos,
      chapters,
      pages: [],
      coverPickedByOwner: false,
      meta: { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: chapters[0]!.heroPhotoId },
    });
  });

  it("becomes the cover while nobody has chosen one", () => {
    useOurTailTalesStore.getState().applyPetProfile(profile(1), ["o3", "o17", "o40"]);
    const state = useOurTailTalesStore.getState();
    expect(state.meta.coverPhotoId).toBe("o17");
    expect(state.meta.petProfile?.appearance).toBe("a golden dog");
    expect(state.pages[0]?.photoIds).toEqual(["o17"]);
  });

  it("never replaces a cover the owner chose", () => {
    useOurTailTalesStore.getState().setCoverPhoto("o22");
    useOurTailTalesStore.getState().applyPetProfile(profile(1), ["o3", "o17", "o40"]);
    expect(useOurTailTalesStore.getState().meta.coverPhotoId).toBe("o22");
  });

  it("keeps the cover when the model made no usable pick", () => {
    const before = useOurTailTalesStore.getState().meta.coverPhotoId;
    useOurTailTalesStore.getState().applyPetProfile(profile(9), ["o3"]);
    expect(useOurTailTalesStore.getState().meta.coverPhotoId).toBe(before);
  });
});

describe("making the book longer at the moment of buying it", () => {
  it("keeps every chapter the new grouping leaves unchanged", () => {
    const photos = outings();
    const five = proposeChapters(photos, 5).map((chapter) => ({
      ...chapter,
      aiStatus: "done" as const,
      title: `Written ${chapter.index + 1}`,
    }));
    const six = replanChapters(five, photos, 6);

    expect(six).toHaveLength(6);
    // The first four outings are their own chapters either way.
    expect(six.slice(0, 4).map((chapter) => chapter.title)).toEqual([
      "Written 1",
      "Written 2",
      "Written 3",
      "Written 4",
    ]);
    // The last one is split in two, and both halves are new.
    expect(six.slice(4).every((chapter) => chapter.aiStatus === "idle")).toBe(true);
    expect(new Set(six.map((chapter) => chapter.id)).size).toBe(6);
    expect(six.map((chapter) => chapter.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("names the edited chapters a longer book would rewrite", () => {
    const photos = outings();
    const written = proposeChapters(photos, 5).map((chapter) => ({
      ...chapter,
      aiStatus: "done" as const,
      title: `Written ${chapter.index + 1}`,
      blurb: "As written.",
    }));
    const edited = written.map((chapter, index) =>
      index === 4 ? { ...chapter, blurb: "The owner's own words." } : chapter,
    );
    const impact = extensionImpact(
      {
        chapters: edited,
        photos,
        originalBook: { meta: useOurTailTalesStore.getState().meta, chapters: written, pages: [] },
      },
      6,
    );
    expect(impact.kept).toBe(4);
    expect(impact.rewritten.map((chapter) => chapter.title)).toEqual(["Written 5"]);
    expect(impact.edited.map((chapter) => chapter.title)).toEqual(["Written 5"]);
  });

  it("sets the flow up to write only the new chapters, and to come back to buy", () => {
    const photos = outings();
    const five = proposeChapters(photos, 5).map((chapter) => ({ ...chapter, aiStatus: "done" as const }));
    useOurTailTalesStore.setState({
      photos,
      chapters: five,
      chapterCount: 5,
      funnelState: "editing",
      revealPending: null,
    });
    useOurTailTalesStore.getState().extendBook(6);
    const state = useOurTailTalesStore.getState();
    expect(state.chapterCount).toBe(6);
    expect(state.funnelState).toBe("organizing");
    expect(state.revealPending).toBe("extended");
    expect(state.chapters.filter((chapter) => chapter.aiStatus !== "done")).toHaveLength(2);
  });

  it("refuses a length the photographs cannot fill", () => {
    const photos = outings();
    const five = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({ photos, chapters: five, chapterCount: 5 });
    useOurTailTalesStore.getState().extendBook(40);
    // Sixty photographs fill at most twelve chapters.
    expect(useOurTailTalesStore.getState().chapterCount).toBe(12);
  });
});

describe("changing photos on the page", () => {
  const chapters = (): Chapter[] =>
    proposeChapters(outings(), 5).map((chapter) => ({ ...chapter, aiStatus: "done" as const }));

  it("trades places with a photo already on another chapter's page", () => {
    const book = chapters();
    const outgoing = book[0]!.photoIds.find((id) => id !== book[0]!.heroPhotoId)!;
    const incoming = book[2]!.photoIds.find((id) => id !== book[2]!.heroPhotoId)!;
    const next = swapPhotosAcrossChapters(book, book[0]!.id, outgoing, incoming);
    expect(next[0]!.photoIds).toContain(incoming);
    expect(next[0]!.photoIds).not.toContain(outgoing);
    expect(next[2]!.photoIds).toContain(outgoing);
    expect(next[2]!.photoIds).not.toContain(incoming);
    // The newcomer prints on the page the outgoing photo was on.
    const pageOf = (chapter: Chapter, id: string) =>
      chapter.pagePlan?.findIndex((page) => page.photos.includes(id));
    expect(pageOf(next[0]!, incoming)).toBe(pageOf(book[0]!, outgoing));
  });

  it("swaps two photos within one chapter", () => {
    const book = chapters();
    const [a, b] = book[1]!.photoIds.filter((id) => id !== book[1]!.heroPhotoId);
    const next = swapPhotosAcrossChapters(book, book[1]!.id, a!, b!);
    expect(next[1]!.photoIds.indexOf(b!)).toBe(book[1]!.photoIds.indexOf(a!));
  });

  it("takes a photo off its page but keeps it in the album", () => {
    const photos = outings();
    const book = chapters();
    useOurTailTalesStore.setState({ photos, chapters: book, meta: { ...useOurTailTalesStore.getState().meta } });
    const target = book[0]!.photoIds.find((id) => id !== book[0]!.heroPhotoId)!;
    useOurTailTalesStore.getState().removePhotoFromPage(book[0]!.id, target);
    const state = useOurTailTalesStore.getState();
    expect(state.chapters[0]!.photoIds).not.toContain(target);
    expect(state.chapters[0]!.candidateIds).toContain(target);
    expect(state.photos.some((photo) => photo.id === target)).toBe(true);
    expect(state.pages.some((page) => page.photoIds.includes(target))).toBe(false);
  });
});

describe("the reveal", () => {
  it("is asked for once a first writing run produces a book", () => {
    useOurTailTalesStore.setState({
      funnelState: "ai_generating",
      chapters: [{ id: "a", aiStatus: "done" } as Chapter],
      revealPending: null,
      revealShown: false,
      originalBook: null,
    });
    useOurTailTalesStore.getState().finishStoryGeneration();
    expect(useOurTailTalesStore.getState().revealPending).toBe("first");
    useOurTailTalesStore.getState().dismissReveal();
    // A later retry of a missing chapter does not show it again.
    useOurTailTalesStore.setState({ funnelState: "ai_generating" });
    useOurTailTalesStore.getState().finishStoryGeneration();
    expect(useOurTailTalesStore.getState().revealPending).toBeNull();
  });
});


describe("chapter titles across the book", () => {
  it("are never printed twice: the chapter written second owns up to it", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({ photos, chapters });
    const store = useOurTailTalesStore.getState();
    store.applyChapterStory(chapters[0]!.id, { title: "Running the Halls", dateLabel: "", blurb: "" });
    useOurTailTalesStore.getState().applyChapterStory(chapters[1]!.id, { title: "Running the halls", dateLabel: "", blurb: "" });
    useOurTailTalesStore.getState().applyChapterStory(chapters[3]!.id, { title: "The Halls, Running", dateLabel: "", blurb: "" });
    const titles = useOurTailTalesStore.getState().chapters.map((chapter) => chapter.title);
    expect(titles[0]).toBe("Running the Halls");
    expect(titles[1]).toBe("Running the halls, Again");
    expect(titles[3]).toBe("The Halls, Running, Once More");
  });

  it("takes its dates, not 'again', when the chapter written second comes first in the book", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({ photos, chapters });
    useOurTailTalesStore.getState().applyChapterStory(chapters[2]!.id, { title: "Snow Days", dateLabel: "", blurb: "" });
    useOurTailTalesStore.getState().applyChapterStory(chapters[0]!.id, { title: "Snow Days", dateLabel: "January 2015", blurb: "" });
    expect(useOurTailTalesStore.getState().chapters[0]!.title).toBe("Snow Days, January 2015");
  });

  it("keeps the angle and whether another animal was seen, for the chapters written after", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({ photos, chapters });
    useOurTailTalesStore.getState().applyChapterStory(chapters[0]!.id, {
      title: "T",
      dateLabel: "",
      blurb: "",
      angle: "a second dog",
      otherAnimal: true,
    });
    expect(useOurTailTalesStore.getState().chapters[0]).toMatchObject({ angle: "a second dog", otherAnimal: true });
  });
});

describe("the photograph a chapter opens on", () => {
  it("is the one the writer picked, when it is neither the cover nor another chapter's opener", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    const chapter = chapters[0]!;
    const body = chapterBodyIds(chapter);
    useOurTailTalesStore.setState({ photos, chapters, meta: { ...useOurTailTalesStore.getState().meta, coverPhotoId: body[2]! } });

    // The cover: refused.
    useOurTailTalesStore.getState().applyChapterStory(chapter.id, { title: "T", dateLabel: "", blurb: "", opener: 3 });
    expect(useOurTailTalesStore.getState().chapters[0]!.heroPhotoId).toBe(chapter.heroPhotoId);

    // Another: taken, and the old opener joins the pages.
    useOurTailTalesStore.getState().applyChapterStory(chapter.id, { title: "T", dateLabel: "", blurb: "", opener: 1 });
    const after = useOurTailTalesStore.getState().chapters[0]!;
    expect(after.heroPhotoId).toBe(body[0]);
    const onPages = after.pagePlan!.flatMap((page) => page.photos);
    expect(onPages).toContain(chapter.heroPhotoId);
    expect(onPages).not.toContain(body[0]);
  });

  it("is never the cover a book starts with", () => {
    const photos = outings();
    useOurTailTalesStore.setState({ photos, chapterCount: 5, chapters: [], meta: { ...useOurTailTalesStore.getState().meta, coverPhotoId: null } });
    useOurTailTalesStore.getState().confirmBookSize();
    const state = useOurTailTalesStore.getState();
    expect(state.meta.coverPhotoId).not.toBeNull();
    expect(state.chapters.map((chapter) => chapter.heroPhotoId)).not.toContain(state.meta.coverPhotoId);
  });
});


describe("a new opener", () => {
  it("costs no page its line: not the page it leaves, nor the page the old opener joins", () => {
    const photos = outings();
    const chapters = proposeChapters(photos, 5);
    const chapter = chapters[0]!;
    const body = chapterBodyIds(chapter);
    useOurTailTalesStore.setState({ photos, chapters, meta: { ...useOurTailTalesStore.getState().meta, coverPhotoId: null } });
    const pages = [];
    for (let at = 0; at < body.length; at += 2) {
      pages.push({ photos: [at + 1, at + 2].filter((n) => n <= body.length), caption: `Line ${at}` });
    }
    useOurTailTalesStore.getState().applyChapterStory(chapter.id, { title: "T", dateLabel: "", blurb: "", pages, opener: 2 });
    const state = useOurTailTalesStore.getState();
    const printed = state.pages.filter((page) => page.chapterId === chapter.id && page.kind === "photos");
    expect(state.chapters[0]!.heroPhotoId).toBe(body[1]);
    expect(printed.every((page) => Boolean(page.caption))).toBe(true);
  });
});

describe("making the book again with photos added after it was made", () => {
  it("keeps the album, the intake and the length, and drops the book and every edit", () => {
    const photos = outings();
    const written = proposeChapters(photos, 5).map((chapter) => ({
      ...chapter,
      aiStatus: "done" as const,
      title: `Written ${chapter.index + 1}`,
    }));
    useOurTailTalesStore.setState({
      photos,
      chapters: written,
      chapterCount: 6,
      sizeConfirmed: false,
      funnelState: "editing",
      revealShown: true,
      coverPickedByOwner: true,
      originalBook: { meta: useOurTailTalesStore.getState().meta, chapters: written, pages: [] },
      meta: {
        petName: "Biscuit",
        birthYear: "2012",
        deathYear: "",
        species: "dog",
        stillHere: true,
        notes: "Loved the beach.",
        coverPhotoId: photos[3]!.id,
        themeId: "seaside" as never,
        paletteIndex: 2,
        closingPhotoId: photos[4]!.id,
        pageEdits: { cover: { elements: { "t:name": { dx: 0.1 } } } },
      },
    });

    useOurTailTalesStore.getState().rebuildBook();
    const state = useOurTailTalesStore.getState();

    expect(state.photos).toBe(photos);
    expect(state.chapters).toEqual([]);
    expect(state.pages).toEqual([]);
    expect(state.originalBook).toBeNull();
    expect(state.coverPickedByOwner).toBe(false);
    expect(state.revealShown).toBe(false);
    // Straight on to grouping at the length already settled.
    expect(state.sizeConfirmed).toBe(true);
    expect(state.chapterCount).toBe(6);
    expect(state.funnelState).toBe("album_ready");
    expect(state.meta).toEqual({
      petName: "Biscuit",
      birthYear: "2012",
      deathYear: "",
      species: "dog",
      stillHere: true,
      notes: "Loved the beach.",
      coverPhotoId: null,
    });
  });
});

describe("photos added to a made book", () => {
  const processed = (id: string, usable = true) =>
    ({
      id,
      fileName: `${id}.jpg`,
      fileSize: 1000,
      capturedAt: null,
      dateSource: "file",
      width: 3000,
      height: 2000,
      orientation: "landscape",
      qualityScore: 0.9,
      dHash: "0".repeat(16),
      fingerprint: id,
      usable,
    }) as never;

  it("are remembered as new, so the picker can show them first", () => {
    useOurTailTalesStore.setState({ photos: [], chapters: [{ id: "c1" } as Chapter], recentPhotoIds: [] });
    useOurTailTalesStore.getState().addProcessedPhotos([processed("n1"), processed("n2", false)]);
    expect(useOurTailTalesStore.getState().recentPhotoIds).toEqual(["n1"]);
  });

  it("are not new while the album is first being read", () => {
    useOurTailTalesStore.setState({ photos: [], chapters: [], recentPhotoIds: [] });
    useOurTailTalesStore.getState().addProcessedPhotos([processed("a1")]);
    expect(useOurTailTalesStore.getState().recentPhotoIds).toEqual([]);
  });
});
