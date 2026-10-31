import { ORN, type OrnamentName } from "@/lib/book/design/ornaments";
import type { Season } from "@/lib/book/design/theme";
import type { ScrapbookTheme } from "@/lib/book/design/designs/define";
import type { SceneId } from "@/types/theme";

/**
 * What decorates a page: the theme's own flowers, shells or ferns; the
 * accents of the place the chapter happened in; a sprig for its season; and
 * now and then a sticker.
 *
 * Each item says where it belongs — a bouquet in a corner, grass growing up
 * from the foot of the page, a pine sprig hanging from the top, a shell or a
 * heart anywhere there is room — and how big it may be, as a share of the
 * page. The placer (`decorate.ts`) finds it a spot clear of every photograph
 * and every word, or leaves it out.
 */

export type Spot =
  /** Centred near a page corner, running off it. */
  | "corner"
  /** Growing up from the bottom edge, near a bottom corner. */
  | "foot"
  /** Hanging from the top edge, near a top corner, turned upside down (a sprig hanging from its stem). */
  | "head"
  /** Hanging upright along the top edge: a garland, bunting, a lei. */
  | "hang"
  /** The full width of the page along its top or bottom edge, running off both sides: a bank of clouds, a lagoon, hills. */
  | "band"
  /** Anywhere there is room. */
  | "loose";

export type KitItem = {
  art: string;
  spot: Spot;
  /** The box width, as a share of the page: the largest it is tried at, and the smallest it is kept at. */
  size: readonly [number, number];
  sticker?: boolean;
  /** Turned no more than this either way, degrees. */
  tilt?: number;
  /**
   * The seasons it belongs to — snowflakes in winter, fallen leaves in
   * autumn. A chapter in another season leaves it out, unless its scene is
   * one of `scenes` (snow in a June chapter on a glacier is still snow). A
   * chapter with no dates keeps it.
   */
  seasons?: readonly Season[];
  /** Scenes that let it in whatever the season. */
  scenes?: readonly SceneId[];
  /** Places it would look wrong in — shells in the mountains, cacti in a forest. */
  away?: readonly SceneId[];
  /**
   * For a band: the edge it runs along. For a corner piece: the only edge
   * whose corners it goes in, kept upright there (a sky belongs at the top).
   */
  edge?: "top" | "bottom";
  /**
   * The animals it is drawn for — a bone cookie is a dog's, a fish cookie a
   * cat's. Left out of a book about any other animal (`forPet`).
   */
  pets?: readonly PetKind[];
};

/** What kind of animal a book is about, as far as its pieces care. */
export type PetKind = "dog" | "cat" | "other";

/**
 * The kind of animal, from what the owner said: "Dog", "kitten", "Bearded
 * dragon". Undefined when they said nothing — older books, and a book whose
 * animal has not been asked yet.
 */
export function petKind(species: string | undefined): PetKind | undefined {
  const said = species?.trim().toLowerCase() ?? "";
  if (!said) return undefined;
  if (/^(dog|dogs|puppy|pup|doggo)$/.test(said)) return "dog";
  if (/^(cat|cats|kitten|kitty)$/.test(said)) return "cat";
  return "other";
}

/**
 * Whether an item belongs in a book about this animal. A book that never
 * said keeps the dog's pieces, as every book did before cats had their own,
 * so nothing already made changes.
 */
export function forPet(entry: KitItem, pet: PetKind | undefined): boolean {
  if (!entry.pets) return true;
  return entry.pets.includes(pet ?? "dog");
}

export const item = (name: OrnamentName, spot: Spot, size: readonly [number, number], extra: Partial<KitItem> = {}): KitItem => ({
  art: ORN[name],
  spot,
  size,
  ...extra,
});

/** Constraints, as a spread — for the themes' kits and the places'. */
export const WINTRY = { seasons: ["winter"] as Season[], scenes: ["snow"] as SceneId[] };
export const COLD = { seasons: ["autumn", "winter"] as Season[], scenes: ["snow"] as SceneId[] };
export const FALL = { seasons: ["autumn"] as Season[] };
export const GROWING = { seasons: ["spring", "summer", "autumn"] as Season[], away: ["snow"] as SceneId[] };
export const SHORE = { away: ["mountains", "forest", "snow", "desert", "city"] as SceneId[] };
export const WOODS = { away: ["beach", "desert", "city"] as SceneId[] };
export const ARID = { away: ["snow", "forest", "lake", "beach"] as SceneId[] };
export const EVERGREEN = { away: ["beach", "desert", "lake"] as SceneId[] };
export const STREET = { away: ["mountains", "forest", "snow", "desert", "beach", "lake"] as SceneId[] };

/* ------------------------------ kits ------------------------------ */

/** A theme's or a place's pieces: those that go in a corner (or at the foot, or the head), and those that go anywhere. */
export type Kit = { corner: KitItem[]; loose: KitItem[] };

/* ------------------------------ places ------------------------------ */

/** The accents of where a chapter happened, drawn in whichever theme's colours. */
export const SCENE_KITS: Record<SceneId, Kit> = {
  beach: {
    corner: [item("shells", "corner", [0.26, 0.14]), item("seaGrass", "foot", [0.28, 0.15], { tilt: 4 })],
    loose: [
      item("scallop", "loose", [0.09, 0.055]),
      item("starfish", "loose", [0.085, 0.05]),
      item("auger", "loose", [0.075, 0.045]),
      item("sandDollar", "loose", [0.07, 0.045]),
    ],
  },
  lake: {
    corner: [item("reeds", "foot", [0.17, 0.1], { tilt: 4 })],
    loose: [item("forgetMeNots", "loose", [0.08, 0.05]), item("sailboat", "loose", [0.085, 0.05], { tilt: 3 })],
  },
  mountains: {
    corner: [item("pineSprig", "head", [0.12, 0.07], { tilt: 25 }), item("fern", "foot", [0.15, 0.09], { tilt: 22 })],
    loose: [item("pine", "loose", [0.06, 0.04], { tilt: 3 }), item("pinecone", "loose", [0.075, 0.045])],
  },
  forest: {
    corner: [item("fern", "foot", [0.15, 0.09], { tilt: 22 }), item("fernMoss", "foot", [0.15, 0.09], { tilt: 22 })],
    loose: [
      item("mushrooms", "loose", [0.1, 0.06], { tilt: 4 }),
      item("toadstool", "loose", [0.09, 0.055], { tilt: 4 }),
      item("acorn", "loose", [0.07, 0.045]),
      item("pinecone", "loose", [0.075, 0.045]),
    ],
  },
  snow: {
    corner: [item("pineSprig", "head", [0.12, 0.07], { tilt: 25 })],
    loose: [item("snowflake", "loose", [0.07, 0.04]), item("snowflakeInk", "loose", [0.06, 0.035])],
  },
  city: {
    corner: [item("geraniums", "foot", [0.2, 0.12], { tilt: 3 })],
    loose: [item("stamp", "loose", [0.1, 0.065], { tilt: 8 })],
  },
  park: {
    corner: [item("wildflowers", "foot", [0.28, 0.17], { tilt: 6, ...GROWING })],
    loose: [item("daisy", "loose", [0.085, 0.05], GROWING), item("posy", "loose", [0.12, 0.07]), item("butterfly", "loose", [0.08, 0.05], GROWING)],
  },
  countryside: {
    corner: [item("wildflowers", "foot", [0.28, 0.17], { tilt: 6, ...GROWING })],
    loose: [item("daisy", "loose", [0.085, 0.05], GROWING), item("forgetMeNots", "loose", [0.08, 0.05]), item("berries", "loose", [0.08, 0.05], { tilt: 15 })],
  },
  garden: {
    corner: [item("bouquetB", "corner", [0.4, 0.22])],
    loose: [item("peony", "loose", [0.1, 0.06]), item("daisy", "loose", [0.085, 0.05]), item("butterfly", "loose", [0.08, 0.05], GROWING)],
  },
  home: {
    corner: [],
    loose: [item("heartSprig", "loose", [0.15, 0.09]), item("posy", "loose", [0.12, 0.07])],
  },
  desert: {
    corner: [item("cactus", "foot", [0.13, 0.08], { tilt: 2 })],
    loose: [item("sun", "loose", [0.1, 0.06])],
  },
  mixed: { corner: [], loose: [] },
};

/* ------------------------------ seasons ------------------------------ */

export const SEASON_SPRIGS: Record<Season, KitItem[]> = {
  spring: [item("blossom", "head", [0.13, 0.08], { tilt: 25 }), item("blossom", "loose", [0.11, 0.07], { tilt: 20 })],
  summer: [item("sunflower", "loose", [0.09, 0.055], { tilt: 10 }), item("daisy", "loose", [0.08, 0.05])],
  autumn: [item("fallenLeaves", "loose", [0.17, 0.1]), item("maple", "loose", [0.085, 0.05]), item("acorn", "loose", [0.065, 0.045])],
  winter: [item("holly", "loose", [0.1, 0.06], { tilt: 15 }), item("snowflake", "loose", [0.065, 0.04])],
};

/* ------------------------------ stickers ------------------------------ */

export const STICKERS = {
  petHeart: item("petHeart", "loose", [0.07, 0.045], { sticker: true, tilt: 14 }),
  heart: item("heart", "loose", [0.06, 0.04], { sticker: true, tilt: 14 }),
  sparkle: item("sparkle", "loose", [0.055, 0.03], { tilt: 10 }),
  sparkleLilac: item("sparkleLilac", "loose", [0.045, 0.03], { tilt: 10 }),
  star: item("star", "loose", [0.055, 0.035], { sticker: true, tilt: 14 }),
};

/** Whether an item makes sense in this chapter: its place, and its season. */
export function fits(entry: KitItem, scene: SceneId, season: Season | null): boolean {
  if (entry.away?.includes(scene)) return false;
  if (!entry.seasons || season === null) return true;
  return entry.seasons.includes(season) || Boolean(entry.scenes?.includes(scene));
}

/**
 * Everything a page in this theme, scene and season may be decorated with.
 * A memorial book takes the theme's gentle set — forget-me-nots and small
 * white flowers rather than peonies and stickers — and the places still
 * show, quietly. Anything that would not make sense in the chapter — shells
 * on a mountain, snowflakes in July — is left out (`fits`), and so is a piece
 * drawn for another animal (`forPet`).
 */
export function kitFor(args: {
  theme: Pick<ScrapbookTheme, "kits" | "sceneKits" | "seasonSprigs">;
  scene: SceneId;
  season: Season | null;
  memorial: boolean;
  pet?: PetKind;
}): { themeCorner: KitItem[]; themeLoose: KitItem[]; sceneCorner: KitItem[]; sceneLoose: KitItem[]; season: KitItem[] } {
  const own = args.theme.kits[args.memorial ? "gentle" : "cheerful"];
  const scene = args.theme.sceneKits?.[args.scene] ?? SCENE_KITS[args.scene];
  const sprigs = args.season ? (args.theme.seasonSprigs?.[args.season] ?? SEASON_SPRIGS[args.season]) : [];
  const keep = (items: readonly KitItem[]) =>
    items.filter((entry) => fits(entry, args.scene, args.season) && forPet(entry, args.pet));
  return {
    themeCorner: keep(own.corner),
    themeLoose: keep(own.loose),
    sceneCorner: keep(scene.corner),
    sceneLoose: keep(scene.loose),
    season: keep(sprigs),
  };
}
