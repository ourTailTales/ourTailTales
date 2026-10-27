import type { Setting } from "@/lib/book/design/designs/sheet";
import type { Tint } from "@/lib/book/design/ornaments/art";
import type { DesignContext, PageDesign, Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import type { BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import type { Kit, KitItem } from "@/lib/book/design/themes/kits";
import type { DecoratedThemeId, ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Everything a scrapbook theme is, in one place.
 *
 * A theme is a value: its palette and type, its kit of ornaments, what its
 * photo pages are printed on, its title page, openers and closing page, the
 * line under the pet's name, its imprint and back cover. Each theme's file
 * (`designs/garden.ts` and its neighbours) builds one, `registry.ts` lists
 * them, and the page builder (`scrapbook.ts`) reads whatever it is handed.
 * Adding a theme is adding a file and a line to the registry — plus its
 * name in `ThemeId` and its card in the picker (`THEME_OPTIONS`).
 */
export type ScrapbookTheme = {
  id: DecoratedThemeId;
  style: ThemeStyle;
  /** The theme's own pieces: the cheerful set, and the gentle set a memorial book takes. */
  kits: { cheerful: Kit; gentle: Kit };
  /** The theme's own drawing of a place, used instead of the shared one (`SCENE_KITS`). */
  sceneKits?: Partial<Record<SceneId, Kit>>;
  /** The theme's own season sprigs, used instead of the shared ones (`SEASON_SPRIGS`). */
  seasonSprigs?: Partial<Record<Season, KitItem[]>>;
  /** What its photo pages are printed on, walked page by page (`backgrounds.ts`). */
  backgrounds: readonly BackgroundRecipe[];
  /** One drawing that stands for the theme, for its card in the picker. */
  motif: string;
  /** Its ornaments grow up from the foot of a page (grass, ferns, cacti) rather than hang from any corner. */
  growsUp: boolean;
  pages: {
    title: (context: DesignContext, setting: Setting) => PageDesign;
    opener: (page: BookPage, context: DesignContext, setting: Setting) => PageDesign;
    closing: (page: BookPage, context: DesignContext, setting: Setting) => PageDesign;
  };
  /** The line under the pet's name on the title page and the cover — and gently, for a pet who has died. */
  tagline: {
    cheerful: string;
    memorial: string;
    font: keyof ThemeStyle["fonts"];
    size: number;
    color: "ink" | "title";
    /** Whether the years are set under it. */
    years: boolean;
    yearsColor?: "inkSoft" | "deep";
  };
  /** The one small drawing on the imprint page, and how wide it is. */
  imprint: (memorial: boolean) => readonly [art: string, size: number];
  back: {
    /** What the back cover is printed on. */
    paper: (style: ThemeStyle, random: () => number) => Shape[];
    /** "Places Biscuit has been" in the theme's script rather than its display face. */
    scriptHeading: boolean;
    /** The face the closing line is set in. */
    closingFont: keyof ThemeStyle["fonts"];
  };
  /** How the theme takes the pet's own colour into its tint, beyond the polka-dot heart. */
  petTint?: (pet: string) => Partial<Tint>;
  /** How the theme dresses the cover styles beyond its own classic cover (`design/covers`). */
  cover: CoverDressing;
};

/** How a theme's name labels are cut: its card's edge, made a label. */
export type CoverLabelEdge = "scallop" | "deckle" | "cloud" | "ticket" | "rounded";

/**
 * What the cover styles take from a theme besides its palette, type, papers
 * and kit: the ground they are printed on, its ring of flowers, the small
 * thing it sets on a frame's crown, how its labels are cut, and the shape of
 * its framed portrait.
 */
export type CoverDressing = {
  /**
   * One of the theme's own `backgrounds`, by name: the quiet ground a
   * snapshot, a collage or a portrait is laid on. One with no scenery along
   * its foot, where the name goes.
   */
  ground: string;
  /** Its wreath, for a round frame: the cheerful one and the gentle one. None, for a theme with no ring of its own. */
  wreath: { cheerful: string; memorial: string } | null;
  /** Set on the crown of a frame: a bow, a star, a sun. */
  topper: { cheerful: string; memorial: string };
  label: CoverLabelEdge;
  portrait: "arch" | "oval";
};

/** A theme, checked against the shape the page builder reads. */
export function defineScrapbookTheme(theme: ScrapbookTheme): ScrapbookTheme {
  return theme;
}
