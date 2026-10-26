import { beforeEach, describe, expect, it } from "vitest";

import {
  advanceBatchProgress,
  beginBatchProgress,
  bookIsWritten,
  secondsRemaining,
  STORY_STOPPED_MESSAGE,
  storyProgress,
  useOurTailTalesStore,
} from "@/store/useOurTailTalesStore";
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
