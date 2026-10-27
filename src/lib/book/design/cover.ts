import { closingLineOf, fittedWords, lineAt } from "@/lib/book/design/common";
import { placesVisited } from "@/lib/book/design/designs/scrapbook";
import { aspectOfPhoto, themeOf } from "@/lib/book/design/index";
import { emptyDesign, photoCaption, type DesignContext, type PageDesign } from "@/lib/book/design/primitives";
import { applyEdits, hasPageEdits, type EditedPage } from "@/lib/book/design/overrides";
import { designStyledBack, designStyledFront, designStyledSpine, dressFor, type CoverSpine } from "@/lib/book/design/covers";
import type { FaceId } from "@/lib/book/design/faces";
import { coverStyleOf } from "@/lib/book/coverLayouts";
import { resolvePalette } from "@/lib/book/palette";
import { brand } from "@/lib/brand";
import { cameraDate } from "@/lib/photo/dates";
import type { BookMeta, Chapter, CoverLettering } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The cover, in the book's theme and the owner's style.
 *
 * The style (`coverLayouts.ts`) is the composition — the theme's own cover
 * ("Classic"), one big snapshot, the photograph edge to edge under a paper
 * band, a collage of the chapters' best photographs, a framed portrait, a
 * monogram — and the theme dresses it in its paper, type, tape and
 * flowers (`design/covers`). A scrapbook theme's classic cover is its title
 * composition round the cover photograph: a floral arch (Garden Party), a
 * postcard over the shore (Seaside Summer), a stitched round patch among
 * ferns (Cozy Woodland), and so on.
 *
 * The back carries the places they've been: a postmark for each, with the
 * years, in the scrapbook themes; a quiet typeset list in the clean ones —
 * on the same ground as the front, so the wrap reads as one cover.
 *
 * Both are `PageDesign`s laid out on the 8.5in trim square, drawn by the
 * same renderers as every page — `DesignView` on screen, `drawDesign` in the
 * print file — so the cover the editor shows is the cover that is printed,
 * and the owner's edits (`overrides.ts`) work on every cover.
 */

/** Everything a cover design needs, from the book. */
export function coverContext(args: {
  meta: BookMeta;
  chapters?: readonly Chapter[];
  photos?: Map<string, PhotoAsset>;
}): DesignContext {
  const { chapters = [], photos } = args;
  const meta = withCoverPhoto(args.meta, photos);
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

/**
 * The photograph the cover shows: the one picked, or — with none picked —
 * the album's first, as the editor has always shown it
 * and the print file prints it (`prepareOrder`).
 */
function withCoverPhoto(meta: BookMeta, photos?: Map<string, PhotoAsset>): BookMeta {
  if (meta.coverPhotoId || !photos) return meta;
  const first = [...photos.values()].find((photo) => photo.thumbUrl);
  return first ? { ...meta, coverPhotoId: first.id } : meta;
}

/** The front cover, in the book's style and theme, with the owner's edits. */
export function designFrontCover(context: DesignContext): PageDesign {
  return withEdits(baseFrontCover(context), "cover", context);
}

/** The back cover: the places they've been, the closing line and the colophon. */
export function designBackCover(context: DesignContext): PageDesign {
  return withEdits(baseBackCover(context), "back", context);
}

/** The front cover with the owner's edits, and its elements for the editor. */
export function editableFrontCover(context: DesignContext): EditedPage {
  return applyEdits(baseFrontCover(context), context.meta.pageEdits?.cover, editArgs("cover", context));
}

/** The back cover with the owner's edits, and its elements for the editor. */
export function editableBackCover(context: DesignContext): EditedPage {
  return applyEdits(baseBackCover(context), context.meta.pageEdits?.back, editArgs("back", context));
}

/** The front cover before the owner's edits. */
export function baseFrontCover(context: DesignContext): PageDesign {
  return designStyledFront(coverStyleOf(context.meta), context);
}

/** The back cover before the owner's edits: in the front's style, on its ground. */
export function baseBackCover(context: DesignContext): PageDesign {
  return designStyledBack(coverStyleOf(context.meta), context, cleanBack);
}

/** What the spine is printed in, in the front's style (`design/covers`). */
export function designSpine(context: DesignContext): CoverSpine {
  return designStyledSpine(coverStyleOf(context.meta), context);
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

/**
 * The two letterings a theme offers for the name on its cover — its script
 * and its display face — and which of them the cover sets it in now. One
 * face, for a theme whose script is its display face (Seaside's Pacifico).
 */
export function coverLetterings(context: DesignContext): { faces: Record<CoverLettering, FaceId>; current: CoverLettering | null } {
  const layout = coverStyleOf(context.meta);
  const { style, name } = dressFor(context, layout);
  const faces = { script: style.fonts.script, display: style.fonts.display };
  const block = designFrontCover(context).texts.find((entry) => entry.paragraphs.some((paragraph) => paragraph.text === name));
  const font = block?.paragraphs[0]?.font;
  return { faces, current: font === faces.script ? "script" : font === faces.display ? "display" : null };
}
