import type { FaceId } from "@/lib/book/design/faces";
import type { Tint } from "@/lib/book/design/ornaments/art";
import type { DesignContext, PatternPaint, PrintShape, TapePattern } from "@/lib/book/design/primitives";
import type { ScrapbookTheme } from "@/lib/book/design/designs/define";
import { BRAND_PALETTE } from "@/lib/book/palette";
import type { ThemeId } from "@/types/theme";

/**
 * What a scrapbook theme's palette and type are made of. Each theme's own
 * values are in its file (`designs/garden.ts` and its neighbours).
 *
 * Colours are fixed per theme rather than taken from the pet's palette: a
 * garden book is blush and sage whoever is in it, because that is what its
 * owner chose it for. The pet still turns up — their accessory colour (the
 * accent of their palette) is the polka-dot heart stuck on the pages, and
 * the bow and ribbon on a garden book.
 *
 * Every text colour here is at least 4.5:1 on the paper and the cards it
 * sits on; body ink is 10:1 or better (see the mockups' NOTES.md).
 */

/** The scrapbook themes: every theme but the two clean ones. */
export type DecoratedThemeId = Exclude<ThemeId, "classic" | "bold">;

/**
 * A theme's note card: its outline, whether it is ruled, a faint pattern
 * printed on it, a fine keyline inside its edge, a label bar across its top
 * ("FIELD NOTES"), or a postage stamp in its corner (the back of a postcard).
 */
export type CardStyle = {
  outline?: "rect" | "scallop" | "round" | "soft";
  ruled?: boolean;
  texture?: "grid" | "linen";
  keyline?: boolean;
  header?: string;
  postcard?: boolean;
};

/**
 * The outlines a theme cuts its prints to, by how many share a page: a page
 * of one photograph, a pair, and the big photograph of a busier page. Each
 * list is walked page by page, so consecutive pages are cut differently.
 */
export type FrameShapes = { single: readonly PrintShape[]; pair: readonly PrintShape[]; hero: readonly PrintShape[] };

export type ThemeStyle = {
  /** The theme it belongs to; a clean theme's cover borrows the shape (`design/covers/dress.ts`). */
  id: ThemeId;
  colors: {
    paper: string;
    ink: string;
    inkSoft: string;
    /** Titles and small labels — the theme's own colour for words. */
    title: string;
    /** Label bars and the darker accents of badges. */
    deep: string;
    /** Cards the words are written on. */
    card: string;
    /** Rules on a ruled card. */
    rule: string;
    /** A soft wash of colour to set things on. */
    wash: string;
    /** The second, quieter accent: tape, rings, label backgrounds. */
    soft: string;
  };
  fonts: {
    /** Titles. */
    display: FaceId;
    /** Big flourishes — a name, "Chapter One". Only ever large. */
    script: FaceId;
    /** Captions and short handwritten lines. */
    hand: FaceId;
    /** Running text: blurbs and the owner's notes. */
    body: FaceId;
    bodyItalic: FaceId;
    /** Small tracked capitals on labels, tickets and passes. */
    label: FaceId;
  };
  /** The size the hand face reads well at, at the least. */
  handSize: number;
  /** Running text on note cards, points; 10.5 unless the body face is small on its body. */
  bodySize?: number;
  frames: FrameShapes;
  /** How the owner's notes are written up (`noteCard`). */
  card: CardStyle;
  tint: Tint;
  tapes: { color: string; pattern: TapePattern }[];
  /** The patterned papers under the photographs. */
  papers: { base: string; pattern: PatternPaint }[];
};

/**
 * The pet's own colour, from their palette — the accent picked for their
 * collar or bandana — or none when the book is in the classic colours or has
 * no profile yet. Kept dark enough to read as a colour on a cream page.
 */
export function petColor(context: DesignContext): string | null {
  const meta = context.meta;
  if ((meta.paletteIndex ?? 0) < 0 || !meta.petProfile?.palettes.length) return null;
  const accent = context.palette.accent;
  if (!accent || accent === BRAND_PALETTE.accent) return null;
  return accent;
}

/** A theme's style with this pet's colour worked in. */
export function styleFor(theme: Pick<ScrapbookTheme, "style" | "petTint">, context: DesignContext): ThemeStyle {
  const base = theme.style;
  const pet = petColor(context);
  if (!pet) return base;
  return { ...base, tint: { ...base.tint, pet, ...(theme.petTint?.(pet) ?? {}) } };
}
