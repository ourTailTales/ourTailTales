import { isLeafLocked } from "@/lib/book/teaser";
import type { BookPage } from "@/types/book";

/**
 * The book as it is held open: which pages face each other.
 *
 * A bound book opens on the inside of its front board, with page 1 — the
 * title — on the right, alone. From there every even page sits on the left
 * facing the odd page after it: 2 and 3, 4 and 5. A book that ends on an
 * even page has a blank right-hand side opposite it, and then the back board
 * closes it. That is how the interior PDF prints (`interior-pdf.ts` numbers
 * from 1 and pads at the back), so the reveal pairs pages exactly as the
 * customer will turn them in the printed copy rather than two at a time from
 * the start, which would put the title opposite the first chapter.
 *
 * The leaf keys are the editor's slide keys (`buildSlides`): an interior
 * page's own id, `cover` and `back-cover`. A spread can therefore be handed to
 * the editor, and found again afterwards, by any of its pages.
 */

export type Leaf =
  | { key: "cover"; kind: "front"; page: null }
  | { key: "back-cover"; kind: "back"; page: null }
  /** `index` is the page's 0-based place in the interior, which the teaser counts by. */
  | { key: string; kind: "page"; page: BookPage; index: number }
  /** Paper with nothing printed on it: the inside of a board, or the back of the last page. */
  | { key: string; kind: "blank"; page: null };

/** One opening of the book: a board on its own, or a left and a right page. */
export type Spread = {
  key: string;
  leaves: readonly Leaf[];
};

const FRONT: Leaf = { key: "cover", kind: "front", page: null };
const BACK: Leaf = { key: "back-cover", kind: "back", page: null };
const INSIDE_FRONT: Leaf = { key: "blank-inside-front", kind: "blank", page: null };
const LAST_VERSO: Leaf = { key: "blank-after-last", kind: "blank", page: null };

const pageLeaf = (page: BookPage, index: number): Leaf => ({ key: page.id, kind: "page", page, index });
const solo = (leaf: Leaf): Spread => ({ key: leaf.key, leaves: [leaf] });
const facing = (left: Leaf, right: Leaf): Spread => ({
  key: left.kind === "blank" ? right.key : left.key,
  leaves: [left, right],
});

/**
 * The book spread by spread, front cover to back.
 *
 * `pages` in their printed order, which is the order pagination numbers them
 * (`pageNumber` 1 to n). A book with no pages yet is only its cover, the way
 * the editor shows it.
 */
export function bookSpreads(pages: readonly BookPage[]): Spread[] {
  if (pages.length === 0) return [solo(FRONT)];
  const spreads: Spread[] = [solo(FRONT), facing(INSIDE_FRONT, pageLeaf(pages[0]!, 0))];
  for (let index = 1; index < pages.length; index += 2) {
    const left = pages[index]!;
    const right = pages[index + 1];
    spreads.push(facing(pageLeaf(left, index), right ? pageLeaf(right, index + 1) : LAST_VERSO));
  }
  spreads.push(solo(BACK));
  return spreads;
}

/**
 * The same book a page at a time, for a screen too narrow for two.
 *
 * The blank sides are left out: on their own they are just an empty screen
 * to swipe past.
 */
export function bookPages(pages: readonly BookPage[]): Spread[] {
  if (pages.length === 0) return [solo(FRONT)];
  return [solo(FRONT), ...pages.map((page, index) => solo(pageLeaf(page, index))), solo(BACK)];
}

/** Which spread a page (by its leaf key) is in, or -1 if it is in none. */
export function spreadIndexOf(spreads: readonly Spread[], key: string | null): number {
  if (!key) return -1;
  return spreads.findIndex((spread) => spread.leaves.some((leaf) => leaf.key === key));
}

/**
 * The page a spread is remembered by: its first printed side.
 *
 * What is kept between one showing and the next, and between the two-page
 * and one-page views, so turning a phone or coming back from the editor
 * finds the same place.
 */
export function anchorOf(spread: Spread): string {
  return spread.leaves.find((leaf) => leaf.kind !== "blank")?.key ?? spread.key;
}

/** What the reader is looking at, in words: "Front cover", "Page 1", "Pages 4–5". */
export function spreadLabel(spread: Spread): string {
  const numbers: number[] = [];
  for (const leaf of spread.leaves) {
    if (leaf.kind === "front") return "Front cover";
    if (leaf.kind === "back") return "Back cover";
    if (leaf.kind === "page") numbers.push(leaf.page.pageNumber);
  }
  if (numbers.length === 0) return "";
  if (numbers.length === 1) return `Page ${numbers[0]}`;
  return `Pages ${numbers[0]}–${numbers[numbers.length - 1]}`;
}

/** What a pencil on this side opens, said for a screen reader. */
export function editLabel(leaf: Leaf): string {
  if (leaf.kind === "front") return "Edit the cover";
  if (leaf.kind === "back") return "Edit the back cover";
  if (leaf.kind !== "page") return "";
  if (leaf.page.kind === "title") return "Edit the title page";
  return `Edit page ${leaf.page.pageNumber}`;
}

/**
 * Whether this side is past the free preview for this reader: the editor's
 * rule (`isLeafLocked`), so the reveal and the editor lock the same pages.
 * Blank paper is never locked; there is nothing on it to give away.
 */
export function leafLocked(leaf: Leaf, unlocked: boolean): boolean {
  if (leaf.kind === "blank") return false;
  if (leaf.kind === "page") return isLeafLocked(leaf.index, unlocked);
  return isLeafLocked(leaf.key, unlocked);
}
