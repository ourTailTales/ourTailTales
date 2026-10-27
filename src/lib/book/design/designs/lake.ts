import { fromPt, heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  chapterWord,
  closingWords,
  decoratePage,
  placeFacts,
  rootedAt,
  stack,
  titleWords,
  tryAround,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { insidePage, ornamentPolygon, textPolygon } from "@/lib/book/design/geometry";
import { SAFE } from "@/lib/book/layouts";
import { layoutTextBlock } from "@/lib/book/design/text";
import { ORN } from "@/lib/book/design/ornaments";
import { between, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import { gradientTop, laid, side, strip, texture, type BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import { GROWING, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { pennantBadge } from "@/lib/book/design/themes/labels";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import "@/lib/book/design/themes/prints";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Lake Days' own pages: a pale lake sky, still water along the foot with
 * the light breaking on it, cattails and blue-flag irises at the edges,
 * lily pads and a water lily, a dragonfly looping over — the red canoe, a
 * frog on a pad, ducklings in a line — and on every opener a felt camp
 * pennant with the place stitched across it.
 */

const STYLE: ThemeStyle = {
  id: "lake",
  colors: {
    paper: "#FAF7EE",
    ink: "#23424A",
    inkSoft: "#3E5C63",
    title: "#2F6F86",
    deep: "#4E6B4A",
    card: "#FFFDF7",
    rule: "#DCE8E0",
    wash: "#E3EFEE",
    soft: "#B5CBA4",
  },
  fonts: {
    display: "meriendaBold",
    script: "dancing",
    hand: "itim",
    body: "alegreyaSans",
    bodyItalic: "alegreyaSansItalic",
    label: "alegreyaSC",
  },
  handSize: 11.5,
  frames: { single: ["scallop", "circle", "rect", "arch", "rounded"], pair: ["rect", "scallop", "rounded"], hero: ["scallop", "circle", "rect"] },
  card: { texture: "grid", header: "LAKE LOG" },
  tint: {
    petal: "#F3B8C0",
    petalLight: "#FCE1E1",
    petalDeep: "#DA8796",
    lilac: "#B9B3E3",
    lilacDeep: "#8478C2",
    blue: "#8EC0DE",
    blueDeep: "#4E8FB8",
    center: "#F5CF5F",
    centerDeep: "#C9962E",
    white: "#FFFEF8",
    edge: "#D9CBB8",
    berry: "#D97A6A",
    ribbon: "#E58D6C",
    ribbonDeep: "#B65E44",
    leaf: "#87A97E",
    leafLight: "#B5CBA4",
    leafDeep: "#5D8058",
    stem: "#7F8F5E",
    shell: "#E9A27C",
    shellLight: "#F6D5B8",
    shellDeep: "#C17351",
    sea: "#9CCBE0",
    seaDeep: "#4E8FB8",
    sand: "#EFE3CB",
    rock: "#9AA3A0",
    sun: "#F5CF5F",
    sky: "#DCEDF3",
    fern: "#B5CBA4",
    moss: "#87A97E",
    mossDeep: "#5D8058",
    autumn: "#D9694A",
    autumnDeep: "#A9472F",
    gold: "#F5CF5F",
    goldDeep: "#D3A23A",
    bark: "#A47C58",
    barkDeep: "#6E5038",
    cap: "#D9694A",
    cream: "#FFF8EA",
    ink: "#23424A",
    accent: "#2F6F86",
    pet: "#D9694A",
    paper: "#FAF7EE",
  },
  tapes: [
    { color: "#B5CBA4", pattern: "ripples" },
    { color: "#8EC0DE", pattern: "dots" },
    { color: "#F5CF5F", pattern: "stripes" },
    { color: "#9CCBE0", pattern: "ripples" },
    { color: "#E9A27C", pattern: "gingham" },
  ],
  papers: [
    { base: "#EEF3E8", pattern: { id: "gingham", ink: "#D6E3CB" } },
    { base: "#E3EFF3", pattern: { id: "ripples", ink: "#C3DCE8", ink2: "#CFE2D2" } },
    { base: "#FBF2DA", pattern: { id: "pinstripe", ink: "#F0D99A" } },
    { base: "#F4EEE2", pattern: { id: "grid", ink: "#E0D5BF" } },
    { base: "#FCECEC", pattern: { id: "dots", ink: "#F3CFD4" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
  cheerful: {
    corner: [
      item("lakeCorner", "corner", [0.42, 0.24]),
      item("lakeCattails", "foot", [0.2, 0.12], { tilt: 3 }),
      item("lakeWaterBand", "band", [1.06, 1.04], { edge: "bottom" }),
      item("lakeLilyPads", "foot", [0.28, 0.16], { tilt: 2, ...GROWING }),
      item("lakeIris", "foot", [0.13, 0.08], { tilt: 6, ...GROWING }),
    ],
    loose: [
      item("lakeDragonfly", "loose", [0.1, 0.06], { sticker: true, tilt: 20, ...GROWING }),
      item("lakeWaterLily", "loose", [0.12, 0.07], { sticker: true, tilt: 6, ...GROWING }),
      item("lakeCanoe", "loose", [0.16, 0.1], { sticker: true, tilt: 4 }),
      item("lakeFrog", "loose", [0.1, 0.06], { sticker: true, tilt: 6, ...GROWING }),
      item("lakeDucklings", "loose", [0.22, 0.13], { tilt: 3, ...GROWING }),
      item("lakeFish", "loose", [0.11, 0.065], { sticker: true, tilt: 8 }),
      item("lakeBobber", "loose", [0.055, 0.04], { sticker: true, tilt: 4 }),
      item("lakeSunOverWater", "loose", [0.14, 0.08], { tilt: 4 }),
      item("lakeDragonflyLoop", "loose", [0.17, 0.1], { tilt: 6, ...GROWING }),
      item("lakePebbles", "loose", [0.12, 0.07], { tilt: 6 }),
      item("lakeRipples", "loose", [0.13, 0.08], { tilt: 3 }),
    ],
  },
  gentle: {
    corner: [
      item("lakeCornerMemorial", "corner", [0.4, 0.24]),
      item("lakeCattails", "foot", [0.18, 0.11], { tilt: 3 }),
      item("lakeWaterBand", "band", [1.06, 1.04], { edge: "bottom" }),
    ],
    loose: [
      item("lakeWaterLily", "loose", [0.11, 0.07], { tilt: 6 }),
      item("lakeIris", "loose", [0.08, 0.05], { tilt: 8 }),
      item("lakeRipples", "loose", [0.12, 0.07], { tilt: 3 }),
      item("lakeCanoe", "loose", [0.14, 0.09], { tilt: 3 }),
    ],
  },
};

/** The lake and the river are this theme's own: a beach chapter keeps the shared shells. */
const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
  lake: {
    corner: [item("lakeCattails", "foot", [0.2, 0.12], { tilt: 3 }), item("lakeLilyPads", "foot", [0.28, 0.16], { tilt: 2 })],
    loose: [item("lakeCanoe", "loose", [0.16, 0.1], { tilt: 4 }), item("lakeBobber", "loose", [0.055, 0.04], { tilt: 4 }), item("lakePebbles", "loose", [0.12, 0.07], { tilt: 6 })],
  },
};

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = {
  summer: [item("lakeDragonfly", "loose", [0.09, 0.055], { tilt: 20 }), item("lakeSunOverWater", "loose", [0.13, 0.08], { tilt: 4 })],
};

/** The lake's pale sky over the top of the page. */
function sky(style: ThemeStyle, height = 0.45): Shape {
  return gradientTop("#D9ECF2", style.colors.paper, height);
}

/** Still water along the foot of the page. */
function water(style: ThemeStyle, opacity = 1): Shape {
  const size = 1.06;
  const h = (size * 200) / 1200;
  return laid(ORN.lakeWaterBand, style, { cx: 0.5, cy: 1.025 - h / 2, size, opacity });
}

const BACKGROUNDS: readonly BackgroundRecipe[] = [
  { name: "sky", draw: ({ style }) => [sky(style)] },
  { name: "water", draw: ({ style }) => [water(style, 0.9)] },
  { name: "grid", draw: () => [texture({ id: "grid", ink: "#E1EBE0" })] },
  { name: "ripples", draw: () => [texture({ id: "ripples", ink: "#CFE4EE", ink2: "#DCE8D3" })] },
  {
    name: "strip",
    draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "left" : "top", depth: between(random, 0.15, 0.19), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "torn", tilt: side(random) * 1.4, random })],
  },
  { name: "pinstripe", draw: ({ style }) => [texture({ id: "pinstripe", ink: "#D6E7EE" }), sky(style, 0.3)] },
];

/* ------------------------------ pages ------------------------------ */

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.7), water(style));
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.37,
    window: [0.42, 0.46],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
    fit: true,
  });
  sheet.print(photo);
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 54, baseline: 0.75, nameColor: style.colors.ink });

  const decorator = sheet.decorator(random, style);
  decorator.add(rootedAt(ORN.lakeCattails, [80, 238], { x: 0.17, y: 0.88, size: 0.24, rotation: -3 }, style));
  decorator.add(rootedAt(ORN.lakeCattails, [80, 238], { x: 0.84, y: 0.88, size: 0.22, rotation: 3, flip: true }, style));
  tryAround(decorator, ornament(ORN.lakeSunOverWater, { cx: 0.83, cy: 0.13, size: 0.2 }, style));
  if (!memorial) {
    tryAround(decorator, ornament(ORN.lakeDragonfly, { cx: 0.16, cy: 0.15, size: 0.11, rotation: -20 }, style));
    decorator.addShrinking(ornament(ORN.lakeDucklings, { cx: 0.32, cy: 0.93, size: 0.22 }, style), 0.6);
  } else {
    decorator.addShrinking(ornament(ORN.lakeCanoe, { cx: 0.34, cy: 0.93, size: 0.18 }, style), 0.6);
  }
  decorator.addShrinking(ornament(ORN.lakeLilyPads, { cx: 0.68, cy: 0.94, size: 0.24 }, style), 0.6);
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
  sheet.design.under.push(sky(style, 0.5), water(style));

  // The introduction takes up to five lines, the longest the book writes;
  // past three, the photograph above gives up the height they need.
  const blurbParagraph = { text: chapter.blurb, font: style.fonts.body, size: 11.5, leading: 16.5, color: style.colors.ink, align: "center" as const, maxLines: 5 };
  const blurbLines = layoutTextBlock({ x: 0.17, y: 0, w: 0.66, h: 1, valign: "top", paragraphs: [blurbParagraph] }).lines.length;
  const spare = fromPt(Math.max(0, blurbLines - 3) * 16.5);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.27 - spare / 2,
    window: [0.66, 0.36 - spare],
    rotation: mirror ? 1.5 : -1.5,
    polaroid: false,
    tape: "none",
    shape: "scallop",
    fit: true,
  });
  sheet.print(hero);
  const head = stack(hero.cy + hero.h / 2 + 0.035, 0.12, 0.76, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 30, leading: 36, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 25, leading: 30, color: style.colors.ink, maxLines: 2, gap: 2, align: "center" },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.015, 0.17, 0.66, [blurbParagraph], 0.13);
  sheet.text(blurb.block);
  // Lifted, where it must be, until the season written under it is inside the safe area.
  const pennantAt = (cy: number) => pennantBadge({ cx: X(0.66), cy, size: 0.32, rotation: mirror ? 5 : -5, facts, style, flip: false });
  let pennantCy = Math.min(blurb.bottom + 0.085, 0.83);
  let pennant = pennantAt(pennantCy);
  const inside = (piece: typeof pennant) => (piece.texts ?? []).every((text) => { const polygon = textPolygon(text); return !polygon || insidePage(polygon, SAFE); });
  while (!inside(pennant) && pennantCy > blurb.bottom + 0.06) {
    pennantCy -= 0.005;
    pennant = pennantAt(pennantCy);
  }
  sheet.piece(pennant);

  const decorator = sheet.decorator(random, style);
  if (!memorial) decorator.addShrinking(ornament(ORN.lakeDragonflyLoop, { cx: X(0.84), cy: hero.cy + hero.h / 2 + 0.04, size: 0.16, flip: mirror }, style), 0.6);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 3 : 2 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.6), water(style));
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
  const wreath = ornament(memorial ? ORN.lakeWreathMemorial : ORN.lakeWreath, { cx: photo.cx, cy: photo.cy, size: (r * 600) / 190 }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  closingWords(sheet, context, { baseline: 0.8, bottom: 0.87, paragraph: { font: style.fonts.script, size: 36, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.lakeSunOverWater, { cx: 0.15, cy: 0.12, size: 0.17 }, style));
  tryAround(decorator, ornament(memorial ? ORN.lakeWaterLily : ORN.lakeDragonfly, { cx: 0.85, cy: 0.13, size: 0.11, rotation: 18 }, style));
  decorator.addShrinking(ornament(ORN.lakeCanoe, { cx: 0.7, cy: 0.94, size: 0.17, rotation: -2 }, style), 0.6);
  sheet.adorn(decorator);
  return sheet.design;
}

export const LAKE_THEME = defineScrapbookTheme({
  id: "lake",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: true,
  motif: ORN.lakeDragonfly,
  pages: { title, opener, closing },
  tagline: { cheerful: "lake days & happy paws", memorial: "still waters, sweet memories", font: "script", size: 24, color: "title", years: true, yearsColor: "deep" },
  imprint: (memorial) => [memorial ? ORN.lakeWaterLily : ORN.lakeDragonfly, 0.1],
  back: { paper: (style) => [sky(style, 0.5), water(style, 0.9)], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "sky", wreath: { cheerful: ORN.lakeWreath, memorial: ORN.lakeWreathMemorial }, topper: { cheerful: ORN.lakeDragonfly, memorial: ORN.lakeDragonfly }, label: "rounded", portrait: "arch" },
});
