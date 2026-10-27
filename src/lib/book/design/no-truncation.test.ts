import { afterEach, describe, expect, it } from "vitest";

import { designPage, editablePage } from "@/lib/book/design";
import { COVER_LAYOUTS } from "@/lib/book/coverLayouts";
import { coverContext, designBackCover, designFrontCover } from "@/lib/book/design/cover";
import { FACES } from "@/lib/book/design/faces";
import { THEMES, WORST, problemsIn, worstBook } from "@/lib/book/design/no-truncation.fixture";
import { layoutTextBlock } from "@/lib/book/design/text";
import { isCaptionLayout } from "@/lib/book/layouts";
import { MAX_NOTE_LENGTH } from "@/lib/book/pagination";
import { MAX_CAPTION_LENGTH } from "@/lib/book/page-plan";
import { MAX_CLOSING_LINE_LENGTH } from "@/lib/story/guard";
import { MAX_BLURB_LENGTH, MAX_TITLE_LENGTH } from "@/lib/story/limits";
import { cutWordRoles, editedLayoutFindings, wordsCutMessage } from "@/lib/book/edit-check";
import type { BookPage, Chapter } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * The longest words the book lets through, in every theme, on every page
 * that prints them: none of it may be cut short.
 *
 * A Garden Party book once printed two chapter introductions of 36 and 38
 * words ending "…the main event of the…" — inside the 25 to 40 words the
 * writer is held to. Every limit the app keeps is here at its worst: an
 * introduction of forty long words, as long as the guard lets through
 * (`MAX_BLURB_LENGTH`); a five-word title as long as it lets through; the
 * longest caption a page is given (`MAX_CAPTION_LENGTH`) and the longest
 * note (`MAX_NOTE_LENGTH`); the longest closing line; a sixty-letter name; a
 * long place and a long date. Every word of each has to be on the page, and
 * no line may end on an ellipsis.
 */

/** What each page must print in full. */
function expectedOn(page: BookPage): string[] {
  switch (page.kind) {
    case "chapter-opener":
      return [WORST.title, WORST.blurb, WORST.place.city];
    case "title":
      return [WORST.petName];
    case "closing":
      return [WORST.closing];
    case "photos":
      if (page.id.startsWith("worst-")) return isCaptionLayout(page.layoutId!) ? [WORST.note] : [WORST.caption];
      return [];
    default:
      return [];
  }
}

afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe("the longest words the book allows", () => {
  it("are the limits the app keeps", () => {
    const words = (text: string) => text.split(/\s+/).length;
    expect(words(WORST.blurb)).toBe(40);
    expect(WORST.blurb.length).toBeLessThanOrEqual(MAX_BLURB_LENGTH);
    expect(WORST.blurb.length).toBeGreaterThan(MAX_BLURB_LENGTH - 12);
    expect(words(WORST.title)).toBe(5);
    expect(WORST.title.length).toBe(MAX_TITLE_LENGTH);
    expect(WORST.caption.length).toBeLessThanOrEqual(MAX_CAPTION_LENGTH);
    expect(WORST.caption.length).toBeGreaterThan(MAX_CAPTION_LENGTH - 4);
    expect(WORST.note.length).toBe(MAX_NOTE_LENGTH);
    expect(WORST.closing.length).toBe(MAX_CLOSING_LINE_LENGTH);
    expect(WORST.petName.length).toBe(60);
  });

  for (const theme of THEMES) {
    for (const memorial of [false, true]) {
      it(`print whole in ${theme}${memorial ? ", in memory" : ""}`, { timeout: 60000 }, () => {
        const { meta, chapters, pages, contextFor } = worstBook(theme, memorial);
        const problems: string[] = [];
        for (const page of pages) {
          if (page.kind === "photos" && !page.id.startsWith("worst-")) continue;
          const design = designPage(page, contextFor(page));
          problems.push(...problemsIn(design, `${page.kind} ${page.id}`, expectedOn(page)));
        }
        const coverSafe = 0.5 / 8.5;
        for (const layout of COVER_LAYOUTS) {
          const covers = coverContext({ meta: { ...meta, coverLayoutId: layout.id }, chapters });
          problems.push(...problemsIn(designFrontCover(covers), `${layout.id} front cover`, [WORST.petName], coverSafe));
          problems.push(...problemsIn(designBackCover(covers), `${layout.id} back cover`, [WORST.closing, WORST.place.city], coverSafe));
        }
        expect(problems).toEqual([]);
      });
    }
  }
});

describe("words longer than the book allows", () => {
  // Only an owner's own typing gets here: the editor takes a story of up to
  // 1200 letters and a title of 90. Such words are set smaller, down to what
  // their face reads at; what still does not fit is said in the editor and
  // in the print check, and never cut without a word.
  const opener = (theme: ThemeId, blurb: string, extra: Partial<Chapter> = {}) => {
    const book = worstBook(theme, false);
    book.chapters[0] = { ...book.chapters[0]!, blurb, ...extra };
    const page = book.pages.find((entry) => entry.kind === "chapter-opener" && entry.chapterId === "chapter-1")!;
    return { ...book, page, context: book.contextFor(page) };
  };
  const photos = new Map();

  it("set a little longer than the limit smaller, whole, never under what they read at", () => {
    const longer = `${WORST.blurb} Mornings started early, and every single one of them began at the back door.`;
    for (const theme of THEMES) {
      const { page, context } = opener(theme, longer);
      const design = designPage(page, context);
      const lines = design.texts.flatMap((block) => layoutTextBlock(block).lines);
      expect(lines.some((line) => line.text.endsWith("…")), theme).toBe(false);
      for (const line of lines) expect(line.size, theme).toBeGreaterThanOrEqual(FACES[line.font].minSize - 1e-6);
      expect(cutWordRoles(editablePage(page, context)).size, theme).toBe(0);
    }
  });

  it("say so beside the words and in the print check when even the smallest will not hold them", { timeout: 120000 }, () => {
    // The most the editor takes. Clean Bold's long column holds even this, at its smallest.
    const essay = Array.from({ length: 6 }, () => WORST.blurb).join(" ").slice(0, 1200);
    let warned = 0;
    for (const theme of THEMES) {
      const { meta, chapters, pages, page, context } = opener(theme, essay);
      const edited = editablePage(page, context);
      const cut = edited.design.texts.some((block) => layoutTextBlock(block).lines.some((line) => line.text.endsWith("…")));
      const findings = editedLayoutFindings({ meta, chapters, pages: pages.filter((entry) => !entry.id.startsWith("worst-")), photos });
      if (!cut) {
        expect(findings, theme).toEqual([]);
        continue;
      }
      warned += 1;
      const problem = edited.problems.find((entry) => entry.kind === "words-cut");
      expect(problem?.severity, theme).toBe("warn");
      expect(cutWordRoles(edited), theme).toEqual(new Set(["story"]));
      expect(findings.map((finding) => [finding.pageNumber, finding.problem.message]), theme).toEqual([
        [page.pageNumber, wordsCutMessage(`page ${page.pageNumber}`)],
      ]);
    }
    expect(warned).toBeGreaterThan(10);
  });

  it("are found in words changed on the page itself, too", () => {
    const { page, context, chapters } = opener("garden", WORST.blurb);
    const essay = Array.from({ length: 6 }, () => WORST.blurb).join(" ");
    chapters[0] = { ...chapters[0]!, openerEdits: { theme: "garden", elements: { "t:story": { text: [essay] } } } };
    const edited = editablePage(page, { ...context, chapter: chapters[0] });
    expect(cutWordRoles(edited)).toEqual(new Set(["story"]));
  });

  it("leave a book within its limits with nothing to say", { timeout: 120000 }, () => {
    for (const theme of THEMES) {
      const { meta, chapters, pages } = worstBook(theme, theme === "forgetmenot");
      expect(editedLayoutFindings({ meta, chapters, pages: pages.filter((entry) => !entry.id.startsWith("worst-")), photos }), theme).toEqual([]);
    }
  });
});
