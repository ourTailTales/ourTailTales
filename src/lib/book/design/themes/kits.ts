import { ORN, type OrnamentName } from "@/lib/book/design/ornaments";
import type { Season } from "@/lib/book/design/theme";
import type { DecoratedThemeId } from "@/lib/book/design/themes/styles";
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
  /** Hanging from the top edge, near a top corner. */
  | "head"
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
};

const item = (name: OrnamentName, spot: Spot, size: readonly [number, number], extra: Partial<KitItem> = {}): KitItem => ({
  art: ORN[name],
  spot,
  size,
  ...extra,
});

/* ------------------------------ the themes' own ------------------------------ */

type Kit = { corner: KitItem[]; loose: KitItem[] };

const THEME_KITS: Record<DecoratedThemeId, { cheerful: Kit; gentle: Kit }> = {
  garden: {
    cheerful: {
      corner: [
        item("bouquet", "corner", [0.44, 0.24]),
        item("bouquetB", "corner", [0.44, 0.24]),
        item("wildflowers", "foot", [0.3, 0.18], { tilt: 6 }),
      ],
      loose: [
        item("peony", "loose", [0.1, 0.06]),
        item("daisy", "loose", [0.085, 0.05]),
        item("forgetMeNots", "loose", [0.09, 0.05]),
        item("butterfly", "loose", [0.08, 0.05]),
        item("posy", "loose", [0.12, 0.07]),
      ],
    },
    gentle: {
      corner: [item("bouquetMemorial", "corner", [0.42, 0.24]), item("wildflowers", "foot", [0.28, 0.18], { tilt: 6 })],
      loose: [item("forgetMeNots", "loose", [0.09, 0.05]), item("daisy", "loose", [0.08, 0.05]), item("posy", "loose", [0.12, 0.07])],
    },
  },
  seaside: {
    cheerful: {
      corner: [
        item("seaGrass", "foot", [0.3, 0.16], { tilt: 4 }),
        item("shells", "corner", [0.26, 0.14]),
        item("seaGrassSmall", "foot", [0.22, 0.13], { tilt: 4 }),
      ],
      loose: [
        item("scallop", "loose", [0.09, 0.055]),
        item("starfish", "loose", [0.085, 0.05]),
        item("auger", "loose", [0.075, 0.045]),
        item("sandDollar", "loose", [0.07, 0.045]),
        item("sun", "loose", [0.1, 0.06]),
        item("sailboat", "loose", [0.09, 0.055], { tilt: 3 }),
        item("gulls", "loose", [0.1, 0.06], { tilt: 5 }),
      ],
    },
    gentle: {
      corner: [item("seaGrass", "foot", [0.3, 0.16], { tilt: 4 }), item("shells", "corner", [0.24, 0.14])],
      loose: [item("scallop", "loose", [0.08, 0.05]), item("sandDollar", "loose", [0.07, 0.045]), item("forgetMeNots", "loose", [0.08, 0.05])],
    },
  },
  woodland: {
    cheerful: {
      corner: [
        item("fern", "foot", [0.16, 0.09], { tilt: 22 }),
        item("fernMoss", "foot", [0.16, 0.09], { tilt: 22 }),
        item("fallenLeaves", "corner", [0.24, 0.13]),
        item("forestFloorLeft", "foot", [0.4, 0.24], { tilt: 3 }),
      ],
      loose: [
        item("maple", "loose", [0.09, 0.055]),
        item("mapleGold", "loose", [0.085, 0.05]),
        item("oak", "loose", [0.055, 0.035]),
        item("aspen", "loose", [0.055, 0.035]),
        item("acorn", "loose", [0.07, 0.045]),
        item("pinecone", "loose", [0.075, 0.045]),
        item("mushrooms", "loose", [0.1, 0.06], { tilt: 4 }),
        item("toadstool", "loose", [0.09, 0.055], { tilt: 4 }),
      ],
    },
    gentle: {
      corner: [item("fern", "foot", [0.16, 0.09], { tilt: 22 }), item("fernMoss", "foot", [0.16, 0.09], { tilt: 22 })],
      loose: [item("forgetMeNots", "loose", [0.08, 0.05]), item("acorn", "loose", [0.065, 0.045]), item("aspen", "loose", [0.055, 0.035])],
    },
  },
};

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
    corner: [item("wildflowers", "foot", [0.28, 0.17], { tilt: 6 })],
    loose: [item("daisy", "loose", [0.085, 0.05]), item("posy", "loose", [0.12, 0.07]), item("butterfly", "loose", [0.08, 0.05])],
  },
  countryside: {
    corner: [item("wildflowers", "foot", [0.28, 0.17], { tilt: 6 })],
    loose: [item("daisy", "loose", [0.085, 0.05]), item("forgetMeNots", "loose", [0.08, 0.05]), item("berries", "loose", [0.08, 0.05], { tilt: 15 })],
  },
  garden: {
    corner: [item("bouquetB", "corner", [0.4, 0.22])],
    loose: [item("peony", "loose", [0.1, 0.06]), item("daisy", "loose", [0.085, 0.05]), item("butterfly", "loose", [0.08, 0.05])],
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

/**
 * Everything a page in this theme, scene and season may be decorated with.
 * A memorial book takes the theme's gentle set — forget-me-nots and small
 * white flowers rather than peonies and stickers — and the places still
 * show, quietly.
 */
export function kitFor(args: {
  theme: DecoratedThemeId;
  scene: SceneId;
  season: Season | null;
  memorial: boolean;
}): { themeCorner: KitItem[]; themeLoose: KitItem[]; sceneCorner: KitItem[]; sceneLoose: KitItem[]; season: KitItem[] } {
  const own = THEME_KITS[args.theme][args.memorial ? "gentle" : "cheerful"];
  const scene = SCENE_KITS[args.scene];
  return {
    themeCorner: own.corner,
    themeLoose: own.loose,
    sceneCorner: scene.corner,
    sceneLoose: scene.loose,
    season: args.season ? SEASON_SPRIGS[args.season] : [],
  };
}
