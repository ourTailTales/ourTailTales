import { designScrapbookBack, designScrapbookCover } from "@/lib/book/design/designs/scrapbook";
import type { FaceId } from "@/lib/book/design/faces";
import type { DesignContext, PageDesign } from "@/lib/book/design/primitives";
import { cleanCover } from "@/lib/book/design/covers/clean";
import { dressFor } from "@/lib/book/design/covers/dress";
import { safeCrop } from "@/lib/book/design/covers/parts";
import { collageCover, footBand, fullPhotoCover, monogramCover, monogramGround, portraitCover, snapshotCover } from "@/lib/book/design/covers/scrapbook";
import type { DecoratedThemeId } from "@/lib/book/design/themes/styles";
import type { CoverLayoutId } from "@/types/book";

export { dressFor, nameFace, type CoverDress } from "@/lib/book/design/covers/dress";
export { collagePhotos } from "@/lib/book/design/covers/photos";

/**
 * The front of the cover in a style, in the book's theme: the composition
 * the style is (`scrapbook.ts`, `clean.ts`), dressed by the theme
 * (`dress.ts`). A scrapbook theme's classic cover is its own title
 * composition, as it always was.
 */
export function designStyledFront(layout: CoverLayoutId, context: DesignContext): PageDesign {
  const dress = dressFor(context, layout);
  if (dress.clean) return cleanCover(layout, dress, context);
  switch (layout) {
    case "snapshot":
      return snapshotCover(dress, context);
    case "full-photo":
      return fullPhotoCover(dress, context);
    case "collage":
      return collageCover(dress, context);
    case "portrait":
      return portraitCover(dress, context);
    case "monogram":
      return monogramCover(dress, context);
    case "classic":
    default: {
      // The theme's own composition, its photograph cropped as safely as the other styles'.
      const design = designScrapbookCover(dress.theme as DecoratedThemeId, context);
      return { ...design, prints: design.prints.map((print) => (print.focus ? print : { ...print, ...safeCrop(context, print.photoId) })) };
    }
  }
}

/* ------------------------------ the back and the spine ------------------------------ */

/**
 * The back, in the front's style: the places they've been, the closing line
 * and the colophon (`designScrapbookBack`), on the ground the front is
 * printed on — the theme's own back paper behind its classic cover, the
 * same quiet ground behind a snapshot, a collage or a portrait, the torn
 * card band of a full-photo cover along its foot, the patterned paper and
 * card plate of a monogram. The clean themes' back is the same quiet page
 * in every style (`cleanBack`), as their fronts are all paper and type.
 */
export function designStyledBack(layout: CoverLayoutId, context: DesignContext, cleanBack: (context: DesignContext) => PageDesign): PageDesign {
  const dress = dressFor(context, layout);
  if (dress.clean) return cleanBack(context);
  const theme = dress.theme as DecoratedThemeId;
  switch (layout) {
    case "classic":
      return designScrapbookBack(theme, context);
    case "full-photo":
      return designScrapbookBack(theme, context, () => [...dress.ground(), ...footBand(dress)]);
    case "monogram":
      return designScrapbookBack(theme, context, () => monogramGround(dress, 0.88));
    default:
      return designScrapbookBack(theme, context, () => dress.ground());
  }
}

/** What the spine is printed in: the style's ground, the theme's ink and its display face. */
export type CoverSpine = {
  paper: string;
  ink: string;
  face: FaceId;
  /** For a name too long for the display face to stay legible on the spine. */
  fallback: FaceId;
};

export function designStyledSpine(layout: CoverLayoutId, context: DesignContext): CoverSpine {
  const dress = dressFor(context, layout);
  const { style } = dress;
  const face = style.fonts.display;
  const fallback = style.fonts.label;
  if (layout === "full-photo") {
    // A photograph cover is bound in the theme's deep colour, the name in its card.
    if (dress.clean === "classic") return { paper: style.colors.paper, ink: style.colors.ink, face, fallback };
    return dress.clean === "bold"
      ? { paper: style.colors.ink, ink: style.colors.paper, face, fallback }
      : { paper: style.colors.deep, ink: style.colors.card, face, fallback };
  }
  if (layout === "monogram" && !dress.clean) return { paper: style.papers[0]!.base, ink: style.colors.title, face, fallback };
  return { paper: style.colors.paper, ink: dress.clean ? style.colors.ink : style.colors.title, face, fallback };
}
