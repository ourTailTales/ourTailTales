import { heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  chapterWord,
  closingWords,
  decoratePage,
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
import { gradientTop, laid, layered, side, strip, texture, type BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import { item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { cloudBadge } from "@/lib/book/design/themes/labels";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import "@/lib/book/design/themes/prints";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Sweet Dreams' own pages, for the nappers and the cuddlers: an evening wash
 * of lilac over a page of faint stars, a bank of clouds along the foot, the
 * photograph in a cloud or a round moon window; a sleepy moon, a jar of stars
 * glowing like a night-light, a pillow, warm milk, a sheep over a fence —
 * and on every opener a stitched cloud with the place written on it.
 *
 * Dreamy, never dark: the night is periwinkle and butter, not navy.
 */

const STYLE: ThemeStyle = {
  id: "dreams",
  colors: {
    paper: "#F8F5FC",
    ink: "#2F2B4A",
    inkSoft: "#514A72",
    title: "#6C5BA8",
    deep: "#4B4577",
    card: "#FFFDFB",
    rule: "#E6DDF4",
    wash: "#ECE7F8",
    soft: "#C8B6EA",
  },
  fonts: {
    display: "fredoka",
    script: "borel",
    hand: "mynerve",
    body: "nunito",
    bodyItalic: "nunitoItalic",
    label: "nunitoHeavy",
  },
  handSize: 12,
  frames: { single: ["cloud", "circle", "arch", "rounded", "rect"], pair: ["rounded", "circle", "rect"], hero: ["cloud", "arch", "circle"] },
  card: { outline: "round", ruled: true, keyline: true },
  tint: {
    petal: "#F4B6C2",
    petalLight: "#FAD7DE",
    petalDeep: "#DE8CA2",
    lilac: "#C8B6EA",
    lilacDeep: "#9A85D0",
    blue: "#B0BEF0",
    blueDeep: "#7D8DD8",
    center: "#F6D98B",
    centerDeep: "#D3A54A",
    white: "#FFFDF9",
    edge: "#D8CDE8",
    berry: "#DE8CA2",
    ribbon: "#C8B6EA",
    ribbonDeep: "#9A85D0",
    leaf: "#9DB8A6",
    leafLight: "#C3D6C2",
    leafDeep: "#6F9280",
    stem: "#8C7A9A",
    shell: "#F4B6C2",
    shellLight: "#FAD7DE",
    shellDeep: "#D08AA0",
    sea: "#B0BEF0",
    seaDeep: "#7D8DD8",
    sand: "#F1E6D6",
    rock: "#B3A6C4",
    sun: "#F8E3A3",
    sky: "#DFE4F8",
    fern: "#C3D6C2",
    moss: "#9DB8A6",
    mossDeep: "#6F9280",
    autumn: "#F2B48F",
    autumnDeep: "#CC8460",
    gold: "#F3D27E",
    goldDeep: "#D3A54A",
    bark: "#A88C7A",
    barkDeep: "#75606A",
    cap: "#DE8CA2",
    cream: "#FFF8E9",
    ink: "#4B4577",
    accent: "#6C5BA8",
    pet: "#8C7AD0",
    paper: "#F8F5FC",
  },
  tapes: [
    { color: "#C8B6EA", pattern: "moonStars" },
    { color: "#F4B6C2", pattern: "dots" },
    { color: "#B0BEF0", pattern: "moonStars" },
    { color: "#F3D27E", pattern: "stripes" },
    { color: "#C3D6C2", pattern: "gingham" },
  ],
  papers: [
    { base: "#EEE8F8", pattern: { id: "quilt", ink: "#C8B6EA", ink2: "#F2C3CF" } },
    { base: "#F3EFFA", pattern: { id: "dots", ink: "#DCD0F0" } },
    { base: "#E9EDFB", pattern: { id: "stars", ink: "#F3D27E" } },
    { base: "#FBEFF2", pattern: { id: "gingham", ink: "#F5D5DD" } },
    { base: "#FBF4DF", pattern: { id: "pinstripe", ink: "#F2DFA8" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
  cheerful: {
    corner: [
      item("dreamsFlowerCorner", "corner", [0.42, 0.24]),
      item("dreamsSkyCorner", "corner", [0.4, 0.24], { edge: "top" }),
      item("dreamsStarGarland", "hang", [0.52, 0.32], { tilt: 2 }),
      item("dreamsCloudBank", "band", [1.06, 1.04], { edge: "bottom" }),
      item("dreamsSweetPeas", "foot", [0.16, 0.1], { tilt: 6 }),
      item("dreamsChamomile", "foot", [0.15, 0.1], { tilt: 6 }),
    ],
    loose: [
      item("dreamsSleepyMoon", "loose", [0.11, 0.065], { sticker: true, tilt: 10 }),
      item("dreamsStarJar", "loose", [0.09, 0.06], { sticker: true, tilt: 8 }),
      item("dreamsPillow", "loose", [0.13, 0.08], { sticker: true, tilt: 8 }),
      item("dreamsSheep", "loose", [0.14, 0.085], { sticker: true, tilt: 6 }),
      item("dreamsMug", "loose", [0.1, 0.06], { sticker: true, tilt: 8 }),
      item("dreamsZzz", "loose", [0.08, 0.05], { sticker: true, tilt: 6 }),
      item("dreamsCloud", "loose", [0.14, 0.08], { tilt: 4 }),
      item("dreamsStar", "loose", [0.07, 0.045], { sticker: true, tilt: 14 }),
      item("dreamsMoonflower", "loose", [0.1, 0.06], { tilt: 14 }),
      item("dreamsTwinkles", "loose", [0.08, 0.05], { tilt: 10 }),
      item("dreamsConstellation", "loose", [0.17, 0.1], { tilt: 6 }),
      item("dreamsShootingStar", "loose", [0.16, 0.09], { tilt: 6 }),
    ],
  },
  gentle: {
    corner: [
      item("dreamsFlowerCornerMemorial", "corner", [0.4, 0.24]),
      item("dreamsSkyCorner", "corner", [0.36, 0.22], { edge: "top" }),
      item("dreamsCloudBank", "band", [1.06, 1.04], { edge: "bottom" }),
    ],
    loose: [
      item("dreamsShootingStar", "loose", [0.15, 0.09], { tilt: 6 }),
      item("dreamsMoonflower", "loose", [0.09, 0.055], { tilt: 12 }),
      item("dreamsTwinkles", "loose", [0.08, 0.05], { tilt: 10 }),
      item("dreamsCloudPeri", "loose", [0.13, 0.08], { tilt: 4 }),
    ],
  },
};

/** Home is where Sweet Dreams is set: the pillow, the mug and the night-light come out. */
const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
  home: {
    corner: [item("dreamsSweetPeas", "foot", [0.16, 0.1], { tilt: 6 }), item("dreamsStarGarland", "hang", [0.5, 0.3], { tilt: 2 })],
    loose: [item("dreamsPillow", "loose", [0.13, 0.08], { tilt: 8 }), item("dreamsMug", "loose", [0.1, 0.06], { tilt: 8 }), item("dreamsStarJar", "loose", [0.09, 0.06], { tilt: 8 })],
  },
  mixed: {
    corner: [item("dreamsChamomile", "foot", [0.15, 0.1], { tilt: 6 })],
    loose: [item("dreamsSheep", "loose", [0.14, 0.085], { tilt: 6 }), item("dreamsZzz", "loose", [0.08, 0.05], { tilt: 6 })],
  },
};

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = {
  winter: [item("dreamsMug", "loose", [0.1, 0.06], { tilt: 8 }), item("dreamsStarJar", "loose", [0.09, 0.06], { tilt: 8 })],
  summer: [item("dreamsMoonflower", "loose", [0.09, 0.055], { tilt: 12 }), item("dreamsChamomile", "loose", [0.09, 0.06], { tilt: 10 })],
};

/** The evening sky: lilac at the top of the page fading into the paper. */
function evening(style: ThemeStyle, height = 0.55): Shape {
  return gradientTop("#E2DEF6", style.colors.paper, height);
}

/** A page of faint stars. */
function stars(style: ThemeStyle, random: () => number, opacity = 0.7): Shape {
  return laid(ORN.dreamsStarfield, style, { cx: 0.5, cy: 0.5, size: 1.04, rotation: random() < 0.5 ? 0 : 90, flip: random() < 0.5, opacity });
}

/** The bank of clouds along the foot of the page. */
function cloudBank(style: ThemeStyle, opacity = 1): Shape {
  const size = 1.06;
  const h = (size * 260) / 1200;
  return laid(ORN.dreamsCloudBank, style, { cx: 0.5, cy: 1.02 - h / 2, size, opacity });
}

const BACKGROUNDS: readonly BackgroundRecipe[] = [
  { name: "evening", draw: ({ style, random }) => [evening(style), stars(style, random)] },
  { name: "quilt", draw: () => [texture({ id: "quilt", ink: "#DCD0F1", ink2: "#F4CFD8" })] },
  { name: "clouds", draw: ({ style, random }) => [stars(style, random, 0.5), cloudBank(style, 0.95)] },
  { name: "dots", draw: () => [texture({ id: "dots", ink: "#E8E0F6" })] },
  {
    name: "torn",
    draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "top" : "left", depth: between(random, 0.15, 0.19), fill: style.papers[2]!.base, pattern: style.papers[2]!.pattern, cut: "scallop", tilt: side(random) * 1.2, random })],
  },
  { name: "stars", draw: ({ style, random }) => [texture({ id: "stars", ink: "#EBD9A6" }), ...layered(style, random, "bottom", 0, 1).slice(0, 1)] },
];

/* ------------------------------ pages ------------------------------ */

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(evening(style, 0.62), stars(style, random, 0.75), cloudBank(style));
  const r = 0.19;
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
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
  const wreath = ornament(memorial ? ORN.dreamsWreathMemorial : ORN.dreamsWreath, { cx: photo.cx, cy: photo.cy, size: (r * 600) / 196 }, style);
  sheet.design.over.push(wreath);
  sheet.blocks.push(ornamentPolygon(wreath));
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 60, baseline: 0.79, nameColor: style.colors.title });

  const decorator = sheet.decorator(random, style);
  if (!memorial) tryAround(decorator, ornament(ORN.dreamsSleepyMoon, { cx: 0.85, cy: 0.12, size: 0.12, rotation: 8, sticker: true }, style));
  else tryAround(decorator, ornament(ORN.dreamsShootingStar, { cx: 0.83, cy: 0.12, size: 0.17, rotation: -6 }, style));
  tryAround(decorator, ornament(ORN.dreamsTwinkles, { cx: 0.13, cy: 0.12, size: 0.09 }, style));
  tryAround(decorator, ornament(ORN.dreamsCloud, { cx: 0.12, cy: 0.62, size: 0.15, rotation: -4 }, style));
  if (!memorial) tryAround(decorator, ornament(ORN.petHeart, { cx: 0.87, cy: 0.6, size: 0.065, rotation: 12, sticker: true }, style));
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
  sheet.design.under.push(evening(style, 0.5), stars(style, random, 0.55));

  const head = stack(0.105, 0.12, 0.76, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 34, leading: 46, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 28, leading: 32, color: style.colors.ink, maxLines: 2, gap: 2, align: "center" },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.02, 0.17, 0.66, [
    // Up to five lines: the longest introduction the book writes, whole.
    { text: chapter.blurb, font: style.fonts.body, size: 11.5, leading: 17, color: style.colors.ink, align: "center", maxLines: 5 },
  ], 0.16);
  sheet.text(blurb.block);

  const top = blurb.bottom + 0.035;
  const heroId = heroOf(page);
  // A wide photograph takes the cloud; a tall one the arch, which a cloud would squeeze to a blob.
  const tall = heroId ? context.orientationOf(heroId) === "portrait" : false;
  // A long introduction leaves the photograph a little less height.
  const room = Math.max(Math.min(0.3, 0.74 - top), Math.min(0.44, 0.82 - top - 0.14));
  const hero = themedPrint({
    photoId: heroId,
    context,
    style,
    random,
    cx: X(tall ? 0.4 : 0.45),
    cy: Math.min(top + room / 2 + 0.01, 0.62),
    window: tall ? [0.36, room] : [0.58, room],
    rotation: tall ? (mirror ? 1.5 : -1.5) : 0,
    polaroid: false,
    tape: "none",
    shape: tall ? "arch" : "cloud",
    fit: true,
  });
  sheet.print(hero);
  const badgeY = Math.min(hero.cy + hero.h / 2 + 0.07, 0.86);
  sheet.piece(cloudBadge({ cx: X(0.72), cy: badgeY, size: 0.3, rotation: mirror ? 4 : -4, facts, style }));

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(memorial ? ORN.dreamsShootingStar : ORN.dreamsMoonAndStars, { cx: X(0.87), cy: hero.cy - hero.h * 0.3, size: 0.11, flip: mirror }, style), 0.6);
  if (!memorial) decorator.addShrinking(ornament(ORN.dreamsZzz, { cx: X(0.12), cy: hero.cy - hero.h * 0.2, size: 0.08 }, style), 0.6);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 3 : 2 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(evening(style, 0.6), stars(style, random, 0.65), cloudBank(style));
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.4,
    window: [0.46, 0.48],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
    fit: true,
  });
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.775, bottom: 0.86, paragraph: { font: style.fonts.script, size: 36, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.dreamsShootingStar, { cx: 0.16, cy: 0.12, size: 0.2, rotation: -8 }, style));
  tryAround(decorator, ornament(memorial ? ORN.dreamsTwinkles : ORN.dreamsSleepyMoon, { cx: 0.85, cy: 0.14, size: 0.12, rotation: 6, ...(memorial ? {} : { sticker: true }) }, style));
  decorator.addShrinking(ornament(memorial ? ORN.dreamsMoonflower : ORN.dreamsChamomile, { cx: 0.12, cy: 0.62, size: 0.1, rotation: -8 }, style), 0.6);
  sheet.adorn(decorator);
  return sheet.design;
}

export const DREAMS_THEME = defineScrapbookTheme({
  id: "dreams",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.dreamsSleepyMoon,
  pages: { title, opener, closing },
  tagline: { cheerful: "a sleepy little life, in chapters", memorial: "a gentle life, remembered in chapters", font: "display", size: 16, color: "ink", years: true },
  imprint: (memorial) => [memorial ? ORN.dreamsShootingStar : ORN.dreamsMoonAndStars, 0.11],
  back: { paper: (style, random) => [evening(style, 0.5), stars(style, random, 0.6), cloudBank(style, 0.9)], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "evening", wreath: { cheerful: ORN.dreamsWreath, memorial: ORN.dreamsWreathMemorial }, topper: { cheerful: ORN.dreamsStar, memorial: ORN.dreamsStar }, label: "cloud", portrait: "oval" },
});
