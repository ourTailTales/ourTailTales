import { seasonOfMonth, type Season } from "@/lib/geo";
import type { BookMeta, Chapter, DesignId, PlaceLabel } from "@/types/book";
import type { SceneId, ThemeId } from "@/types/theme";

/**
 * Which look a book is in, and what each of its chapters is about.
 *
 * The owner can choose a theme, and that always wins. Left to itself, the
 * book looks at where its chapters happened — a book of beach summers is a
 * seaside book, a book of trails a woodland one — then at what the AI made
 * of the pet, and otherwise settles on Garden Party, the soft, flowery look
 * most people making these books are after.
 *
 * Nothing here draws anything; the themes (`themes.ts`) turn a theme, a
 * chapter's scene and its season into paper, type and ornaments.
 */

export type { Season } from "@/lib/geo";

/** The themes the picker offers, in order, with the colours its swatch shows. */
export const THEME_OPTIONS: readonly { id: ThemeId; name: string; blurb: string; swatches: string[] }[] = [
  {
    id: "garden",
    name: "Garden Party",
    blurb: "Watercolour peonies, daisies and gingham. Soft, sweet and pretty.",
    swatches: ["#FCF7F2", "#A9475F", "#F4C7C3", "#A8BF9A", "#B9A3DA"],
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    blurb: "Shells, sea grass, postcards and postmarks, for a pet who loves the water.",
    swatches: ["#FBF5EC", "#1D3F49", "#E0806C", "#A9DCCF", "#F6CB72"],
  },
  {
    id: "woodland",
    name: "Cozy Woodland",
    blurb: "Ferns, toadstools, autumn leaves and trail passes, for the hikers.",
    swatches: ["#FAF3E7", "#2E3422", "#C66A43", "#7C8C4A", "#DDA645"],
  },
  {
    id: "classic",
    name: "Clean Classic",
    blurb: "Quiet type and white space. The photographs and nothing else.",
    swatches: ["#FBFAF7", "#24262B", "#A2493F", "#D9D4CC"],
  },
  {
    id: "bold",
    name: "Clean Bold",
    blurb: "Photographs to the edge of the page, big graphic type.",
    swatches: ["#FFFFFF", "#1F2430", "#5B6CF0", "#E9ECF5"],
  },
];

const THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_IDS.has(value as ThemeId);
}

/** The three scrapbook themes — the ones with ornaments, and the ones the book picks between itself. */
export const DECORATED_THEMES: readonly ThemeId[] = ["garden", "seaside", "woodland"];

export function isDecorated(theme: ThemeId): boolean {
  return theme === "garden" || theme === "seaside" || theme === "woodland";
}

/**
 * The theme a book saved before themes existed was in. `scrapbook` maps to
 * nothing: it was the default, and a scrapbook book now becomes whichever
 * scrapbook theme suits it (Garden Party when nothing else does).
 */
export function legacyTheme(designId: DesignId | undefined): ThemeId | null {
  switch (designId) {
    case "classic":
      return "classic";
    case "modern":
      return "bold";
    case "vintage":
      return "garden";
    default:
      return null;
  }
}

/* ------------------------------ scenes ------------------------------ */

/**
 * Words in a place name that say what kind of place it is, checked in this
 * order: "Yellowstone National Park" is a forest before it is a park, and
 * "Lake Tahoe" a lake whatever else is near it.
 */
const SCENE_WORDS: readonly [SceneId, RegExp][] = [
  ["snow", /\b(ski|snow|glacier|arctic|lapland|whistler|zermatt)\b/i],
  ["beach", /\b(beach|beaches|bay|coast|coastal|shore|island|islands|cove|harbou?r|seaside|sands|pier|ocean|sea|strand|plage|playa|praia|key|keys|lido)\b/i],
  ["lake", /\b(lake|lakes|loch|river|falls|lagoon|reservoir|pond|creek|canal)\b/i],
  ["mountains", /\b(mount|mt|mountain|mountains|peak|pass|ridge|canyon|summit|alps|alpine|rockies|range|highlands)\b/i],
  ["forest", /\b(forest|forests|woods|woodland|national park|grove|trail|wilderness)\b/i],
  ["desert", /\b(desert|mesa|sahara|joshua tree|death valley|badlands)\b/i],
  ["garden", /\b(garden|gardens|botanic|botanical|arboretum)\b/i],
  ["park", /\b(park|common|green|commons)\b/i],
  ["countryside", /\b(farm|ranch|village|countryside|meadow|meadows|vineyard|valley|dale|moor|fields)\b/i],
  ["city", /\b(city|downtown|town|borough|centre|center)\b/i],
];

function sceneOfName(name: string): SceneId | null {
  for (const [scene, words] of SCENE_WORDS) {
    if (words.test(name)) return scene;
  }
  return null;
}

function placeNames(place: PlaceLabel): string[] {
  return [place.city, place.region].filter((name): name is string => Boolean(name?.trim()));
}

/**
 * Where a chapter mostly happened: the owner's pick, else the AI's look at
 * the photographs, else what the place names say, else `mixed`.
 *
 * Places are listed most-photographed first, so the first one that names a
 * kind of place decides it.
 */
export function sceneOf(chapter: Chapter): SceneId {
  if (chapter.sceneOverride) return chapter.sceneOverride;
  if (chapter.scene) return chapter.scene;
  for (const place of chapter.places ?? []) {
    for (const name of placeNames(place)) {
      const scene = sceneOfName(name);
      if (scene) return scene;
    }
  }
  return "mixed";
}

const WATER: ReadonlySet<SceneId> = new Set(["beach", "lake"]);
const WILD: ReadonlySet<SceneId> = new Set(["mountains", "forest", "snow"]);

function share(chapters: readonly Chapter[], scenes: ReadonlySet<SceneId>): number {
  return chapters.filter((chapter) => scenes.has(sceneOf(chapter))).length;
}

/* ------------------------------ themes ------------------------------ */

/** The book's own choice of theme, and a sentence saying why — for the picker's "suggested" badge. */
export function suggestTheme(
  meta: BookMeta,
  chapters: readonly Chapter[],
): { id: ThemeId; reason: string } {
  const count = chapters.length;
  if (count > 0) {
    const water = share(chapters, WATER);
    if (water * 2 >= count) {
      return { id: "seaside", reason: `${water} of ${count} ${count === 1 ? "chapter is" : "chapters are"} by the water` };
    }
    const wild = share(chapters, WILD);
    if (wild * 2 >= count) {
      return {
        id: "woodland",
        reason: `${wild} of ${count} ${count === 1 ? "chapter is" : "chapters are"} in the mountains or the woods`,
      };
    }
  }
  const vibe = meta.petProfile?.vibe;
  const suggested = vibe?.suggestedTheme;
  if (suggested && isDecorated(suggested)) {
    return { id: suggested, reason: `It suits a ${vibe.personality} ${meta.species?.trim() || "pet"}` };
  }
  return { id: "garden", reason: "Soft florals suit almost every book" };
}

/**
 * The theme a book is printed in. The owner's pick wins; a book saved in one
 * of the old designs keeps that look; otherwise the book chooses
 * (`suggestTheme`).
 */
export function resolveTheme(meta: BookMeta, chapters: readonly Chapter[]): ThemeId {
  if (meta.themeId && isThemeId(meta.themeId)) return meta.themeId;
  return legacyTheme(meta.designId) ?? suggestTheme(meta, chapters).id;
}

/** The same book, in another theme. */
export function withTheme<T extends BookMeta>(meta: T, id: ThemeId): T {
  return meta.themeId === id ? meta : { ...meta, themeId: id };
}

/* ------------------------------ seasons ------------------------------ */

const SEASON_WORDS: readonly [Season, RegExp][] = [
  ["spring", /\bspring\b/i],
  ["summer", /\bsummer\b/i],
  ["autumn", /\b(autumn|fall)\b/i],
  ["winter", /\b(winter|christmas|holiday season)\b/i],
];

/**
 * The season a chapter is in, for its season sprig.
 *
 * The chapter's own date label says it best when it names one ("Summer
 * 2019" was written knowing where it was); otherwise the middle of its date
 * range, turned round for the southern hemisphere when the photographs say
 * that is where they were taken. Null when the chapter has no dates at all.
 */
export function seasonOfChapter(chapter: Chapter, latitude?: number | null): Season | null {
  for (const [season, words] of SEASON_WORDS) {
    if (words.test(chapter.dateLabel ?? "")) return season;
  }
  const start = chapter.startAt;
  const end = chapter.endAt ?? start;
  if (start === null || start === undefined) return null;
  const middle = new Date((start + (end ?? start)) / 2);
  if (Number.isNaN(middle.getTime())) return null;
  return seasonOfMonth(middle.getUTCMonth(), latitude);
}
