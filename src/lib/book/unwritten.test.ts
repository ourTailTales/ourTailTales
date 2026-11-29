import { describe, expect, it } from "vitest";

import { chapterHasNoWords, unwrittenChapters } from "@/lib/book/unwritten";
import type { BookPage, Chapter } from "@/types/book";

function chapter(index: number, patch: Partial<Chapter> = {}): Chapter {
  return {
    id: `chapter-${index + 1}`,
    index,
    photoIds: [],
    candidateIds: [],
    startAt: null,
    endAt: null,
    title: `Chapter ${index + 1}`,
    dateLabel: "",
    blurb: "",
    places: [],
    heroPhotoId: null,
    aiStatus: "done",
    ...patch,
  };
}

function opener(chapterId: string, pageNumber: number): BookPage {
  return { id: `opener-${chapterId}`, kind: "chapter-opener", pageNumber, layoutId: "chapter-opener", photoIds: [], chapterId };
}

const pages = [opener("chapter-1", 3), opener("chapter-2", 9), opener("chapter-3", 15), opener("chapter-4", 21)];

describe("chapters with no words", () => {
  it("lets a written book through", () => {
    expect(unwrittenChapters([chapter(0), chapter(1), chapter(2)], pages)).toBeNull();
  });

  it("holds a chapter the AI could not write, and says where it opens", () => {
    const result = unwrittenChapters([chapter(0), chapter(1, { aiStatus: "error" }), chapter(2)], pages);
    expect(result?.chapters).toEqual([{ id: "chapter-2", number: 2, writing: false }]);
    expect(result?.pages).toEqual([9]);
    expect(result?.message).toBe(
      "Chapter 2 isn't written yet, so it would print with no words. Write it again, or add your own title and introduction, before you order.",
    );
  });

  it("names several, in book order", () => {
    const result = unwrittenChapters(
      [chapter(0, { aiStatus: "error" }), chapter(1), chapter(2, { aiStatus: "error" }), chapter(3, { aiStatus: "error" })],
      pages,
    );
    expect(result?.message).toMatch(/^Chapters 1, 3 and 4 aren't written yet, so they would print with no words\. Write them again/);
    expect(result?.pages).toEqual([3, 15, 21]);
  });

  it("says a chapter still being written will be ready in a moment", () => {
    const result = unwrittenChapters([chapter(0), chapter(1, { aiStatus: "pending" })], pages);
    expect(result?.message).toBe("Chapter 2 is still being written. It will be ready in a moment, and then you can order.");
    expect(result?.chapters[0]?.writing).toBe(true);
  });

  it("counts a chapter the customer wrote themselves as written", () => {
    expect(chapterHasNoWords(chapter(0, { aiStatus: "error", title: "The winter we moved" }))).toBe(false);
    expect(chapterHasNoWords(chapter(0, { aiStatus: "error", blurb: "Snow, at last." }))).toBe(false);
    expect(chapterHasNoWords(chapter(0, { aiStatus: "error", title: "  chapter 7 " }))).toBe(true);
    expect(chapterHasNoWords(chapter(0, { aiStatus: "error", title: "", blurb: "   " }))).toBe(true);
  });

  it("numbers chapters by where they are in the book, not by the title they were given", () => {
    // Chapters can be reordered: the third in the book is "Chapter 3" to the customer.
    const moved = [chapter(2), chapter(0), chapter(1, { aiStatus: "error", title: "Chapter 2" })];
    expect(unwrittenChapters(moved, pages)?.message).toMatch(/^Chapter 3 /);
  });
});
