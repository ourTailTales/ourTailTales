import * as fontkit from "fontkit";
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib";

import { FONT_FILES, type FontFile, type FontRoleName } from "@/lib/book/font-files";
import type { CoverFontId } from "@/types/book";

/**
 * The book's real typefaces, embedded in the PDF.
 *
 * pdf-lib only knows the 14 standard PDF fonts, so the printed book used to be
 * set in Times and Helvetica while the screen showed Cormorant, Merienda and
 * Caveat. The scrapbook design leans on the handwriting face for captions, so
 * the files are shipped in `public/fonts` (all SIL OFL) and embedded, subset
 * to the glyphs a book actually uses.
 *
 * Helvetica stayed on as the sans long after the others had gone, and a
 * standard font is never embedded: the PDF only names it and leaves the
 * printer to supply one, which Lulu's preflight flags. The sans is now Arimo,
 * drawn to Helvetica's widths so nothing reflows (see `font-files.ts`), and
 * the cover's "Inter" is Inter.
 *
 * Fetched lazily and once per page load: the bytes are only needed at the
 * moment a PDF is rendered, never to show the site. If a fetch fails a
 * preview still renders, in the standard fonts it always used to, and says so
 * through `embedded`; a print file must not, and `prepareOrder` refuses one.
 */

export { FONT_FILES, type FontFile, type FontRoleName } from "@/lib/book/font-files";

type FontLoader = (file: FontFile) => Promise<Uint8Array>;

const browserLoader: FontLoader = async (file) => {
  const response = await fetch(`/fonts/${file}`);
  if (!response.ok) throw new Error(`Font ${file} could not be loaded.`);
  return new Uint8Array(await response.arrayBuffer());
};

let loader: FontLoader = browserLoader;
const cache = new Map<FontFile, Promise<Uint8Array>>();

/** Tests read the files from disk; the browser fetches them. */
export function setFontLoader(next: FontLoader): void {
  loader = next;
  cache.clear();
  parsedFaces.clear();
}

function fontBytes(file: FontFile): Promise<Uint8Array> {
  let pending = cache.get(file);
  if (!pending) {
    pending = loader(file);
    // A failure is not cached, so the next render can try again.
    pending.catch(() => cache.delete(file));
    cache.set(file, pending);
  }
  return pending;
}

/**
 * The book's faces, embedded into one PDF on demand.
 *
 * A book uses five or six of the thirty-odd faces the themes draw on, and
 * every face pdf-lib is handed ends up in the file whether a letter of it
 * is set or not. So nothing is embedded up front: the renderer asks for the
 * faces a page sets (`load`) before drawing it, and reads them back by name
 * (`face`). The named members are the faces the cover, the spine and the
 * notice pages set directly; reading one that was never loaded is a bug and
 * says so.
 */
export type BookFonts = {
  /**
   * False when a real face could not be loaded and a standard font stands in:
   * one a PDF names but never carries. A preview can live with that; a print
   * file cannot, and `prepareOrder` refuses one.
   */
  readonly embedded: boolean;
  /** Embeds these faces, once each, however often asked. */
  load(names: Iterable<FontRoleName>): Promise<void>;
  /** A loaded face. */
  face(name: FontRoleName): PDFFont;
  /** Caveat — captions, handwritten lines. */
  readonly hand: PDFFont;
  readonly handBold: PDFFont;
  /** Cormorant Garamond — titles, the spine and running text. */
  readonly serif: PDFFont;
  readonly serifItalic: PDFFont;
  readonly serifBold: PDFFont;
  readonly merienda: PDFFont;
  readonly meriendaBold: PDFFont;
  readonly playfair: PDFFont;
  readonly playfairBold: PDFFont;
  /** Arimo, Helvetica's widths — small tracked labels, the imprint, Bold's text. */
  readonly sans: PDFFont;
  readonly sansBold: PDFFont;
  /** Inter — only the cover name, when the customer picks "Inter". */
  readonly inter: PDFFont;
  readonly interBold: PDFFont;
};

/**
 * pdf-lib expects the old `@pdf-lib/fontkit` fork, which cannot parse these
 * fonts (a Google Fonts build of Cormorant throws, and subsetting Caveat drops
 * letters). Upstream fontkit handles them; the only API difference pdf-lib
 * touches is that a subset now encodes to bytes in one call rather than
 * streaming, so this presents that as the stream pdf-lib listens to.
 */
type Listener = (value?: unknown) => void;

const fontkitForPdfLib = {
  create(data: Uint8Array) {
    const font = fontkit.create(data as Buffer) as fontkit.Font;
    const createSubset = font.createSubset.bind(font);
    Object.assign(font, {
      createSubset() {
        const subset = createSubset() as unknown as { encode: () => Uint8Array };
        return Object.assign(subset, {
          encodeStream() {
            const listeners: Record<string, Listener> = {};
            const stream = {
              on(event: string, listener: Listener) {
                listeners[event] = listener;
                return stream;
              },
            };
            queueMicrotask(() => {
              try {
                listeners.data?.(subset.encode());
                listeners.end?.();
              } catch (error) {
                listeners.error?.(error);
              }
            });
            return stream;
          },
        });
      },
    });
    return font;
  },
};

const documentFonts = new WeakMap<PDFDocument, BookFonts>();

/**
 * The parsed face behind each embedded font, kept so `drawable` can ask it
 * which characters it really has. pdf-lib does not say: it lays a character
 * the face lacks out as glyph 0, `.notdef`, which prints as an empty box.
 */
const facesOf = new WeakMap<PDFFont, fontkit.Font>();

/** One parse of each file for those questions, however many books are made. */
const parsedFaces = new Map<FontFile, fontkit.Font>();

function parsedFace(file: FontFile, bytes: Uint8Array): fontkit.Font {
  let face = parsedFaces.get(file);
  if (!face) {
    face = fontkit.create(bytes as Buffer) as fontkit.Font;
    parsedFaces.set(file, face);
  }
  return face;
}

/**
 * The book's fonts for `pdf`: one set per document, embedding each face the
 * first time it is loaded. `initial` faces are loaded before it returns.
 */
export async function loadBookFonts(
  pdf: PDFDocument,
  initial: Iterable<FontRoleName> = [],
): Promise<BookFonts> {
  let fonts = documentFonts.get(pdf);
  if (!fonts) {
    fonts = bookFontsFor(pdf);
    documentFonts.set(pdf, fonts);
  }
  await fonts.load(initial);
  return fonts;
}

/**
 * Whether the font files can be fetched right now — every face the book can
 * use, or the ones named. Checked before a print render starts, so an order
 * made offline fails in a second rather than after a minute of laying out
 * pages it would then refuse to send.
 */
export async function bookFontsAvailable(names?: Iterable<FontRoleName>): Promise<boolean> {
  const wanted = names ? [...names] : (Object.keys(FONT_FILES) as FontRoleName[]);
  try {
    await Promise.all(wanted.map((name) => fontBytes(FONT_FILES[name])));
    return true;
  } catch {
    return false;
  }
}

const LEGACY_NAMES = [
  "hand",
  "handBold",
  "serif",
  "serifItalic",
  "serifBold",
  "merienda",
  "meriendaBold",
  "playfair",
  "playfairBold",
  "sans",
  "sansBold",
  "inter",
  "interBold",
] as const satisfies readonly FontRoleName[];

/** The standard font that stands in for a face that would not load. */
function standardFor(name: FontRoleName): StandardFonts {
  if (
    name === "sansBold" ||
    name === "interBold" ||
    name === "quicksandBold" ||
    name === "alegreyaSC" ||
    name === "jostMedium" ||
    name === "nunitoHeavy" ||
    name === "fredoka" ||
    name === "righteous" ||
    name === "baloo" ||
    name === "balooSemi"
  ) {
    return StandardFonts.HelveticaBold;
  }
  if (name === "sans" || name === "inter" || name === "quicksand" || name === "jost" || name === "nunito" || name === "mulish" || name === "shantell") {
    return StandardFonts.Helvetica;
  }
  if (name === "nunitoItalic" || name === "mulishItalic" || name === "shantellItalic") return StandardFonts.HelveticaOblique;
  if (name === "courierBold") return StandardFonts.CourierBold;
  if (name === "courier") return StandardFonts.Courier;
  if (name === "courierItalic") return StandardFonts.CourierOblique;
  if (name === "yeseva") return StandardFonts.TimesRomanBold;
  if (name === "serif" || name === "lora" || name === "alegreya" || name === "playfair") return StandardFonts.TimesRoman;
  if (name === "serifBold" || name === "playfairBold" || name === "youngSerif" || name === "alfaSlab") return StandardFonts.TimesRomanBold;
  return StandardFonts.TimesRomanItalic;
}

function bookFontsFor(pdf: PDFDocument): BookFonts {
  const loaded = new Map<FontRoleName, Promise<PDFFont>>();
  const ready = new Map<FontRoleName, PDFFont>();
  let embedded = true;
  let registered = false;

  // Ligatures off: fontkit lays "Th" and "fi" out as one ligature glyph,
  // and pdf-lib, which measures and encodes text a character at a time,
  // then loses a letter of each pair ("The" printed as "T e"). Contextual
  // alternates off too, for the same reason — and the screen turns them off
  // to match (`PageCanvas`).
  const embed = async (name: FontRoleName): Promise<PDFFont> => {
    try {
      if (!registered) {
        pdf.registerFontkit(fontkitForPdfLib as unknown as Parameters<PDFDocument["registerFontkit"]>[0]);
        registered = true;
      }
      const file = FONT_FILES[name];
      const bytes = await fontBytes(file);
      const font = await pdf.embedFont(bytes, {
        subset: true,
        features: { liga: false, clig: false, dlig: false, calt: false },
      });
      facesOf.set(font, parsedFace(file, bytes));
      return font;
    } catch {
      embedded = false;
      return pdf.embedFont(standardFor(name));
    }
  };

  const face = (name: FontRoleName): PDFFont => {
    const font = ready.get(name);
    if (!font) throw new Error(`The ${name} face was used before it was loaded.`);
    return font;
  };

  const fonts = {
    get embedded() {
      return embedded;
    },
    async load(names: Iterable<FontRoleName>) {
      const wanted = [...new Set(names)];
      await Promise.all(
        wanted.map(async (name) => {
          let pending = loaded.get(name);
          if (!pending) {
            pending = embed(name);
            loaded.set(name, pending);
          }
          ready.set(name, await pending);
        }),
      );
    },
    face,
  } as BookFonts;
  for (const name of LEGACY_NAMES) {
    Object.defineProperty(fonts, name, { get: () => face(name), enumerable: true });
  }
  return fonts;
}

/** The face file behind each of the cover editor's name fonts. */
export function coverNameFace(fontId: CoverFontId, bold: boolean): FontRoleName {
  switch (fontId) {
    case "sans":
      return bold ? "interBold" : "inter";
    case "display":
      return bold ? "meriendaBold" : "merienda";
    case "caveat":
      return bold ? "handBold" : "hand";
    case "playfair":
      return bold ? "playfairBold" : "playfair";
    case "cover":
    default:
      return bold ? "serifBold" : "serif";
  }
}

/** The cover editor's five name fonts, as the real embedded faces (load `coverNameFace` first). */
export function coverNameFont(
  fontId: CoverFontId,
  fonts: BookFonts,
  bold: boolean,
): PDFFont {
  return fonts.face(coverNameFace(fontId, bold));
}

/**
 * Drops characters a font cannot draw.
 *
 * A standard-font fallback cannot encode anything outside WinAnsi and pdf-lib
 * throws on it, which would take the whole render down over one emoji in a
 * chapter title. An embedded face never throws: it quietly sets a character
 * it lacks as `.notdef`, and the book printed an empty box where the emoji
 * was. So an embedded face is asked, one code point at a time, whether it
 * has the glyph. Every line of text the book prints passes through here.
 */
export function drawable(font: PDFFont, text: string): string {
  const face = facesOf.get(font);
  const has = face
    ? (character: string) => face.hasGlyphForCodePoint(character.codePointAt(0)!)
    : (character: string) => {
        try {
          font.encodeText(character);
          return true;
        } catch {
          return false;
        }
      };
  const characters = [...text];
  const kept = characters.filter(has);
  if (kept.length === characters.length) return text;
  // What was left out leaves its spaces behind: "Mochi 🐾 Pip" would print
  // as "Mochi  Pip", and a name that ended in an emoji would be centred
  // with a space hanging off it.
  let result = kept.join("").replace(/ {2,}/g, " ");
  if (!/^\s/.test(text)) result = result.trimStart();
  if (!/\s$/.test(text)) result = result.trimEnd();
  return result;
}

/**
 * How far the letters of `text` actually reach above and below the baseline,
 * in points at `size`: each glyph's own outline for an embedded face, the
 * face's ascent and descent for a standard one. Used to keep a cover name
 * inside the safe area by its ink rather than by the line box, which for a
 * face like Merienda reaches a third of an em above any letter.
 */
export function inkExtent(
  font: PDFFont,
  text: string,
  size: number,
): { above: number; below: number } {
  const face = facesOf.get(font);
  if (!face) {
    const ascent = font.heightAtSize(size, { descender: false });
    return { above: ascent, below: font.heightAtSize(size) - ascent };
  }
  let top = 0;
  let bottom = 0;
  for (const character of text) {
    const { bbox } = face.glyphForCodePoint(character.codePointAt(0)!);
    if (bbox.maxY > bbox.minY) {
      top = Math.max(top, bbox.maxY);
      bottom = Math.min(bottom, bbox.minY);
    }
  }
  const scale = size / face.unitsPerEm;
  return { above: top * scale, below: -bottom * scale };
}
