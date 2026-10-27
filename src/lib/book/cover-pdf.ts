import {
  PDFDocument,
  clip,
  concatTransformationMatrix,
  degrees,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import {
  PT_PER_INCH,
  coverPanels,
  frontPanelOnPage,
  type CoverDimensionsPt,
  type CoverPanel,
} from "@/lib/book/coverGeometry";
import { coverContext, designBackCover, designFrontCover, designSpine } from "@/lib/book/design/cover";
import { FACES } from "@/lib/book/design/faces";
import { photoPlacement } from "@/lib/book/design/geometry";
import { PAGE_PT as DESIGN_PAGE_PT, type DesignContext, type PageDesign, type Print } from "@/lib/book/design/primitives";
import { drawDesign, hex } from "@/lib/book/design-pdf";
import { drawable, loadBookFonts, type BookFonts } from "@/lib/book/pdf-fonts";
import { rasterizeForPrint, releasePrintCanvas } from "@/lib/book/print-raster";
import { brand, hexToRgb01 } from "@/lib/brand";
import { formatExpiryDate } from "@/lib/drafts/expiry";
import * as assetStore from "@/lib/photo/assetStore";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

function brandRgb(hex: string) {
  const { r, g, b } = hexToRgb01(hex);
  return rgb(r, g, b);
}

const PAPER = brandRgb(brand.colors.white);
const INK = brandRgb(brand.colors.ink);

/** Below this a spine is too narrow to carry legible type. */
const MIN_SPINE_TEXT_PT = 22;
/** The spine name is never set larger than this, however thick the book. */
const MAX_SPINE_FONT_PT = 13;
/** A long name steps down to fit the spine's length, but not below this. */
const MIN_SPINE_FONT_PT = 6;

/**
 * The spine's line is drawn with its baseline this share of the size below
 * the point it is centred on, which puts the middle of the capitals there.
 */
const BASELINE_DROP = 0.35;

export type { CoverDimensionsPt } from "@/lib/book/coverGeometry";

/** What became of the cover's photographs in one render. */
type PhotoOutcome = {
  /** Every photograph the front shows made it in. */
  placed: boolean;
  /** The lowest effective resolution of those placed, when any were. */
  ppi: number | null;
};

export type CoverRenderResult = {
  blob: Blob;
  /**
   * False when the book's typefaces could not be loaded and the cover was
   * set in standard fonts that the file names but does not carry. A preview
   * can live with that; a print file cannot.
   */
  fontsEmbedded: boolean;
  /**
   * True when a photograph the cover is meant to carry is not there: none
   * was chosen, its original is no longer in this browser, or it could not
   * be read. An empty frame stands in for it, which no one should be sent.
   */
  photoMissing: boolean;
  /** The cover photographs' lowest effective resolution once placed, when any were. */
  photoPpi: number | null;
};

/**
 * Renders the full wrap cover at exactly the size Lulu reported.
 *
 * The spine width is never guessed — it comes from `POST /cover-dimensions/`
 * for this pod package and this interior page count. The front, the back
 * and the spine are all the book's own design (`design/cover.ts`), in its
 * theme and the style the owner chose, set in the theme's faces, embedded
 * from `public/fonts`.
 */
export async function renderCoverPdf(args: {
  meta: BookMeta;
  dimensions: CoverDimensionsPt;
  targetPpi?: number;
  photos?: Map<string, PhotoAsset>;
  chapters?: readonly Chapter[];
}): Promise<Blob> {
  return (await renderCoverPdfWithReport(args)).blob;
}

/**
 * `renderCoverPdf`, also saying whether the file is fit to print: whether
 * its fonts are embedded and whether its photographs made it in. Checkout
 * uses this and refuses a cover that fails either, before any order exists.
 */
export async function renderCoverPdfWithReport(args: {
  meta: BookMeta;
  dimensions: CoverDimensionsPt;
  targetPpi?: number;
  /** The book's photos, so each cover photograph can be decoded at the size it prints. */
  photos?: Map<string, PhotoAsset>;
  /**
   * The book's chapters: which theme the book is in when the owner has not
   * chosen one, the photographs a collage takes, and the places the back
   * cover collects. Without them the cover is drawn from `meta` alone — its
   * chosen theme or Garden Party — and the back carries no places.
   */
  chapters?: readonly Chapter[];
}): Promise<CoverRenderResult> {
  const { meta, dimensions, targetPpi = 300, photos, chapters } = args;

  try {
    const pdf = await PDFDocument.create();
    pdf.setTitle(meta.petName ? `${meta.petName}, cover` : "ourTailTales cover");
    pdf.setProducer("ourTailTales");

    const fonts = await loadBookFonts(pdf, ["sans", "sansBold"]);
    const context = coverContext({ meta, chapters, photos });
    const spine = designSpine(context);

    const page = pdf.addPage([dimensions.width, dimensions.height]);
    page.drawRectangle({ x: 0, y: 0, width: dimensions.width, height: dimensions.height, color: hex(spine.paper) });

    // From the left: wrap, bleed, back, spine, front, bleed, wrap. Every
    // position below is measured from one of these panels, never from the
    // sheet's edge.
    const panels = coverPanels(dimensions);

    const photo = await drawFront(pdf, page, { panel: panels.front, targetPpi, photos, fonts, context });

    /* -------------------------------- spine --------------------------------
     * Printed in the style's colours, the name in the theme's display face.
     * Read top to bottom, the American convention: the letters' tops face the
     * front cover, so the title reads on a shelf with the head tilted right
     * and on a table with the book face up. Centred between the two folds
     * and along the spine's length, and kept inside the spine's safe area:
     * a long name steps down to fit, and one that will not fit at a legible
     * size is left off rather than run onto the boards. */

    const { trim: spineTrim, safe: spineSafe } = panels.spine;
    if (panels.spineWidth > 0) {
      page.drawRectangle({ x: spineTrim.x, y: 0, width: spineTrim.width, height: dimensions.height, color: hex(spine.paper) });
    }
    if (panels.spineWidth >= MIN_SPINE_TEXT_PT) {
      await fonts.load([FACES[spine.face].file, FACES[spine.fallback].file]);
      for (const faceId of [spine.face, spine.fallback]) {
        const font = fonts.face(FACES[faceId].file);
        const spineText = drawable(font, meta.petName.trim()).trim();
        if (!spineText) break;
        const ascent = font.heightAtSize(1, { descender: false });
        const descent = font.heightAtSize(1) - ascent;
        // Across the spine, per point of size: the capitals' side of the
        // centre line and the descenders' side, whichever reaches further.
        const across = Math.max(ascent - BASELINE_DROP, descent + BASELINE_DROP);
        let size = Math.min(MAX_SPINE_FONT_PT, spineSafe.width / 2 / across);
        const length = font.widthOfTextAtSize(spineText, size);
        if (length > spineSafe.height) size *= spineSafe.height / length;
        // A face that would be set smaller than it reads at gives way to the theme's label face.
        if (faceId === spine.face && spine.face !== spine.fallback && size < FACES[faceId].minSize) continue;
        if (size < MIN_SPINE_FONT_PT) break;
        const textLength = font.widthOfTextAtSize(spineText, size);
        const centreX = spineTrim.x + spineTrim.width / 2;
        const centreY = spineTrim.y + spineTrim.height / 2;
        page.drawText(spineText, {
          // Turned a quarter clockwise, the baseline runs down the page and
          // the letters' tops point right, so "below the centre" is to the
          // left of it.
          x: centreX - size * BASELINE_DROP,
          y: centreY + textLength / 2,
          font,
          size,
          color: hex(spine.ink),
          rotate: degrees(-90),
        });
        break;
      }
    }

    /* --------------------------------- back ---------------------------------
     * The places they've been, the book's closing line and the colophon, in
     * the book's theme and on the style's ground (`design/cover.ts`) —
     * clipped to the back's own art, so nothing that runs off its edge runs
     * onto the spine. */

    await drawPanelDesign(page, panels.back, designBackCover(context), {
      fonts,
      imageFor: async () => null,
    });

    const bytes = await pdf.save();
    return {
      blob: new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
      fontsEmbedded: fonts.embedded,
      photoMissing: !photo.placed,
      photoPpi: photo.ppi,
    };
  } finally {
    releasePrintCanvas();
  }
}

/**
 * Wraps a customer-supplied PNG/JPG into a single-page PDF at exactly the
 * dimensions Lulu requires for this book — used at checkout when the
 * customer uploaded their own front+spine+back artwork instead of using the
 * in-app cover design. The file has already been validated to match
 * `dimensions` (see `lib/book/customCover`); a PDF upload skips this and
 * is checked and copied down to its one page there instead
 * (`printReadyCustomCoverPdf`).
 */
export async function wrapImageAsCoverPdf(args: {
  file: File;
  dimensions: CoverDimensionsPt;
}): Promise<Blob> {
  const { file, dimensions } = args;
  const pdf = await PDFDocument.create();
  pdf.setProducer("ourTailTales");

  const page = pdf.addPage([dimensions.width, dimensions.height]);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
  const embedded = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: dimensions.width,
    height: dimensions.height,
  });

  const out = await pdf.save();
  return new Blob([out as unknown as BlobPart], { type: "application/pdf" });
}

/**
 * Draws the front cover alone, filling an existing page.
 *
 * The teaser PDF opens on the cover rather than the title page, because the
 * cover is the one page with the customer's pet looking back at them — it is
 * the most persuasive thing in the file and belongs first. The print wrap
 * cannot be reused for that: it is one wide page carrying front, spine, and
 * back together.
 *
 * The page is the interior's bleed page, so the cover's trim is the middle
 * 8.5in of it, as an interior page's is: a preview cropped to the trim shows
 * exactly the square the editor does, and exactly the board the print wrap
 * lays out.
 */
export async function drawFrontCoverPage(
  pdf: PDFDocument,
  page: PDFPage,
  args: {
    meta: BookMeta;
    targetPpi?: number;
    photos?: Map<string, PhotoAsset>;
    chapters?: readonly Chapter[];
  },
): Promise<void> {
  const { meta, targetPpi = 150, photos, chapters } = args;
  const fonts = await loadBookFonts(pdf, ["sans"]);
  await drawFront(pdf, page, {
    panel: frontPanelOnPage(page.getSize().width),
    targetPpi,
    photos,
    fonts,
    context: coverContext({ meta, chapters, photos }),
  });
}

/**
 * The front: the book's cover in its style and theme (`design/cover.ts`),
 * with the owner's edits, its photographs decoded at the size each prints.
 */
async function drawFront(
  pdf: PDFDocument,
  page: PDFPage,
  args: {
    panel: CoverPanel;
    targetPpi: number;
    photos?: Map<string, PhotoAsset>;
    fonts: BookFonts;
    context: DesignContext;
  },
): Promise<PhotoOutcome> {
  const { panel, targetPpi, photos } = args;
  const design = designFrontCover(args.context);
  const unit = panel.trim.width;
  const scale = unit / DESIGN_PAGE_PT;
  // Each photograph once, at the size its window prints.
  const images = new Map<Print, PDFImage | null>();
  let placed = design.prints.length > 0;
  let ppi: number | null = null;
  for (const print of design.prints) {
    const window = photoPlacement(print);
    const image = print.photoId
      ? await printPhoto(pdf, coverPhoto(print.photoId, photos), targetPpi, {
          width: window.w * DESIGN_PAGE_PT * scale,
          height: window.h * DESIGN_PAGE_PT * scale,
        })
      : null;
    images.set(print, image?.embedded ?? null);
    if (!image) placed = false;
    else ppi = ppi === null ? image.ppi : Math.min(ppi, image.ppi);
  }
  await drawPanelDesign(page, panel, design, {
    fonts: args.fonts,
    imageFor: async (print) => images.get(print) ?? null,
    // A photograph that runs off the board carries on through the bleed and the wrap.
    beforeDesign: () => {
      for (const print of design.prints) {
        const image = images.get(print);
        if (print.edgeToEdge && image) carryPastTrim(page, panel, print, image);
      }
    },
  });
  return { placed: design.prints.length === 0 || placed, ppi };
}

/**
 * Carries an edge-to-edge photograph on past the trim, through the bleed
 * and the board wrap: mirrored across each trim edge its window reaches,
 * the way a canvas print is wrapped, so the picture runs on without a seam
 * if the cut wanders into the bleed, and the wrap, which folds round the
 * board's edge, carries nothing of its own. The trim itself shows exactly
 * the print the design placed — the crop the editor shows — drawn over this
 * by `drawDesign`.
 */
function carryPastTrim(page: PDFPage, panel: CoverPanel, print: Print, image: PDFImage): void {
  const { trim, art } = panel;
  const unit = trim.width;
  const left = print.cx - print.w / 2;
  const top = print.cy - print.h / 2;
  const window = { x: left + print.side, y: top + print.side, w: print.w - print.side * 2, h: print.h - print.side - print.bottom };
  const placed = photoPlacement(print);
  const toX = (x: number) => trim.x + x * unit;
  const toY = (y: number) => trim.y + trim.height - y * unit;
  const near = 1e-4;
  const reaches = {
    left: window.x <= near,
    right: window.x + window.w >= 1 - near,
    top: window.y <= near,
    bottom: window.y + window.h >= 1 - near,
  };
  const windowRect = { x: toX(window.x), y: toY(window.y + window.h), width: window.w * unit, height: window.h * unit };
  const imageRect = { x: toX(left + placed.x), y: toY(top + placed.y + placed.h), width: placed.w * unit, height: placed.h * unit };
  page.pushOperators(pushGraphicsState(), rectangle(art.x, art.y, art.width, art.height), clip(), endPath());
  for (const across of [-1, 0, 1]) {
    for (const up of [-1, 0, 1]) {
      if (across === 0 && up === 0) continue;
      if ((across < 0 && !reaches.left) || (across > 0 && !reaches.right)) continue;
      if ((up > 0 && !reaches.top) || (up < 0 && !reaches.bottom)) continue;
      // Mirrored across the window's own edge on that side.
      const edgeX = across > 0 ? windowRect.x + windowRect.width : windowRect.x;
      const edgeY = up > 0 ? windowRect.y + windowRect.height : windowRect.y;
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(across ? -1 : 1, 0, 0, up ? -1 : 1, across ? edgeX * 2 : 0, up ? edgeY * 2 : 0),
        rectangle(windowRect.x, windowRect.y, windowRect.width, windowRect.height),
        clip(),
        endPath(),
      );
      page.drawImage(image, imageRect);
      page.pushOperators(popGraphicsState());
    }
  }
  page.pushOperators(popGraphicsState());
}

/**
 * A cover design, drawn onto one board: the design's 0..1 square is the
 * board's trim, its paper carries on to the edge of the board's art, and
 * nothing it draws reaches past that art — so a bouquet running off the
 * back's edge stops at the spine fold rather than printing across it.
 */
async function drawPanelDesign(
  page: PDFPage,
  panel: CoverPanel,
  design: PageDesign,
  args: { fonts: BookFonts; imageFor: (print: Print) => Promise<PDFImage | null>; beforeDesign?: () => void },
): Promise<void> {
  const { trim, art } = panel;
  page.drawRectangle({ ...art, color: hex(design.paper) });
  args.beforeDesign?.();
  const scale = trim.width / DESIGN_PAGE_PT;
  page.pushOperators(
    pushGraphicsState(),
    rectangle(art.x, art.y, art.width, art.height),
    clip(),
    endPath(),
    concatTransformationMatrix(scale, 0, 0, scale, trim.x, trim.y),
  );
  try {
    await drawDesign({ page, pagePt: DESIGN_PAGE_PT, base: [scale, 0, 0, scale, trim.x, trim.y] }, design, args);
  } finally {
    page.pushOperators(popGraphicsState());
  }
}

type CoverPhoto = { file: File | undefined; size?: { width: number; height: number } };

function coverPhoto(photoId: string, photos?: Map<string, PhotoAsset>): CoverPhoto {
  const asset = photos?.get(photoId);
  return {
    file: assetStore.getFile(photoId),
    size: asset ? { width: asset.width, height: asset.height } : undefined,
  };
}

/** A photograph, cropped and sized for a `width` × `height` window (points) and embedded; null if it cannot be. */
async function printPhoto(
  pdf: PDFDocument,
  photo: CoverPhoto,
  targetPpi: number,
  rect: { width: number; height: number },
): Promise<{ embedded: PDFImage; ppi: number } | null> {
  if (!photo.file) return null;
  try {
    const placement = await rasterizeForPrint(photo.file, {
      widthInches: rect.width / PT_PER_INCH,
      heightInches: rect.height / PT_PER_INCH,
      targetPpi,
      quality: 0.9,
      sourceSize: photo.size,
    });
    const embedded = await pdf.embedJpg(new Uint8Array(await placement.blob.arrayBuffer()));
    return { embedded, ppi: placement.ppi };
  } catch {
    return null;
  }
}

/**
 * One small, calm line across the top of the teaser's cover saying how long
 * the preview is kept and how to keep the book.
 *
 * A file cannot count down, so the line carries the absolute date, which
 * stays true. Normal ink on a slim strip of paper: a note, not a warning.
 */
export function previewKeptNote(expiresAt: Date): string {
  return `We keep this preview until ${formatExpiryDate(expiresAt)}. A free account saves your book to your library at ${brand.domain}.`;
}

export async function drawPreviewKeptNote(
  pdf: PDFDocument,
  page: PDFPage,
  args: { expiresAt: Date; top: number; left: number; width: number },
): Promise<void> {
  const { expiresAt, top, left, width } = args;
  // The book's own sans, already in the file, rather than a standard font
  // the file would only name.
  const regular = (await loadBookFonts(pdf)).sans;
  const note = drawable(regular, previewKeptNote(expiresAt));

  const maxWidth = width * 0.92;
  let size = 9;
  while (regular.widthOfTextAtSize(note, size) > maxWidth && size > 6) {
    size -= 0.5;
  }

  // Just tall enough to keep the line readable over a cover photo.
  const stripHeight = 24;
  page.drawRectangle({
    x: left,
    y: top - stripHeight,
    width,
    height: stripHeight,
    color: PAPER,
    opacity: 0.9,
  });

  page.drawText(note, {
    x: left + width / 2 - regular.widthOfTextAtSize(note, size) / 2,
    y: top - stripHeight / 2 - size * 0.35,
    size,
    font: regular,
    color: INK,
  });
}
