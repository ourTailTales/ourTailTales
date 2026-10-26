import { designContext, editablePage } from "@/lib/book/design";
import { coverContext, editableBackCover, editableFrontCover } from "@/lib/book/design/cover";
import { hasPageEdits, pageEditsOf, type EditedPage, type EditProblem } from "@/lib/book/design/overrides";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The pre-order look at what may not print the way its owner meant.
 *
 * Every page is laid out again through the same layer that prints it
 * (`design/overrides`), and whatever that still finds worth a look is listed
 * by print page (the cover as 0), for the print check to show before
 * anybody pays:
 *
 * - on a page the owner changed by hand, words moved over a photograph, a
 *   sticker over words, two photographs overlapping;
 * - on any page, words too long to fit even at the smallest they read at —
 *   an introduction made longer in the editor, a long note in a small card —
 *   which as they are would print ending on an ellipsis.
 *
 * Nothing here stops an order: a page that looks the way its owner wanted is
 * theirs to print.
 */
export type LayoutFinding = { pageNumber: number; problem: EditProblem };

type Book = {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  photos: Map<string, PhotoAsset>;
};

/** "page 12", "the cover", "the back cover": where the print check says the words are. */
function placeName(pageNumber: number, back = false): string {
  if (pageNumber > 0) return `page ${pageNumber}`;
  return back ? "the back cover" : "the cover";
}

/** The print check's line for words that do not fit: one per page, naming it. */
export function wordsCutMessage(place: string): string {
  return `The words on ${place} are too long to fit — shorten them, or they will print cut short.`;
}

function findingsOf(edited: EditedPage, pageNumber: number, changed: boolean, back = false): LayoutFinding[] {
  const findings: LayoutFinding[] = [];
  let cut = false;
  for (const problem of edited.problems) {
    if (problem.severity !== "warn") continue;
    if (problem.kind === "words-cut") {
      // One line per page, however many blocks on it are too long.
      if (cut) continue;
      cut = true;
      findings.push({ pageNumber, problem: { ...problem, message: wordsCutMessage(placeName(pageNumber, back)) } });
    } else if (changed) {
      findings.push({ pageNumber, problem });
    }
  }
  return findings;
}

export function editedLayoutFindings(args: Book): LayoutFinding[] {
  const { meta, chapters, pages, photos } = args;
  const findings: LayoutFinding[] = [];
  for (const page of pages) {
    const chapter = chapters.find((entry) => entry.id === page.chapterId);
    const changed = hasPageEdits(pageEditsOf(page, { meta, chapter }));
    const edited = editablePage(page, designContext({ meta, chapter, chapters, photos }));
    findings.push(...findingsOf(edited, page.pageNumber, changed));
  }
  const context = coverContext({ meta, chapters, photos });
  const front = editableFrontCover(context);
  if (front) findings.push(...findingsOf(front, 0, hasPageEdits(meta.pageEdits?.cover)));
  findings.push(...findingsOf(editableBackCover(context), 0, hasPageEdits(meta.pageEdits?.back), true));
  return findings;
}

/**
 * What the words on one page that do not fit are, by role (`title`, `story`,
 * `note-0`, `name`, `closing`…), so the editor can say so beside the field
 * they are typed into.
 */
export function cutWordRoles(edited: EditedPage | null): Set<string> {
  const roles = new Set<string>();
  if (!edited) return roles;
  for (const problem of edited.problems) {
    if (problem.kind !== "words-cut") continue;
    const element = edited.elements.find((entry) => entry.id === problem.id);
    for (const role of problem.roles ?? (element ? [element.role] : [])) roles.add(role);
  }
  return roles;
}
