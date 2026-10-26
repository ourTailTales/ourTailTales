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
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import {
  PT_PER_INCH,
  coverPanels,
  frontPanelOnPage,
  type CoverDimensionsPt,
  type CoverPanel,
  type Rect,
} from "@/lib/book/coverGeometry";
import {
  DEFAULT_COVER_FONT,
  DEFAULT_COVER_LAYOUT,
  CLASSIC_SCRIM_HEIGHT,
  CLASSIC_SCRIM_STOPS,
  DEFAULT_COVER_NAME_SIZE,
  KEEPSAKE_PAW,
  KEEPSAKE_RULES,
  MONOGRAM_LETTER,
  PLATE_RULE_HALF_WIDTH,
  PORTRAIT_MAT,
  PORTRAIT_WINDOW,
  coverTextTone,
  coverUsesPhoto,
  defaultNameAnchor,
  plateGeometry,
} from "@/lib/book/coverLayouts";
import { coverContext, designBackCover, designFrontCover } from "@/lib/book/design/cover";
import { photoPlacement } from "@/lib/book/design/geometry";
import { PAGE_PT as DESIGN_PAGE_PT, type DesignContext, type PageDesign, type Print } from "@/lib/book/design/primitives";
import { drawDesign, hex } from "@/lib/book/design-pdf";
import { DOODLE_PATHS, DOODLE_STROKE, lifespanText } from "@/lib/book/design/primitives";
import { verticalAlphaRampPng } from "@/lib/book/gradient-png";
import { resolvePalette, type BookPalette } from "@/lib/book/palette";
import { coverNameFace, coverNameFont, drawable, inkExtent, loadBookFonts, type BookFonts } from "@/lib/book/pdf-fonts";
import { rasterizeForPrint, releasePrintCanvas } from "@/lib/book/print-raster";
import { brand, hexToRgb01 } from "@/lib/brand";
import { formatExpiryDate } from "@/lib/drafts/expiry";
import * as assetStore from "@/lib/photo/assetStore";
import type { BookMeta, Chapter, CoverFontId, CoverLayoutId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

function brandRgb(hex: string) {
  const { r, g, b } = hexToRgb01(hex);
  return rgb(r, g, b);
}

const PAPER = brandRgb(brand.colors.white);
const INK = brandRgb(brand.colors.ink);
const PAPER_SOFT = brandRgb(brand.colors.memoryBlue);
const SCRIM = brandRgb(brand.colors.ink);

/** Below this a spine is too narrow to carry legible type. */
const MIN_SPINE_TEXT_PT = 22;
/** The spine name is never set larger than this, however thick the book. */
const MAX_SPINE_FONT_PT = 13;
/** A long name steps down to fit the spine's length, but not below this. */
const MIN_SPINE_FONT_PT = 6;

/**
 * Every line here is drawn with its baseline this share of the size below
 * the point it is centred on, which puts the middle of the capitals there.
 */
const BASELINE_DROP = 0.35;

export type { CoverDimensionsPt } from "@/lib/book/coverGeometry";

/** What became of the cover photograph in one render. */
type PhotoOutcome =
  | { placed: true; ppi: number }
  | { placed: false };

export type CoverRenderResult = {
  blob: Blob;
  /**
   * False when the book's typefaces could not be loaded and the cover was
   * set in standard fonts that the file names but does not carry. A preview
   * can live with that; a print file cannot.
   */
  fontsEmbedded: boolean;
  /**
   * True when this cover is meant to carry a photograph and does not: none
   * was chosen, its original is no longer in this browser, or it could not
   * be read. A flat panel stands in for it, which no one should be sent.
   */
  photoMissing: boolean;
  /** The cover photograph's effective resolution once placed, when one was. */
  photoPpi: number | null;
};

/**
 * Renders the full wrap cover at exactly the size Lulu reported.
 *
 * The spine width is never guessed — it comes from `POST /cover-dimensions/`
 * for this pod package and this interior page count. The name is set in the
 * face chosen in the cover editor, embedded from `public/fonts`.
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
 * its fonts are embedded and whether its photograph made it in. Checkout
 * uses this and refuses a cover that fails either, before any order exists.
 */
export async function renderCoverPdfWithReport(args: {
  meta: BookMeta;
  dimensions: CoverDimensionsPt;
  targetPpi?: number;
  /** The book's photos, so the cover photo can be decoded at the size it prints. */
  photos?: Map<string, PhotoAsset>;
  /**
   * The book's chapters: which theme the book is in when the owner has not
   * chosen one, and the places the back cover collects. Without them the
   * cover is drawn from `meta` alone — its chosen theme or Garden Party —
   * and the back carries no places.
   */
  chapters?: readonly Chapter[];
}): Promise<CoverRenderResult> {
  const { meta, dimensions, targetPpi = 300, photos, chapters } = args;

  try {
    const pdf = await PDFDocument.create();
    pdf.setTitle(meta.petName ? `${meta.petName}, cover` : "ourTailTales cover");
    pdf.setProducer("ourTailTales");

    const layoutId: CoverLayoutId = meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
    const fontId: CoverFontId = meta.coverFontId ?? DEFAULT_COVER_FONT;
    const fonts = await loadBookFonts(pdf, ["serif", "sans", "sansBold", coverNameFace(fontId, meta.coverNameBold ?? true)]);
    const context = coverContext({ meta, chapters, photos });
    // The back cover and spine are printed on the book's own paper and ink.
    const palette = resolvePalette(meta);
    const paper = brandRgb(palette.paper);
    const ink = brandRgb(palette.ink);

    const page = pdf.addPage([dimensions.width, dimensions.height]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: dimensions.width,
      height: dimensions.height,
      color: paper,
    });

    // From the left: wrap, bleed, back, spine, front, bleed, wrap. Every
    // position below is measured from one of these panels, never from the
    // sheet's edge.
    const panels = coverPanels(dimensions);

    const photo = await drawFront(pdf, page, {
      layoutId,
      fontId,
      panel: panels.front,
      coverPhoto: coverPhotoOf(meta, photos),
      targetPpi,
      meta,
      palette,
      fonts,
      context,
    });

    /* -------------------------------- spine --------------------------------
     * Read top to bottom, the American convention: the letters' tops face the
     * front cover, so the title reads on a shelf with the head tilted right
     * and on a table with the book face up. Centred between the two folds
     * and along the spine's length, and kept inside the spine's safe area:
     * a long name steps down to fit, and one that will not fit at a legible
     * size is left off rather than run onto the boards. */

    const spineText = drawable(fonts.serif, meta.petName.trim()).trim();
    if (panels.spineWidth >= MIN_SPINE_TEXT_PT && spineText) {
      const { trim: spineTrim, safe: spineSafe } = panels.spine;
      const font = fonts.serif;
      const ascent = font.heightAtSize(1, { descender: false });
      const descent = font.heightAtSize(1) - ascent;
      // Across the spine, per point of size: the capitals' side of the
      // centre line and the descenders' side, whichever reaches further.
      const across = Math.max(ascent - BASELINE_DROP, descent + BASELINE_DROP);
      let size = Math.min(MAX_SPINE_FONT_PT, spineSafe.width / 2 / across);
      const length = font.widthOfTextAtSize(spineText, size);
      if (length > spineSafe.height) size *= spineSafe.height / length;

      if (size >= MIN_SPINE_FONT_PT) {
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
          color: ink,
          rotate: degrees(-90),
        });
      }
    }

    /* --------------------------------- back ---------------------------------
     * The places they've been, the book's closing line and the colophon, in
     * the book's theme (`design/cover.ts`) — clipped to the back's own art,
     * so nothing that runs off its edge runs onto the spine. */

    await drawPanelDesign(page, panels.back, designBackCover(context), {
      fonts,
      imageFor: async () => null,
    });

    const bytes = await pdf.save();
    return {
      blob: new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
      fontsEmbedded: fonts.embedded,
      photoMissing: coverUsesPhoto(layoutId) && !photo.placed,
      photoPpi: photo.placed ? photo.ppi : null,
    };
  } finally {
    releasePrintCanvas();
  }
}

type CoverPhoto = { file: File | undefined; size?: { width: number; height: number } };

function coverPhotoOf(meta: BookMeta, photos?: Map<string, PhotoAsset>): CoverPhoto {
  if (!meta.coverPhotoId) return { file: undefined };
  const asset = photos?.get(meta.coverPhotoId);
  return {
    file: assetStore.getFile(meta.coverPhotoId),
    size: asset ? { width: asset.width, height: asset.height } : undefined,
  };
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
 * Draws the pet's name where the cover editor put it, in the chosen font and
 * size, on the front cover's trim — the square the editor shows.
 *
 * Shared by the print wrap (where the front is the right-hand board of a
 * wide sheet) and the teaser's standalone cover page (where it is the middle
 * of a bleed page), so both put the name in exactly the same place relative
 * to the artwork. Wherever the editor put it, it is kept inside the half-inch
 * safe area: a long name steps down to fit its width, and one set high or low
 * is nudged in until its letters clear the margin.
 */
function drawCoverName(
  page: PDFPage,
  args: {
    meta: BookMeta;
    layoutId: CoverLayoutId;
    nameFont: PDFFont;
    panel: CoverPanel;
  },
): void {
  const { meta, layoutId, nameFont, panel } = args;
  const { trim, safe } = panel;

  // An unnamed book prints no name. The editor's "Type name here" prompt
  // used to end up in the file.
  const petName = drawable(nameFont, meta.petName.trim()).trim();
  if (!petName) return;
  const anchor = meta.coverNameAnchor ?? defaultNameAnchor(layoutId);
  const nameColor = coverTextTone(layoutId) === "dark" ? brandRgb(resolvePalette(meta).ink) : PAPER;

  const [row, col] = anchor.split("-") as [string, string];
  const yPct = row === "top" ? 14 : row === "bottom" ? 87 : 50;
  const EDGE_INSET_PCT = 8;
  const centreY = trim.y + trim.height - (yPct / 100) * trim.height;
  const x =
    col === "left"
      ? trim.x + (EDGE_INSET_PCT / 100) * trim.width
      : col === "right"
        ? trim.x + ((100 - EDGE_INSET_PCT) / 100) * trim.width
        : trim.x + trim.width / 2;

  // Large, but never wider than the cover's safe area from where it starts:
  // a long name steps down to fit rather than running off the edge.
  const room =
    col === "left" ? safe.x + safe.width - x : col === "right" ? x - safe.x : safe.width;
  const maxWidth = Math.min(trim.width * 0.84, room);
  // A share of the trim, as on screen: `nameSize × 15` pt on the 612pt trim.
  let nameSize = (meta.coverNameSize ?? DEFAULT_COVER_NAME_SIZE) * 15 * (trim.width / 612);
  const measured = nameFont.widthOfTextAtSize(petName, nameSize);
  if (measured > maxWidth) nameSize *= maxWidth / measured;

  const underline = meta.coverNameUnderline ?? false;
  const underlineDrop = nameSize * 0.15;
  const underlineThickness = Math.max(0.75, nameSize * 0.045);

  // Up or down until the letters (and an underline) are inside the margin.
  const ink = inkExtent(nameFont, petName, nameSize);
  const below = Math.max(ink.below, underline ? underlineDrop + underlineThickness : 0);
  let baseline = centreY - nameSize * BASELINE_DROP;
  baseline = Math.min(baseline, safe.y + safe.height - ink.above);
  baseline = Math.max(baseline, safe.y + below);

  const width = nameFont.widthOfTextAtSize(petName, nameSize);
  const left = col === "left" ? x : col === "right" ? x - width : x - width / 2;
  page.drawText(petName, {
    x: left,
    y: baseline,
    font: nameFont,
    size: nameSize,
    color: nameColor,
  });
  if (underline) {
    page.drawLine({
      start: { x: left, y: baseline - underlineDrop },
      end: { x: left + width, y: baseline - underlineDrop },
      thickness: underlineThickness,
      color: nameColor,
    });
  }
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
  const panel = frontPanelOnPage(page.getSize().width);

  const layoutId: CoverLayoutId = meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
  const fontId: CoverFontId = meta.coverFontId ?? DEFAULT_COVER_FONT;
  const fonts = await loadBookFonts(pdf, ["serif", "sans", coverNameFace(fontId, meta.coverNameBold ?? true)]);

  await drawFront(pdf, page, {
    layoutId,
    fontId,
    panel,
    coverPhoto: coverPhotoOf(meta, photos),
    targetPpi,
    meta,
    palette: resolvePalette(meta),
    fonts,
    context: coverContext({ meta, chapters, photos }),
  });
}

/**
 * The front: the theme's own cover when the book wears one (`design/cover`),
 * otherwise the cover editor's style with the name where the owner put it.
 */
async function drawFront(
  pdf: PDFDocument,
  page: PDFPage,
  args: {
    layoutId: CoverLayoutId;
    fontId: CoverFontId;
    panel: CoverPanel;
    coverPhoto: CoverPhoto;
    targetPpi: number;
    meta: BookMeta;
    palette: BookPalette;
    fonts: BookFonts;
    context: DesignContext;
  },
): Promise<PhotoOutcome> {
  const themed = designFrontCover(args.context);
  if (themed) {
    let outcome: PhotoOutcome = { placed: false };
    const scale = args.panel.trim.width / DESIGN_PAGE_PT;
    await drawPanelDesign(page, args.panel, themed, {
      fonts: args.fonts,
      imageFor: async (print) => {
        if (!print.photoId) return null;
        const window = photoPlacement(print);
        const image = await printPhoto(pdf, args.coverPhoto, args.targetPpi, {
          x: 0,
          y: 0,
          width: window.w * DESIGN_PAGE_PT * scale,
          height: window.h * DESIGN_PAGE_PT * scale,
        });
        if (image) outcome = { placed: true, ppi: image.ppi };
        return image?.embedded ?? null;
      },
    });
    return outcome;
  }
  const photo = await drawCoverLayout(pdf, page, args);
  drawCoverName(page, {
    meta: args.meta,
    layoutId: args.layoutId,
    nameFont: coverNameFont(args.fontId, args.fonts, args.meta.coverNameBold ?? true),
    panel: args.panel,
  });
  return photo;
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
  args: { fonts: BookFonts; imageFor: (print: Print) => Promise<PDFImage | null> },
): Promise<void> {
  const { trim, art } = panel;
  page.drawRectangle({ ...art, color: hex(design.paper) });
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

/**
 * Draws the front-cover background for the chosen layout: photo placement
 * plus any color band/margin/scrim. Mirrors `CoverLayoutChrome` (the
 * on-screen version) so the print file matches what the customer designed.
 * The ourTailTales mark stays off the front cover — see the back-cover
 * colophon below for where it lives instead.
 *
 * Every share in `coverLayouts` is a share of the trim, the square the
 * editor draws; only backgrounds, full-bleed photographs and bands that run
 * off an edge carry on through the bleed and the board wrap (`panel.art`),
 * so nothing that is meant to reach the edge stops short of it.
 */
async function drawCoverLayout(
  pdf: PDFDocument,
  page: PDFPage,
  args: {
    layoutId: CoverLayoutId;
    panel: CoverPanel;
    coverPhoto: CoverPhoto;
    targetPpi: number;
    meta: BookMeta;
    palette: BookPalette;
    fonts: BookFonts;
  },
): Promise<PhotoOutcome> {
  const { layoutId, panel, coverPhoto, targetPpi, meta, palette, fonts } = args;
  const { trim, art } = panel;
  /** A share of the trim's width, from its left edge. */
  const atX = (share: number): number => trim.x + share * trim.width;
  /** A share of the trim's height, from its top edge, as CSS measures it. */
  const atY = (share: number): number => trim.y + trim.height - share * trim.height;

  switch (layoutId) {
    case "minimal": {
      const photo = await drawFullBleedPhoto(pdf, page, coverPhoto, targetPpi, panel);
      page.drawRectangle({ ...art, color: SCRIM, opacity: 0.4 });
      return photo;
    }

    case "editorial": {
      const photo = await drawFullBleedPhoto(pdf, page, coverPhoto, targetPpi, panel);
      // A bold ink title band across the vertical middle — mirrors
      // `CoverLayoutChrome`'s "editorial" case (top 40%, height 27%). It runs
      // off the cover's outer edge, so it is as wide as the art.
      page.drawRectangle({
        x: art.x,
        y: atY(0.4 + 0.27),
        width: art.width,
        height: trim.height * 0.27,
        color: SCRIM,
        opacity: 0.68,
      });
      return photo;
    }

    case "portrait": {
      // The photograph as a framed print on the book's own paper, the name
      // set on the paper beneath it.
      page.drawRectangle({ ...art, color: brandRgb(palette.paper) });
      const window: Rect = {
        x: atX(PORTRAIT_WINDOW.x),
        y: atY(PORTRAIT_WINDOW.y + PORTRAIT_WINDOW.h),
        width: PORTRAIT_WINDOW.w * trim.width,
        height: PORTRAIT_WINDOW.h * trim.height,
      };
      const mat = PORTRAIT_MAT * trim.width;
      page.drawRectangle({
        x: window.x - mat,
        y: window.y - mat,
        width: window.width + mat * 2,
        height: window.height + mat * 2,
        color: PAPER,
      });
      const photo = await drawPhotoOrFallback(pdf, page, coverPhoto, targetPpi, window);
      drawPlate(page, { meta, palette, fonts, trim, layoutId });
      return photo;
    }

    case "keepsake": {
      page.drawRectangle({ ...art, color: brandRgb(palette.paper) });
      const ink = brandRgb(palette.inkSoft);
      KEEPSAKE_RULES.forEach((inset, index) => {
        page.drawRectangle({
          x: trim.x + inset * trim.width,
          y: trim.y + inset * trim.height,
          width: trim.width * (1 - inset * 2),
          height: trim.height * (1 - inset * 2),
          borderColor: ink,
          borderWidth: index === 0 ? 1.6 : 0.8,
          borderOpacity: index === 0 ? 0.45 : 0.32,
        });
      });
      const paw = KEEPSAKE_PAW.size * trim.width;
      page.drawSvgPath(DOODLE_PATHS.paw.d, {
        x: trim.x + trim.width / 2 - paw / 2,
        y: atY(KEEPSAKE_PAW.cy) + paw / 2,
        scale: paw / 24,
        color: brandRgb(palette.accent),
        opacity: 0.85,
        borderWidth: DOODLE_STROKE,
      });
      drawPlate(page, { meta, palette, fonts, trim, layoutId });
      return { placed: false };
    }

    case "monogram": {
      page.drawRectangle({ ...art, color: brandRgb(palette.paper) });
      // The first letter the face can draw: an emoji at the front of a name
      // would otherwise be half a character, which prints as nothing at all.
      const [first] = [...drawable(fonts.serif, meta.petName.trim())];
      const initial = first ? [...first.toUpperCase()][0]! : "";
      if (initial.trim()) {
        const size = MONOGRAM_LETTER.size * trim.width;
        const width = fonts.serif.widthOfTextAtSize(initial, size);
        page.drawText(initial, {
          x: trim.x + trim.width / 2 - width / 2,
          y: atY(MONOGRAM_LETTER.cy) - size * BASELINE_DROP,
          size,
          font: fonts.serif,
          color: brandRgb(palette.accent),
          opacity: MONOGRAM_LETTER.opacity,
        });
      }
      drawPlate(page, { meta, palette, fonts, trim, layoutId });
      return { placed: false };
    }

    case "classic":
    default: {
      const photo = await drawFullBleedPhoto(pdf, page, coverPhoto, targetPpi, panel);
      await drawScrim(pdf, page, panel);
      return photo;
    }
  }
}

/**
 * The small rule and the years under it, on the covers whose name sits on
 * paper rather than on a photograph. Mirrors `PlateRule`/`PlateYears` in
 * `CoverLayoutChrome`.
 */
function drawPlate(
  page: PDFPage,
  args: {
    meta: BookMeta;
    palette: BookPalette;
    fonts: BookFonts;
    trim: Rect;
    layoutId: CoverLayoutId;
  },
): void {
  const { meta, palette, fonts, trim } = args;
  const plate = plateGeometry(args.layoutId);
  const centerX = trim.x + trim.width / 2;
  const ruleY = trim.y + trim.height - plate.ruleY * trim.height;

  page.drawLine({
    start: { x: centerX - PLATE_RULE_HALF_WIDTH * trim.width, y: ruleY },
    end: { x: centerX + PLATE_RULE_HALF_WIDTH * trim.width, y: ruleY },
    thickness: 0.9,
    color: brandRgb(palette.accent),
    opacity: 0.7,
  });

  const years = lifespanText(meta);
  if (!years) return;
  const size = trim.width * 0.032;
  const tracking = size * 0.34;
  const text = drawable(fonts.sans, years);
  const width =
    fonts.sans.widthOfTextAtSize(text, size) + tracking * Math.max(0, [...text].length - 1);
  let cursor = centerX - width / 2;
  for (const character of [...text]) {
    page.drawText(character, {
      x: cursor,
      y: trim.y + trim.height - plate.yearsY * trim.height - size * 0.8,
      size,
      font: fonts.sans,
      color: brandRgb(palette.inkSoft),
    });
    cursor += fonts.sans.widthOfTextAtSize(character, size) + tracking;
  }
}

/**
 * A photograph that fills the front cover out to the sheet's edges.
 *
 * The trim carries exactly the editor's crop: the photo centre-cropped to
 * the square, edge to edge of the 8.5in board, so what the customer framed
 * is what is printed. The bleed and the board wrap beyond it are filled with
 * the same picture mirrored across each edge, the way a canvas print is
 * wrapped: the image runs on without a seam if the cut wanders into the
 * bleed, and the wrap, which folds round the board's edge, carries nothing
 * of its own.
 *
 * It used to be one larger image stretched over the trim, bleed and wrap
 * together and centred on all three. The wrap only reaches past the outer
 * edge, so the pet's face sat off-centre on the finished board, and the
 * board showed only the middle of what the editor had shown.
 */
async function drawFullBleedPhoto(
  pdf: PDFDocument,
  page: PDFPage,
  coverPhoto: CoverPhoto,
  targetPpi: number,
  panel: CoverPanel,
): Promise<PhotoOutcome> {
  const { trim, art } = panel;
  const image = await printPhoto(pdf, coverPhoto, targetPpi, trim);
  if (!image) {
    page.drawRectangle({ ...art, color: PAPER_SOFT });
    return { placed: false };
  }

  page.pushOperators(
    pushGraphicsState(),
    rectangle(art.x, art.y, art.width, art.height),
    clip(),
    endPath(),
  );
  page.drawImage(image.embedded, trim);
  for (const across of [-1, 0, 1]) {
    for (const up of [-1, 0, 1]) {
      if (across === 0 && up === 0) continue;
      // The neighbouring square this copy would fill; none past the art.
      const x = trim.x + across * trim.width;
      const y = trim.y + up * trim.height;
      if (x >= art.x + art.width || x + trim.width <= art.x) continue;
      if (y >= art.y + art.height || y + trim.height <= art.y) continue;
      // Mirrored across the trim edge it shares with that square.
      const edgeX = across > 0 ? trim.x + trim.width : trim.x;
      const edgeY = up > 0 ? trim.y + trim.height : trim.y;
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(
          across ? -1 : 1,
          0,
          0,
          up ? -1 : 1,
          across ? edgeX * 2 : 0,
          up ? edgeY * 2 : 0,
        ),
      );
      page.drawImage(image.embedded, trim);
      page.pushOperators(popGraphicsState());
    }
  }
  page.pushOperators(popGraphicsState());
  return { placed: true, ppi: image.ppi };
}

/**
 * Places the cover photograph in `rect` (the framed portrait's window), or
 * a flat panel where it cannot be — which the caller reports, because a
 * print file must never carry one.
 */
async function drawPhotoOrFallback(
  pdf: PDFDocument,
  page: PDFPage,
  coverPhoto: CoverPhoto,
  targetPpi: number,
  rect: Rect,
): Promise<PhotoOutcome> {
  const image = await printPhoto(pdf, coverPhoto, targetPpi, rect);
  if (!image) {
    page.drawRectangle({ ...rect, color: PAPER_SOFT });
    return { placed: false };
  }
  page.drawImage(image.embedded, rect);
  return { placed: true, ppi: image.ppi };
}

/** The cover photograph, cropped and sized for `rect` and embedded; null if it cannot be. */
async function printPhoto(
  pdf: PDFDocument,
  coverPhoto: CoverPhoto,
  targetPpi: number,
  rect: Rect,
): Promise<{ embedded: PDFImage; ppi: number } | null> {
  if (!coverPhoto.file) return null;
  try {
    const placement = await rasterizeForPrint(coverPhoto.file, {
      widthInches: rect.width / PT_PER_INCH,
      heightInches: rect.height / PT_PER_INCH,
      targetPpi,
      quality: 0.9,
      sourceSize: coverPhoto.size,
    });
    const embedded = await pdf.embedJpg(new Uint8Array(await placement.blob.arrayBuffer()));
    return { embedded, ppi: placement.ppi };
  } catch {
    return null;
  }
}

/**
 * The classic scrim: one embedded alpha ramp stretched over the band. It used
 * to be 28 stacked translucent bands, and wherever two overlapped the opacity
 * doubled, so the "gradient" printed as a set of dark stripes.
 *
 * The band is the bottom `CLASSIC_SCRIM_HEIGHT` of the trim, as on screen;
 * below the trim it carries on at its darkest through the bleed and the wrap,
 * so the bottom edge of the board is as dark as the editor's.
 */
async function drawScrim(pdf: PDFDocument, page: PDFPage, panel: CoverPanel): Promise<void> {
  const { trim, art } = panel;
  const image = await pdf.embedPng(
    verticalAlphaRampPng(hexToRgb01(brand.colors.ink), [...CLASSIC_SCRIM_STOPS]),
  );
  page.drawImage(image, {
    x: art.x,
    y: trim.y,
    width: art.width,
    height: trim.height * CLASSIC_SCRIM_HEIGHT,
  });
  if (trim.y > art.y) {
    page.drawRectangle({
      x: art.x,
      y: art.y,
      width: art.width,
      height: trim.y - art.y,
      color: SCRIM,
      opacity: CLASSIC_SCRIM_STOPS[0].alpha,
    });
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
