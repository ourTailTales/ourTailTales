import type { FaceId } from "@/lib/book/design/faces";
import type { Tint } from "@/lib/book/design/ornaments/art";
import type { DesignContext, PatternPaint, TapePattern } from "@/lib/book/design/primitives";
import { BRAND_PALETTE, mixHex } from "@/lib/book/palette";

/**
 * The three scrapbook themes' palettes and type, from the theme mockups.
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

export type DecoratedThemeId = "garden" | "seaside" | "woodland";

export type ThemeStyle = {
  id: DecoratedThemeId;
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
  tint: Tint;
  tapes: { color: string; pattern: TapePattern }[];
  /** The patterned papers under the photographs. */
  papers: { base: string; pattern: PatternPaint }[];
};

const GARDEN: ThemeStyle = {
  id: "garden",
  colors: {
    paper: "#FCF7F2",
    ink: "#3B2A31",
    inkSoft: "#6A4C57",
    title: "#A9475F",
    deep: "#94405A",
    card: "#FFFDF9",
    rule: "#F1D6D3",
    wash: "#F9E3DF",
    soft: "#F4C7C3",
  },
  fonts: {
    display: "fraunces",
    script: "parisienne",
    hand: "playwrite",
    body: "lora",
    bodyItalic: "loraItalic",
    label: "lora",
  },
  handSize: 10.5,
  tint: {
    petal: "#E8A0A4",
    petalLight: "#F4C7C3",
    petalDeep: "#D77A8A",
    lilac: "#B9A3DA",
    lilacDeep: "#8C76BE",
    blue: "#9CB9E3",
    blueDeep: "#6F93CB",
    center: "#F2D27E",
    centerDeep: "#B07D2A",
    white: "#FFFEFA",
    edge: "#D9B9B0",
    berry: "#D77A8A",
    ribbon: "#E8A0A4",
    ribbonDeep: "#B85C70",
    leaf: "#7E9F78",
    leafLight: "#A8BF9A",
    leafDeep: "#5C7D58",
    stem: "#8A6A5E",
    shell: "#E8A0A4",
    shellLight: "#F7D9D2",
    shellDeep: "#C97A86",
    sea: "#B8D4EC",
    seaDeep: "#7FA3CC",
    sand: "#F3E6D8",
    rock: "#A89490",
    sun: "#F2D27E",
    sky: "#E3ECF6",
    fern: "#A8BF9A",
    moss: "#7E9F78",
    mossDeep: "#5C7D58",
    autumn: "#E39A7B",
    autumnDeep: "#B8664F",
    gold: "#F2D27E",
    goldDeep: "#C99A3C",
    bark: "#9B7563",
    barkDeep: "#6B4E44",
    cap: "#D77A8A",
    cream: "#FFF9F1",
    ink: "#6B4A4F",
    accent: "#A9475F",
    pet: "#C8576B",
    paper: "#FCF7F2",
  },
  tapes: [
    { color: "#F4C7C3", pattern: "flowers" },
    { color: "#A8BF9A", pattern: "gingham" },
    { color: "#B9A3DA", pattern: "dots" },
    { color: "#F2D9A0", pattern: "stripes" },
    { color: "#F4C7C3", pattern: "hearts" },
  ],
  papers: [
    { base: "#F8E4E0", pattern: { id: "gingham", ink: "#EDBFB9" } },
    { base: "#EEE8F6", pattern: { id: "dots", ink: "#DCD0EE" } },
    { base: "#F7E7E2", pattern: { id: "pinstripe", ink: "#F0D3CD" } },
    { base: "#EEF3E8", pattern: { id: "gingham", ink: "#D3E2C8" } },
    { base: "#FBEFD6", pattern: { id: "dots", ink: "#F2DDAA" } },
  ],
};

const SEASIDE: ThemeStyle = {
  id: "seaside",
  colors: {
    paper: "#FBF5EC",
    ink: "#1D3F49",
    inkSoft: "#3D5D66",
    title: "#B04E3B",
    deep: "#2E6E73",
    card: "#FFFCF7",
    rule: "#D3E9E3",
    wash: "#E2F2ED",
    soft: "#A9DCCF",
  },
  fonts: {
    display: "pacifico",
    script: "pacifico",
    hand: "gochi",
    body: "quicksand",
    bodyItalic: "quicksand",
    label: "courierBold",
  },
  handSize: 13,
  tint: {
    petal: "#E98F7B",
    petalLight: "#F4C9A8",
    petalDeep: "#C9604E",
    lilac: "#A9DCCF",
    lilacDeep: "#5FA99A",
    blue: "#9CCFE0",
    blueDeep: "#4F93A8",
    center: "#F6CB72",
    centerDeep: "#C98A2E",
    white: "#FFFEFA",
    edge: "#E0B8A8",
    berry: "#E0806C",
    ribbon: "#E0806C",
    ribbonDeep: "#B04E3B",
    leaf: "#6C9374",
    leafLight: "#9DBB8C",
    leafDeep: "#4F7A5E",
    stem: "#8A6A5E",
    shell: "#E98F7B",
    shellLight: "#F4C9A8",
    shellDeep: "#C9604E",
    sea: "#A9DCCF",
    seaDeep: "#5FA99A",
    sand: "#F3E2CC",
    rock: "#8A7A72",
    sun: "#F6CB72",
    sky: "#CFE8EA",
    fern: "#9DBB8C",
    moss: "#6C9374",
    mossDeep: "#4F7A5E",
    autumn: "#E0806C",
    autumnDeep: "#B04E3B",
    gold: "#F6CB72",
    goldDeep: "#D9A441",
    bark: "#A07A5A",
    barkDeep: "#6B4E3A",
    cap: "#E0806C",
    cream: "#FFF8EC",
    ink: "#2E6E73",
    accent: "#B04E3B",
    pet: "#E0806C",
    paper: "#FBF5EC",
  },
  tapes: [
    { color: "#A9DCCF", pattern: "waves" },
    { color: "#E0806C", pattern: "stripes" },
    { color: "#F4C9A8", pattern: "dots" },
    { color: "#A9DCCF", pattern: "stripes" },
    { color: "#E0806C", pattern: "grid" },
  ],
  papers: [
    { base: "#FFFFFF", pattern: { id: "cabana", ink: "#CDEBE3" } },
    { base: "#E2F2ED", pattern: { id: "dots", ink: "#C3E4DA" } },
    { base: "#FDF0E6", pattern: { id: "stripes", ink: "#F8DCCB" } },
    { base: "#F3E2CC", pattern: { id: "waves", ink: "#E8D2B4" } },
  ],
};

const WOODLAND: ThemeStyle = {
  id: "woodland",
  colors: {
    paper: "#FAF3E7",
    ink: "#2E3422",
    inkSoft: "#4F5542",
    title: "#9A4027",
    deep: "#56663A",
    card: "#FFF9EF",
    rule: "#E6DDC8",
    wash: "#F1E6D2",
    soft: "#B4BF8E",
  },
  fonts: {
    display: "youngSerif",
    script: "kaushan",
    hand: "kalam",
    body: "alegreya",
    bodyItalic: "alegreyaItalic",
    label: "alegreyaSC",
  },
  handSize: 11,
  tint: {
    petal: "#E39A72",
    petalLight: "#F2C9A6",
    petalDeep: "#C66A43",
    lilac: "#B9A3C9",
    lilacDeep: "#8C6FA0",
    blue: "#9DB5C9",
    blueDeep: "#6A8AA6",
    center: "#DDA645",
    centerDeep: "#A9742A",
    white: "#FFFAF0",
    edge: "#D8C3A8",
    berry: "#A9492F",
    ribbon: "#C66A43",
    ribbonDeep: "#9A4027",
    leaf: "#7C8C4A",
    leafLight: "#B4BF8E",
    leafDeep: "#56663A",
    stem: "#7A5236",
    shell: "#E39A72",
    shellLight: "#F2D3B4",
    shellDeep: "#A9492F",
    sea: "#9CCFC2",
    seaDeep: "#5F9A8E",
    sand: "#E6DDC8",
    rock: "#6E7B80",
    sun: "#DDA645",
    sky: "#DCE6DA",
    fern: "#8FA05A",
    moss: "#7C8C4A",
    mossDeep: "#56663A",
    autumn: "#C66A43",
    autumnDeep: "#A9492F",
    gold: "#DDA645",
    goldDeep: "#C98A2E",
    bark: "#7A5236",
    barkDeep: "#4E3423",
    cap: "#C8423B",
    cream: "#FFF8EC",
    ink: "#2E3422",
    accent: "#9A4027",
    pet: "#C8423B",
    paper: "#FAF3E7",
  },
  tapes: [
    { color: "#DDA645", pattern: "leaves" },
    { color: "#B4BF8E", pattern: "gingham" },
    { color: "#C66A43", pattern: "stripes" },
    { color: "#F1E6D2", pattern: "dots" },
  ],
  papers: [
    { base: "#F1E6D2", pattern: { id: "grid", ink: "#E3D5BC" } },
    { base: "#EEF0E2", pattern: { id: "gingham", ink: "#DCE0C4" } },
    { base: "#F6E9DA", pattern: { id: "pinstripe", ink: "#EBD6BF" } },
  ],
};

export const THEME_STYLES: Record<DecoratedThemeId, ThemeStyle> = {
  garden: GARDEN,
  seaside: SEASIDE,
  woodland: WOODLAND,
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
export function styleFor(theme: DecoratedThemeId, context: DesignContext): ThemeStyle {
  const base = THEME_STYLES[theme];
  const pet = petColor(context);
  if (!pet) return base;
  return {
    ...base,
    tint: {
      ...base.tint,
      pet,
      // A garden book ties its bows in the pet's colour, softened.
      ...(theme === "garden" ? { ribbon: mixHex(pet, "#ffffff", 0.35), ribbonDeep: mixHex(pet, "#000000", 0.08) } : {}),
    },
  };
}
