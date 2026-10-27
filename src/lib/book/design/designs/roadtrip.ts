import { heroOf } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  adornFrame,
  closingWords,
  decoratePage,
  frameDecorator,
  placeFacts,
  stack,
  titleWords,
  tryAround,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ORN } from "@/lib/book/design/ornaments";
import { rectPath } from "@/lib/book/design/paths";
import { between, numberWord, type DesignContext, type PageDesign, type PathShape, type Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import { laid, side, strip, texture, type BackgroundRecipe } from "@/lib/book/design/themes/backgrounds";
import { GROWING, item, type Kit, type KitItem } from "@/lib/book/design/themes/kits";
import { kraftTagBadge, mileMarker } from "@/lib/book/design/themes/labels";
import { ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import "@/lib/book/design/themes/prints";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Road Trip's own pages, for a pet who has been everywhere: a faded,
 * folded road map under the photographs, rolling hills with the road
 * winding through them, a 70s sunset in stripes, the camper van, a dashed
 * route with a heart pin at its end, postcards and stamps, a suitcase
 * covered in stickers, poppies and Queen Anne's lace along the verge — and
 * on every opener a kraft luggage tag with the place, and a mile marker
 * with the chapter's number.
 */

const STYLE: ThemeStyle = {
  id: "roadtrip",
  colors: {
    paper: "#FBF5E8",
    ink: "#3A2E26",
    inkSoft: "#5A4A3E",
    title: "#A9472B",
    deep: "#286868",
    card: "#FFFCF4",
    rule: "#EFE0C6",
    wash: "#F6E7CF",
    soft: "#E8B04B",
  },
  fonts: {
    display: "righteous",
    script: "damion",
    hand: "hand",
    body: "courier",
    bodyItalic: "courierItalic",
    label: "courierBold",
  },
  handSize: 13,
  bodySize: 10,
  frames: { single: ["stamp", "rect", "thick", "rounded"], pair: ["stamp", "rect", "rounded"], hero: ["thick", "stamp", "circle"] },
  card: { texture: "grid", header: "TRAVEL LOG" },
  tint: {
    petal: "#EFA38A",
    petalLight: "#F8CFBE",
    petalDeep: "#D27257",
    lilac: "#C6B4D8",
    lilacDeep: "#9481B3",
    blue: "#8FC6C2",
    blueDeep: "#2F8C8C",
    center: "#E8B04B",
    centerDeep: "#B98327",
    white: "#FFFDF6",
    edge: "#DCC8AE",
    berry: "#C2603A",
    ribbon: "#C2603A",
    ribbonDeep: "#9A4428",
    leaf: "#8AA06A",
    leafLight: "#B8C79A",
    leafDeep: "#5F7646",
    stem: "#7E6A4A",
    shell: "#E58F6A",
    shellLight: "#F4CDB4",
    shellDeep: "#C2603A",
    sea: "#8FC6C2",
    seaDeep: "#2F8C8C",
    sand: "#F0E0C4",
    rock: "#A89A88",
    sun: "#F2C14E",
    sky: "#F6E7CF",
    fern: "#B8C79A",
    moss: "#8AA06A",
    mossDeep: "#5F7646",
    autumn: "#C2603A",
    autumnDeep: "#9A4428",
    gold: "#E8B04B",
    goldDeep: "#C08A2A",
    bark: "#A87B55",
    barkDeep: "#6E4E36",
    cap: "#C2603A",
    cream: "#FBF3E3",
    ink: "#3A2E26",
    accent: "#C2603A",
    pet: "#2F8C8C",
    paper: "#FBF5E8",
  },
  tapes: [
    { color: "#D9825F", pattern: "stripes" },
    { color: "#E8B04B", pattern: "grid" },
    { color: "#5FA6A2", pattern: "dots" },
    { color: "#E2C99B", pattern: "stripes" },
    { color: "#EFA38A", pattern: "gingham" },
  ],
  papers: [
    { base: "#F3E6CF", pattern: { id: "speckle", ink: "#D7BE94" } },
    { base: "#FBF3E3", pattern: { id: "grid", ink: "#E6D6B7" } },
    { base: "#E8F2F0", pattern: { id: "pinstripe", ink: "#BCDAD6" } },
    { base: "#FBEBDC", pattern: { id: "retro", ink: "#EDC3A0", ink2: "#F1D78F" } },
    { base: "#FDF2D9", pattern: { id: "dots", ink: "#EFD08A" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
  cheerful: {
    corner: [
      item("roadCorner", "corner", [0.42, 0.24]),
      item("roadVerge", "foot", [0.36, 0.22], { tilt: 2, ...GROWING }),
      item("roadHills", "band", [1.06, 1.04], { edge: "bottom" }),
      item("roadSignpost", "foot", [0.15, 0.1], { tilt: 2 }),
      item("roadRoute", "band", [0.9, 0.84], { edge: "top" }),
      item("roadPoppy", "foot", [0.12, 0.08], { tilt: 8, ...GROWING }),
    ],
    loose: [
      item("roadCamper", "loose", [0.17, 0.1], { sticker: true, tilt: 4 }),
      item("roadMap", "loose", [0.14, 0.08], { sticker: true, tilt: 8 }),
      item("roadSuitcase", "loose", [0.12, 0.07], { sticker: true, tilt: 6 }),
      item("roadSunset", "loose", [0.12, 0.07], { sticker: true, tilt: 6 }),
      item("roadCompass", "loose", [0.09, 0.055], { sticker: true, tilt: 12 }),
      item("roadHeartPin", "loose", [0.055, 0.035], { sticker: true, tilt: 8 }),
      item("roadCamperPeach", "loose", [0.16, 0.1], { sticker: true, tilt: 4 }),
      item("roadStamp", "loose", [0.09, 0.06], { tilt: 8 }),
      item("roadPostcard", "loose", [0.15, 0.09], { tilt: 6 }),
      item("roadDashArrow", "loose", [0.14, 0.08], { tilt: 10 }),
    ],
  },
  gentle: {
    corner: [
      item("roadVergeMemorial", "foot", [0.34, 0.22], { tilt: 2 }),
      item("roadHills", "band", [1.06, 1.04], { edge: "bottom" }),
      item("roadPoppy", "foot", [0.11, 0.08], { tilt: 6 }),
    ],
    loose: [
      item("roadStamp", "loose", [0.09, 0.06], { tilt: 6 }),
      item("roadPostcard", "loose", [0.14, 0.09], { tilt: 5 }),
      item("roadSunset", "loose", [0.11, 0.07], { tilt: 4 }),
      item("roadCompass", "loose", [0.08, 0.05], { tilt: 8 }),
    ],
  },
};

/** The open road is everywhere: the shared places keep their own accents; the verge comes along in the country. */
const SCENE_KITS: Partial<Record<SceneId, Kit>> = {
  countryside: {
    corner: [item("roadVerge", "foot", [0.36, 0.22], { tilt: 2, ...GROWING }), item("roadHills", "band", [1.06, 1.04], { edge: "bottom" })],
    loose: [item("roadPoppy", "loose", [0.08, 0.05], { tilt: 10, ...GROWING }), item("roadCamper", "loose", [0.16, 0.1], { tilt: 4 })],
  },
  mixed: {
    corner: [item("roadSignpost", "foot", [0.15, 0.1], { tilt: 2 })],
    loose: [item("roadPostcard", "loose", [0.15, 0.09], { tilt: 6 }), item("roadStamp", "loose", [0.09, 0.06], { tilt: 8 })],
  },
};

const SEASON_SPRIGS: Partial<Record<Season, KitItem[]>> = {
  summer: [item("roadPoppy", "loose", [0.08, 0.05], { tilt: 10 }), item("roadSunset", "loose", [0.11, 0.07], { tilt: 6 })],
};

/** The faded road map, laid under the whole page. */
function map(style: ThemeStyle, random: () => number, opacity = 0.85): Shape {
  return laid(ORN.roadMapSheet, style, { cx: 0.5, cy: 0.5, size: 1.04, rotation: random() < 0.5 ? 0 : 90, flip: random() < 0.5, opacity });
}

/** Rolling hills with the road winding through, along the foot of the page. */
function hills(style: ThemeStyle, opacity = 1): Shape {
  const size = 1.06;
  const h = (size * 300) / 1200;
  return laid(ORN.roadHills, style, { cx: 0.5, cy: 1.03 - h / 2, size, opacity });
}

/** The whole page in kraft card. */
function kraft(): PathShape {
  return { kind: "path", cx: 0.5, cy: 0.5, w: 1.02, h: 1.02, rotation: 0, d: rectPath(643, 643), fill: "#F5EAD6", pattern: { id: "speckle", ink: "#DCC59E" } };
}

const BACKGROUNDS: readonly BackgroundRecipe[] = [
  { name: "map", draw: ({ style, random }) => [map(style, random)] },
  { name: "grid", draw: () => [texture({ id: "grid", ink: "#EDE0C6" })] },
  { name: "kraft", draw: () => [kraft()] },
  { name: "hills", fits: ({ scene }) => scene !== "beach" && scene !== "city", draw: ({ style }) => [hills(style, 0.95)] },
  {
    name: "retro",
    draw: ({ random }) => [strip({ edge: random() < 0.5 ? "bottom" : "top", depth: between(random, 0.13, 0.17), fill: "#F8EAD3", pattern: { id: "retro", ink: "#EDBE98", ink2: "#F2D78E" }, cut: "straight", tilt: side(random) * 1.2, random })],
  },
  { name: "pinstripe", draw: ({ style, random }) => [texture({ id: "pinstripe", ink: "#EDE3CE" }), map(style, random, 0.4)] },
];

/* ------------------------------ pages ------------------------------ */

function title(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(map(style, random, 0.9), hills(style));
  const photo = themedPrint({
    photoId: context.meta.coverPhotoId ?? undefined,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.35,
    window: [0.46, 0.42],
    rotation: -2.5,
    polaroid: false,
    tape: "none",
    shape: "stamp",
    fit: true,
  });
  sheet.print(photo);
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 56, baseline: 0.715, nameColor: style.colors.title, outline: true });

  const frame = frameDecorator(sheet, setting);
  if (!memorial) frame.addShrinking(ornament(ORN.roadHeartPin, { cx: photo.cx + photo.w / 2 - 0.01, cy: photo.cy - photo.h / 2 + 0.02, size: 0.07, rotation: 8, sticker: true }, style));
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  tryAround(decorator, ornament(ORN.roadCompass, { cx: 0.13, cy: 0.12, size: 0.11, rotation: -10, ...(memorial ? {} : { sticker: true }) }, style));
  if (!memorial) {
    tryAround(decorator, ornament(ORN.roadCamper, { cx: 0.78, cy: 0.86, size: 0.25, rotation: -2, sticker: true }, style));
    tryAround(decorator, ornament(ORN.roadSunset, { cx: 0.85, cy: 0.42, size: 0.15, rotation: 6, sticker: true }, style));
  } else tryAround(decorator, ornament(ORN.roadVergeMemorial, { cx: 0.8, cy: 0.88, size: 0.3 }, style));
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
  sheet.design.under.push(map(style, random, 0.6));

  const head = stack(0.2, 0.12, 0.76, [
    { text: `chapter ${numberWord(chapter.index + 1).toLowerCase()}`, font: style.fonts.script, size: 32, leading: 38, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 27, leading: 31, color: style.colors.ink, maxLines: 2, gap: 2, align: "center" },
  ]);
  sheet.text(head.block);
  const blurb = stack(head.bottom + 0.018, 0.16, 0.68, [
    // Up to five lines: the longest introduction the book writes, whole.
    { text: chapter.blurb, font: style.fonts.body, size: 10.5, leading: 15.5, color: style.colors.ink, align: "center", maxLines: 5 },
  ], 0.12);
  sheet.text(blurb.block);

  const top = blurb.bottom + 0.03;
  // Under a long introduction the photograph is shorter, and never up over it.
  const heroH = Math.min(0.38, 0.88 - top - 0.04);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.31),
    cy: Math.min(top + 0.2, Math.max(0.66, top + heroH / 2)),
    window: [0.36, heroH],
    rotation: mirror ? 3 : -3,
    polaroid: false,
    tape: "top",
    shape: "stamp",
    fit: true,
  });
  sheet.print(hero);
  sheet.piece(kraftTagBadge({ cx: X(0.71), cy: Math.min(top + 0.1, 0.66), size: 0.36, rotation: mirror ? -5 : 5, facts, style, flip: mirror }));
  sheet.piece(mileMarker({ cx: X(0.62), cy: Math.min(top + 0.29, 0.83), size: 0.085, rotation: 0, style: { ...style, fonts: { ...style.fonts, label: "amatic" } }, number: facts.number }));

  const decorator = sheet.decorator(random, style);
  // The route so far, running in off one side of the page and out the other above the title.
  decorator.add(ornament(ORN.roadRoute, { cx: 0.5, cy: 0.085, size: 0.86, flip: mirror, bleed: true }, style));
  if (!memorial) decorator.addShrinking(ornament(ORN.roadHeartPin, { cx: X(0.86), cy: top + 0.3, size: 0.06, sticker: true }, style), 0.6);
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false, corner: mirror ? 2 : 3 });
  return sheet.design;
}

function closing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(map(style, random, 0.5), laid(ORN.roadSunset, style, { cx: 0.5, cy: 0.42, size: 0.95, opacity: 0.7 }), hills(style));
  const photo = {
    ...themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.38,
      window: [0.5, 0.42],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "thick",
      fit: true,
    }),
    border: style.colors.deep,
  };
  sheet.print(photo);
  closingWords(sheet, context, { baseline: 0.74, bottom: 0.8, paragraph: { font: style.fonts.script, size: 36, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  if (!memorial) tryAround(decorator, ornament(ORN.roadCamper, { cx: 0.8, cy: 0.87, size: 0.22, rotation: -2 }, style));
  tryAround(decorator, ornament(ORN.roadSignpost, { cx: 0.16, cy: 0.85, size: 0.15 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const ROADTRIP_THEME = defineScrapbookTheme({
  id: "roadtrip",
  style: STYLE,
  kits: KITS,
  sceneKits: SCENE_KITS,
  seasonSprigs: SEASON_SPRIGS,
  backgrounds: BACKGROUNDS,
  growsUp: true,
  motif: ORN.roadCamper,
  pages: { title, opener, closing },
  tagline: { cheerful: "every mile, together", memorial: "the long road home", font: "script", size: 26, color: "ink", years: true, yearsColor: "deep" },
  imprint: (memorial) => [memorial ? ORN.roadStamp : ORN.roadCompass, 0.1],
  back: { paper: (style, random) => [map(style, random, 0.8), hills(style, 0.9)], scriptHeading: false, closingFont: "hand" },
  cover: { ground: "map", wreath: { cheerful: ORN.roadRing, memorial: ORN.roadRingMemorial }, topper: { cheerful: ORN.roadHeartPin, memorial: ORN.roadHeartPin }, label: "ticket", portrait: "arch" },
});
