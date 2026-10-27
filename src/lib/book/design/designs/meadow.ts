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
import { rectPath } from "@/lib/book/design/paths";
import {
  between,
  type DesignContext,
  type PageDesign,
  type PathShape,
} from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import {
  confetti,
  laid,
  layered,
  side,
  strip,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { seedPacket } from "@/lib/book/design/themes/badges";
import { GROWING, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { ornament, paperSheet, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Wildflower Meadow's own pages: sunshine on linen, a photograph on a torn
 * sheet of kraft paper, poppies and cornflowers in the corners and grass
 * growing up the foot of the page, a bee about her business — and a seed
 * packet on every opener with the place written on its label.
 */

const STYLE: ThemeStyle = {
  id: "meadow",
  colors: {
    paper: "#FBF8EE",
    ink: "#33302A",
    inkSoft: "#5B5446",
    title: "#AC402C",
    deep: "#4D6838",
    card: "#FFFDF6",
    rule: "#E9E1C9",
    wash: "#F7EFD3",
    soft: "#E7D5AB",
  },
  fonts: {
    display: "dmSerif",
    script: "sacramento",
    hand: "indieFlower",
    body: "lora",
    bodyItalic: "loraItalic",
    label: "jostMedium",
  },
  handSize: 11.5,
  frames: { single: ["deckle", "rect", "scallop", "oval"], pair: ["rect", "deckle", "scallop"], hero: ["oval", "deckle", "scallop"] },
  card: { ruled: true, texture: "linen" },
  tint: {
    petal: "#E2614A",
    petalLight: "#F3A08A",
    petalDeep: "#B8432F",
    lilac: "#C9A8DC",
    lilacDeep: "#9474B4",
    blue: "#7FA0E2",
    blueDeep: "#4C6CB8",
    center: "#F5CF55",
    centerDeep: "#C8902A",
    white: "#FFFEF8",
    edge: "#D9CBB0",
    berry: "#D2553F",
    ribbon: "#7FA0E2",
    ribbonDeep: "#4C6CB8",
    leaf: "#8AAA6A",
    leafLight: "#BACD92",
    leafDeep: "#5E7D47",
    stem: "#7D6B4E",
    shell: "#F0A585",
    shellLight: "#F7D2BC",
    shellDeep: "#C66B4C",
    sea: "#A9CDE6",
    seaDeep: "#6A99C4",
    sand: "#E2C99B",
    rock: "#9A8F7E",
    sun: "#F5CF55",
    sky: "#DCEAF5",
    fern: "#9DB37E",
    moss: "#8AAA6A",
    mossDeep: "#5E7D47",
    autumn: "#E08A4E",
    autumnDeep: "#B4432E",
    gold: "#E9C35E",
    goldDeep: "#B88C2E",
    bark: "#8E6B4A",
    barkDeep: "#5E4632",
    cap: "#E2614A",
    cream: "#FFF9EA",
    ink: "#3D3A33",
    accent: "#AC402C",
    pet: "#E2614A",
    paper: "#FBF8EE",
  },
  tapes: [
    { color: "#F3D98A", pattern: "gingham" },
    { color: "#BACD92", pattern: "stripes" },
    { color: "#A9C2EC", pattern: "dots" },
    { color: "#F3B4A2", pattern: "flowers" },
    { color: "#DDC293", pattern: "grid" },
  ],
  papers: [
    { base: "#EAD8B5", pattern: { id: "speckle", ink: "#C4A678" } },
    { base: "#F3EDDA", pattern: { id: "linen", ink: "#DCCDA9" } },
    { base: "#FBF0CC", pattern: { id: "gingham", ink: "#F0D88A" } },
    { base: "#EEF2E0", pattern: { id: "dots", ink: "#D2DFB6" } },
    { base: "#F8F4EA", pattern: { id: "pinstripe", ink: "#C8D5EE" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("meadowSpray", "corner", [0.42, 0.24], GROWING),
        item("meadowSprayB", "corner", [0.42, 0.24], GROWING),
        item("meadowFoot", "foot", [0.38, 0.22], { tilt: 3, ...GROWING }),
        item("meadowGrass", "foot", [0.2, 0.12], { tilt: 6 }),
      ],
      loose: [
        item("meadowPoppySprig", "loose", [0.1, 0.06], { tilt: 14, ...GROWING }),
        item("meadowCornflower", "loose", [0.09, 0.055], { tilt: 14, ...GROWING }),
        item("meadowButtercups", "loose", [0.1, 0.06], { tilt: 10, ...GROWING }),
        item("meadowChamomile", "loose", [0.09, 0.055], GROWING),
        item("meadowClover", "loose", [0.08, 0.05], { tilt: 12, ...GROWING }),
        item("meadowDandelion", "loose", [0.09, 0.055], { tilt: 10, ...GROWING }),
        item("meadowBee", "loose", [0.11, 0.065], { tilt: 8, ...GROWING }),
        item("meadowButterfly", "loose", [0.08, 0.05], GROWING),
        item("meadowLadybird", "loose", [0.05, 0.035], GROWING),
      ],
    },
    gentle: {
      corner: [item("meadowSprayGentle", "corner", [0.4, 0.24], GROWING), item("meadowFootGentle", "foot", [0.36, 0.22], { tilt: 3, ...GROWING })],
      loose: [
        item("meadowChamomile", "loose", [0.085, 0.05], GROWING),
        item("meadowCornflower", "loose", [0.085, 0.05], { tilt: 12, ...GROWING }),
        item("meadowButterfly", "loose", [0.075, 0.05], GROWING),
        item("meadowDandelion", "loose", [0.085, 0.05], { tilt: 8, ...GROWING }),
      ],
    },
  };

const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
    park: {
      corner: [item("meadowFoot", "foot", [0.36, 0.22], { tilt: 3, ...GROWING }), item("meadowGrass", "foot", [0.2, 0.12], { tilt: 6 })],
      loose: [item("meadowBee", "loose", [0.1, 0.06], { tilt: 8, ...GROWING }), item("meadowDandelion", "loose", [0.09, 0.055], { tilt: 10, ...GROWING }), item("meadowLadybird", "loose", [0.05, 0.035], GROWING)],
    },
    countryside: {
      corner: [item("meadowSprayB", "corner", [0.4, 0.24], GROWING), item("meadowGrass", "foot", [0.2, 0.12], { tilt: 6 })],
      loose: [item("meadowPoppySprig", "loose", [0.1, 0.06], { tilt: 14, ...GROWING }), item("meadowClover", "loose", [0.08, 0.05], { tilt: 12, ...GROWING }), item("meadowBee", "loose", [0.1, 0.06], { tilt: 8, ...GROWING })],
    },
    garden: {
      corner: [item("meadowSpray", "corner", [0.4, 0.24], GROWING)],
      loose: [item("meadowButtercups", "loose", [0.1, 0.06], { tilt: 10, ...GROWING }), item("meadowButterfly", "loose", [0.08, 0.05], GROWING)],
    },
  };

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = { summer: [item("meadowButtercups", "loose", [0.09, 0.055], { tilt: 10 }), item("meadowBee", "loose", [0.1, 0.06], { tilt: 8 })] };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "linen", draw: () => [texture({ id: "linen", ink: "#EEE5CC" })] },
    { name: "sun", draw: ({ style, random }) => washes(style, random, ORN.meadowSunWash, ORN.meadowLeafWash) },
    {
      name: "petals",
      fits: ({ season }) => season !== "winter",
      draw: ({ style, random }) => [confetti(random() < 0.5 ? ORN.meadowPetals : ORN.meadowPetalsB, style, random, 0.9)],
    },
    { name: "kraft", draw: ({ style, random }) => layered(style, random, "bottom", 0, 1) },
    {
      name: "ticking",
      draw: ({ style, random }) => [strip({ edge: "top", depth: between(random, 0.14, 0.18), fill: style.papers[4]!.base, pattern: style.papers[4]!.pattern, cut: "torn", tilt: side(random) * 1.4, random })],
    },
    {
      name: "flight",
      fits: ({ season }) => season !== "winter",
      draw: ({ style, random }) => [texture({ id: "linen", ink: "#F1EAD5" }), laid(ORN.meadowFlight, style, { cx: 0.5, cy: between(random, 0.2, 0.8), size: 1.02, flip: random() < 0.5, rotation: between(random, -8, 8) })],
    },
  ];

/* ------------------------------ pages ------------------------------ */

/** The page's linen. */
function linen(style: ThemeStyle): PathShape {
  return { kind: "path", cx: 0.5, cy: 0.5, w: 1.02, h: 1.02, rotation: 0, d: rectPath(643, 643), pattern: { id: "linen", ink: style.colors.rule } };
}

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(linen(style), wash(ORN.meadowSunWash, 0.8, 0.16, 0.8, style, 12), wash(ORN.meadowLeafWash, 0.16, 0.66, 0.56, style, -18));
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.37,
    window: [0.44, 0.46],
    rotation: -1.5,
    polaroid: false,
    tape: "corners",
    shape: "deckle",
    fit: true,
  });
  sheet.design.under.push(
    paperSheet({ box: { cx: photo.cx + 0.012, cy: photo.cy + 0.01, w: photo.w + 0.06, h: photo.h + 0.06, rotation: 2.2 }, style, random, edge: "deckle", paper: style.papers[0] }),
  );
  sheet.print(photo);
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 84, baseline: 0.8, nameColor: style.colors.title });

  const frame = frameDecorator(sheet, setting);
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: photo.cx + photo.w / 2 - 0.01, cy: photo.cy + photo.h / 2 - 0.02, size: 0.07, rotation: 12, sticker: true }, style));
  frame.addShrinking(ornament(ORN.meadowLadybird, { cx: photo.cx - photo.w / 2 + 0.02, cy: photo.cy + photo.h / 2 + 0.012, size: 0.045, rotation: -20 }, style), 0.5);
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  const spray = memorial ? ORN.meadowSprayGentle : ORN.meadowSpray;
  tryAround(decorator, ornament(spray, { cx: 0.1, cy: 0.12, size: 0.38, rotation: 8, bleed: true }, style));
  tryAround(decorator, ornament(memorial ? ORN.meadowSprayGentle : ORN.meadowSprayB, { cx: 0.92, cy: 0.62, size: 0.34, rotation: -160, flip: true, bleed: true }, style));
  decorator.corner({ art: memorial ? ORN.meadowFootGentle : ORN.meadowFoot, spot: "foot", size: [0.3, 0.2], tilt: 2 }, 2);
  decorator.corner({ art: ORN.meadowGrass, spot: "foot", size: [0.2, 0.12], tilt: 4 }, 3);
  decorator.addShrinking(ornament(ORN.meadowBee, { cx: 0.8, cy: 0.12, size: 0.13, rotation: -6 }, style));
  if (!memorial) decorator.addShrinking(ornament(ORN.meadowButterfly, { cx: 0.85, cy: 0.38, size: 0.075, rotation: 14 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

function opener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  // Alternate chapters mirror the composition.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  sheet.design.under.push(linen(style), wash(ORN.meadowSunWash, X(0.82), 0.14, 0.7, style, 20));

  const column = mirror ? 0.5 : 0.09;
  const head = stack(0.1, column, 0.41, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 42, leading: 46, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 27, leading: 31, color: style.colors.ink, maxLines: 3, gap: 4 },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.022, column, 0.41, [
    { text: chapter.blurb, font: style.fonts.bodyItalic, size: 11.5, leading: 17, color: style.colors.ink, maxLines: 7 },
  ], 0.3);
  sheet.text(blurb.block);

  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.73),
    cy: 0.35,
    window: [0.34, 0.4],
    rotation: mirror ? 2.4 : -2.4,
    polaroid: true,
    tape: "top",
    fit: true,
  });
  sheet.design.under.push(
    paperSheet({ box: { cx: hero.cx + (mirror ? -0.012 : 0.012), cy: hero.cy + 0.012, w: hero.w + 0.04, h: hero.h + 0.04, rotation: mirror ? -1.5 : 1.5 }, style, random, edge: "deckle", paper: style.papers[1] }),
  );
  sheet.print(hero);

  const packetW = 0.36;
  const packetTop = Math.max(blurb.bottom + 0.045, hero.cy + hero.h / 2 + 0.02);
  sheet.piece(seedPacket({ cx: X(0.32), cy: Math.min(packetTop + (packetW * 0.78) / 2, 0.74), w: packetW, rotation: mirror ? 3.5 : -3.5, facts, style }));

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(memorial ? ORN.meadowButterfly : ORN.meadowBee, { cx: X(0.86), cy: hero.cy + hero.h / 2 + 0.07, size: 0.11, rotation: mirror ? 8 : -8, flip: mirror }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 2 : 3 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(linen(style), wash(ORN.meadowSunWash, 0.5, 0.36, 0.86, style, 5));
  const r = 0.19;
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.4,
    window: [r * 2 - 0.022, r * 2 - 0.022],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "oval",
  });
  sheet.print(photo);
  const wreath = ornament(memorial ? ORN.meadowWreathGentle : ORN.meadowWreath, { cx: photo.cx, cy: photo.cy, size: (r * 600) / 212 }, style);
  sheet.design.over.push(wreath);
  closingWords(sheet, context, { baseline: 0.84, paragraph: { font: style.fonts.script, size: 46, color: style.colors.title, align: "center" } });
  // Nothing the decorator places may cross the ring.
  sheet.blocks.push(ornamentPolygon(wreath));
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.meadowGrass, spot: "foot", size: [0.2, 0.12], tilt: 4 }, 2);
  decorator.corner({ art: ORN.meadowGrass, spot: "foot", size: [0.18, 0.1], tilt: 4 }, 3);
  decorator.addShrinking(ornament(memorial ? ORN.meadowButterfly : ORN.meadowBee, { cx: 0.84, cy: 0.12, size: 0.12, rotation: -10 }, style));
  decorator.addShrinking(ornament(ORN.meadowDandelion, { cx: 0.13, cy: 0.16, size: 0.09, rotation: -12 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const MEADOW_THEME = defineScrapbookTheme({
  id: "meadow",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.meadowPoppySprig,
  pages: { title: title, opener: opener, closing: closing },
  tagline: { cheerful: "sunshine, wildflowers & muddy paws", memorial: "every sunny field, remembered", font: "hand", size: 16, color: "ink", years: true },
  imprint: (memorial) => [memorial ? ORN.meadowChamomile : ORN.meadowButtercups, 0.11],
  back: { paper: (style) => [texture({ id: "linen", ink: style.colors.rule })], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "linen", wreath: { cheerful: ORN.meadowWreath, memorial: ORN.meadowWreathGentle }, topper: { cheerful: ORN.meadowButterfly, memorial: ORN.meadowChamomile }, label: "deckle", portrait: "arch" },
});
