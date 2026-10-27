import {
  PDFArray,
  PDFDocument,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
  degrees,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import { brand, hexToRgb01 } from "@/lib/brand";

/**
 * Server-side watermarking for the free preview PDF.
 *
 * `interior-pdf.ts` can already stamp a watermark while it renders, but that
 * happens in the browser, where the flag is just as easy to omit as to pass.
 * This module re-stamps whatever bytes actually arrive, so the copy served to
 * a free reader is watermarked because the server made it so — not because a
 * client was well behaved.
 */

export const WATERMARK_TEXT = `PREVIEW · ${brand.domain}`;

const FONT_SIZE = 22;
const OPACITY = 0.2;
const ANGLE = 35;
/** Space between one repeat of the text and the next along a row. */
const GAP = 40;
/** Distance between rows, measured across them. */
const ROW_PITCH = 72;

/**
 * The mark repeats across the whole page, so cropping one corner or covering
 * one line does not get a clean page out of it. The colours rotate through
 * the brand's darker tones, so the mark reads on light and dark photos alike.
 */
const WATERMARK_COLORS = [
  brand.colors.periwinkle,
  brand.colors.sageDeep,
  "#4F6FA8",
  "#7A5296",
  "#C2702E",
].map((hex) => {
  const { r, g, b } = hexToRgb01(hex);
  return rgb(r, g, b);
});

/**
 * Returns a new PDF with the preview watermark across every page.
 *
 * The source bytes are never mutated; Phase 3 keeps the clean original next to
 * this one and swaps which is served after purchase.
 */
export async function watermarkPdf(
  pdfBytes: Uint8Array,
  text: string = WATERMARK_TEXT,
): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes);
  const font = await document.embedFont(StandardFonts.HelveticaBold);

  for (const page of document.getPages()) {
    drawTiledWatermark(page, font, text);
  }

  return document.save();
}

/**
 * The text in diagonal rows from corner to corner, each row offset by half a
 * step from the last, in rotating colours.
 *
 * Laid out in the rotated frame around the page centre and mapped back, so
 * the rows cover any trim size: the interior is 8.75in square, the cover is
 * not. The grid spans the page's diagonal, which is the widest the rotated
 * page can be, and anything drawn past the edge is simply clipped.
 */
export function drawTiledWatermark(
  page: PDFPage,
  font: PDFFont,
  text: string = WATERMARK_TEXT,
): void {
  const { width, height } = page.getSize();
  const radians = (ANGLE * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const step = font.widthOfTextAtSize(text, FONT_SIZE) + GAP;
  const reach = Math.hypot(width, height) / 2 + step;
  const rows = Math.ceil(reach / ROW_PITCH);
  const columns = Math.ceil(reach / step);

  for (let row = -rows; row <= rows; row += 1) {
    const shift = row % 2 === 0 ? 0 : step / 2;
    for (let column = -columns; column <= columns; column += 1) {
      const u = column * step + shift - step / 2;
      const v = row * ROW_PITCH;
      const colorIndex = (((row + column) % WATERMARK_COLORS.length) + WATERMARK_COLORS.length) %
        WATERMARK_COLORS.length;
      page.drawText(text, {
        x: width / 2 + u * cos - v * sin,
        y: height / 2 + u * sin + v * cos,
        font,
        size: FONT_SIZE,
        color: WATERMARK_COLORS[colorIndex],
        opacity: OPACITY,
        rotate: degrees(ANGLE),
      });
    }
  }
}

/**
 * Which pages of a PDF do not carry the preview watermark, by page number
 * from one, plus the page count.
 *
 * Read from each page's decoded content streams, the way the mark is written,
 * rather than by searching the raw file: pdf-lib compresses those streams and
 * writes shown text as hex, so the words are not in the bytes as such. Used to
 * prove a stored copy is watermarked, and to leave one alone that already is.
 */
export async function pagesWithoutWatermark(
  pdfBytes: Uint8Array,
): Promise<{ pages: number; unmarked: number[] }> {
  const document = await PDFDocument.load(pdfBytes);
  const latin1 = new TextDecoder("latin1");
  const unmarked: number[] = [];

  document.getPages().forEach((page, index) => {
    const contents = page.node.Contents();
    const streams = !contents
      ? []
      : contents instanceof PDFArray
        ? contents.asArray().map((ref) => document.context.lookup(ref))
        : [contents];
    const operators = streams
      .filter((stream): stream is PDFRawStream => stream instanceof PDFRawStream)
      .map((stream) => latin1.decode(decodePDFRawStream(stream).decode()))
      .map(revealHexStrings)
      .join("\n");
    if (!operators.includes(WATERMARK_TEXT)) unmarked.push(index + 1);
  });

  return { pages: document.getPageCount(), unmarked };
}

/** `<5052...> Tj` back into the characters it shows. */
function revealHexStrings(operators: string): string {
  return operators.replace(/<([0-9A-Fa-f]+)>/g, (match, hex: string) => {
    if (hex.length % 2 !== 0) return match;
    let out = "";
    for (let index = 0; index < hex.length; index += 2) {
      out += String.fromCharCode(parseInt(hex.slice(index, index + 2), 16));
    }
    return out;
  });
}
