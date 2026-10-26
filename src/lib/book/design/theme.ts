import { seasonOfMonth, type Season } from "@/lib/geo";
import type { BookMeta, Chapter, DesignId, PlaceLabel } from "@/types/book";
import { SCENE_IDS, type SceneId, type ThemeId } from "@/types/theme";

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

/** How the picker groups the themes, in the order it shows the groups. */
export type ThemeGroup = "florals" | "places" | "simple";

export const THEME_GROUPS: readonly { id: ThemeGroup; label: string }[] = [
  { id: "florals", label: "Florals & seasons" },
  { id: "places", label: "Places we've been" },
  { id: "simple", label: "Simple" },
];

export type ThemeOption = {
  id: ThemeId;
  name: string;
  blurb: string;
  /** The colours its swatch shows, paper first. */
  swatches: string[];
  group: ThemeGroup;
};

/** The themes the picker offers, in order, with the colours its swatch shows. */
export const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: "garden",
    name: "Garden Party",
    blurb: "Watercolour peonies, daisies and gingham. Soft and sweet.",
    swatches: ["#FCF7F2", "#A9475F", "#F4C7C3", "#A8BF9A", "#B9A3DA"],
    group: "florals",
  },
  {
    id: "meadow",
    name: "Wildflower Meadow",
    blurb: "Poppies, cornflowers and bees on linen and kraft paper.",
    swatches: ["#FBF8EE", "#D4573D", "#6F8FD2", "#F2C94C", "#9DB37E"],
    group: "florals",
  },
  {
    id: "winter",
    name: "Cozy Winter",
    blurb: "Snowflakes, fair-isle knits, mittens and cocoa. Snug.",
    swatches: ["#FBF7F1", "#23355B", "#B23A48", "#CFE0EE", "#5E8268"],
    group: "florals",
  },
  {
    id: "forgetmenot",
    name: "Forget-Me-Not",
    blurb: "Soft skies, forget-me-nots and little stars, for remembering.",
    swatches: ["#FAF8F4", "#3B4A6B", "#7C9BD6", "#C9D9EE", "#D4C6E6"],
    group: "florals",
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    blurb: "Shells, sea grass and postcards, for a pet who loves the water.",
    swatches: ["#FBF5EC", "#1D3F49", "#E0806C", "#A9DCCF", "#F6CB72"],
    group: "places",
  },
  {
    id: "woodland",
    name: "Cozy Woodland",
    blurb: "Ferns, toadstools, autumn leaves and trail passes, for hikers.",
    swatches: ["#FAF3E7", "#2E3422", "#C66A43", "#7C8C4A", "#DDA645"],
    group: "places",
  },
  {
    id: "cafe",
    name: "Café in the City",
    blurb: "Striped awnings, café cups and metro tickets, for city strolls.",
    swatches: ["#FCF4F1", "#211D1E", "#E8B4B0", "#C49A4A", "#F6DCD6"],
    group: "places",
  },
  {
    id: "desert",
    name: "Desert Bloom",
    blurb: "Flowering cacti, a big soft sun and road-trip signs.",
    swatches: ["#FCF4EA", "#B9573A", "#F3B79A", "#98AE8A", "#F2C462"],
    group: "places",
  },
  {
    id: "classic",
    name: "Clean Classic",
    blurb: "Quiet type and white space. Just the photographs.",
    swatches: ["#FBFAF7", "#24262B", "#A2493F", "#D9D4CC"],
    group: "simple",
  },
  {
    id: "bold",
    name: "Clean Bold",
    blurb: "Photographs to the edge of the page, big graphic type.",
    swatches: ["#FFFFFF", "#1F2430", "#5B6CF0", "#E9ECF5"],
    group: "simple",
  },
];

const THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_IDS.has(value as ThemeId);
}

/** The scrapbook themes — the ones with ornaments, and the ones the book picks between itself. */
export const DECORATED_THEMES: readonly ThemeId[] = ["garden", "seaside", "woodland", "meadow", "winter", "cafe", "desert", "forgetmenot"];

export function isDecorated(theme: ThemeId): boolean {
  return theme !== "classic" && theme !== "bold";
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

/* ------------------------------ what the places say ------------------------------ */

/**
 * What a book's chapters say about where it happened — the signals a
 * theme can be suggested from. Lake and beach are counted apart (one
 * theme may want both, another only the lake); a beach somewhere warm is
 * counted again as tropical; and the number of different places, for a
 * book that was mostly on the road.
 */
export type PlaceSignals = {
  /** How many chapters there are. */
  total: number;
  /** Chapters per scene (`sceneOf`). */
  scenes: Record<SceneId, number>;
  /** Different places across the book, by each chapter's most photographed place. */
  places: number;
  /** Beach chapters somewhere tropical, by name, or by latitude when the photographs say. */
  tropicalBeaches: number;
};

const TROPICAL = /\b(hawai'?i|maui|oahu|kauai|kona|bali|lombok|fiji|tahiti|bora bora|maldives|bahamas|jamaica|barbados|aruba|cura[cç]ao|caribbean|puerto rico|virgin islands|cayman|turks|antigua|st\.? lucia|grenada|dominican|cuba|costa rica|belize|panama|canc[uú]n|tulum|cozumel|playa del carmen|yucat[aá]n|thailand|phuket|krabi|koh |philippines|boracay|palawan|vietnam|malaysia|langkawi|indonesia|seychelles|mauritius|zanzibar|sri lanka|samoa|tonga|cook islands|vanuatu|key west|florida keys|guam|okinawa|goa)\b/i;

/** Whether a chapter's places name somewhere in the tropics. */
function soundsTropical(chapter: Chapter): boolean {
  return (chapter.places ?? []).some((place) => TROPICAL.test([place.city, place.region, place.country].filter(Boolean).join(" ")));
}

export function placeSignals(
  chapters: readonly Chapter[],
  options: { latitudeOf?: (chapter: Chapter) => number | null | undefined } = {},
): PlaceSignals {
  const scenes = Object.fromEntries(SCENE_IDS.map((scene) => [scene, 0])) as Record<SceneId, number>;
  const names = new Set<string>();
  let tropicalBeaches = 0;
  for (const chapter of chapters) {
    const scene = sceneOf(chapter);
    scenes[scene] += 1;
    const first = chapter.places?.[0];
    const name = (first?.city?.trim() || first?.region?.trim() || "").toLowerCase();
    if (name) names.add(name);
    if (scene === "beach") {
      const latitude = options.latitudeOf?.(chapter);
      if (soundsTropical(chapter) || (typeof latitude === "number" && Math.abs(latitude) <= 23.5)) tropicalBeaches += 1;
    }
  }
  return { total: chapters.length, scenes, places: names.size, tropicalBeaches };
}

/**
 * One theme's claim on a book: how many chapters point to it, and the line
 * that says so — or null. A theme suggests itself when its claim covers at
 * least half the book, or says it is `strong` on its own terms (a road trip
 * is many places, not many chapters of one).
 */
export type SuggestionRule = {
  id: ThemeId;
  claim: (signals: PlaceSignals) => { count: number; reason: string; strong?: boolean } | null;
};

/** "2 of 3 chapters are by the water". */
export function countReason(count: number, total: number, where: string): string {
  return `${count} of ${total} ${total === 1 ? "chapter is" : "chapters are"} ${where}`;
}

/** A rule that counts the chapters in some kinds of place. */
export function sceneRule(id: ThemeId, scenes: readonly SceneId[], where: string): SuggestionRule {
  return {
    id,
    claim: (signals) => {
      const count = scenes.reduce((sum, scene) => sum + signals.scenes[scene], 0);
      return count > 0 ? { count, reason: countReason(count, signals.total, where) } : null;
    },
  };
}

/**
 * Which theme each kind of place points to, in the order a tie is settled:
 * the water first (the oldest rule), then the hills, then the snow, the
 * desert, the city and open country. Gardens, homes and mixed chapters
 * point nowhere — they are Garden Party's, which is where a book lands when
 * nothing else claims it.
 *
 * Later themes add their own rules here: a lake theme would claim `lake`
 * and leave Seaside the beach; a tropical one would claim
 * `tropicalBeaches`; a road trip would claim a book of many `places`.
 */
export const SUGGESTION_RULES: SuggestionRule[] = [
  sceneRule("seaside", ["beach", "lake"], "by the water"),
  sceneRule("woodland", ["mountains", "forest"], "in the mountains or the woods"),
  sceneRule("winter", ["snow"], "in the snow"),
  sceneRule("desert", ["desert"], "in the desert"),
  sceneRule("cafe", ["city"], "in the city"),
  sceneRule("meadow", ["countryside", "park"], "in parks and open country"),
];

/**
 * The kind of place most of the book happened in, when one claims at least
 * half of its chapters (snowy chapters count towards the hills too, so a
 * book of ski trips and summits is still a book of mountains).
 */
function placeTheme(signals: PlaceSignals, rules: readonly SuggestionRule[]): { id: ThemeId; count: number; reason: string } | null {
  const total = signals.total;
  if (total === 0) return null;
  let best: { id: ThemeId; count: number; reason: string; strong: boolean } | null = null;
  for (const rule of rules) {
    const claim = rule.claim(signals);
    if (!claim) continue;
    const enough = claim.strong || claim.count * 2 >= total;
    if (!enough) continue;
    const strong = Boolean(claim.strong);
    if (!best || (strong && !best.strong) || (strong === best.strong && claim.count > best.count)) best = { id: rule.id, count: claim.count, reason: claim.reason, strong };
  }
  if (best) return best;
  const wild = signals.scenes.mountains + signals.scenes.forest + signals.scenes.snow;
  if (wild * 2 >= total) return { id: "woodland", count: wild, reason: countReason(wild, total, "in the mountains, the woods or the snow") };
  return null;
}

/* ------------------------------ themes ------------------------------ */

/**
 * The book's own choice of theme, and a short line saying why — for the
 * picker's "suggested" badge.
 *
 * A book about a pet who has died starts in Forget-Me-Not, the theme made
 * for remembering, unless its places speak much louder: two thirds of the
 * chapters in one kind of place (and more than one chapter) keep that
 * place's theme, whose memorial pages are gentle too.
 */
export function suggestTheme(
  meta: BookMeta,
  chapters: readonly Chapter[],
  options: { latitudeOf?: (chapter: Chapter) => number | null | undefined; rules?: readonly SuggestionRule[] } = {},
): { id: ThemeId; reason: string } {
  const place = placeTheme(placeSignals(chapters, options), options.rules ?? SUGGESTION_RULES);
  if (meta.stillHere === false) {
    const strong = place && chapters.length >= 2 && place.count * 3 >= chapters.length * 2;
    if (strong) return { id: place.id, reason: place.reason };
    const name = meta.petName.trim();
    return { id: "forgetmenot", reason: `A gentle look for remembering ${name || "them"}` };
  }
  if (place) return { id: place.id, reason: place.reason };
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
