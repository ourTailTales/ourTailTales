import { heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  closingWords,
  adornFrame,
  chapterWord,
  decoratePage,
  frameDecorator,
  placeFacts,
  stack,
  titleWords,
  tryAround,
  wash,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ornamentPolygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { between, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import {
  confetti,
  gradientTop,
  layered,
  side,
  strip,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { knitLabel } from "@/lib/book/design/themes/badges";
import { COLD, EVERGREEN, WINTRY, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Cozy Winter's own pages: a pale winter sky, snow falling, a drift along
 * the foot with little pines standing in it; the photograph in a pine
 * wreath with a cranberry bow; mittens on their string, a mug of cocoa —
 * and on every opener a knitted label, sewn on, with the place on it.
 *
 * Snug, never cold: the snow only falls in chapters that had some. A
 * summer chapter of a Cozy Winter book keeps the knits, the stars and the
 * bunting and leaves the drift out.
 */

const STYLE: ThemeStyle = {
  id: "winter",
  colors: {
    paper: "#FBF7F1",
    ink: "#22314F",
    inkSoft: "#465574",
    title: "#A3303D",
    deep: "#23355B",
    card: "#FFFDF9",
    rule: "#DCE6F0",
    wash: "#E7EFF7",
    soft: "#CFDDEB",
  },
  fonts: {
    display: "sniglet",
    script: "cookie",
    hand: "mali",
    body: "quicksand",
    bodyItalic: "quicksand",
    label: "quicksandBold",
  },
  handSize: 10.5,
  frames: { single: ["rounded", "scallop", "rect", "stamp", "heart"], pair: ["rounded", "rect", "scallop"], hero: ["scallop", "oval", "rounded"] },
  card: { ruled: true, outline: "scallop" },
  tint: {
    petal: "#C0404E",
    petalLight: "#E7A2A8",
    petalDeep: "#962C3A",
    lilac: "#B8C4E0",
    lilacDeep: "#7D8DB8",
    blue: "#9DBCE0",
    blueDeep: "#5778AE",
    center: "#F0C75E",
    centerDeep: "#B98B2C",
    white: "#FFFFFF",
    edge: "#C9D6E6",
    berry: "#C0303F",
    ribbon: "#C0404E",
    ribbonDeep: "#962C3A",
    leaf: "#5E8268",
    leafLight: "#93B39A",
    leafDeep: "#3E5E4A",
    stem: "#7A5A44",
    shell: "#E7A2A8",
    shellLight: "#F5D3D3",
    shellDeep: "#B5535E",
    sea: "#BFD6EC",
    seaDeep: "#5778AE",
    sand: "#EDE4D6",
    rock: "#8C93A3",
    sun: "#F0C75E",
    sky: "#D6E5F3",
    fern: "#93B39A",
    moss: "#5E8268",
    mossDeep: "#3E5E4A",
    autumn: "#C8714E",
    autumnDeep: "#A8323F",
    gold: "#E8BF5A",
    goldDeep: "#B98B2C",
    bark: "#8A6248",
    barkDeep: "#5A3E2E",
    cap: "#C0404E",
    cream: "#FFF8EE",
    ink: "#23355B",
    accent: "#A3303D",
    pet: "#C0404E",
    paper: "#FBF7F1",
  },
  tapes: [
    { color: "#D46A75", pattern: "stripes" },
    { color: "#9DBCE0", pattern: "dots" },
    { color: "#E7A2A8", pattern: "hearts" },
    { color: "#93B39A", pattern: "gingham" },
    { color: "#B8C4E0", pattern: "grid" },
  ],
  papers: [
    { base: "#F1F5FA", pattern: { id: "fairisle", ink: "#C3D4E8" } },
    { base: "#F8EAEB", pattern: { id: "plaid", ink: "#E2B1B7" } },
    { base: "#E4EDF7", pattern: { id: "dots", ink: "#FFFFFF" } },
    { base: "#FBF3E8", pattern: { id: "knit", ink: "#E8D7BF" } },
    { base: "#ECF2EC", pattern: { id: "gingham", ink: "#C6D9CA" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("winterCorner", "corner", [0.4, 0.24], COLD),
        item("winterGarland", "hang", [0.3, 0.18], { tilt: 3 }),
        item("winterCornerB", "corner", [0.4, 0.24], EVERGREEN),
        item("winterSprig", "head", [0.13, 0.08], { tilt: 25, ...EVERGREEN }),
      ],
      loose: [
        item("winterFlake", "loose", [0.075, 0.045], WINTRY),
        item("winterPatch", "loose", [0.075, 0.05], { tilt: 10 }),
        item("winterMittens", "loose", [0.12, 0.07], { tilt: 8, ...COLD }),
        item("winterCocoa", "loose", [0.09, 0.055], { tilt: 6 }),
        item("winterFlakeRed", "loose", [0.07, 0.045], WINTRY),
        item("winterSled", "loose", [0.13, 0.08], { tilt: 6, ...WINTRY }),
        item("winterHat", "loose", [0.09, 0.055], { tilt: 10, ...COLD }),
        item("winterPine", "loose", [0.065, 0.04], { tilt: 3, ...WINTRY }),
      ],
    },
    gentle: {
      corner: [item("winterCornerGentle", "corner", [0.38, 0.22], EVERGREEN), item("winterSprig", "head", [0.12, 0.075], { tilt: 25, ...EVERGREEN }), item("winterGarland", "hang", [0.28, 0.17], { tilt: 3 })],
      loose: [
        item("winterKnitHeart", "loose", [0.065, 0.045], { tilt: 10 }),
        item("winterFlake", "loose", [0.065, 0.04], WINTRY),
        item("winterCocoa", "loose", [0.085, 0.05], { tilt: 6 }),
        item("winterPatch", "loose", [0.07, 0.045], { tilt: 8 }),
      ],
    },
  };

const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
    snow: {
      corner: [item("winterCorner", "corner", [0.4, 0.24]), item("winterSprig", "head", [0.13, 0.08], { tilt: 25 })],
      loose: [item("winterFlake", "loose", [0.075, 0.045]), item("winterSled", "loose", [0.13, 0.08], { tilt: 6 }), item("winterPine", "loose", [0.065, 0.04], { tilt: 3 }), item("winterMittens", "loose", [0.12, 0.07], { tilt: 8 })],
    },
    home: {
      corner: [],
      loose: [item("winterCocoa", "loose", [0.09, 0.055], { tilt: 6, ...COLD }), item("winterKnitHeart", "loose", [0.07, 0.045], { tilt: 12 })],
    },
  };

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = { winter: [item("winterFlakeRed", "loose", [0.065, 0.04]), item("winterSprig", "head", [0.12, 0.075], { tilt: 25 })] };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    {
      name: "snow",
      fits: ({ season, scene }) => scene === "snow" || season === null || season === "winter" || season === "autumn",
      draw: ({ style, random }) => [gradientTop("#E7EFF8", style.colors.paper, 0.5), confetti(random() < 0.5 ? ORN.winterSnowfall : ORN.winterSnowfallB, style, random)],
    },
    {
      name: "fair-isle",
      draw: ({ style, random }) => [strip({ edge: "top", depth: between(random, 0.14, 0.18), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "scallop", tilt: side(random) * 1, random })],
    },
    { name: "plaid", draw: ({ style, random }) => layered(style, random, random() < 0.5 ? "bottom" : "left", 1, 3) },
    { name: "knit", draw: () => [texture({ id: "knit", ink: "#F1E7D8" })] },
    { name: "stars", draw: ({ style, random }) => [confetti(ORN.winterStars, style, random)] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.winterWash, ORN.winterWashRose) },
  ];

/* ------------------------------ pages ------------------------------ */

/** Whether a chapter had snow in it, or could have. */
function snowy(scene: SceneId, season: Season | null): boolean {
  return scene === "snow" || season === "winter" || season === null;
}

function sky(style: ThemeStyle, height: number): Shape {
  return { kind: "gradient", x: -0.02, y: -0.02, w: 1.04, h: height + 0.02, from: "#E4EDF8", to: style.colors.paper };
}

function drift(style: ThemeStyle, flip = false): Shape {
  const size = 1.06;
  const h = (size * 220) / 1200;
  return { kind: "ornament", art: ORN.winterDrift, cx: 0.5, cy: 1.02 - h / 2, size, rotation: 0, tint: style.tint, bleed: true, ...(flip ? { flip: true } : {}) };
}

/** The wreath round a portrait: its boughs reach about 175 units in from 300 on a 600 box. */
function wreathSize(r: number): number {
  return (r * 600) / 168;
}

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.6), wash(ORN.winterSnowfall, 0.5, 0.5, 1.04, style), drift(style));
  const r = 0.19;
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.36,
    window: [r * 2 - 0.022, r * 2 - 0.022],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "oval",
  });
  sheet.print(photo);
  const wreath = ornament(memorial ? ORN.winterWreathGentle : ORN.winterWreath, { cx: photo.cx, cy: photo.cy, size: wreathSize(r) }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 58, baseline: 0.76, nameColor: style.colors.ink, outline: true, yearsColor: style.colors.title });

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.winterMittens, { cx: 0.15, cy: 0.14, size: 0.2, rotation: -6 }, style), 0.6);
  decorator.addShrinking(ornament(ORN.winterFlake, { cx: 0.86, cy: 0.12, size: 0.08, rotation: 12 }, style), 0.6);
  decorator.addShrinking(ornament(ORN.winterFlakeRed, { cx: 0.9, cy: 0.27, size: 0.055, rotation: -8 }, style), 0.6);
  decorator.addShrinking(ornament(ORN.winterCocoa, { cx: 0.85, cy: 0.86, size: 0.1, rotation: 4 }, style), 0.6);
  decorator.addShrinking(ornament(ORN.winterSled, { cx: 0.17, cy: 0.88, size: 0.15, rotation: -3 }, style), 0.6);
  if (!memorial) decorator.addShrinking(ornament(ORN.petHeart, { cx: 0.12, cy: 0.42, size: 0.065, rotation: -12, sticker: true }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

function opener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial, scene, season } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const cold = snowy(scene, season);
  sheet.design.under.push(sky(style, 0.5), cold ? wash(ORN.winterSnowfallB, 0.5, 0.5, 1.04, style) : wash(ORN.winterStars, 0.5, 0.5, 1.04, style));
  if (cold) sheet.design.under.push(drift(style, mirror));

  const decorator0 = sheet.decorator(random, style);
  decorator0.add({ kind: "ornament", art: ORN.winterBunting, cx: 0.5, cy: 0.075, size: 1.02, rotation: 0, tint: style.tint, bleed: true, ...(mirror ? { flip: true } : {}) });
  sheet.adorn(decorator0);
  for (const shape of decorator0.placed) sheet.blocks.push(ornamentPolygon(shape));

  const column = mirror ? 0.09 : 0.53;
  const head = stack(0.19, column, 0.38, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 34, leading: 38, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 25, leading: 29, color: style.colors.ink, maxLines: 3, gap: 4 },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.02, column, 0.38, [
    { text: chapter.blurb, font: style.fonts.body, size: 11, leading: 17, color: style.colors.ink, maxLines: 7 },
  ], 0.3);
  sheet.text(blurb.block);

  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.29),
    cy: 0.44,
    window: [0.36, 0.42],
    rotation: mirror ? 2 : -2,
    polaroid: false,
    tape: "corners",
    shape: "scallop",
    fit: true,
  });
  sheet.print(hero);
  const labelW = 0.32;
  const labelCy = Math.min(Math.max(blurb.bottom + 0.05 + labelW * 0.28 + 0.03, 0.64), 0.76);
  sheet.piece(knitLabel({ cx: X(0.71), cy: labelCy, w: labelW, rotation: mirror ? -3 : 3, facts, style }));

  const frame = frameDecorator(sheet, setting);
  frame.addShrinking(ornament(ORN.winterKnitHeart, { cx: hero.cx + (mirror ? -1 : 1) * (hero.w / 2 - 0.01), cy: hero.cy + hero.h / 2 - 0.01, size: 0.065, rotation: mirror ? -12 : 12 }, style), 0.6);
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  if (cold) decorator.addShrinking(ornament(ORN.winterPine, { cx: X(0.12), cy: 0.84, size: 0.07 }, style), 0.6);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: cold ? 0 : 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 3 : 2 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.55), wash(ORN.winterSnowfallB, 0.5, 0.5, 1.04, style), drift(style, true));
  const r = 0.18;
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.39,
    window: [r * 2 - 0.022, r * 2 - 0.022],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "oval",
  });
  sheet.print(photo);
  const wreath = ornament(memorial ? ORN.winterWreathGentle : ORN.winterWreath, { cx: photo.cx, cy: photo.cy, size: wreathSize(r) }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  closingWords(sheet, context, { baseline: 0.77, paragraph: { font: style.fonts.script, size: 42, color: style.colors.title, align: "center", outline: { color: "#ffffff", width: 3 } } });
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.winterCocoa, { cx: 0.82, cy: 0.86, size: 0.1, rotation: 6 }, style));
  tryAround(decorator, ornament(ORN.winterKnitHeart, { cx: 0.18, cy: 0.86, size: 0.07, rotation: -10 }, style));
  decorator.addShrinking(ornament(ORN.winterFlake, { cx: 0.14, cy: 0.14, size: 0.07, rotation: 10 }, style), 0.6);
  decorator.addShrinking(ornament(ORN.winterFlakeRed, { cx: 0.86, cy: 0.16, size: 0.06, rotation: -10 }, style), 0.6);
  sheet.adorn(decorator);
  return sheet.design;
}

export const WINTER_THEME = defineScrapbookTheme({
  id: "winter",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.winterMittens,
  pages: { title: title, opener: opener, closing: closing },
  tagline: { cheerful: "warm paws, cold noses & cozy days", memorial: "warm memories for cold days", font: "hand", size: 15, color: "ink", years: true },
  imprint: () => [ORN.winterKnitHeart, 0.08],
  back: { paper: (style) => [gradientTop("#E7EFF8", style.colors.paper, 0.55), wash(ORN.winterSnowfall, 0.5, 0.5, 1.04, style)], scriptHeading: false, closingFont: "hand" },
  cover: { ground: "snow", wreath: { cheerful: ORN.winterWreath, memorial: ORN.winterWreathGentle }, topper: { cheerful: ORN.winterKnitHeart, memorial: ORN.winterFlake }, label: "scallop", portrait: "oval" },
});
