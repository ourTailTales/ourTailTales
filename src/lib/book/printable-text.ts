import { FACES, FACE_IDS } from "@/lib/book/design/faces";
import { FONT_COVERAGE } from "@/lib/book/font-coverage";
import { FONT_FILES, type FontFile } from "@/lib/book/font-files";

/**
 * Which characters of a piece of text the printed book cannot draw.
 *
 * The book is set in the fonts in `public/fonts`, and none of them carries
 * emoji or, say, Chinese. A character a font lacks used to print as an empty
 * box; the renderer now leaves it out instead (`drawable` in `pdf-fonts.ts`),
 * which is better but still a surprise on a printed cover. This lets the
 * editor say so while the customer is still typing, from a table read out of
 * the same font files (`font-coverage.ts`), without loading any of them.
 *
 * By default a character counts as printable only if every one of the book's
 * faces has it: a pet's name is set on the cover in the face the customer
 * chose, on the spine in Cormorant, on the title page in the design's own
 * face, and so on, and a character missing from any of those goes missing
 * from that page. Pass `faces` to ask about one face alone.
 */

/**
 * Every face a book can set words in — the cover editor's, and every
 * theme's — except a face that hands a line it cannot draw to a fallback
 * (`FaceSpec.fallback`), since nothing goes missing from those.
 */
const FALLING_BACK = new Set<FontFile>(
  FACE_IDS.filter((id) => FACES[id].fallback).map((id) => FONT_FILES[FACES[id].file]),
);
const BOOK_FACES: readonly FontFile[] = Object.values(FONT_FILES).filter((file) => !FALLING_BACK.has(file));

/**
 * Invisible joiners and selectors inside an emoji or a ligature request. No
 * font draws them as a glyph of their own, so they are never what a customer
 * would call a missing character.
 */
function isIgnorable(codePoint: number): boolean {
  return (
    codePoint === 0x200c ||
    codePoint === 0x200d ||
    (codePoint >= 0xfe00 && codePoint <= 0xfe0f) ||
    (codePoint >= 0xe0100 && codePoint <= 0xe01ef)
  );
}

function covered(ranges: readonly number[], codePoint: number): boolean {
  // Binary search over the [first, last] pairs.
  let low = 0;
  let high = ranges.length / 2 - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const first = ranges[middle * 2];
    const last = ranges[middle * 2 + 1];
    if (codePoint < first) high = middle - 1;
    else if (codePoint > last) low = middle + 1;
    else return true;
  }
  return false;
}

/** Whether every one of `faces` can draw this code point. */
export function printableCodePoint(
  codePoint: number,
  faces: readonly FontFile[] = BOOK_FACES,
): boolean {
  return faces.every((face) => covered(FONT_COVERAGE[face], codePoint));
}

/**
 * The characters of `text` that will not print, each once, in the order they
 * first appear. A character is what a reader sees as one — a whole emoji,
 * flag or family included — where the browser can tell (`Intl.Segmenter`);
 * otherwise one code point. Spaces and line breaks are never reported.
 */
export function unprintableCharacters(
  text: string,
  faces: readonly FontFile[] = BOOK_FACES,
): string[] {
  const found: string[] = [];
  for (const character of characters(text)) {
    if (found.includes(character)) continue;
    const missing = [...character].some((symbol) => {
      const codePoint = symbol.codePointAt(0)!;
      if (/\s/u.test(symbol) || codePoint < 0x20 || isIgnorable(codePoint)) return false;
      return !printableCodePoint(codePoint, faces);
    });
    if (missing) found.push(character);
  }
  return found;
}

function characters(text: string): string[] {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    return Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment);
  }
  return [...text];
}

/** Whether a face can draw every character of `text` (spaces and joiners aside). */
export function faceCovers(file: FontFile, text: string): boolean {
  for (const symbol of text) {
    const codePoint = symbol.codePointAt(0)!;
    if (codePoint < 0x20 || /\s/u.test(symbol) || isIgnorable(codePoint)) continue;
    if (!covered(FONT_COVERAGE[file], codePoint)) return false;
  }
  return true;
}
