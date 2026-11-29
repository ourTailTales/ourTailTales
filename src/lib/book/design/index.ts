import type { BookDesign } from "@/lib/book/design/common";
import { classic } from "@/lib/book/design/designs/classic";
import { modern } from "@/lib/book/design/designs/modern";
import { designScrapbookPage } from "@/lib/book/design/designs/scrapbook";
import { photoCaption, type DesignContext, type PageDesign } from "@/lib/book/design/primitives";
import { applyEdits, hasPageEdits, pageEditsOf, withGutterSpace, type EditedPage } from "@/lib/book/design/overrides";
import { isDecorated, legacyTheme, resolveTheme } from "@/lib/book/design/theme";
import { resolvePalette } from "@/lib/book/palette";
import { cameraDate } from "@/lib/photo/dates";
import type { BookMeta, BookPage, Chapter, DesignId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { ThemeId } from "@/types/theme";

export type { BookDesign } from "@/lib/book/design/common";
export {
  DECORATED_THEMES,
  THEME_GROUPS,
  THEME_OPTIONS,
  albumSignals,
  isDecorated,
  isThemeId,
  openingTheme,
  pinTheme,
  placeSignals,
  resolveTheme,
  sceneOf,
  sceneRule,
  seasonOfChapter,
  suggestTheme,
  SUGGESTION_RULES,
  themeChosenByBook,
  themeOffer,
  themeSettled,
  withTheme,
  type AlbumPhoto,
  type AlbumSignals,
  type PlaceSignals,
  type SuggestionRule,
  type ThemeGroup,
  type ThemeOffer,
  type ThemeOption,
} from "@/lib/book/design/theme";

/**
 * How a book looks: one of ten themes (`theme.ts`).
 *
 * Garden Party, Seaside Summer, Cozy Woodland, Wildflower Meadow, Cozy
 * Winter, Café in the City, Desert Bloom and Forget-Me-Not are the
 * scrapbook themes, drawn by one page builder in eight looks
 * (`designs/scrapbook.ts`); Clean
 * Classic and Clean Bold are the quiet ones (`designs/classic.ts`,
 * `designs/modern.ts`). The owner's choice of theme always wins; otherwise
 * the book works one out from where its chapters happened and what the AI
 * made of the pet.
 *
 * Before themes, a book had a "design" (`BookMeta.designId`). Those still
 * render — Classic as Clean Classic, Modern as Clean Bold, Vintage as
 * Garden Party, and Scrapbook as whichever scrapbook theme suits the book —
 * and `DESIGNS`, `resolveDesign` and `withDesign` keep working for the code
 * written against them.
 */

/**
 * Draws one page of a book in a given theme, with room made on its bound
 * edge for the binding of a thick book (`withGutterSpace`). Every page the
 * screen, the editor and the print file draw comes through here.
 */
function themePage(theme: ThemeId, page: BookPage, context: DesignContext): PageDesign {
  return withGutterSpace(drawnInTheme(theme, page, context), { page, context, theme });
}

function drawnInTheme(theme: ThemeId, page: BookPage, context: DesignContext): PageDesign {
  switch (theme) {
    case "classic":
      return classic.designPage(page, context);
    case "bold":
      return modern.designPage(page, context);
    default:
      return designScrapbookPage(theme, page, context);
  }
}

/** The theme this page's book is in: the context's, or worked out from the book. */
export function themeOf(context: Pick<DesignContext, "meta" | "theme" | "chapters">): ThemeId {
  return context.theme ?? resolveTheme(context.meta, context.chapters ?? []);
}

const SCRAPBOOK: BookDesign = {
  id: "scrapbook",
  name: "Scrapbook",
  tagline: "Florals, shells or ferns, whichever suits the book.",
  designPage: (page, context) => designPage(page, { ...context, meta: withDesign(context.meta, "scrapbook"), theme: undefined }),
};

const CLASSIC: BookDesign = {
  ...classic,
  name: "Clean Classic",
  designPage: (page, context) => classic.designPage(page, { ...context, theme: "classic" }),
};

const BOLD: BookDesign = {
  ...modern,
  name: "Clean Bold",
  designPage: (page, context) => modern.designPage(page, { ...context, theme: "bold" }),
};

/**
 * The old designs, in the order the old picker showed them. Vintage is no
 * longer offered (its books print as Garden Party); the theme picker is
 * where a look is chosen now (`THEME_OPTIONS`).
 */
export const DESIGNS: readonly BookDesign[] = [SCRAPBOOK, CLASSIC, BOLD];

export const DEFAULT_DESIGN_ID: DesignId = "scrapbook";

/**
 * The design every free preview is printed in, whatever the book is set to:
 * one of the scrapbook themes. The clean themes are something an account
 * unlocks; a free preview of a book set in one shows the scrapbook theme
 * that suits it instead (see `withDesign`).
 */
export const TEASER_DESIGN_ID: DesignId = "scrapbook";

const BY_ID = new Map(DESIGNS.map((design) => [design.id, design]));

/** The old design a book is set in — Scrapbook when unset, unknown, or Vintage. */
export function resolveDesign(meta: Pick<BookMeta, "designId" | "themeId">): BookDesign {
  if (meta.themeId === "classic") return CLASSIC;
  if (meta.themeId === "bold") return BOLD;
  if (meta.themeId) return SCRAPBOOK;
  return BY_ID.get(meta.designId ?? DEFAULT_DESIGN_ID) ?? SCRAPBOOK;
}

/**
 * The same book, set in one of the old designs. A theme the owner chose
 * that belongs to that design is kept (a Seaside book stays Seaside when the
 * teaser asks for "scrapbook"); one that does not is dropped, so the design
 * asked for is the one drawn.
 */
export function withDesign<T extends BookMeta>(meta: T, designId: DesignId): T {
  const wanted = legacyTheme(designId);
  const keepTheme =
    meta.themeId === undefined ||
    (designId === "scrapbook" ? isDecorated(meta.themeId) : meta.themeId === wanted);
  if (meta.designId === designId && keepTheme) return meta;
  const next = { ...meta, designId };
  if (!keepTheme) delete next.themeId;
  return next;
}

/**
 * Everything a design needs from the book to draw its pages. Pass every
 * chapter, so a page knows which theme the whole book is in, and the
 * photographs, so a chapter knows which hemisphere its seasons are in.
 */
export function designContext(args: {
  meta: BookMeta;
  chapter: Chapter | undefined;
  photos: Map<string, PhotoAsset>;
  chapters?: readonly Chapter[];
}): DesignContext {
  const { meta, chapter, photos, chapters } = args;
  return {
    meta,
    chapter,
    chapters,
    theme: resolveTheme(meta, chapters ?? []),
    latitude: chapter ? latitudeOf(chapter, photos) : null,
    palette: resolvePalette(meta),
    orientationOf: (id) => photos.get(id)?.orientation,
    aspectOf: (id) => aspectOfPhoto(photos.get(id)),
    pointOf: (id) => {
      const photo = photos.get(id);
      return typeof photo?.lat === "number" && typeof photo.lng === "number" ? { lat: photo.lat, lng: photo.lng } : undefined;
    },
    // The camera's date only: a file's own date is the day it was copied.
    // A chapter mostly without the camera's dates has none (`knownDates`),
    // so none of its pages prints one either.
    captionOf: (id) => (chapter && chapter.startAt === null ? null : photoCaption(cameraDate(photos.get(id)))),
  };
}

/** A photograph's width over its height, or undefined when its size is unknown. */
export function aspectOfPhoto(photo: Pick<PhotoAsset, "width" | "height"> | undefined): number | undefined {
  if (!photo || !(photo.width > 0) || !(photo.height > 0)) return undefined;
  return photo.width / photo.height;
}

/** The average latitude of a chapter's photographs that carry one, or null. */
function latitudeOf(chapter: Chapter, photos: Map<string, PhotoAsset>): number | null {
  let total = 0;
  let count = 0;
  for (const id of chapter.photoIds) {
    const lat = photos.get(id)?.lat;
    if (typeof lat === "number" && Number.isFinite(lat)) {
      total += lat;
      count += 1;
    }
  }
  return count > 0 ? total / count : null;
}

/**
 * One page, drawn in the book's theme, with the owner's edits laid over it
 * (`overrides.ts`) — what the screen and the print file both draw.
 */
export function designPage(page: BookPage, context: DesignContext): PageDesign {
  const theme = themeOf(context);
  const base = themePage(theme, page, context);
  const edits = pageEditsOf(page, context);
  if (!hasPageEdits(edits)) return base;
  return applyEdits(base, edits, { page, context, theme, space: "page" }).design;
}

/** One page exactly as its theme draws it, before any of the owner's edits. */
export function designBasePage(page: BookPage, context: DesignContext): PageDesign {
  return themePage(themeOf(context), page, context);
}

/** One page with the owner's edits, and everything the editor needs to know about its elements. */
export function editablePage(page: BookPage, context: DesignContext): EditedPage {
  const theme = themeOf(context);
  return applyEdits(themePage(theme, page, context), pageEditsOf(page, context), { page, context, theme, space: "page" });
}
