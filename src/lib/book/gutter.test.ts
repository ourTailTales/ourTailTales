import { describe, expect, it } from "vitest";

import { boundEdge, gutterInches, safeBounds, withGutters } from "@/lib/book/gutter";
import { paginateBook } from "@/lib/book/pagination";
import type { BookMeta, BookPage, Chapter } from "@/types/book";

describe("the gutter Lulu recommends", () => {
  it("adds nothing up to 60 pages, then 0.125, 0.5, 0.625 and 0.75 inch", () => {
    // Lulu Book Creation Guide, "Gutter Additions".
    expect([24, 54, 60].map(gutterInches)).toEqual([0, 0, 0]);
    expect([61, 124, 150].map(gutterInches)).toEqual([0.125, 0.125, 0.125]);
    expect([151, 304, 400].map(gutterInches)).toEqual([0.5, 0.5, 0.5]);
    expect([401, 504, 600].map(gutterInches)).toEqual([0.625, 0.625, 0.625]);
    expect([601, 800].map(gutterInches)).toEqual([0.75, 0.75]);
  });

  it("binds the first page, and every odd one, on its left", () => {
    expect([1, 2, 3, 24].map(boundEdge)).toEqual(["left", "right", "left", "right"]);
  });

  it("keeps half an inch from the trim on three sides and that plus the gutter on the bound one", () => {
    const inch = 1 / 8.75;
    const right = safeBounds({ pageNumber: 3, gutter: 0.5 });
    expect(right.minX).toBeCloseTo(1.125 * inch); // 0.125 bleed + 1in inside margin
    expect(1 - right.maxX).toBeCloseTo(0.625 * inch);
    expect(right.minY).toBeCloseTo(0.625 * inch);
    const left = safeBounds({ pageNumber: 4, gutter: 0.5 });
    expect(1 - left.maxX).toBeCloseTo(1.125 * inch);
    expect(left.minX).toBeCloseTo(0.625 * inch);
    expect(safeBounds({ pageNumber: 4 })).toEqual(safeBounds({ pageNumber: 4, gutter: 0 }));
  });

  it("reads the book's printed length: even, at least 24, no more than the chapters bought", () => {
    const pages = (count: number): BookPage[] =>
      Array.from({ length: count }, (_u, index) => ({ id: `p${index}`, kind: "photos", pageNumber: index + 1, layoutId: null, photoIds: [] }));
    // 59 pages print as 60: no gutter. 61 print as 62: an eighth of an inch.
    expect(withGutters(pages(59), 6)[0]!.gutter ?? 0).toBe(0);
    expect(withGutters(pages(61), 7)[0]!.gutter).toBe(0.125);
    // 160 pages from 12 chapters can only be ordered as 124.
    expect(withGutters(pages(160), 12)[0]!.gutter).toBe(0.125);
    expect(withGutters(pages(160), 16)[0]!.gutter).toBe(0.5);
    // Every page of a book gets the same gutter.
    expect(new Set(withGutters(pages(200), 20).map((page) => page.gutter))).toEqual(new Set([0.5]));
  });

  it("is set on every page a book is paginated into", () => {
    const chapters: Chapter[] = Array.from({ length: 12 }, (_u, index) => ({
      id: `chapter-${index + 1}`,
      index,
      photoIds: Array.from({ length: 30 }, (_p, photo) => `p-${index}-${photo}`),
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `Chapter ${index + 1}`,
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: `p-${index}-0`,
      aiStatus: "done",
    }));
    const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null };
    const pages = paginateBook(meta, chapters);
    expect(pages.length).toBeGreaterThan(60);
    expect(pages.every((page) => page.gutter === gutterInches(Math.max(24, pages.length + (pages.length % 2))))).toBe(true);
  });
});
