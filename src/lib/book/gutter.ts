import { PAGE_INCHES, SAFE_INCHES } from "@/lib/book/layouts";
import { orderedInteriorPages } from "@/lib/pricing";
import type { BookPage } from "@/types/book";

/**
 * The gutter: the extra margin on the side of each page that is bound into
 * the spine.
 *
 * A hardcover's pages are glued into the binding, and the thicker the book
 * the more of each page's inner edge disappears into the fold. Every page
 * used to keep the same half inch from all four trims, which is Lulu's
 * minimum for a short book, and in a 304-page proof 46 pages had words
 * within an inch of the binding. Lulu's Book Creation Guide ("Gutter
 * Additions") gives the inside margin to add by page count, on the side
 * facing the spine only:
 *
 *   Less than 60    0 in        (0.5 in inside margin in all)
 *   61 to 150       0.125 in    (0.625 in)
 *   151 to 400      0.5 in      (1 in)
 *   400 to 600      0.625 in    (1.125 in)
 *   Over 600        0.75 in     (1.25 in)
 *
 * Source: https://assets.lulu.com/media/guides/en/lulu-book-creation-guide.pdf,
 * "Anatomy of a Book", read 29 November 2026.
 *
 * The page count is the one printed: the book's own pages made even and at
 * least the printer's minimum (`orderedInteriorPages`), the same number the
 * print file is built to and Lulu binds.
 */
export function gutterInches(printedPages: number): number {
  if (printedPages <= 60) return 0;
  if (printedPages <= 150) return 0.125;
  if (printedPages <= 400) return 0.5;
  if (printedPages <= 600) return 0.625;
  return 0.75;
}

/**
 * Which edge of an interior page is bound. The first page of the interior is
 * a right-hand page, bound on its left; every left-hand (even) page is bound
 * on its right.
 */
export function boundEdge(pageNumber: number): "left" | "right" {
  return pageNumber % 2 === 1 ? "left" : "right";
}

/**
 * The page's print-safe area, as shares of the 8.75in bleed page: half an
 * inch inside the trim on three sides, and that plus the gutter on the side
 * that is bound.
 */
export function safeBounds(page: Pick<BookPage, "pageNumber" | "gutter">): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const edge = SAFE_INCHES / PAGE_INCHES;
  const inner = (SAFE_INCHES + Math.max(0, page.gutter ?? 0)) / PAGE_INCHES;
  const bound = boundEdge(page.pageNumber);
  return {
    minX: bound === "left" ? inner : edge,
    minY: edge,
    maxX: 1 - (bound === "right" ? inner : edge),
    maxY: 1 - edge,
  };
}

/**
 * The pages, each with the gutter its book needs. Called wherever a book's
 * pages are made (`paginateBook`) or brought back from storage, so the
 * screen, the editor and the print file all read the same number from the
 * page itself.
 */
export function withGutters(pages: BookPage[], chapterCount: number): BookPage[] {
  const gutter = gutterInches(orderedInteriorPages(pages.length, Math.max(1, chapterCount)));
  if (pages.every((page) => (page.gutter ?? 0) === gutter)) return pages;
  return pages.map((page) => ({ ...page, gutter }));
}
