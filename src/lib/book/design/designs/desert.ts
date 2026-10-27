import { heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  closingWords,
  adornFrame,
  decoratePage,
  frameDecorator,
  placeFacts,
  stack,
  titleWords,
  tryAround,
  wash,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ORN } from "@/lib/book/design/ornaments";
import {
  between,
  numberWord,
  type DesignContext,
  type PageDesign,
  type Shape,
} from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import {
  confetti,
  gradientTop,
  laid,
  layered,
  side,
  strip,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { roadSignBadge } from "@/lib/book/design/themes/badges";
import { ARID, GROWING, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Desert Bloom's own pages: a big soft sun behind an arched photograph,
 * mesas in terracotta and peach along the foot, cacti in flower, a
 * hummingbird — and on every opener a green road sign with the place on
 * it, as if the book pulled over to read it.
 */

const STYLE: ThemeStyle = {
  id: "desert",
  colors: {
    paper: "#FCF4EA",
    ink: "#3B2A22",
    inkSoft: "#644C3E",
    title: "#A44B30",
    deep: "#56704F",
    card: "#FFFBF5",
    rule: "#F1DCC8",
    wash: "#FBE3D2",
    soft: "#F3B79A",
  },
  fonts: {
    display: "shrikhand",
    script: "shrikhand",
    hand: "patrickHand",
    body: "alegreyaSans",
    bodyItalic: "alegreyaSansItalic",
    label: "alegreyaSC",
  },
  handSize: 12.5,
  bodySize: 11,
  frames: { single: ["arch", "rounded", "stamp", "deckle"], pair: ["rounded", "arch", "rect"], hero: ["arch", "stamp", "rounded"] },
  card: { ruled: true, outline: "soft" },
  tint: {
    petal: "#E98A8F",
    petalLight: "#F6C2B8",
    petalDeep: "#C65C68",
    lilac: "#D7B3D0",
    lilacDeep: "#A57BA0",
    blue: "#A7C7CF",
    blueDeep: "#5E8F9A",
    center: "#F2C462",
    centerDeep: "#C98E2E",
    white: "#FFFBF4",
    edge: "#E2C7B2",
    berry: "#D2604A",
    ribbon: "#C8664A",
    ribbonDeep: "#A94F33",
    leaf: "#8FAA86",
    leafLight: "#B9CBAE",
    leafDeep: "#5F7A5A",
    stem: "#8A6A50",
    shell: "#E8A27F",
    shellLight: "#F6CDB6",
    shellDeep: "#B9573A",
    sea: "#A7C7CF",
    seaDeep: "#5E8F9A",
    sand: "#F2DCC2",
    rock: "#B98A72",
    sun: "#F4C567",
    sky: "#F7E1CF",
    fern: "#B9CBAE",
    moss: "#8FAA86",
    mossDeep: "#5F7A5A",
    autumn: "#D47A55",
    autumnDeep: "#A94F33",
    gold: "#F2C462",
    goldDeep: "#C98E2E",
    bark: "#A0704F",
    barkDeep: "#6E4A34",
    cap: "#D2604A",
    cream: "#FFF7EC",
    ink: "#4A3328",
    accent: "#A44B30",
    pet: "#D2604A",
    paper: "#FCF4EA",
  },
  tapes: [
    { color: "#E2967A", pattern: "stripes" },
    { color: "#B9CBAE", pattern: "dots" },
    { color: "#F4D08A", pattern: "grid" },
    { color: "#F6C2B8", pattern: "flowers" },
    { color: "#E8A27F", pattern: "gingham" },
  ],
  papers: [
    { base: "#F8E2D3", pattern: { id: "stripes", ink: "#EFC6AC" } },
    { base: "#EEF1E6", pattern: { id: "dots", ink: "#D1DDC5" } },
    { base: "#F5E6D3", pattern: { id: "speckle", ink: "#D9B994" } },
    { base: "#FCEBE0", pattern: { id: "gingham", ink: "#F2C8B0" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("desertCorner", "corner", [0.4, 0.24], ARID),
        item("desertBloomSpray", "corner", [0.38, 0.22], GROWING),
        item("desertFoot", "foot", [0.38, 0.22], { tilt: 2, ...ARID }),
        item("desertSaguaro", "foot", [0.11, 0.07], { tilt: 2, ...ARID }),
      ],
      loose: [
        item("desertPear", "loose", [0.1, 0.06], { tilt: 6, ...ARID }),
        item("desertBarrel", "loose", [0.085, 0.05], { tilt: 4, ...ARID }),
        item("desertEcheveria", "loose", [0.08, 0.05], { tilt: 20 }),
        item("desertMarigolds", "loose", [0.08, 0.05], { tilt: 10, ...GROWING }),
        item("desertHummingbird", "loose", [0.1, 0.06], { tilt: 8, ...GROWING }),
        item("desertSmallSun", "loose", [0.08, 0.05], { tilt: 10 }),
        item("desertRoadSign", "loose", [0.07, 0.045], { tilt: 3 }),
      ],
    },
    gentle: {
      corner: [item("desertCornerGentle", "corner", [0.38, 0.22], ARID), item("desertBloomSpray", "corner", [0.36, 0.22], GROWING), item("desertFootGentle", "foot", [0.36, 0.22], { tilt: 2, ...ARID })],
      loose: [item("desertEcheveria", "loose", [0.075, 0.05], { tilt: 16 }), item("desertSmallSun", "loose", [0.075, 0.05], { tilt: 8 }), item("desertMarigolds", "loose", [0.075, 0.05], { tilt: 8, ...GROWING })],
    },
  };

const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
    desert: {
      corner: [item("desertFoot", "foot", [0.38, 0.22], { tilt: 2 }), item("desertSaguaro", "foot", [0.11, 0.07], { tilt: 2 })],
      loose: [item("desertBarrel", "loose", [0.085, 0.05], { tilt: 4 }), item("desertRoadSign", "loose", [0.07, 0.045], { tilt: 3 }), item("desertHummingbird", "loose", [0.1, 0.06], { tilt: 8, ...GROWING })],
    },
  };

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = { spring: [item("desertMarigolds", "loose", [0.08, 0.05], { tilt: 10 }), item("desertHummingbird", "loose", [0.1, 0.06], { tilt: 8 })] };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "rays", draw: ({ style, random }) => [laid(ORN.desertRays, style, { cx: between(random, 0.35, 0.65), cy: 0.24, size: 1.1 })] },
    { name: "speckle", draw: ({ style, random }) => [confetti(ORN.desertSpeckle, style, random)] },
    {
      name: "stripe",
      draw: ({ style, random }) => [strip({ edge: "bottom", depth: between(random, 0.15, 0.19), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "torn", tilt: side(random) * 1.4, random })],
    },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.desertWash, ORN.desertWashSage) },
    {
      name: "mesas",
      fits: ({ scene }) => scene !== "snow" && scene !== "beach" && scene !== "lake" && scene !== "forest",
      draw: ({ style }) => [gradientTop("#FBE6D6", style.colors.paper, 0.4), laid(ORN.desertMesas, style, { cx: 0.5, cy: 0.9, size: 1.06, opacity: 0.6 })],
    },
    { name: "torn", draw: ({ style, random }) => layered(style, random, random() < 0.5 ? "left" : "top", 1, 3) },
  ];

/* ------------------------------ pages ------------------------------ */

function mesas(style: ThemeStyle, opacity = 0.85): Shape {
  const size = 1.06;
  const h = (size * 300) / 1200;
  return { kind: "ornament", art: ORN.desertMesas, cx: 0.5, cy: 1.03 - h / 2, size, rotation: 0, tint: style.tint, bleed: true, opacity };
}

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.desertSpeckle, 0.5, 0.5, 1.04, style), wash(ORN.desertSun, 0.5, 0.37, 0.92, style), mesas(style));
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.375,
    window: [0.4, 0.46],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
    fit: true,
  });
  sheet.print(photo);
  titleWords(sheet, context, setting, {
    nameFont: style.fonts.display,
    nameSize: 58,
    baseline: 0.79,
    nameColor: style.colors.title,
    outline: true,
    shadow: style.tint.shellLight,
  });
  const frame = frameDecorator(sheet, setting);
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: photo.cx + photo.w / 2 + 0.005, cy: photo.cy + photo.h * 0.3, size: 0.065, rotation: 12, sticker: true }, style));
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.desertSaguaro, spot: "foot", size: [0.13, 0.08], tilt: 1 }, 2);
  decorator.corner({ art: memorial ? ORN.desertPearGentle : ORN.desertPear, spot: "foot", size: [0.17, 0.1], tilt: 2 }, 3);
  tryAround(decorator, ornament(ORN.desertHummingbird, { cx: 0.84, cy: 0.15, size: 0.12, rotation: -6, flip: true }, style));
  tryAround(decorator, ornament(ORN.desertEcheveria, { cx: 0.16, cy: 0.16, size: 0.09, rotation: 10 }, style));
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
  sheet.design.under.push(wash(ORN.desertSpeckle, 0.5, 0.5, 1.04, style), wash(ORN.desertRays, X(0.3), 0.18, 1.0, style));

  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.3),
    cy: 0.42,
    window: [0.36, 0.44],
    rotation: mirror ? 2 : -2,
    polaroid: false,
    tape: "top",
    shape: "stamp",
    fit: true,
  });
  sheet.print(hero);

  const column = mirror ? 0.09 : 0.54;
  const head = stack(0.11, column, 0.37, [
    { text: `CHAPTER ${numberWord(chapter.index + 1).toUpperCase()}`, font: style.fonts.label, size: 10, tracking: 2.6, leading: 16, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 26, leading: 33, color: style.colors.ink, maxLines: 3, gap: 4 },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.022, column, 0.37, [
    { text: chapter.blurb, font: style.fonts.body, size: 11.5, leading: 17, color: style.colors.ink, maxLines: 7 },
  ], 0.3);
  sheet.text(blurb.block);

  const signW = 0.33;
  const signCy = Math.min(Math.max(blurb.bottom + 0.05 + signW * 0.25, 0.6), 0.7);
  sheet.piece(roadSignBadge({ cx: X(0.72), cy: signCy, w: signW, rotation: mirror ? -2 : 2, facts, style }));

  const frame = frameDecorator(sheet, setting);
  frame.addShrinking(ornament(ORN.desertSmallSun, { cx: hero.cx + (mirror ? -1 : 1) * (hero.w / 2), cy: hero.cy - hero.h / 2 + 0.01, size: 0.075 }, style), 0.6);
  adornFrame(sheet, frame);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 3 : 2 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.desertSun, 0.5, 0.4, 0.86, style), mesas(style, 0.8));
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.41,
    window: [0.5, 0.44],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
    fit: true,
  });
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.79, paragraph: { font: style.fonts.display, size: 30, color: style.colors.title, align: "center", outline: { color: "#ffffff", width: 3 } } });
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: memorial ? ORN.desertFootGentle : ORN.desertFoot, spot: "foot", size: [0.3, 0.2], tilt: 1 }, 2);
  decorator.corner({ art: ORN.desertSaguaro, spot: "foot", size: [0.12, 0.08], tilt: 1 }, 3);
  tryAround(decorator, ornament(ORN.desertHummingbird, { cx: 0.84, cy: 0.16, size: 0.11, rotation: -6, flip: true }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const DESERT_THEME = defineScrapbookTheme({
  id: "desert",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: true,
  motif: ORN.desertPear,
  pages: { title: title, opener: opener, closing: closing },
  tagline: { cheerful: "sunny days & open roads", memorial: "every road, together", font: "hand", size: 17, color: "ink", years: true },
  imprint: () => [ORN.desertEcheveria, 0.09],
  back: { paper: (style) => [wash(ORN.desertRays, 0.5, 0.2, 1.1, style), wash(ORN.desertMesas, 0.5, 0.93, 1.06, style)], scriptHeading: false, closingFont: "hand" },
  cover: { ground: "rays", wreath: null, topper: { cheerful: ORN.desertSmallSun, memorial: ORN.desertSmallSun }, label: "rounded", portrait: "arch" },
});
