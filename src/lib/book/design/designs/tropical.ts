import { heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  adornFrame,
  chapterWord,
  closingWords,
  decoratePage,
  frameDecorator,
  placeFacts,
  stack,
  titleWords,
  tryAround,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ornamentPolygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { between, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import { gradientTop, laid, side, strip, texture, type BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import { GROWING, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { bannerBadge } from "@/lib/book/design/themes/labels";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import "@/lib/book/design/themes/prints";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Tropical Getaway's own pages: palm shadows falling across the paper,
 * cabana stripes, a turquoise lagoon along the foot, hibiscus and plumeria
 * among monstera and palm leaves; a pineapple, a coconut drink with its
 * paper umbrella, a flamingo float, heart sunglasses — and on every opener
 * a sunset in a round window and a coral ribbon banner with the place on it.
 */

const STYLE: ThemeStyle = {
  id: "tropical",
  colors: {
    paper: "#FFF8F0",
    ink: "#284440",
    inkSoft: "#4A625D",
    title: "#B23A52",
    deep: "#246A4F",
    card: "#FFFDF8",
    rule: "#F6DCCF",
    wash: "#FFE9DC",
    soft: "#F7A8C4",
  },
  fonts: {
    display: "yeseva",
    script: "grandHotel",
    hand: "handlee",
    body: "mulish",
    bodyItalic: "mulishItalic",
    label: "jostMedium",
  },
  handSize: 12,
  frames: { single: ["arch", "scallop", "circle", "rounded", "rect"], pair: ["rounded", "rect", "arch"], hero: ["arch", "circle", "scallop"] },
  card: { outline: "scallop", ruled: true },
  tint: {
    petal: "#F4876F",
    petalLight: "#FBC2AE",
    petalDeep: "#D45A50",
    lilac: "#F7A8C4",
    lilacDeep: "#DE6F98",
    blue: "#7AD3CB",
    blueDeep: "#2FA39B",
    center: "#F9C74F",
    centerDeep: "#E0902E",
    white: "#FFFDF6",
    edge: "#F1C9B6",
    berry: "#E5506A",
    ribbon: "#F7A8C4",
    ribbonDeep: "#DE6F98",
    leaf: "#3F9C76",
    leafLight: "#7CC39A",
    leafDeep: "#2A7558",
    stem: "#7A8F4A",
    shell: "#F7A8C4",
    shellLight: "#FCD9E2",
    shellDeep: "#DE6F98",
    sea: "#8EDBD3",
    seaDeep: "#2FA39B",
    sand: "#F7E3C4",
    rock: "#B49A85",
    sun: "#FFD166",
    sky: "#FFE3CF",
    fern: "#7CC39A",
    moss: "#3F9C76",
    mossDeep: "#2A7558",
    autumn: "#F59A5B",
    autumnDeep: "#D46A3A",
    gold: "#F9C74F",
    goldDeep: "#DE9A2E",
    bark: "#B9875A",
    barkDeep: "#81593A",
    cap: "#F4876F",
    cream: "#FFF6E5",
    ink: "#2E4A45",
    accent: "#E0566C",
    pet: "#E0566C",
    paper: "#FFF8F0",
  },
  tapes: [
    { color: "#F4876F", pattern: "plumeria" },
    { color: "#F9C74F", pattern: "stripes" },
    { color: "#7AD3CB", pattern: "dots" },
    { color: "#7CC39A", pattern: "leaves" },
    { color: "#F7A8C4", pattern: "plumeria" },
  ],
  papers: [
    { base: "#FFF0E3", pattern: { id: "cabana", ink: "#FFDCC8" } },
    { base: "#E6F7F4", pattern: { id: "dots", ink: "#C6EBE5" } },
    { base: "#FFF4E0", pattern: { id: "gingham", ink: "#FBE2B8" } },
    { base: "#FDE9EF", pattern: { id: "plumeria", ink: "#FFFFFF", ink2: "#F9D57A" } },
    { base: "#EEF6EA", pattern: { id: "leaves", ink: "#CFE6D6" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
  cheerful: {
    corner: [
      item("tropicalCorner", "corner", [0.42, 0.24]),
      item("tropicalPalmTree", "foot", [0.2, 0.12], { tilt: 3 }),
      item("tropicalPalmFrond", "head", [0.17, 0.1], { tilt: 25 }),
      item("tropicalLei", "hang", [0.5, 0.3], { tilt: 2 }),
      item("tropicalLagoon", "band", [1.06, 1.04], { edge: "bottom" }),
      item("tropicalMonstera", "foot", [0.17, 0.1], { tilt: 18 }),
    ],
    loose: [
      item("tropicalHibiscus", "loose", [0.1, 0.06], { sticker: true, tilt: 14 }),
      item("tropicalPlumeria", "loose", [0.1, 0.06], { sticker: true, tilt: 14 }),
      item("tropicalPineapple", "loose", [0.075, 0.05], { sticker: true, tilt: 10 }),
      item("tropicalCoconutDrink", "loose", [0.1, 0.06], { sticker: true, tilt: 8 }),
      item("tropicalFlamingoFloat", "loose", [0.14, 0.08], { sticker: true, tilt: 6 }),
      item("tropicalSunglasses", "loose", [0.11, 0.065], { sticker: true, tilt: 12 }),
      item("tropicalSunHat", "loose", [0.13, 0.08], { sticker: true, tilt: 8 }),
      item("tropicalUmbrella", "loose", [0.08, 0.05], { tilt: 10 }),
      item("tropicalPetalConfetti", "loose", [0.16, 0.1], { tilt: 10 }),
      item("tropicalHibiscusPink", "loose", [0.1, 0.06], { tilt: 14 }),
    ],
  },
  gentle: {
    corner: [
      item("tropicalCornerMemorial", "corner", [0.4, 0.24]),
      item("tropicalPalmFrond", "head", [0.16, 0.1], { tilt: 25 }),
      item("tropicalLagoon", "band", [1.06, 1.04], { edge: "bottom" }),
    ],
    loose: [
      item("tropicalPlumeria", "loose", [0.1, 0.06], { tilt: 12 }),
      item("tropicalPetalConfetti", "loose", [0.15, 0.09], { tilt: 8 }),
      item("tropicalMonstera", "loose", [0.1, 0.06], { tilt: 14 }),
    ],
  },
};

/** The beach is this theme's own; a lake chapter keeps the shared reeds. */
const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
  beach: {
    corner: [item("tropicalPalmTree", "foot", [0.2, 0.12], { tilt: 3 }), item("tropicalLagoon", "band", [1.06, 1.04], { edge: "bottom" })],
    loose: [item("tropicalFlamingoFloat", "loose", [0.14, 0.08], { tilt: 6 }), item("tropicalCoconutDrink", "loose", [0.1, 0.06], { tilt: 8 }), item("tropicalSunHat", "loose", [0.13, 0.08], { tilt: 8 })],
  },
};

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = {
  summer: [item("tropicalHibiscus", "loose", [0.09, 0.055], { tilt: 14, ...GROWING }), item("tropicalPineapple", "loose", [0.07, 0.045], { tilt: 10 })],
};

/** Big pale palm fronds over the whole page. */
function fronds(style: ThemeStyle, random: () => number): Shape {
  return laid(ORN.tropicalFrondShade, style, { cx: 0.5, cy: 0.5, size: 1.04, rotation: [0, 90, 180, 270][Math.floor(random() * 4)]!, flip: random() < 0.5 });
}

/** The turquoise lagoon along the foot of the page. */
function lagoon(style: ThemeStyle, opacity = 1): Shape {
  const size = 1.06;
  const h = (size * 220) / 1200;
  return laid(ORN.tropicalLagoon, style, { cx: 0.5, cy: 1.03 - h / 2, size, opacity });
}

const BACKGROUNDS: readonly BackgroundRecipe[] = [
  { name: "fronds", draw: ({ style, random }) => [fronds(style, random)] },
  { name: "cabana", draw: () => [texture({ id: "stripes", ink: "#FFEFE4", scale: 1.6 })] },
  { name: "plumeria", draw: () => [texture({ id: "plumeria", ink: "#FBE2D7", ink2: "#F8E6B6" })] },
  { name: "lagoon", fits: ({ scene }) => scene !== "snow" && scene !== "forest" && scene !== "mountains", draw: ({ style }) => [lagoon(style, 0.95)] },
  { name: "sunset", draw: ({ style }) => [gradientTop("#FFE1CC", style.colors.paper, 0.5)] },
  {
    name: "torn",
    draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "top" : "right", depth: between(random, 0.14, 0.18), fill: style.papers[3]!.base, pattern: style.papers[3]!.pattern, cut: "scallop", tilt: side(random) * 1.2, random })],
  },
];

/* ------------------------------ pages ------------------------------ */

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(fronds(style, random), lagoon(style));
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.37,
    window: [0.4, 0.46],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
    fit: true,
  });
  sheet.print(photo);
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 56, baseline: 0.75, nameColor: style.colors.ink });

  const frame = frameDecorator(sheet, setting);
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: photo.cx + photo.w / 2, cy: photo.cy + photo.h * 0.32, size: 0.065, rotation: 12, sticker: true }, style));
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  const corner = memorial ? ORN.tropicalCornerMemorial : ORN.tropicalCorner;
  tryAround(decorator, ornament(corner, { cx: 0.07, cy: 0.08, size: 0.42, rotation: 0, bleed: true }, style));
  tryAround(decorator, ornament(corner, { cx: 0.95, cy: 0.56, size: 0.34, rotation: 160, flip: true, bleed: true }, style));
  if (!memorial) {
    tryAround(decorator, ornament(ORN.tropicalFlamingoFloat, { cx: 0.16, cy: 0.9, size: 0.15, rotation: -6, sticker: true }, style));
    tryAround(decorator, ornament(ORN.tropicalSunglasses, { cx: 0.84, cy: 0.15, size: 0.12, rotation: 10, sticker: true }, style));
  }
  sheet.adorn(decorator);
  return sheet.design;
}

function opener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  sheet.design.under.push(texture({ id: "stripes", ink: "#FFEFE4", scale: 1.6 }));

  const column = mirror ? 0.53 : 0.09;
  const head = stack(0.1, column, 0.38, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 34, leading: 40, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 26, leading: 31, color: style.colors.ink, maxLines: 3, gap: 2 },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.02, column, 0.38, [
    { text: chapter.blurb, font: style.fonts.body, size: 11, leading: 16.5, color: style.colors.ink, maxLines: 7 },
  ], 0.26);
  sheet.text(blurb.block);
  sheet.piece(bannerBadge({ cx: X(0.29), cy: Math.min(Math.max(blurb.bottom + 0.07, 0.56), 0.72), size: 0.4, rotation: mirror ? 2 : -2, facts, style }));

  const sunset = ornament(ORN.tropicalSunsetHero, { cx: X(0.77), cy: 0.15, size: 0.26 }, style);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.71),
    cy: 0.53,
    window: [0.38, 0.44],
    rotation: mirror ? -2 : 2,
    polaroid: false,
    tape: "top",
    shape: "arch",
    fit: true,
  });
  sheet.print(hero);
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, sunset);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 3 : 2 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(gradientTop("#FFE3D0", style.colors.paper, 0.5), lagoon(style));
  const r = 0.17;
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.39,
    window: [r * 2, r * 2],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "circle",
  });
  sheet.print(photo);
  const wreath = ornament(memorial ? ORN.tropicalWreathMemorial : ORN.tropicalWreath, { cx: photo.cx, cy: photo.cy, size: (r * 600) / 190 }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  closingWords(sheet, context, { baseline: 0.8, bottom: 0.86, paragraph: { font: style.fonts.script, size: 38, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.tropicalPalmFrond, { cx: 0.1, cy: 0.12, size: 0.18, rotation: 150, bleed: true }, style));
  tryAround(decorator, ornament(ORN.tropicalPalmFrond, { cx: 0.9, cy: 0.12, size: 0.18, rotation: -150, flip: true, bleed: true }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const TROPICAL_THEME = defineScrapbookTheme({
  id: "tropical",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.tropicalHibiscus,
  pages: { title, opener, closing },
  tagline: { cheerful: "sunshine, sea breeze & a happy tail", memorial: "aloha, sweet one", font: "script", size: 24, color: "title", years: true, yearsColor: "deep" },
  imprint: (memorial) => [memorial ? ORN.tropicalPlumeria : ORN.tropicalHibiscus, 0.1],
  back: { paper: (style, random) => [fronds(style, random), lagoon(style, 0.9)], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "plumeria", wreath: { cheerful: ORN.tropicalWreath, memorial: ORN.tropicalWreathMemorial }, topper: { cheerful: ORN.tropicalHibiscus, memorial: ORN.tropicalPlumeria }, label: "scallop", portrait: "arch" },
});
