import { closingLineOf, fittedWords, lineAt } from "@/lib/book/design/common";
import { designScrapbookBack, designScrapbookCover, placesVisited } from "@/lib/book/design/designs/scrapbook";
import { aspectOfPhoto, themeOf } from "@/lib/book/design/index";
import { emptyDesign, photoCaption, type DesignContext, type PageDesign } from "@/lib/book/design/primitives";
import { applyEdits, hasPageEdits, type EditedPage } from "@/lib/book/design/overrides";
import { isDecorated } from "@/lib/book/design/theme";
import { isScrapbookTheme } from "@/lib/book/design/designs/registry";
import { DEFAULT_COVER_LAYOUT } from "@/lib/book/coverLayouts";
import { resolvePalette } from "@/lib/book/palette";
import { brand } from "@/lib/brand";
import { cameraDate } from "@/lib/photo/dates";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The cover, in the book's theme.
 *
 * A scrapbook-theme book wears its theme on the front: the cover photograph
 * in a floral arch (Garden Party), a postcard snapshot over the shore
 * (Seaside Summer), a stitched round patch among ferns (Cozy Woodland), a
 * torn kraft print among poppies (Wildflower Meadow), a pine wreath in the
 * snow (Cozy Winter), a shop window under an awning (Café in the City), an
 * arch against a big soft sun (Desert Bloom), a ring of forget-me-nots under
 * a faint rainbow (Forget-Me-Not). That
 * is what the cover's first style, "Classic", now means for those books; the
 * other styles the cover editor offers are the owner's choice and are drawn
 * as they always were (`cover-pdf.ts`, `CoverLayoutChrome`), as is every
 * cover of a book in Clean Classic or Clean Bold.
 *
 * The back carries the places they've been: a postmark for each, with the
 * years, in the scrapbook themes; a quiet typeset list in the clean ones.
 *
 * Both are `PageDesign`s laid out on the 8.5in trim square, drawn by the
 * same renderers as every page — `DesignView` on screen, `drawDesign` in the
 * print file — so the cover the editor shows is the cover that is printed.
 */

/** Everything a cover design needs, from the book. */
export function coverContext(args: {
  meta: BookMeta;
  chapters?: readonly Chapter[];
  photos?: Map<string, PhotoAsset>;
}): DesignContext {
  const { meta, chapters = [], photos } = args;
  const context: DesignContext = {
    meta,
    chapter: undefined,
    chapters,
    palette: resolvePalette(meta),
    orientationOf: (id) => photos?.get(id)?.orientation,
    aspectOf: (id) => aspectOfPhoto(photos?.get(id)),
    captionOf: (id) => photoCaption(cameraDate(photos?.get(id))),
  };
  return { ...context, theme: themeOf(context) };
}

/** Whether the front is the theme's own cover rather than one of the editor's styles. */
export function hasThemedFront(context: DesignContext): boolean {
  const layoutId = context.meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
  return layoutId === "classic" && isDecorated(themeOf(context));
}

/** The theme's front cover, or null when the cover is one of the editor's styles. */
export function designFrontCover(context: DesignContext): PageDesign | null {
  const base = baseFrontCover(context);
  return base ? withEdits(base, "cover", context) : null;
}

/** The back cover: the places they've been, the closing line and the colophon. */
export function designBackCover(context: DesignContext): PageDesign {
  return withEdits(baseBackCover(context), "back", context);
}

/** The theme's front cover with the owner's edits, and its elements for the editor; null as `designFrontCover`. */
export function editableFrontCover(context: DesignContext): EditedPage | null {
  const base = baseFrontCover(context);
  return base ? applyEdits(base, context.meta.pageEdits?.cover, editArgs("cover", context)) : null;
}

/** The back cover with the owner's edits, and its elements for the editor. */
export function editableBackCover(context: DesignContext): EditedPage {
  return applyEdits(baseBackCover(context), context.meta.pageEdits?.back, editArgs("back", context));
}

/** The theme's front cover before the owner's edits, or null. */
export function baseFrontCover(context: DesignContext): PageDesign | null {
  if (!hasThemedFront(context)) return null;
  const theme = themeOf(context);
  if (!isScrapbookTheme(theme)) return null;
  return designScrapbookCover(theme, context);
}

/** The back cover before the owner's edits. */
export function baseBackCover(context: DesignContext): PageDesign {
  const theme = themeOf(context);
  return isScrapbookTheme(theme) ? designScrapbookBack(theme, context) : cleanBack(context);
}

/** A cover board is laid out on its trim square, so it keeps the cover's own safe margin (`overrides.ts`). */
export function editArgs(surface: "cover" | "back", context: DesignContext) {
  return { page: null, surface, context, theme: themeOf(context), space: "cover" as const };
}

function withEdits(base: PageDesign, surface: "cover" | "back", context: DesignContext): PageDesign {
  const edits = context.meta.pageEdits?.[surface];
  return hasPageEdits(edits) ? applyEdits(base, edits, editArgs(surface, context)).design : base;
}

/** Clean Classic's and Clean Bold's back: the closing line, the places in small capitals, the colophon. */
function cleanBack(context: DesignContext): PageDesign {
  const { palette } = context;
  const design = emptyDesign(palette.paper);
  const places = placesVisited(context.chapters ?? []).slice(0, 10);
  const bold = themeOf(context) === "bold";
  design.texts.push(
    fittedWords({
      paragraph: {
        text: `“${closingLineOf(context.meta)}”`,
        font: bold ? "displayBold" : "serifItalic",
        size: bold ? 20 : 22,
        color: palette.ink,
        align: "center",
      },
      minSize: 13,
      x: 0.12,
      w: 0.76,
      // Above the rule and the places; on its own, the middle of the page.
      centre: places.length > 0 ? 0.33 : 0.47,
      room: places.length > 0 ? 0.16 : 0.3,
      maxLines: 3,
    }),
  );
  if (places.length > 0) {
    design.under.push({ kind: "line", x1: 0.47, y1: 0.42, x2: 0.53, y2: 0.42, color: palette.accent, width: 0.9, opacity: 0.8 });
    design.texts.push({
      x: 0.15,
      y: 0.46,
      w: 0.7,
      h: 0.32,
      valign: "top",
      paragraphs: [
        { text: "The places", font: bold ? "sansBold" : "jostMedium", size: 8, tracking: 3, uppercase: true, color: palette.accent, align: "center", leading: 14 },
        ...places.map((place, index) => ({
          text: [place.name, place.years].filter(Boolean).join("  ·  "),
          font: bold ? ("sans" as const) : ("serif" as const),
          size: bold ? 10 : 13,
          leading: bold ? 16 : 19,
          color: palette.inkSoft,
          align: "center" as const,
          gap: index === 0 ? 6 : 0,
          maxLines: 1,
        })),
      ],
    });
  }
  design.texts.push(
    lineAt({ baseline: 0.86, x: 0.1, paragraph: { text: brand.name, font: "sansBold", size: 9, color: palette.inkSoft, align: "center" } }),
    lineAt({ baseline: 0.885, x: 0.1, paragraph: { text: brand.domain, font: "sans", size: 7.5, color: palette.inkFaint, align: "center" } }),
  );
  return design;
}
