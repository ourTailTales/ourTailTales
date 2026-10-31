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
import { laid, side, strip, texture, type BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import { item, type Kit, type KitItem, type PetKind } from "@/lib/book/design/themes/kits";
import { doilyBadge } from "@/lib/book/design/themes/labels";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import "@/lib/book/design/themes/prints";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Sweet Treats' own pages, for the zoomiest, happiest, party-every-day pets:
 * polka dots and candy stripes, pink frosting dripping from the top of the
 * page, bunting strung across it, sprinkles and confetti; a cupcake with a
 * cherry, a dog-bone cookie, macarons, balloons and a balloon dog, a party
 * hat — and on every opener a paper doily with the place written in its
 * middle. A birthday or a gotcha day gets the cake, candles lit.
 */

const STYLE: ThemeStyle = {
  id: "treats",
  colors: {
    paper: "#FFF9F5",
    ink: "#4A2E3E",
    inkSoft: "#6B4A5C",
    title: "#AE3A6A",
    deep: "#25755D",
    card: "#FFFFFF",
    rule: "#F7DCE6",
    wash: "#FDEEF3",
    soft: "#9EDCC6",
  },
  fonts: {
    display: "baloo",
    script: "leckerli",
    hand: "playpen",
    body: "shantell",
    bodyItalic: "shantellItalic",
    label: "balooSemi",
  },
  handSize: 11,
  bodySize: 10,
  frames: { single: ["doily", "scallop", "arch", "circle", "rect"], pair: ["scallop", "rounded", "circle"], hero: ["doily", "scallop", "arch"] },
  card: { outline: "soft", ruled: true, keyline: true },
  tint: {
    petal: "#F59BB8",
    petalLight: "#FBD0DD",
    petalDeep: "#E46F98",
    lilac: "#CDB3EE",
    lilacDeep: "#A585D8",
    blue: "#A8D8F0",
    blueDeep: "#6CB3DC",
    center: "#F7E07A",
    centerDeep: "#E0B83C",
    white: "#FFFFFF",
    edge: "#EBC9D3",
    berry: "#E8506E",
    ribbon: "#F59BB8",
    ribbonDeep: "#E46F98",
    leaf: "#9EDCC6",
    leafLight: "#CBEDE0",
    leafDeep: "#5DBA9C",
    stem: "#8BB98F",
    shell: "#FFC9A8",
    shellLight: "#FFE4D2",
    shellDeep: "#F09C78",
    sea: "#9EDCC6",
    seaDeep: "#5DBA9C",
    sand: "#F6E2C6",
    rock: "#C9A27E",
    sun: "#F7E07A",
    sky: "#FDEEF3",
    fern: "#CBEDE0",
    moss: "#9EDCC6",
    mossDeep: "#5DBA9C",
    autumn: "#F2A65A",
    autumnDeep: "#D9803A",
    gold: "#F7E07A",
    goldDeep: "#E0B83C",
    bark: "#D69F68",
    barkDeep: "#8F5E3B",
    cap: "#E8506E",
    cream: "#FFF6EA",
    ink: "#4A2E3E",
    accent: "#E46F98",
    pet: "#E46F98",
    paper: "#FFF9F5",
  },
  tapes: [
    { color: "#F59BB8", pattern: "sprinkles" },
    { color: "#9EDCC6", pattern: "sprinkles" },
    { color: "#F7E07A", pattern: "dots" },
    { color: "#CDB3EE", pattern: "stripes" },
    { color: "#F59BB8", pattern: "hearts" },
  ],
  papers: [
    { base: "#FDEEF3", pattern: { id: "dots", ink: "#F7CDDB" } },
    { base: "#EAF7F1", pattern: { id: "stripes", ink: "#D6F0E5" } },
    { base: "#FFF8DC", pattern: { id: "gingham", ink: "#F8E8A6" } },
    { base: "#F6EFFC", pattern: { id: "sprinkles", ink: "#E0CBF3", ink2: "#F7C6D6" } },
    { base: "#FFF2EA", pattern: { id: "hearts", ink: "#FAD3C8" } },
  ],
};

/** Pieces drawn for one animal: a dog book gets the bone and the balloon dog, a cat book the fish and the balloon cat. */
const DOG: readonly PetKind[] = ["dog"];
const CAT: readonly PetKind[] = ["cat"];

const KITS: { cheerful: Kit; gentle: Kit } = {
  cheerful: {
    corner: [
      // Walked page by page: the cupcake corner, balloons, a burst of
      // confetti, then bunting, so no two pages in a row open alike.
      item("treatsCorner", "corner", [0.42, 0.24]),
      item("treatsBalloons", "foot", [0.15, 0.1], { tilt: 6 }),
      item("treatsConfetti", "corner", [0.3, 0.18], { tilt: 20 }),
      item("treatsBunting", "hang", [0.5, 0.3], { tilt: 2 }),
    ],
    loose: [
      item("treatsCupcake", "loose", [0.095, 0.06], { sticker: true, tilt: 10 }),
      item("treatsBoneCookie", "loose", [0.14, 0.08], { sticker: true, tilt: 12, pets: DOG }),
      item("treatsFishCookie", "loose", [0.14, 0.08], { sticker: true, tilt: 12, pets: CAT }),
      item("treatsDonut", "loose", [0.085, 0.055], { sticker: true, tilt: 14 }),
      item("treatsBalloonDog", "loose", [0.14, 0.085], { sticker: true, tilt: 6, pets: DOG }),
      item("treatsBalloonCat", "loose", [0.14, 0.085], { sticker: true, tilt: 6, pets: CAT }),
      item("treatsMacarons", "loose", [0.1, 0.06], { sticker: true, tilt: 8 }),
      item("treatsPartyHat", "loose", [0.08, 0.05], { sticker: true, tilt: 14 }),
      item("treatsIceCream", "loose", [0.07, 0.045], { sticker: true, tilt: 10 }),
      item("treatsLollipop", "loose", [0.07, 0.045], { sticker: true, tilt: 14 }),
      item("treatsPawCookie", "loose", [0.085, 0.055], { sticker: true, tilt: 12 }),
      item("treatsGift", "loose", [0.09, 0.055], { sticker: true, tilt: 8 }),
      item("treatsCupcakeMint", "loose", [0.095, 0.06], { sticker: true, tilt: 10 }),
      item("treatsSprinkles", "loose", [0.13, 0.08], { tilt: 10 }),
      item("treatsConfetti", "loose", [0.16, 0.1], { tilt: 10 }),
      item("treatsStreamers", "loose", [0.15, 0.09], { tilt: 10 }),
    ],
  },
  gentle: {
    corner: [item("treatsCornerMemorial", "corner", [0.4, 0.24]), item("treatsDripBand", "band", [1.06, 1.04], { edge: "top" })],
    loose: [
      item("treatsMacarons", "loose", [0.1, 0.06], { tilt: 6 }),
      item("treatsCupcakeMint", "loose", [0.09, 0.06], { tilt: 8 }),
      item("treatsPawCookie", "loose", [0.08, 0.05], { tilt: 10 }),
    ],
  },
};

/** Home and the park are where the party is. */
const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
  home: {
    corner: [item("treatsBunting", "hang", [0.56, 0.32], { tilt: 2 })],
    loose: [item("treatsCupcake", "loose", [0.095, 0.06], { tilt: 10 }), item("treatsGift", "loose", [0.09, 0.055], { tilt: 8 }), item("treatsPawCookie", "loose", [0.085, 0.055], { tilt: 12 })],
  },
  park: {
    corner: [item("treatsBalloons", "foot", [0.15, 0.1], { tilt: 6 })],
    loose: [item("treatsIceCream", "loose", [0.07, 0.045], { tilt: 10 }), item("treatsBalloonDog", "loose", [0.14, 0.085], { tilt: 6, pets: DOG }), item("treatsBalloonCat", "loose", [0.14, 0.085], { tilt: 6, pets: CAT })],
  },
};

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = {
  summer: [item("treatsIceCream", "loose", [0.07, 0.045], { tilt: 10 }), item("treatsLollipop", "loose", [0.07, 0.045], { tilt: 14 })],
};

/** Pink frosting dripping from the top of the page. */
function drip(style: ThemeStyle): Shape {
  const size = 1.06;
  const h = (size * 170) / 1200;
  return laid(ORN.treatsDripBand, style, { cx: 0.5, cy: -0.02 + h / 2, size });
}

/** Whether a chapter is a party: a birthday, a gotcha day, a celebration. */
function party(text: string): boolean {
  return /\b(birthday|bday|gotcha|party|celebrat\w*|anniversary|cake)\b/i.test(text);
}

const BACKGROUNDS: readonly BackgroundRecipe[] = [
  { name: "dots", draw: () => [texture({ id: "dots", ink: "#FBE1EA" })] },
  { name: "candy", draw: () => [texture({ id: "stripes", ink: "#EAF7F1", scale: 1.6 })] },
  { name: "drip", draw: ({ style }) => [texture({ id: "dots", ink: "#FDEDF2", scale: 0.8 }), drip(style)] },
  { name: "sprinkles", draw: () => [texture({ id: "sprinkles", ink: "#F7D1DD", ink2: "#CBEADF" })] },
  { name: "gingham", draw: () => [texture({ id: "gingham", ink: "#FBF0C6" })] },
  {
    name: "torn",
    draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "bottom" : "left", depth: between(random, 0.14, 0.18), fill: style.papers[3]!.base, pattern: style.papers[3]!.pattern, cut: "scallop", tilt: side(random) * 1.2, random })],
  },
];

/* ------------------------------ pages ------------------------------ */

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(texture({ id: "dots", ink: "#FBE1EA" }), drip(style));
  const r = 0.15;
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.43,
    window: [r * 2, r * 2],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "doily",
  });
  sheet.print(photo);
  const ring = ornament(memorial ? ORN.treatsWreathMemorial : ORN.treatsWreath, { cx: photo.cx, cy: photo.cy, size: ((photo.w / 2 + 0.03) * 600) / 214 }, style);
  sheet.design.over.push(ring);
  sheet.blocks.push(ornamentPolygon(ring));
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 58, baseline: 0.79, nameColor: style.colors.title, outline: true });

  const decorator = sheet.decorator(random, style);
  if (!memorial) {
    decorator.add({ ...ornament(ORN.treatsBunting, { cx: 0.5, cy: 0.155, size: 0.86 }, style), bleed: true });
    tryAround(decorator, ornament(ORN.treatsBalloons, { cx: 0.86, cy: 0.62, size: 0.17, rotation: 6 }, style));
    tryAround(decorator, ornament(ORN.treatsCupcake, { cx: 0.14, cy: 0.66, size: 0.12, rotation: -8, sticker: true }, style));
  } else {
    tryAround(decorator, ornament(ORN.treatsMacarons, { cx: 0.15, cy: 0.66, size: 0.13, rotation: -4 }, style));
  }
  tryAround(decorator, ornament(ORN.treatsConfetti, { cx: 0.14, cy: 0.38, size: 0.16 }, style));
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
  sheet.design.under.push(texture({ id: "dots", ink: "#FDEBF1", scale: 0.8 }));
  const bunting = ornament(ORN.treatsBunting, { cx: 0.5, cy: 0.06, size: 1.0 }, style);
  if (!memorial) sheet.design.over.push({ ...bunting, bleed: true });

  const head = stack(0.15, 0.12, 0.76, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 32, leading: 40, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 30, leading: 33, color: style.colors.ink, maxLines: 2, gap: 2, align: "center" },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.015, 0.16, 0.68, [
    // Up to five lines: the longest introduction the book writes, whole.
    { text: chapter.blurb, font: style.fonts.body, size: 11, leading: 16, color: style.colors.ink, align: "center", maxLines: 5 },
  ], 0.13);
  sheet.text(blurb.block);
  const top = blurb.bottom + 0.03;
  // Under a long introduction the photograph is shorter, and never up over it.
  const heroH = Math.min(0.42, 0.9 - top - 0.04);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.32),
    cy: Math.min(top + 0.22, Math.max(0.66, top + heroH / 2 + 0.01)),
    window: [0.38, heroH],
    rotation: mirror ? 2 : -2,
    polaroid: false,
    tape: "none",
    shape: "scallop",
    fit: true,
  });
  sheet.print(hero);
  sheet.piece(doilyBadge({ cx: X(0.72), cy: Math.min(top + 0.15, 0.63), size: 0.34, rotation: mirror ? 6 : -6, facts, style }));

  const decorator = sheet.decorator(random, style);
  const celebrate = party(`${chapter.title} ${chapter.blurb}`);
  if (celebrate) tryAround(decorator, ornament(memorial ? ORN.treatsCakeMemorial : ORN.treatsCakeHero, { cx: X(0.74), cy: 0.84, size: 0.24 }, style));
  else if (!memorial) decorator.addShrinking(ornament(ORN.treatsCupcake, { cx: X(0.72), cy: 0.83, size: 0.11, sticker: true }, style), 0.6);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 2 : 3 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(texture({ id: "dots", ink: "#FBE1EA" }), drip(style));
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.38,
    window: [0.5, 0.4],
    rotation: 1.5,
    polaroid: false,
    tape: "top",
    shape: "scallop",
    fit: true,
  });
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.705, bottom: 0.76, paragraph: { font: style.fonts.script, size: 32, color: style.colors.title, align: "center" } });
  const frame = frameDecorator(sheet, setting);
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(memorial ? ORN.treatsCakeMemorial : ORN.treatsCakeHero, { cx: 0.5, cy: 0.87, size: 0.24 }, style));
  if (!memorial) tryAround(decorator, ornament(ORN.treatsBalloons, { cx: 0.14, cy: 0.82, size: 0.15, rotation: -6 }, style));
  tryAround(decorator, ornament(ORN.treatsMacarons, { cx: 0.86, cy: 0.85, size: 0.11, rotation: 4 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const TREATS_THEME = defineScrapbookTheme({
  id: "treats",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.treatsCupcake,
  pages: { title, opener, closing },
  tagline: { cheerful: "zoomies, treats & party hats", memorial: "the sweetest memories", font: "script", size: 22, color: "ink", years: true, yearsColor: "deep" },
  imprint: (memorial) => [memorial ? ORN.treatsMacarons : ORN.treatsCupcake, 0.1],
  back: { paper: (style) => [texture({ id: "dots", ink: "#FBE1EA" }), drip(style)], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "drip", wreath: { cheerful: ORN.treatsWreath, memorial: ORN.treatsWreathMemorial }, topper: { cheerful: ORN.bow, memorial: ORN.bow }, label: "scallop", portrait: "oval" },
});
