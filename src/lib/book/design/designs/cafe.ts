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
import { ORN } from "@/lib/book/design/ornaments";
import {
  between,
  type DesignContext,
  type OrnamentShape,
  type PageDesign,
  type Print,
} from "@/lib/book/design/primitives";
import {
  confetti,
  layered,
  strip,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { metroTicket } from "@/lib/book/design/themes/badges";
import { STREET, item, type Kit } from "@/lib/book/design/themes/kits";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Café in the City's own pages: a blush-and-white striped awning over the
 * photograph, which sits in an arched shop window edged in black; gold
 * confetti; a street lamp, a bucket of tulips, a cup of coffee — and a
 * little metro ticket on every opener with the place on it. Chic, and
 * still sweet. Every street is invented: no landmark, shop or logo.
 */

const STYLE: ThemeStyle = {
  id: "cafe",
  colors: {
    paper: "#FCF5F2",
    ink: "#231F20",
    inkSoft: "#4E4547",
    title: "#231F20",
    deep: "#231F20",
    card: "#FFFDFB",
    rule: "#F0D9D4",
    wash: "#F8E4E0",
    soft: "#EFC6C1",
  },
  fonts: {
    display: "display",
    script: "pinyon",
    hand: "hand",
    body: "jost",
    bodyItalic: "jost",
    label: "jostMedium",
  },
  handSize: 13,
  frames: { single: ["arch", "rect", "stamp", "rounded"], pair: ["rect", "arch", "rounded"], hero: ["arch", "stamp", "rounded"] },
  card: { keyline: true },
  tint: {
    petal: "#E8A3A6",
    petalLight: "#F6D3D0",
    petalDeep: "#C46D78",
    lilac: "#D6C1E0",
    lilacDeep: "#A487B8",
    blue: "#A9C3D9",
    blueDeep: "#6C8DAE",
    center: "#E8C77A",
    centerDeep: "#B48E3C",
    white: "#FFFFFF",
    edge: "#E2CFC9",
    berry: "#C24A5A",
    ribbon: "#2B2526",
    ribbonDeep: "#121011",
    leaf: "#7E9B7A",
    leafLight: "#AFC3A8",
    leafDeep: "#566F55",
    stem: "#5E4A44",
    shell: "#E8A3A6",
    shellLight: "#F6D3D0",
    shellDeep: "#C46D78",
    sea: "#BFD3E0",
    seaDeep: "#6C8DAE",
    sand: "#EADBC8",
    rock: "#8D8483",
    sun: "#E8C77A",
    sky: "#E7EEF3",
    fern: "#AFC3A8",
    moss: "#7E9B7A",
    mossDeep: "#566F55",
    autumn: "#D58B6A",
    autumnDeep: "#A3475A",
    gold: "#CFA756",
    goldDeep: "#957131",
    bark: "#8A6450",
    barkDeep: "#4E3A32",
    cap: "#C24A5A",
    cream: "#FFF8F0",
    ink: "#231F20",
    accent: "#A3475A",
    pet: "#C24A5A",
    paper: "#FCF5F2",
  },
  tapes: [
    { color: "#EFC6C1", pattern: "stripes" },
    { color: "#3A3335", pattern: "dots" },
    { color: "#E3C78A", pattern: "grid" },
    { color: "#F6D3D0", pattern: "hearts" },
    { color: "#D6C1E0", pattern: "stripes" },
  ],
  papers: [
    { base: "#FBE9E6", pattern: { id: "stripes", ink: "#F2CDC8" } },
    { base: "#FFFFFF", pattern: { id: "gingham", ink: "#D8D0D1" } },
    { base: "#FBF4E6", pattern: { id: "dots", ink: "#E8D2A0" } },
    { base: "#FFFCFA", pattern: { id: "pinstripe", ink: "#C9BEC0" } },
    { base: "#F6ECE8", pattern: { id: "grid", ink: "#E4CFC9" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("cafeBouquet", "corner", [0.3, 0.18]),
        item("cafeLights", "hang", [0.5, 0.3], { tilt: 2 }),
        item("cafeTulips", "foot", [0.16, 0.1], { tilt: 3, seasons: ["spring", "summer", "autumn"] }),
        item("cafeWindowBox", "foot", [0.26, 0.16], { tilt: 2 }),
        item("cafeLamp", "foot", [0.1, 0.07], { tilt: 1, ...STREET }),
      ],
      loose: [
        item("cafeCup", "loose", [0.1, 0.06], { tilt: 6 }),
        item("cafeCroissant", "loose", [0.1, 0.06], { tilt: 12 }),
        item("cafeMacarons", "loose", [0.075, 0.05], { tilt: 6 }),
        item("cafeBicycle", "loose", [0.15, 0.09], { tilt: 3, ...STREET }),
        item("cafeTicket", "loose", [0.12, 0.07], { tilt: 9 }),
        item("cafeStamp", "loose", [0.08, 0.055], { tilt: 8 }),
        item("cafeBlossom", "loose", [0.06, 0.04], { tilt: 20 }),
      ],
    },
    gentle: {
      corner: [item("cafeBouquet", "corner", [0.28, 0.17]), item("cafeWindowBox", "foot", [0.28, 0.17], { tilt: 2 }), item("cafeTulips", "foot", [0.15, 0.1], { tilt: 3, seasons: ["spring", "summer", "autumn"] })],
      loose: [item("cafeCup", "loose", [0.09, 0.06], { tilt: 5 }), item("cafeBlossom", "loose", [0.055, 0.04], { tilt: 16 }), item("cafeStamp", "loose", [0.075, 0.05], { tilt: 6 })],
    },
  };

const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
    city: {
      corner: [item("cafeLights", "hang", [0.5, 0.3], { tilt: 2 }), item("cafeLamp", "foot", [0.1, 0.07], { tilt: 1 }), item("cafeWindowBox", "foot", [0.3, 0.18], { tilt: 2 })],
      loose: [item("cafeBicycle", "loose", [0.15, 0.09], { tilt: 3 }), item("cafeTicket", "loose", [0.12, 0.07], { tilt: 9 }), item("cafeCroissant", "loose", [0.1, 0.06], { tilt: 12 })],
    },
    home: {
      corner: [],
      loose: [item("cafeCup", "loose", [0.1, 0.06], { tilt: 6 }), item("cafeMacarons", "loose", [0.075, 0.05], { tilt: 6 })],
    },
  };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "confetti", draw: ({ style, random }) => [confetti(random() < 0.5 ? ORN.cafeConfetti : ORN.cafeConfettiB, style, random)] },
    {
      name: "stripe",
      draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "left" : "right", depth: between(random, 0.12, 0.16), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "straight", tilt: 0, random })],
    },
    { name: "gingham", draw: () => [texture({ id: "gingham", ink: "#F3E3DE", scale: 1.4 })] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.cafeWash, ORN.cafeWashGold) },
    { name: "pinstripe", draw: ({ style, random }) => layered(style, random, "bottom", 3, 0) },
    { name: "tiles", draw: ({ style, random }) => [strip({ edge: "bottom", depth: between(random, 0.16, 0.2), fill: style.papers[4]!.base, pattern: style.papers[4]!.pattern, cut: "straight", tilt: 0, random })] },
  ];

/* ------------------------------ pages ------------------------------ */

/** An awning `w` wide whose valance hangs to `bottom`. */
function awning(art: string, style: ThemeStyle, cx: number, bottom: number, w: number): OrnamentShape {
  const box = art === ORN.cafeAwningShort ? 300 : 600;
  // The valance's half-rounds reach about 128 units down the 140 box.
  const h = (w * 140) / box;
  return { kind: "ornament", art, cx, cy: bottom - (h * 128) / 140 + h / 2, size: w, rotation: 0, tint: style.tint, bleed: true };
}

/** A shop-window arch: the print with a fine black keyline round its photograph. */
function shopWindow(print: Print, style: ThemeStyle): Print {
  return { ...print, keyline: { color: style.colors.ink, width: 0.9, opacity: 0.9 } };
}

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.cafeConfetti, 0.5, 0.5, 1.04, style), wash(ORN.cafeWash, 0.5, 0.5, 0.9, style), awning(ORN.cafeAwning, style, 0.5, 0.2, 1.06));
  const photo = shopWindow(
    themedPrint({
      photoId: context.meta.coverPhotoId ?? undefined,
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.465,
      window: [0.4, 0.46],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "arch",
      fit: true,
    }),
    style,
  );
  sheet.print(photo);
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 70, baseline: 0.815, nameColor: style.colors.ink, yearsColor: style.tint.goldDeep });

  const frame = frameDecorator(sheet, setting);
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: photo.cx + photo.w / 2 + 0.01, cy: photo.cy + photo.h * 0.32, size: 0.065, rotation: 12, sticker: true }, style));
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.cafeLamp, spot: "foot", size: [0.1, 0.075], tilt: 1 }, 2);
  decorator.corner({ art: ORN.cafeTulips, spot: "foot", size: [0.15, 0.1], tilt: 2 }, 3);
  tryAround(decorator, ornament(ORN.cafeCup, { cx: 0.84, cy: 0.62, size: 0.1, rotation: -4 }, style));
  tryAround(decorator, ornament(ORN.cafeCroissant, { cx: 0.16, cy: 0.6, size: 0.1, rotation: 10 }, style));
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
  sheet.design.under.push(wash(ORN.cafeConfettiB, 0.5, 0.5, 1.04, style), wash(ORN.cafeWash, X(0.3), 0.5, 0.75, style));

  const hero = shopWindow(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: X(0.3),
      cy: 0.47,
      window: [0.36, 0.44],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "arch",
      fit: true,
    }),
    style,
  );
  // The awning over the window, a little wider than it.
  sheet.design.under.push(awning(ORN.cafeAwningShort, style, hero.cx, hero.cy - hero.h / 2 + 0.035, hero.w + 0.08));
  sheet.print(hero);

  const column = mirror ? 0.09 : 0.54;
  const head = stack(0.12, column, 0.37, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 34, leading: 40, color: style.colors.ink },
    { text: chapter.title, font: style.fonts.display, size: 26, leading: 30, color: style.colors.ink, maxLines: 3, gap: 4 },
  ]);
  sheet.text(head.block);
  sheet.design.under.push({ kind: "line", x1: column, y1: head.bottom + 0.014, x2: column + 0.07, y2: head.bottom + 0.014, color: style.tint.gold, width: 1.6 });
  const blurb = stack(head.bottom + 0.03, column, 0.37, [
    { text: chapter.blurb, font: style.fonts.body, size: 10.5, leading: 16.5, color: style.colors.ink, maxLines: 8 },
  ], 0.3);
  sheet.text(blurb.block);

  const ticketW = 0.34;
  const ticketCy = Math.min(Math.max(blurb.bottom + 0.05 + ticketW * 0.23, 0.62), 0.74);
  sheet.piece(metroTicket({ cx: X(0.72), cy: ticketCy, w: ticketW, rotation: mirror ? -3 : 3, facts, style }));

  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.cafeCup, { cx: X(0.13), cy: 0.86, size: 0.1, rotation: mirror ? 4 : -4 }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 2 : 3 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.cafeConfetti, 0.5, 0.5, 1.04, style), awning(ORN.cafeAwning, style, 0.5, 0.18, 1.06));
  const photo = shopWindow(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.46,
      window: [0.5, 0.44],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "arch",
      fit: true,
    }),
    style,
  );
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.82, paragraph: { font: style.fonts.script, size: 40, color: style.colors.ink, align: "center" } });
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.cafeWindowBox, spot: "foot", size: [0.26, 0.18], tilt: 1 }, 2);
  tryAround(decorator, ornament(ORN.cafeMacarons, { cx: 0.84, cy: 0.86, size: 0.075, rotation: 6 }, style));
  tryAround(decorator, ornament(ORN.cafeBlossom, { cx: 0.85, cy: 0.62, size: 0.06, rotation: 10 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const CAFE_THEME = defineScrapbookTheme({
  id: "cafe",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.cafeCup,
  pages: { title: title, opener: opener, closing: closing },
  tagline: { cheerful: "a little life, about town", memorial: "every street, remembered", font: "label", size: 11, color: "ink", years: true },
  imprint: () => [ORN.cafeCup, 0.11],
  back: { paper: (style) => [wash(ORN.cafeConfetti, 0.5, 0.5, 1.04, style)], scriptHeading: true, closingFont: "hand" },
  cover: { ground: "confetti", wreath: null, topper: { cheerful: ORN.cafeBlossom, memorial: ORN.cafeBlossom }, label: "ticket", portrait: "arch" },
});
