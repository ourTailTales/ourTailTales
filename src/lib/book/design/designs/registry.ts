import { CAFE_THEME } from "@/lib/book/design/designs/cafe";
import type { ScrapbookTheme } from "@/lib/book/design/designs/define";
import { DESERT_THEME } from "@/lib/book/design/designs/desert";
import { FORGETMENOT_THEME } from "@/lib/book/design/designs/forgetmenot";
import { GARDEN_THEME } from "@/lib/book/design/designs/garden";
import { MEADOW_THEME } from "@/lib/book/design/designs/meadow";
import { SEASIDE_THEME } from "@/lib/book/design/designs/seaside";
import { WINTER_THEME } from "@/lib/book/design/designs/winter";
import { WOODLAND_THEME } from "@/lib/book/design/designs/woodland";
import type { DecoratedThemeId } from "@/lib/book/design/themes/styles";

/**
 * Every scrapbook theme, by name. This is the one list: the page builder,
 * the covers and the tests all read it, so a new theme is a new file
 * (`define.ts` says what goes in it) and a line here.
 */
export const SCRAPBOOK_THEMES: Record<DecoratedThemeId, ScrapbookTheme> = {
  garden: GARDEN_THEME,
  seaside: SEASIDE_THEME,
  woodland: WOODLAND_THEME,
  meadow: MEADOW_THEME,
  winter: WINTER_THEME,
  cafe: CAFE_THEME,
  desert: DESERT_THEME,
  forgetmenot: FORGETMENOT_THEME,
};

/** Whether a theme is one of the scrapbook themes, drawn by `scrapbook.ts`. */
export function isScrapbookTheme(theme: string): theme is DecoratedThemeId {
  return Object.prototype.hasOwnProperty.call(SCRAPBOOK_THEMES, theme);
}

export function scrapbookTheme(id: DecoratedThemeId): ScrapbookTheme {
  return SCRAPBOOK_THEMES[id];
}
