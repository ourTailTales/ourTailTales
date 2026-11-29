import { BLEED_INCHES, TRIM_INCHES } from "@/lib/book/layouts";

/**
 * Shared measurements for the hardcover casewrap cover, used by the print PDF
 * (`cover-pdf.ts`, server and checkout) and to check the size Lulu gives us
 * (`lulu/client.ts`). Keeping these in one place avoids
 * them drifting apart (see `cover-pdf.ts`'s history: the print renderer once
 * computed the wrap without this term and shipped covers whose art stopped
 * short of the true edge).
 */

export const PT_PER_INCH = 72;
export const TRIM_PT = TRIM_INCHES * PT_PER_INCH;
export const BLEED_PT = BLEED_INCHES * PT_PER_INCH;

/**
 * Hardcover casewrap's board-wrap allowance — separate from print bleed.
 * Lulu wraps the cover sheet 0.75" around each board edge (top, bottom, and
 * the two outer edges of the front/back panels) for every casewrap SKU,
 * regardless of page count; only the spine varies with page count, and Lulu
 * folds that variation into the total width/height `fetchCoverDimensions`
 * already returns. This constant is what lets us split that already-correct
 * total back into front/spine/back panel positions locally.
 */
export const HARDCOVER_WRAP_INCHES = 0.75;
export const WRAP_PT = HARDCOVER_WRAP_INCHES * PT_PER_INCH;

export type CoverDimensionsPt = { width: number; height: number };

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Lulu's guidance for a casewrap cover: keep type and anything else that must
 * not be lost at least half an inch inside the trim of each board, and an
 * eighth of an inch clear of each spine fold ("be sure there is 0.125"
 * blank space on both sides of your type", Lulu's casewrap help; it was a
 * sixteenth here).
 */
export const COVER_SAFETY_PT = 0.5 * PT_PER_INCH;
export const SPINE_SAFETY_PT = 0.125 * PT_PER_INCH;

/**
 * How much of the cover past the 8.5in trim shows on the closed book, on the
 * head, the tail and the fore-edge of each board (never on the spine side).
 *
 * The boards are larger than the pages they hold: Lulu's casewrap help gives
 * the overhang as 0.125in, "can range from 0.125 inches to 0.25 inches",
 * and its official template for this book (8.5 x 8.5in casewrap, fetched 29
 * November 2026 at 24, 124 and 304 pages) draws the board as 8.75 x 9in,
 * a quarter inch past the trim on those three sides. The code treated that
 * strip as bleed: a full-photo cover showed the mirrored copy of its photo
 * there, and a theme's sky that stopped just past the trim left a line of
 * paper. Up to here is printed as the face of the board.
 */
export const BOARD_OVERHANG_INCHES = 0.25;

/**
 * How far type keeps from the spine on each board: Lulu's template puts the
 * safety line 0.625in from the spine edge, clear of the hinge (the fold a
 * quarter inch from the spine) and of the eighth of an inch the cover can
 * shift. Half an inch on the other three sides, as before.
 */
export const SPINE_SIDE_SAFETY_INCHES = 0.625;

/** One board of the cover: what the reader sees, and what is printed for it. */
export type CoverPanel = {
  /** The finished 8.5in board face, where the editor's square is. */
  trim: Rect;
  /**
   * Everything printed for this board: the trim plus the bleed and the
   * board wrap on its three outer edges, out to the edge of the sheet. A
   * background or a full-bleed photograph fills this; it stops at the spine.
   */
  art: Rect;
  /** The trim less `COVER_SAFETY_PT` on every side, where type may go. */
  safe: Rect;
};

export type CoverPanels = {
  back: CoverPanel;
  /** The spine between the two folds, the trim's height tall. */
  spine: { trim: Rect; safe: Rect };
  spineWidth: number;
  front: CoverPanel;
};

/**
 * Where front, spine and back sit on the one wide sheet Lulu prints.
 *
 * From the left: wrap, bleed, the back's 8.5in, the spine, the front's 8.5in,
 * bleed, wrap; and the same wrap and bleed above and below the 8.5in height.
 * Every position on the cover is measured from one of these rectangles. The
 * renderer used to work each one out in place, and three of them forgot a
 * term: the spine text sat on the back cover, the colophon sat in the board
 * wrap, and the front's percentages were taken of the whole right-hand side
 * of the sheet instead of the square the editor shows.
 */
export function coverPanels(dimensions: CoverDimensionsPt): CoverPanels {
  const edge = WRAP_PT + BLEED_PT;
  const spineWidth = Math.max(0, dimensions.width - edge * 2 - TRIM_PT * 2);
  const backTrim: Rect = { x: edge, y: edge, width: TRIM_PT, height: TRIM_PT };
  const spineTrim: Rect = { x: edge + TRIM_PT, y: edge, width: spineWidth, height: TRIM_PT };
  const frontTrim: Rect = {
    x: edge + TRIM_PT + spineWidth,
    y: edge,
    width: TRIM_PT,
    height: TRIM_PT,
  };
  return {
    back: {
      trim: backTrim,
      art: { x: 0, y: 0, width: backTrim.x + TRIM_PT, height: dimensions.height },
      safe: inset(backTrim, COVER_SAFETY_PT),
    },
    spine: {
      trim: spineTrim,
      safe: {
        x: spineTrim.x + SPINE_SAFETY_PT,
        y: spineTrim.y + COVER_SAFETY_PT,
        width: Math.max(0, spineWidth - SPINE_SAFETY_PT * 2),
        height: TRIM_PT - COVER_SAFETY_PT * 2,
      },
    },
    spineWidth,
    front: {
      trim: frontTrim,
      art: {
        x: frontTrim.x,
        y: 0,
        width: dimensions.width - frontTrim.x,
        height: dimensions.height,
      },
      safe: inset(frontTrim, COVER_SAFETY_PT),
    },
  };
}

/**
 * The front cover alone, on a square page of `pagePt` — the teaser's and the
 * previews' opening page, which is the interior's 8.75in bleed page. The
 * trim is centred on it and the art is the whole page.
 */
export function frontPanelOnPage(pagePt: number): CoverPanel {
  const margin = (pagePt - TRIM_PT) / 2;
  const trim: Rect = { x: margin, y: margin, width: TRIM_PT, height: TRIM_PT };
  return {
    trim,
    art: { x: 0, y: 0, width: pagePt, height: pagePt },
    safe: inset(trim, COVER_SAFETY_PT),
  };
}

export function inset(rect: Rect, by: number): Rect {
  return {
    x: rect.x + by,
    y: rect.y + by,
    width: Math.max(0, rect.width - by * 2),
    height: Math.max(0, rect.height - by * 2),
  };
}

/* ------------------------- what Lulu says the cover is ------------------------ */

/** Rounding in Lulu's answer, and nothing more, should separate it from ours. */
const LULU_HEIGHT_TOLERANCE_INCHES = 0.02;

/** A spine wider than this is not one of our books (the longest is about 1.5in). */
const MAX_SPINE_INCHES = 4;

const UNIT_TO_INCHES: Record<string, number> = {
  in: 1,
  inch: 1,
  inches: 1,
  pt: 1 / PT_PER_INCH,
  point: 1 / PT_PER_INCH,
  points: 1 / PT_PER_INCH,
  mm: 1 / 25.4,
  millimeter: 1 / 25.4,
  millimeters: 1 / 25.4,
};

/**
 * Lulu's `/cover-dimensions/` answer, read and checked.
 *
 * Everything on the cover is placed by subtracting known allowances from
 * the total Lulu returns, so a wrong total misplaces every panel without any
 * error: a spine that comes out negative, or a height that is not this
 * book's, means the answer is for some other product (a pod package that is
 * not this casewrap) or in a unit we did not ask for. That is refused here,
 * in words someone can act on, rather than printed.
 */
export function coverDimensionsFromLulu(data: {
  width: string | number;
  height: string | number;
  unit?: string;
}): { width: number; height: number; widthInches: number; heightInches: number } {
  const unit = String(data.unit ?? "inch").trim().toLowerCase();
  const toInches = UNIT_TO_INCHES[unit];
  if (!toInches) {
    throw new Error(`Lulu returned cover dimensions in an unknown unit ("${data.unit}").`);
  }
  const widthInches = Number(data.width) * toInches;
  const heightInches = Number(data.height) * toInches;
  if (!Number.isFinite(widthInches) || !Number.isFinite(heightInches)) {
    throw new Error(`Lulu returned cover dimensions that are not numbers (${data.width} x ${data.height}).`);
  }

  const edgeInches = HARDCOVER_WRAP_INCHES + BLEED_INCHES;
  const expectedHeight = TRIM_INCHES + edgeInches * 2;
  if (Math.abs(heightInches - expectedHeight) > LULU_HEIGHT_TOLERANCE_INCHES) {
    throw new Error(
      `Lulu's cover is ${heightInches.toFixed(3)}in tall; an ${TRIM_INCHES}in casewrap cover is ${expectedHeight.toFixed(3)}in. Check HARDCOVER_POD_PACKAGE_ID (lulu/client.ts).`,
    );
  }
  const spineInches = widthInches - TRIM_INCHES * 2 - edgeInches * 2;
  if (spineInches < -LULU_HEIGHT_TOLERANCE_INCHES || spineInches > MAX_SPINE_INCHES) {
    throw new Error(
      `Lulu's cover is ${widthInches.toFixed(3)}in wide, which leaves a ${spineInches.toFixed(3)}in spine. Check HARDCOVER_POD_PACKAGE_ID (lulu/client.ts).`,
    );
  }

  return {
    width: widthInches * PT_PER_INCH,
    height: heightInches * PT_PER_INCH,
    widthInches,
    heightInches,
  };
}
