import { afterEach, describe, expect, it } from "vitest";

import { designPage } from "@/lib/book/design";
import { ORIENTATIONS, THEMES, WORST, worstBook } from "@/lib/book/design/no-truncation.fixture";
import { layoutTextBlock } from "@/lib/book/design/text";
import { PHOTO_LAYOUTS, isCaptionLayout } from "@/lib/book/layouts";
import { MAX_NOTE_LENGTH } from "@/lib/book/pagination";
import { MAX_CAPTION_LENGTH } from "@/lib/book/page-plan";
import { MAX_BLURB_LENGTH } from "@/lib/story/limits";
import type { BookPage } from "@/types/book";

/**
 * Every length of words up to the book's limits, not only the longest
 * (`no-truncation.test.ts`), in every theme: notes, captions and
 * introductions, beside photographs of every shape, with a long place and an
 * ordinary one. A short note once came out a line longer than its card —
 * measured at its slot's width, set at the card's — and printed cut short.
 */

afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe("every length up to the limits", () => {
  // Not only the longest: a short note can come out a line longer than its
  // card as surely as a long one, and photographs of every shape move the
  // words about. Each of these is cut at a word to the length given.
  const upTo = (text: string, length: number) => text.slice(0, length).replace(/\s+\S*$/, "");
  const NOTES = [...Array.from({ length: 14 }, (_, index) => 25 + index * 15), MAX_NOTE_LENGTH].map((length) => upTo(`${WORST.note} `, length + 1));
  const CAPTIONS = [25, 50, 75, 100, MAX_CAPTION_LENGTH].map((length) => upTo(`${WORST.caption} `, length + 1));
  const BLURBS = [120, 160, 200, 240, MAX_BLURB_LENGTH].map((length) => upTo(`${WORST.blurb} `, length + 1));

  for (const theme of THEMES) {
    it(`fit whole in ${theme}`, { timeout: 120000 }, () => {
      const problems: string[] = [];
      // The longest place and date, and an ordinary one.
      for (const [orientation, place, date] of ORIENTATIONS.flatMap((shape) => [
        [shape, WORST.place, "September 2021"],
        [shape, { city: "Portland", region: "Oregon", country: "United States" }, "November 2019"],
      ] as const)) {
        const { chapters: worst, contextFor } = worstBook(theme, false);
        const chapters = worst.map((chapter) => ({ ...chapter, places: [place] }));
        const context = (page: BookPage) => ({ ...contextFor(page), chapters, chapter: chapters.find((entry) => entry.id === page.chapterId), orientationOf: () => orientation, captionOf: () => date });
        const check = (page: BookPage, text: string) => {
          for (const block of designPage(page, context(page)).texts) {
            const laid = layoutTextBlock(block);
            if (laid.cut) problems.push(`${orientation} ${page.id} "${text.slice(0, 24)}…" (${text.length}) cut`);
          }
        };
        for (const layout of PHOTO_LAYOUTS) {
          for (const pageNumber of [3]) {
            const base: BookPage = { id: `${layout.id}-${pageNumber}`, kind: "photos", pageNumber, layoutId: layout.id, photoIds: Array.from({ length: layout.photoCount }, (_, index) => `p-0-${index + 1}`), chapterId: "chapter-1", chapterIndex: 0 };
            if (isCaptionLayout(layout.id)) for (const note of NOTES) check({ ...base, notes: Array.from({ length: layout.noteCount }, () => note) }, note);
            else for (const caption of CAPTIONS) check({ ...base, caption }, caption);
          }
        }
        for (const blurb of BLURBS) {
          for (const index of [0, 1]) {
            const chapter = { ...chapters[index]!, blurb, title: index ? "Snow Days" : WORST.title };
            const page: BookPage = { id: `opener-${index}`, kind: "chapter-opener", pageNumber: 2, layoutId: null, photoIds: [chapter.heroPhotoId!], chapterId: chapter.id, chapterIndex: index };
            for (const block of designPage(page, { ...context(page), chapter }).texts) {
              if (layoutTextBlock(block).cut) problems.push(`${orientation} opener ${index} "${blurb.slice(0, 24)}…" (${blurb.length}) cut`);
            }
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }
});

