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
  laid,
  layered,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { keepsakeEnvelope } from "@/lib/book/design/themes/badges";
import { item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Forget-Me-Not's own pages: a soft watercolour sky with clouds along the
 * foot, a faint rainbow, small stars and a crescent moon, the photograph in
 * a ring of forget-me-nots — and on every opener a little envelope, sealed
 * with a heart, with the place written across it.
 *
 * It is the theme a book starts in when the pet has died, so it is gentle
 * through and through: no stickers on its pages, and nothing solemn — no
 * churches, no graves, no wings. Chosen for a pet who is still here, it is
 * simply soft and dreamy.
 */

const STYLE: ThemeStyle = {
  id: "forgetmenot",
  colors: {
    paper: "#FAF8F4",
    ink: "#2F3A55",
    inkSoft: "#525E7B",
    title: "#4A6194",
    deep: "#3B4A6B",
    card: "#FFFEFC",
    rule: "#DDE5F1",
    wash: "#E9F0F9",
    soft: "#C9D9EE",
  },
  fonts: {
    display: "serifItalic",
    script: "greatVibes",
    hand: "patrickHand",
    body: "serif",
    bodyItalic: "serifItalic",
    label: "jostMedium",
  },
  handSize: 12.5,
  bodySize: 12,
  frames: { single: ["oval", "rounded", "arch", "scallop", "heart"], pair: ["rounded", "oval", "rect"], hero: ["oval", "arch", "scallop"] },
  card: { ruled: true, outline: "round" },
  tint: {
    petal: "#E9B8C4",
    petalLight: "#F6DCE3",
    petalDeep: "#C98A9C",
    lilac: "#CDBFE6",
    lilacDeep: "#9C8BC8",
    blue: "#8FAEE3",
    blueDeep: "#5E7FC0",
    center: "#F3D98B",
    centerDeep: "#C9A54A",
    white: "#FFFFFF",
    edge: "#D6DCE8",
    berry: "#C98A9C",
    ribbon: "#B9CCEB",
    ribbonDeep: "#7C9BD6",
    leaf: "#9DB59A",
    leafLight: "#C3D4BE",
    leafDeep: "#6F8C6E",
    stem: "#8A8070",
    shell: "#E9B8C4",
    shellLight: "#F6DCE3",
    shellDeep: "#C98A9C",
    sea: "#BCD3EE",
    seaDeep: "#7C9BD6",
    sand: "#EFE8DC",
    rock: "#A3A6B4",
    sun: "#F3D98B",
    sky: "#D8E5F5",
    fern: "#C3D4BE",
    moss: "#9DB59A",
    mossDeep: "#6F8C6E",
    autumn: "#E2B48E",
    autumnDeep: "#B98466",
    gold: "#EBCB7A",
    goldDeep: "#C9A54A",
    bark: "#A08A78",
    barkDeep: "#6E5E52",
    cap: "#E9B8C4",
    cream: "#FFFCF6",
    ink: "#3B4A6B",
    accent: "#4A6194",
    pet: "#8FAEE3",
    paper: "#FAF8F4",
  },
  tapes: [
    { color: "#C9D9EE", pattern: "dots" },
    { color: "#E1D8F1", pattern: "stripes" },
    { color: "#F6DCE3", pattern: "hearts" },
    { color: "#D5E2CF", pattern: "flowers" },
    { color: "#F3E5BC", pattern: "gingham" },
  ],
  papers: [
    { base: "#ECF2FA", pattern: { id: "dots", ink: "#D2DFF1" } },
    { base: "#F3EFF9", pattern: { id: "pinstripe", ink: "#DCD2EE" } },
    { base: "#FBF8F0", pattern: { id: "stars", ink: "#E8DAB0" } },
    { base: "#FBF0F2", pattern: { id: "gingham", ink: "#EFD2D9" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("fmnSpray", "corner", [0.4, 0.24]),
        item("fmnSprayB", "corner", [0.4, 0.24]),
        item("fmnCloud", "hang", [0.26, 0.16], { tilt: 4 }),
      ],
      loose: [
        item("fmnSprig", "loose", [0.08, 0.05], { tilt: 14 }),
        item("fmnFlowers", "loose", [0.075, 0.045]),
        item("fmnStars", "loose", [0.07, 0.045], { tilt: 10 }),
        item("fmnFeather", "loose", [0.05, 0.035], { tilt: 24 }),
        item("fmnPaws", "loose", [0.15, 0.09], { tilt: 10 }),
        item("fmnMoon", "loose", [0.07, 0.045], { tilt: 10 }),
        item("fmnCloudB", "loose", [0.14, 0.09], { tilt: 2 }),
      ],
    },
    gentle: {
      corner: [item("fmnSpray", "corner", [0.38, 0.22]), item("fmnSprayB", "corner", [0.38, 0.22]), item("fmnCloud", "hang", [0.24, 0.15], { tilt: 4 })],
      loose: [
        item("fmnSprig", "loose", [0.075, 0.05], { tilt: 12 }),
        item("fmnStars", "loose", [0.065, 0.045], { tilt: 8 }),
        item("fmnFeather", "loose", [0.05, 0.035], { tilt: 20 }),
        item("fmnPaws", "loose", [0.14, 0.09], { tilt: 8 }),
      ],
    },
  };

const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
    home: { corner: [], loose: [item("fmnPaws", "loose", [0.15, 0.09], { tilt: 10 }), item("fmnFlowers", "loose", [0.075, 0.045])] },
    garden: { corner: [item("fmnSprayB", "corner", [0.38, 0.22])], loose: [item("fmnSprig", "loose", [0.08, 0.05], { tilt: 14 })] },
    mixed: { corner: [], loose: [item("fmnStars", "loose", [0.07, 0.045], { tilt: 10 })] },
  };

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = { spring: [item("fmnSprig", "loose", [0.08, 0.05], { tilt: 14 })], winter: [item("fmnMoon", "loose", [0.07, 0.045], { tilt: 8 })] };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "sky", draw: ({ style, random }) => [gradientTop("#E3ECF8", style.colors.paper, 0.5), laid(ORN.fmnWash, style, { cx: between(random, 0.2, 0.8), cy: 0.1, size: 0.7, opacity: 0.8 })] },
    { name: "stars", draw: ({ style, random }) => [confetti(random() < 0.5 ? ORN.fmnStarfall : ORN.fmnStarfallB, style, random)] },
    { name: "dots", draw: () => [texture({ id: "dots", ink: "#E6EDF7", scale: 1.5 })] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.fmnWashLilac, ORN.fmnWashPink) },
    { name: "clouds", draw: ({ style, random }) => [gradientTop("#E8EFF9", style.colors.paper, 0.35), laid(ORN.fmnCloudBand, style, { cx: 0.5, cy: 0.93, size: 1.08, flip: random() < 0.5, opacity: 0.9 })] },
    { name: "torn", draw: ({ style, random }) => layered(style, random, "top", 1, 0) },
  ];

/* ------------------------------ pages ------------------------------ */

function sky(style: ThemeStyle, height: number): Shape {
  return { kind: "gradient", x: -0.02, y: -0.02, w: 1.04, h: height + 0.02, from: "#DDE8F6", to: style.colors.paper };
}

function clouds(style: ThemeStyle, flip = false): Shape {
  const size = 1.08;
  const h = (size * 260) / 1200;
  return { kind: "ornament", art: ORN.fmnCloudBand, cx: 0.5, cy: 1.03 - h / 2, size, rotation: 0, tint: style.tint, bleed: true, ...(flip ? { flip: true } : {}) };
}

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(
    sky(style, 0.62),
    wash(ORN.fmnStarfall, 0.5, 0.5, 1.04, style),
    { kind: "ornament", art: ORN.fmnRainbow, cx: 0.5, cy: 0.24, size: 0.82, rotation: 0, tint: style.tint, bleed: true, opacity: 0.75 },
    clouds(style),
  );
  const r = 0.19;
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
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
  const wreath = ornament(ORN.fmnWreath, { cx: photo.cx, cy: photo.cy, size: (r * 600) / 212 }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 78, baseline: 0.8, nameColor: style.colors.title });

  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.fmnMoon, { cx: 0.86, cy: 0.12, size: 0.09, rotation: -8 }, style));
  tryAround(decorator, ornament(ORN.fmnStars, { cx: 0.14, cy: 0.13, size: 0.08, rotation: 6 }, style));
  tryAround(decorator, ornament(ORN.fmnFeather, { cx: 0.88, cy: 0.5, size: 0.05, rotation: 24 }, style));
  tryAround(decorator, ornament(memorial ? ORN.fmnPosy : ORN.fmnPaws, { cx: 0.14, cy: 0.56, size: memorial ? 0.1 : 0.14, rotation: memorial ? -6 : -20 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

function opener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  sheet.design.under.push(sky(style, 0.42), wash(ORN.fmnWashLilac, X(0.78), 0.62, 0.6, style, 20), clouds(style, mirror));

  const head = stack(0.095, 0.14, 0.72, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 38, leading: 42, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 27, leading: 31, color: style.colors.ink, align: "center", maxLines: 2, gap: 2 },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.02, 0.17, 0.66, [
    // Up to five lines: the longest introduction the book writes, whole.
    { text: chapter.blurb, font: style.fonts.bodyItalic, size: 12.5, leading: 17.5, color: style.colors.ink, align: "center", maxLines: 5 },
  ], 0.2);
  sheet.text(blurb.block);

  const top = blurb.bottom + 0.05;
  // Under a long introduction the photograph is a little shorter, and never up over it.
  const heroH = Math.min(0.36, 0.82 - top);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.33),
    cy: Math.min(top + 0.2, Math.max(0.62, top + heroH / 2 + 0.02)),
    window: [0.34, heroH],
    rotation: mirror ? 1.5 : -1.5,
    polaroid: false,
    tape: "none",
    shape: "oval",
    fit: true,
  });
  sheet.print(hero);
  const envelopeW = 0.3;
  sheet.piece(keepsakeEnvelope({ cx: X(0.72), cy: Math.min(hero.cy + 0.03, 0.66), w: envelopeW, rotation: mirror ? -3 : 3, facts, style }));

  const frame = frameDecorator(sheet, setting);
  frame.addShrinking(ornament(ORN.fmnSprig, { cx: hero.cx + (mirror ? 1 : -1) * (hero.w / 2 + 0.005), cy: hero.cy + hero.h * 0.2, size: 0.07, rotation: mirror ? 16 : -16 }, style), 0.6);
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.fmnStars, { cx: X(0.86), cy: 0.12, size: 0.07, rotation: 8 }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: 0, sticker: false, corner: mirror ? 2 : 3 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(
    sky(style, 0.6),
    { kind: "ornament", art: ORN.fmnRainbow, cx: 0.5, cy: 0.2, size: 0.76, rotation: 0, tint: style.tint, bleed: true, opacity: 0.7 },
    clouds(style, true),
  );
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.43,
    window: [0.42, 0.42],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "heart",
    fit: true,
  });
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.8, paragraph: { font: style.fonts.script, size: 42, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.fmnPosy, { cx: 0.15, cy: 0.62, size: 0.12, rotation: -8 }, style));
  tryAround(decorator, ornament(ORN.fmnStars, { cx: 0.85, cy: 0.62, size: 0.075, rotation: 8 }, style));
  tryAround(decorator, ornament(ORN.fmnMoon, { cx: 0.86, cy: 0.13, size: 0.08, rotation: -6 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const FORGETMENOT_THEME = defineScrapbookTheme({
  id: "forgetmenot",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.fmnFlowers,
  pages: { title: title, opener: opener, closing: closing },
  tagline: { cheerful: "our little love, in chapters", memorial: "loved always, remembered in chapters", font: "display", size: 18, color: "ink", years: true },
  imprint: () => [ORN.fmnFlowers, 0.09],
  back: { paper: (style) => [gradientTop("#E3ECF8", style.colors.paper, 0.55), wash(ORN.fmnStarfall, 0.5, 0.5, 1.04, style)], scriptHeading: true, closingFont: "display" },
  cover: { ground: "sky", wreath: { cheerful: ORN.fmnWreath, memorial: ORN.fmnWreath }, topper: { cheerful: ORN.fmnStar, memorial: ORN.fmnStar }, label: "cloud", portrait: "oval" },
});
