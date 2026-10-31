import { clusterCentroids, seasonOfMonth, type Season } from "@/lib/geo";
import { kmBetween } from "@/lib/photo/cluster";
import { cameraDate } from "@/lib/photo/dates";
import type { BookMeta, Chapter, DesignId, PlaceLabel } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import { SCENE_IDS, type Personality, type SceneId, type ThemeId } from "@/types/theme";

/**
 * Which look a book is in, and what each of its chapters is about.
 *
 * The owner can choose a theme, and that always wins. Left to itself, the
 * book chooses once, as its cover is first shown, from what is known before
 * any chapter is written (`openingTheme`): whether the pet has died, what
 * the AI made of the pet, and what the album's own facts say — a trip of
 * many far-apart places, a fortnight in the tropics, a few weeks of winter.
 * Most books settle on Garden Party, the soft, flowery look most people
 * making these books are after. That choice is pinned into the book
 * (`pinTheme`) and never changes on its own: the chapters' places and
 * scenes, which arrive later, can only offer another look (`themeOffer`).
 *
 * Nothing here draws anything; the themes (`themes.ts`) turn a theme, a
 * chapter's scene and its season into paper, type and ornaments.
 */

export type { Season } from "@/lib/geo";

/** How the picker groups the themes, in the order it shows the groups. */
export type ThemeGroup = "florals" | "personality" | "places" | "simple";

export const THEME_GROUPS: readonly { id: ThemeGroup; label: string }[] = [
  { id: "florals", label: "Florals & seasons" },
  { id: "personality", label: "Just like them" },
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
    id: "dreams",
    name: "Sweet Dreams",
    blurb: "Moons, puffy clouds and soft stars, for nappers and cuddlers.",
    swatches: ["#F8F5FC", "#6C5BA8", "#C8B6EA", "#B0BEF0", "#F8E3A3"],
    group: "personality",
  },
  {
    id: "treats",
    name: "Sweet Treats",
    blurb: "Cupcakes, sprinkles, balloons and bunting. Pure joy.",
    swatches: ["#FFF9F5", "#AE3A6A", "#F59BB8", "#9EDCC6", "#F7E07A"],
    group: "personality",
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    blurb: "Shells, sea grass and postcards, for a pet who loves the water.",
    swatches: ["#FBF5EC", "#1D3F49", "#E0806C", "#A9DCCF", "#F6CB72"],
    group: "places",
  },
  {
    id: "lake",
    name: "Lake Days",
    blurb: "Dragonflies, cattails, lily pads and a red canoe.",
    swatches: ["#FAF7EE", "#2F6F86", "#87A97E", "#9CCBE0", "#F5CF5F"],
    group: "places",
  },
  {
    id: "tropical",
    name: "Tropical Getaway",
    blurb: "Hibiscus, palms, pineapples and a flamingo float.",
    swatches: ["#FFF8F0", "#B23A52", "#F4876F", "#7AD3CB", "#F9C74F"],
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
    blurb: "Flowering cacti, red mesas, a big soft sun and hummingbirds.",
    swatches: ["#FCF4EA", "#B9573A", "#F3B79A", "#98AE8A", "#F2C462"],
    group: "places",
  },
  {
    id: "roadtrip",
    name: "Road Trip",
    blurb: "A camper van, folded maps and a 70s sunset, for the well travelled.",
    swatches: ["#FBF5E8", "#A9472B", "#E8B04B", "#2F8C8C", "#F0E0C4"],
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
export const DECORATED_THEMES: readonly ThemeId[] = [
  "garden",
  "seaside",
  "woodland",
  "meadow",
  "winter",
  "cafe",
  "desert",
  "forgetmenot",
  "dreams",
  "lake",
  "tropical",
  "roadtrip",
  "treats",
];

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

/** "an adventurous", "a sweet": the personalities include words that start with a vowel. */
function withArticle(word: string): string {
  return `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
}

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
 * Lake Days claims the lakes and rivers and leaves Seaside the beaches (a
 * book of both, the beaches outnumbering the lakes, is still Seaside's);
 * Tropical Getaway claims beaches somewhere warm, ahead of Seaside; Road
 * Trip claims a book of many places where no one kind of place has half
 * of it.
 */
export const SUGGESTION_RULES: SuggestionRule[] = [
  {
    id: "seaside",
    claim: (signals) => {
      const { beach, lake } = signals.scenes;
      // A book mostly of lakes is Lake Days'.
      if (lake > beach) return null;
      const count = beach + lake;
      return count > 0 ? { count, reason: countReason(count, signals.total, "by the water") } : null;
    },
  },
  {
    id: "lake",
    claim: (signals) => {
      const { beach, lake } = signals.scenes;
      if (lake === 0 || beach >= lake) return null;
      const count = lake + beach;
      return { count, reason: countReason(count, signals.total, lake === count ? "at the lake or the river" : "by the water") };
    },
  },
  {
    id: "tropical",
    claim: (signals) => {
      const warm = signals.tropicalBeaches;
      const water = signals.scenes.beach + signals.scenes.lake;
      // Somewhere tropical for at least half the time by the water, and half the book.
      if (warm === 0 || warm * 2 < water || warm * 2 < signals.total) return null;
      return { count: warm, reason: countReason(warm, signals.total, "somewhere sunny and tropical"), strong: true };
    },
  },
  {
    id: "roadtrip",
    claim: (signals) => {
      const places = signals.places;
      const biggest = Math.max(...Object.entries(signals.scenes).filter(([scene]) => scene !== "mixed").map(([, count]) => count));
      if (places < 4 || biggest * 2 >= signals.total) return null;
      return { count: places, reason: `${places} different places, one very good traveller`, strong: true };
    },
  },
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
  const found = placeTheme(placeSignals(chapters, options), options.rules ?? SUGGESTION_RULES);
  if (meta.stillHere === false) {
    // Never the party or the open road for a book of remembering.
    const place = found && !CHEERFUL_ONLY.has(found.id) ? found : null;
    const strong = place && chapters.length >= 2 && place.count * 3 >= chapters.length * 2;
    if (strong) return { id: place.id, reason: place.reason };
    const name = meta.petName.trim();
    return { id: "forgetmenot", reason: `A gentle look for remembering ${name || "them"}` };
  }
  if (found) return { id: found.id, reason: found.reason };
  const vibe = meta.petProfile?.vibe;
  const species = meta.species?.trim().toLowerCase() || "pet";
  const suggested = vibe?.suggestedTheme;
  // The AI's own pick, unless it only said the default.
  if (suggested && isDecorated(suggested) && suggested !== "garden") {
    return { id: suggested, reason: `It suits ${withArticle(vibe.personality)} ${species}` };
  }
  const mood = vibe ? moodTheme(vibe.personality, vibe.energy) : null;
  if (mood === "dreams") return { id: "dreams", reason: `Made for a calm, cuddly ${species}` };
  if (mood === "treats") return { id: "treats", reason: `Made for a playful, happy ${species}` };
  return { id: "garden", reason: "Soft florals suit almost every book" };
}

/** Themes too festive for a book about a pet who has died: never suggested for one. */
const CHEERFUL_ONLY: ReadonlySet<ThemeId> = new Set<ThemeId>(["treats", "roadtrip"]);

/**
 * The theme a pet's character points to when its places point nowhere: the
 * sleepy and the cuddly to Sweet Dreams, the playful and the goofy, full of
 * beans, to Sweet Treats.
 */
export function moodTheme(personality: Personality, energy: "calm" | "lively"): ThemeId | null {
  if (energy === "calm" && (personality === "cozy" || personality === "gentle" || personality === "sweet")) return "dreams";
  if (personality === "cozy") return "dreams";
  if (energy === "lively" && (personality === "playful" || personality === "goofy")) return "treats";
  return null;
}

/**
 * The theme a book is printed in: the one pinned into it (the owner's pick,
 * or the book's own from the moment its cover was first shown); a book saved
 * in one of the old designs keeps that look; the book's own pick again when
 * a design dropped the pinned theme (`withDesign`); and only for a book that
 * has never been pinned — one saved before pinning existed — what its
 * chapters say (`suggestTheme`).
 */
export function resolveTheme(meta: BookMeta, chapters: readonly Chapter[]): ThemeId {
  if (meta.themeId && isThemeId(meta.themeId)) return meta.themeId;
  const legacy = legacyTheme(meta.designId);
  if (legacy) return legacy;
  const pick = meta.themePick?.id;
  if (pick && isThemeId(pick) && isDecorated(pick)) return pick;
  return suggestTheme(meta, chapters).id;
}

/**
 * Whether the book's look is settled: pinned into it, or fixed by one of the
 * old designs. Until it is, the cover is not shown — a cover drawn in one
 * look and then redrawn in another is the thing this is here to prevent.
 */
export function themeSettled(meta: Pick<BookMeta, "themeId" | "designId">): boolean {
  return (Boolean(meta.themeId) && isThemeId(meta.themeId)) || legacyTheme(meta.designId) !== null;
}

/** Whether the theme in force is the book's own pick, rather than one the owner chose. */
export function themeChosenByBook(meta: Pick<BookMeta, "themeId" | "themePick">): boolean {
  return Boolean(meta.themePick && meta.themeId === meta.themePick.id);
}

/**
 * The book with its own choice of theme pinned in, once: a book whose look
 * is already settled — the owner chose, or it was pinned before — comes back
 * as it is. Never touches the owner's edits, and never says anything: the
 * look it pins is the one the cover is about to be drawn in.
 */
export function pinTheme<T extends BookMeta>(meta: T, pick: { id: ThemeId; reason: string }): T {
  if (themeSettled(meta)) return meta;
  return { ...meta, themeId: pick.id, themePick: { id: pick.id, reason: pick.reason } };
}

/** The same book, in another theme. */
export function withTheme<T extends BookMeta>(meta: T, id: ThemeId): T {
  return meta.themeId === id ? meta : { ...meta, themeId: id };
}

/* ------------------------------ the first look ------------------------------ */

/** What the first choice of theme reads from a photograph. */
export type AlbumPhoto = Pick<PhotoAsset, "lat" | "lng" | "capturedAt" | "dateSource"> &
  Partial<Pick<PhotoAsset, "usable" | "isDuplicate">>;

/**
 * What the album says before any chapter is written: how many photographs
 * there are, where they were taken — counted from their coordinates, without
 * waiting for anything to be named — and over how long, by the camera's
 * dates only (`cameraDate`).
 */
export type AlbumSignals = {
  /** Photographs that can go in the book. */
  photos: number;
  /** Of those, how many know where they were taken. */
  located: number;
  /** Different places, by their coordinates: each a cluster of a few photographs within 25 km. */
  places: number;
  /** The share of the located photographs taken in the most photographed place, 0..1. */
  biggestPlace: number;
  /** How far apart the two farthest of those places are, in km. */
  spreadKm: number;
  /** Located photographs taken in the tropics. */
  tropical: number;
  /** Photographs with the camera's date. */
  dated: number;
  /** Days from the first camera date to the last; null while fewer than half the photographs have one. */
  spanDays: number | null;
  /** Dated photographs taken in winter where they were taken. */
  winter: number;
};

const TROPICS_LATITUDE = 23.5;

export function albumSignals(album: readonly AlbumPhoto[]): AlbumSignals {
  const photos = album.filter((photo) => photo.usable !== false && !photo.isDuplicate);
  const points = photos
    .filter((photo) => typeof photo.lat === "number" && typeof photo.lng === "number")
    .map((photo) => ({ lat: photo.lat!, lng: photo.lng! }));
  // A place is a few photographs, not one: a single picture from a motorway
  // services is not a stop on a road trip.
  const least = Math.max(2, Math.ceil(points.length * 0.05));
  const clusters = clusterCentroids(points, Number.POSITIVE_INFINITY).filter((cluster) => cluster.count >= least);
  let spreadKm = 0;
  for (const [index, a] of clusters.entries()) {
    for (const b of clusters.slice(index + 1)) spreadKm = Math.max(spreadKm, kmBetween(a.centroid, b.centroid));
  }
  const dates = photos
    .map((photo) => ({ at: cameraDate(photo), lat: photo.lat }))
    .filter((entry): entry is { at: number; lat: number | undefined } => entry.at !== null);
  const span =
    dates.length > 0 && dates.length * 2 >= photos.length
      ? (Math.max(...dates.map((entry) => entry.at)) - Math.min(...dates.map((entry) => entry.at))) / 86_400_000
      : null;
  return {
    photos: photos.length,
    located: points.length,
    places: clusters.length,
    biggestPlace: points.length > 0 ? (clusters[0]?.count ?? 0) / points.length : 0,
    spreadKm: Math.round(spreadKm),
    tropical: points.filter((point) => Math.abs(point.lat) <= TROPICS_LATITUDE).length,
    dated: dates.length,
    spanDays: span === null ? null : Math.round(span),
    winter: dates.filter((entry) => seasonOfMonth(new Date(entry.at).getUTCMonth(), entry.lat) === "winter").length,
  };
}

/** A few weeks: a trip or a holiday, rather than a stretch of a life. */
const TRIP_DAYS = 60;

/** Enough of the album knows where it was for the places to speak for it. */
function locatedEnough(album: AlbumSignals): boolean {
  return album.located >= 6 && album.located * 2 >= album.photos;
}

/** Many places far apart, none of them home, over a few weeks: the open road. */
function onTheRoad(album: AlbumSignals): boolean {
  return (
    locatedEnough(album) &&
    album.spanDays !== null &&
    album.spanDays <= TRIP_DAYS &&
    album.places >= 4 &&
    album.biggestPlace < 0.5 &&
    album.spreadKm >= 150
  );
}

/** Most of the located photographs in the tropics. */
function inTheTropics(album: AlbumSignals): boolean {
  return locatedEnough(album) && album.tropical * 10 >= album.located * 6;
}

/** A few weeks, nearly all of them in winter. */
function inWinter(album: AlbumSignals): boolean {
  return (
    album.dated >= 6 &&
    album.spanDays !== null &&
    album.spanDays <= 100 &&
    album.winter * 10 >= album.dated * 8
  );
}

/** Why the AI's own pick suits the book, in the words of what it looked for (`lib/ai/themes`). */
const SEEN: Partial<Record<ThemeId, string>> = {
  seaside: "There's water and sand in the photos",
  winter: "There's snow in the photos",
  desert: "There's desert sun in the photos",
  woodland: "The photos are full of trails and trees",
  cafe: "The photos are mostly about town",
  meadow: "The photos are full of fields and parks",
};

/**
 * The looks the AI's first glance may open a book in: the ones a handful of
 * photographs show beyond doubt — water and sand, snow, desert. Its other
 * reads ("trails and trees", "fields", "town") are what most outdoor dogs'
 * albums look like at a glance, and opened two golden retrievers' books of
 * flowers and beaches in brown-and-orange Cozy Woodland while the landing
 * page had sold them Garden Party. Those wait for the written chapters, and
 * are offered, never switched to, when half the book bears them out
 * (`themeOffer`).
 */
const OPENS_FROM_A_GLANCE: ReadonlySet<ThemeId> = new Set<ThemeId>(["seaside", "lake", "winter", "desert", "tropical"]);

/**
 * The book's own choice of theme, made once, before any chapter is written,
 * as its cover is about to be shown — and a short line saying why.
 *
 * In order:
 * - a book about a pet who has died is in Forget-Me-Not, the look made for
 *   remembering;
 * - an album of a few weeks spent in four or more places far apart, none of
 *   them home, is a road trip;
 * - the AI's look at the photographs, when it saw something no handful of
 *   photographs gets wrong — water, snow, desert — and a beach in the
 *   tropics is Tropical Getaway rather than Seaside (trails, fields and
 *   town wait for the chapters, see `OPENS_FROM_A_GLANCE`);
 * - a few weeks in the tropics is a getaway; a few weeks of winter is Cozy
 *   Winter;
 * - the pet's character: the sleepy and cuddly to Sweet Dreams, the playful
 *   to Sweet Treats;
 * - and otherwise Garden Party.
 *
 * The album's dates are the camera's only, and a trip is only ever a trip of
 * a few weeks: an album of a life with holidays in it is still that life,
 * and the holidays can offer their own look once the chapters are written
 * (`themeOffer`).
 */
export function openingTheme(meta: BookMeta, album: AlbumSignals): { id: ThemeId; reason: string } {
  const name = meta.petName.trim();
  if (meta.stillHere === false) return { id: "forgetmenot", reason: `A gentle look for remembering ${name || "them"}` };
  if (onTheRoad(album)) return { id: "roadtrip", reason: `${album.places} different places, one very good traveller` };
  const vibe = meta.petProfile?.vibe;
  const species = meta.species?.trim().toLowerCase() || "pet";
  const suggested = vibe?.suggestedTheme;
  const short = album.spanDays !== null && album.spanDays <= TRIP_DAYS;
  if (suggested && isThemeId(suggested) && OPENS_FROM_A_GLANCE.has(suggested)) {
    if ((suggested === "seaside" || suggested === "lake") && inTheTropics(album)) {
      return { id: "tropical", reason: "Somewhere sunny and tropical" };
    }
    return { id: suggested, reason: SEEN[suggested] ?? `It suits ${withArticle(vibe!.personality)} ${species}` };
  }
  if (short && inTheTropics(album)) return { id: "tropical", reason: "Somewhere sunny and tropical" };
  if (inWinter(album)) return { id: "winter", reason: "Taken in the depths of winter" };
  const mood = vibe ? moodTheme(vibe.personality, vibe.energy) : null;
  if (mood === "dreams") return { id: "dreams", reason: `Made for a calm, cuddly ${species}` };
  if (mood === "treats") return { id: "treats", reason: `Made for a playful, happy ${species}` };
  return { id: "garden", reason: "Soft florals suit almost every book" };
}

/* ------------------------------ a look worth offering ------------------------------ */

/** What a chapter-led theme says about the book, before "want to try …?". */
function offerWords(id: ThemeId, signals: PlaceSignals, count: number): string {
  switch (id) {
    case "seaside":
      return signals.scenes.lake > 0 ? "Lots of days by the water in here" : "Lots of beach days in here";
    case "lake":
      return "Lots of lake days in here";
    case "tropical":
      return "Lots of sunny, tropical days in here";
    case "roadtrip":
      return `${count} different places in here`;
    case "woodland":
      return "Lots of trails and mountains in here";
    case "winter":
      return "Lots of snow days in here";
    case "desert":
      return "Lots of desert days in here";
    case "cafe":
      return "Lots of city days in here";
    case "meadow":
      return "Lots of parks and open country in here";
    default:
      return "The chapters suit another look";
  }
}

export type ThemeOffer = {
  id: ThemeId;
  name: string;
  /** Why, in the chapters' terms: "3 of 5 chapters are by the water". */
  reason: string;
  /** "Lots of beach days in here, want to try Seaside Summer?" */
  line: string;
};

/**
 * Another look, offered once the book is written, when its chapters point
 * strongly somewhere the book's own first pick did not — never switched to.
 *
 * Only while the book is in its own pick: a look the owner chose is theirs,
 * and nothing second-guesses it. Strongly means what `suggestTheme` would
 * pick from the places alone, over at least two chapters — half the book in
 * one kind of place, or a road trip's many places — and, for a book of
 * remembering, nothing festive and two thirds of it in one kind of place.
 * Null too once the owner has said no to it.
 */
export function themeOffer(
  meta: BookMeta,
  chapters: readonly Chapter[],
  options: { latitudeOf?: (chapter: Chapter) => number | null | undefined } = {},
): ThemeOffer | null {
  if (!themeChosenByBook(meta) || chapters.length < 2) return null;
  const signals = placeSignals(chapters, options);
  const found = placeTheme(signals, SUGGESTION_RULES);
  if (!found || found.id === meta.themeId || found.id === meta.themeDeclined || found.count < 2) return null;
  if (meta.stillHere === false && (CHEERFUL_ONLY.has(found.id) || found.count * 3 < chapters.length * 2)) return null;
  const name = THEME_OPTIONS.find((option) => option.id === found.id)?.name;
  if (!name) return null;
  return {
    id: found.id,
    name,
    reason: found.reason,
    line: `${offerWords(found.id, signals, found.count)}, want to try ${name}?`,
  };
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
