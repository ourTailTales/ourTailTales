import { rectPath } from "@/lib/book/design/paths";
import { lifespanText, seededRandom, type DesignContext, type PathShape, type PatternPaint, type Shape } from "@/lib/book/design/primitives";
import type { FaceId } from "@/lib/book/design/faces";
import { solidTint } from "@/lib/book/design/ornaments/art";
import { themeOf } from "@/lib/book/design/index";
import { bookScene, settingFor, type Setting } from "@/lib/book/design/designs/sheet";
import type { CoverDressing, ScrapbookTheme } from "@/lib/book/design/designs/define";
import { isScrapbookTheme, scrapbookTheme } from "@/lib/book/design/designs/registry";
import { kitFor, type KitItem } from "@/lib/book/design/themes/kits";
import { styleFor, type ThemeStyle } from "@/lib/book/design/themes/styles";
import { coverLetteringOf } from "@/lib/book/coverLayouts";
import { mixHex } from "@/lib/book/palette";
import { titlePageHeading } from "@/lib/book/pagination";
import type { BookPage, CoverLayoutId, CoverLettering } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * What a cover style is dressed in: everything it takes from the book's
 * theme.
 *
 * A style (`styles.ts`) decides the composition — where the photograph
 * goes, how big, where the name sits. This decides what it is made of: the
 * theme's palette and type, its papers and tapes, its flowers, shells or
 * ferns and its gentle set for a book of remembering, the ground the cover
 * is printed on, its wreath and the small thing it sets on a frame's
 * crown, and how its labels are cut. The two clean themes are dressed too —
 * in the book's own palette and their serif or their bold sans, with no
 * ornament at all — so a style is drawn in every theme by one composition.
 */
export type CoverDress = {
  theme: ThemeId;
  /** The scrapbook theme, or null for Clean Classic and Clean Bold. */
  scrapbook: ScrapbookTheme | null;
  /** What the page builder decorates a scrapbook page with (`decoratePage`), for this cover. */
  setting: Setting | null;
  /** Which clean theme, for the two that wear no ornament. */
  clean: "classic" | "bold" | null;
  style: ThemeStyle;
  /** The pet has died: the gentle set, no stickers, the memorial tagline. */
  memorial: boolean;
  /** Seeded by the theme and the style, so a cover is drawn the same every time. */
  random: () => number;
  /** The theme's pieces for this book's most common place, cheerful or gentle. */
  kit: { corner: KitItem[]; loose: KitItem[]; scene: KitItem[] };
  /** The quiet ground a cover is printed on (`CoverDressing.ground`); nothing, in a clean theme. */
  ground: () => Shape[];
  /** The theme's patterned papers. */
  papers: ThemeStyle["papers"];
  dressing: CoverDressing | null;
  /** The pet's name as the cover prints it. */
  name: string;
  /** "2011–2024", or nothing. */
  years: string;
  /** The line under the name, or null (the clean themes have none). */
  tagline: { text: string; font: FaceId; size: number; color: string } | null;
  /** The owner's choice of lettering, if any (`BookMeta.coverLettering`). */
  lettering: CoverLettering | null;
};

/** The face the name is set in: the owner's choice of lettering, or the style's. */
export function nameFace(dress: CoverDress, fallback: CoverLettering): FaceId {
  return dress.style.fonts[dress.lettering ?? fallback];
}

/** The cover's patterned paper for the whole board, into the bleed and the board wrap. */
export function coverTexture(paper: { base: string; pattern: PatternPaint }, scale = 1): PathShape {
  return {
    kind: "path",
    cx: 0.5,
    cy: 0.5,
    w: 1.24,
    h: 1.24,
    rotation: 0,
    d: rectPath(781, 781),
    fill: paper.base,
    pattern: { ...paper.pattern, scale: (paper.pattern.scale ?? 1) * scale },
  };
}

export function dressFor(context: DesignContext, layout: CoverLayoutId): CoverDress {
  const theme = themeOf(context);
  const memorial = context.meta.stillHere === false;
  const random = seededRandom(`${theme}:cover:${layout}`);
  const name = context.meta.petName.trim() || titlePageHeading("");
  const years = lifespanText(context.meta);
  const lettering = coverLetteringOf(context.meta);

  if (isScrapbookTheme(theme)) {
    const scrapbook = scrapbookTheme(theme);
    const style = styleFor(scrapbook, context);
    const page: BookPage = { id: `cover-${layout}`, kind: "title", pageNumber: 0, layoutId: null, photoIds: [] };
    const setting: Setting = { ...settingFor(scrapbook, page, context), style, season: null, random };
    const kit = kitFor({ theme: scrapbook, scene: bookScene(context), season: null, memorial, pet: setting.pet });
    const recipe = scrapbook.backgrounds.find((entry) => entry.name === scrapbook.cover.ground) ?? scrapbook.backgrounds[0]!;
    const words = scrapbook.tagline;
    return {
      theme,
      scrapbook,
      setting,
      clean: null,
      style,
      memorial,
      random,
      kit: { corner: kit.themeCorner, loose: kit.themeLoose, scene: [...kit.sceneLoose] },
      ground: () => recipe.draw({ style, random: seededRandom(`${theme}:cover-ground`), turn: 0, scene: setting.scene, season: null, memorial }),
      papers: style.papers,
      dressing: scrapbook.cover,
      name,
      years: words.years ? years : "",
      tagline: {
        text: memorial ? words.memorial : words.cheerful,
        font: style.fonts[words.font],
        size: words.size,
        color: words.color === "title" ? style.colors.title : style.colors.ink,
      },
      lettering,
    };
  }

  const bold = theme === "bold";
  const style = cleanStyle(context, bold);
  return {
    theme,
    scrapbook: null,
    setting: null,
    clean: bold ? "bold" : "classic",
    style,
    memorial,
    random,
    kit: { corner: [], loose: [], scene: [] },
    ground: () => [],
    papers: style.papers,
    dressing: null,
    name,
    years,
    tagline: null,
    lettering,
  };
}

/**
 * Clean Classic's and Clean Bold's dress: the book's own palette — the
 * paper, the ink and the accent chosen for this pet — in their own faces:
 * Cormorant and Jost for Classic, Playfair and the book's sans for Bold.
 */
function cleanStyle(context: DesignContext, bold: boolean): ThemeStyle {
  const { palette } = context;
  return {
    id: bold ? "bold" : "classic",
    colors: {
      paper: palette.paper,
      ink: palette.ink,
      inkSoft: palette.inkSoft,
      title: palette.ink,
      deep: palette.accent,
      card: "#FFFFFF",
      rule: mixHex(palette.ink, palette.paper, 0.82),
      wash: mixHex(palette.accent, palette.paper, 0.9),
      soft: mixHex(palette.accent, palette.paper, 0.72),
    },
    fonts: bold
      ? { display: "displayBold", script: "display", hand: "sans", body: "sans", bodyItalic: "sans", label: "sansBold" }
      : { display: "serif", script: "serifItalic", hand: "serifItalic", body: "serif", bodyItalic: "serifItalic", label: "jostMedium" },
    handSize: 11,
    frames: { single: ["rect"], pair: ["rect"], hero: ["rect"] },
    card: {},
    tint: solidTint(palette.accent),
    tapes: [{ color: mixHex(palette.accent, palette.paper, 0.6), pattern: "stripes" }],
    papers: [{ base: mixHex(palette.accent, palette.paper, 0.93), pattern: { id: "linen", ink: mixHex(palette.ink, palette.paper, 0.88) } }],
  };
}
