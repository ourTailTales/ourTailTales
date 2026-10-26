import { designContext, editablePage } from "@/lib/book/design";
import { coverContext, editableBackCover, editableFrontCover } from "@/lib/book/design/cover";
import { hasPageEdits, pageEditsOf, type EditProblem } from "@/lib/book/design/overrides";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The pre-order look at what the owner changed by hand.
 *
 * Every edited page is laid out again through the same layer that prints it
 * (`design/overrides`), and whatever that still finds worth a look — words
 * moved over a photograph, a sticker over words, two photographs overlapping
 * — is listed by print page (the cover as 0), for the print check to show
 * before anybody pays. Nothing here stops an order: a page that looks the way
 * its owner wanted is theirs to print.
 */
export type LayoutFinding = { pageNumber: number; problem: EditProblem };

export function editedLayoutFindings(args: {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  photos: Map<string, PhotoAsset>;
}): LayoutFinding[] {
  const { meta, chapters, pages, photos } = args;
  const findings: LayoutFinding[] = [];
  for (const page of pages) {
    const chapter = chapters.find((entry) => entry.id === page.chapterId);
    if (!hasPageEdits(pageEditsOf(page, { meta, chapter }))) continue;
    const edited = editablePage(page, designContext({ meta, chapter, chapters, photos }));
    for (const problem of edited.problems) {
      if (problem.severity === "warn") findings.push({ pageNumber: page.pageNumber, problem });
    }
  }
  if (hasPageEdits(meta.pageEdits?.cover) || hasPageEdits(meta.pageEdits?.back)) {
    const context = coverContext({ meta, chapters, photos });
    const boards = [
      hasPageEdits(meta.pageEdits?.cover) ? editableFrontCover(context) : null,
      hasPageEdits(meta.pageEdits?.back) ? editableBackCover(context) : null,
    ];
    for (const board of boards) {
      for (const problem of board?.problems ?? []) {
        if (problem.severity === "warn") findings.push({ pageNumber: 0, problem });
      }
    }
  }
  return findings;
}
