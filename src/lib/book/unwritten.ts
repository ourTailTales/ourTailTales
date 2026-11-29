import type { BookPage, Chapter } from "@/types/book";

/**
 * Chapters with no words in them yet, and what to tell the customer.
 *
 * A chapter the AI could not write keeps the title it was grouped under
 * ("Chapter 3", `photo/cluster.ts`), an empty introduction and no captions.
 * The editor said so, but the order button and the buy sheet never asked,
 * so a book could be paid for and printed with chapters that were only
 * photographs under "Chapter 3". The same went for the PDF.
 *
 * A chapter counts as written once it has words, whoever wrote them: the AI
 * (`aiStatus: "done"`), or the customer, who can give a failed chapter a
 * title or an introduction of their own in the editor. Only a chapter with
 * neither is held back. One still being written is held back too, with a
 * different sentence: it will be ready in a moment.
 */
export type UnwrittenChapters = {
  /** Where each one is in the book, counted from 1, and whether it is still being written. */
  chapters: { id: string; number: number; writing: boolean }[];
  /** The interior page each one opens on, so the customer can go straight to it. */
  pages: number[];
  /** One sentence for the customer: which chapters, and what to do. */
  message: string;
};

/** "Chapter 3", or "Chapter 1"–"Chapter 50": the name a chapter has before it is written. */
const PLACEHOLDER_TITLE = /^chapter\s+\d+$/i;

/** Whether a chapter has no words in it yet: not written by the AI, nor by the customer. */
export function chapterHasNoWords(chapter: Chapter): boolean {
  if (chapter.aiStatus === "done") return false;
  const title = (chapter.title ?? "").trim();
  const ownTitle = title.length > 0 && !PLACEHOLDER_TITLE.test(title);
  const ownIntroduction = (chapter.blurb ?? "").trim().length > 0;
  return !ownTitle && !ownIntroduction;
}

function listed(numbers: number[]): string {
  if (numbers.length === 1) return `Chapter ${numbers[0]}`;
  const head = numbers.slice(0, -1).join(", ");
  return `Chapters ${head} and ${numbers[numbers.length - 1]}`;
}

/** The chapters with no words yet, or null when every chapter has some. */
export function unwrittenChapters(
  chapters: readonly Chapter[],
  pages: readonly BookPage[],
): UnwrittenChapters | null {
  const missing = chapters
    .map((chapter, index) => ({ chapter, number: index + 1 }))
    .filter(({ chapter }) => chapterHasNoWords(chapter))
    .map(({ chapter, number }) => ({
      id: chapter.id,
      number,
      writing: chapter.aiStatus === "pending" || chapter.aiStatus === "idle",
    }));
  if (missing.length === 0) return null;

  const pageNumbers = missing
    .map(({ id }) => pages.find((page) => page.chapterId === id && page.kind === "chapter-opener")?.pageNumber)
    .filter((pageNumber): pageNumber is number => typeof pageNumber === "number");

  const numbers = missing.map(({ number }) => number);
  const many = numbers.length > 1;
  const message = missing.every(({ writing }) => writing)
    ? `${listed(numbers)} ${many ? "are" : "is"} still being written. ${many ? "They" : "It"} will be ready in a moment, and then you can order.`
    : `${listed(numbers)} ${many ? "aren't" : "isn't"} written yet, so ${many ? "they" : "it"} would print with no words. Write ${many ? "them" : "it"} again, or add your own title and introduction, before you order.`;

  return { chapters: missing, pages: [...new Set(pageNumbers)].sort((a, b) => a - b), message };
}
