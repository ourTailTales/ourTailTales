import { heroOf, lineAt } from "@/lib/book/design/common";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  closingWords,
  adornFrame,
  chapterWord,
  decoratePage,
  frameDecorator,
  petName,
  placeFacts,
  stack,
  strikePostmark,
  titleWords,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ORN } from "@/lib/book/design/ornaments";
import { between, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import {
  gradientTop,
  laid,
  layered,
  side,
  strip,
  texture,
  washes,
  WATER,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { SHORE, item, type Kit } from "@/lib/book/design/themes/kits";
import { admitOne, nothingToSay, ornament, postmark, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import { SAFE } from "@/lib/book/layouts";
import type { BookPage } from "@/types/book";

/**
 * Seaside Summer: shells, sea grass, little waves; coral, seafoam and sand; a postcard snapshot over the shore, "Greetings from" openers with an admit-one ticket and a postmark.
 */

const STYLE: ThemeStyle = {
  id: "seaside",
  colors: {
    paper: "#FBF5EC",
    ink: "#1D3F49",
    inkSoft: "#3D5D66",
    title: "#B04E3B",
    deep: "#2E6E73",
    card: "#FFFCF7",
    rule: "#D3E9E3",
    wash: "#E2F2ED",
    soft: "#A9DCCF",
  },
  fonts: {
    display: "pacifico",
    script: "pacifico",
    hand: "gochi",
    body: "quicksand",
    bodyItalic: "quicksand",
    label: "courierBold",
  },
  handSize: 13,
  frames: { single: ["rect", "stamp", "rounded"], pair: ["rect", "rounded", "stamp"], hero: ["rounded", "stamp"] },
  card: { ruled: true, postcard: true },
  tint: {
    petal: "#E98F7B",
    petalLight: "#F4C9A8",
    petalDeep: "#C9604E",
    lilac: "#A9DCCF",
    lilacDeep: "#5FA99A",
    blue: "#9CCFE0",
    blueDeep: "#4F93A8",
    center: "#F6CB72",
    centerDeep: "#C98A2E",
    white: "#FFFEFA",
    edge: "#E0B8A8",
    berry: "#E0806C",
    ribbon: "#E0806C",
    ribbonDeep: "#B04E3B",
    leaf: "#6C9374",
    leafLight: "#9DBB8C",
    leafDeep: "#4F7A5E",
    stem: "#8A6A5E",
    shell: "#E98F7B",
    shellLight: "#F4C9A8",
    shellDeep: "#C9604E",
    sea: "#A9DCCF",
    seaDeep: "#5FA99A",
    sand: "#F3E2CC",
    rock: "#8A7A72",
    sun: "#F6CB72",
    sky: "#CFE8EA",
    fern: "#9DBB8C",
    moss: "#6C9374",
    mossDeep: "#4F7A5E",
    autumn: "#E0806C",
    autumnDeep: "#B04E3B",
    gold: "#F6CB72",
    goldDeep: "#D9A441",
    bark: "#A07A5A",
    barkDeep: "#6B4E3A",
    cap: "#E0806C",
    cream: "#FFF8EC",
    ink: "#2E6E73",
    accent: "#B04E3B",
    pet: "#E0806C",
    paper: "#FBF5EC",
  },
  tapes: [
    { color: "#A9DCCF", pattern: "waves" },
    { color: "#E0806C", pattern: "stripes" },
    { color: "#F4C9A8", pattern: "dots" },
    { color: "#A9DCCF", pattern: "stripes" },
    { color: "#E0806C", pattern: "grid" },
  ],
  papers: [
    { base: "#FFFFFF", pattern: { id: "cabana", ink: "#CDEBE3" } },
    { base: "#E2F2ED", pattern: { id: "dots", ink: "#C3E4DA" } },
    { base: "#FDF0E6", pattern: { id: "stripes", ink: "#F8DCCB" } },
    { base: "#F3E2CC", pattern: { id: "waves", ink: "#E8D2B4" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("seaGrass", "foot", [0.3, 0.16], { tilt: 4, ...SHORE }),
        item("shells", "corner", [0.26, 0.14], SHORE),
        item("seaGrassSmall", "foot", [0.22, 0.13], { tilt: 4, ...SHORE }),
      ],
      loose: [
        item("scallop", "loose", [0.09, 0.055], SHORE),
        item("starfish", "loose", [0.085, 0.05], SHORE),
        item("auger", "loose", [0.075, 0.045], SHORE),
        item("sandDollar", "loose", [0.07, 0.045], SHORE),
        item("sun", "loose", [0.1, 0.06]),
        item("sailboat", "loose", [0.09, 0.055], { tilt: 3, ...SHORE }),
        item("gulls", "loose", [0.1, 0.06], { tilt: 5, ...SHORE }),
      ],
    },
    gentle: {
      corner: [item("seaGrass", "foot", [0.3, 0.16], { tilt: 4, ...SHORE }), item("shells", "corner", [0.24, 0.14], SHORE)],
      loose: [item("scallop", "loose", [0.08, 0.05], SHORE), item("sandDollar", "loose", [0.07, 0.045], SHORE), item("forgetMeNots", "loose", [0.08, 0.05])],
    },
  };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "sky", draw: ({ style }) => [gradientTop("#D9EFEF", style.colors.paper, 0.46)] },
    {
      name: "cabana-strip",
      draw: ({ style, random }) => [strip({ edge: "bottom", depth: between(random, 0.15, 0.19), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "scallop", tilt: side(random) * 1, random })],
    },
    { name: "dots", draw: () => [texture({ id: "dots", ink: "#E3F1EC", scale: 1.6 })] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.seaWash, ORN.sandWash) },
    { name: "torn-sand", draw: ({ style, random }) => layered(style, random, "bottom", 3, 1) },
    {
      name: "waves",
      fits: ({ scene }) => WATER.includes(scene),
      draw: ({ style, random }) => [gradientTop("#E4F3F0", style.colors.paper, 0.3), laid(ORN.waveBand, style, { cx: 0.5, cy: 0.97, size: 1.06, opacity: 0.55, flip: random() < 0.5 })],
    },
  ];

/* ------------------------------ pages ------------------------------ */

function sky(style: ThemeStyle, height: number): Shape {
  return { kind: "gradient", x: 0, y: 0, w: 1, h: height, from: "#D9EFEF", to: style.colors.paper };
}

/* ------------------------------ Seaside Summer ------------------------------ */

function shore(style: ThemeStyle, top: number): Shape {
  const size = 1.04;
  const h = (size * 340) / 1200;
  return { kind: "ornament", art: ORN.shore, cx: 0.5, cy: top + h / 2, size, rotation: 0, tint: style.tint, bleed: true };
}

function seasideTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.56), shore(style, 0.72));
  sheet.print({
    ...themedPrint({
      photoId: context.meta.coverPhotoId ?? undefined,
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.355,
      window: [0.5, 0.42],
      rotation: -2.5,
      polaroid: false,
      tape: "none",
      shape: "rounded",
    }),
    radius: 0.014,
    side: 0.016,
    bottom: 0.016,
  });
  titleWords(sheet, context, setting, {
    nameFont: style.fonts.display,
    nameSize: 70,
    baseline: 0.715,
    nameColor: style.tint.shell,
    outline: true,
    shadow: style.colors.deep,
  });

  const frame = frameDecorator(sheet, setting);
  for (const [cx, cy] of [
    [0.8, 0.14],
    [0.82, 0.16],
    [0.84, 0.18],
  ] as const) {
    if (frame.add(ornament(ORN.stampLabelled, { cx, cy, size: 0.14, rotation: 7 }, style))) break;
  }
  if (!memorial) {
    for (const [cx, cy] of [
      [0.79, 0.52],
      [0.81, 0.48],
      [0.83, 0.44],
    ] as const) {
      if (frame.add(ornament(ORN.petHeart, { cx, cy, size: 0.07, rotation: 10, sticker: true }, style))) break;
    }
  }
  adornFrame(sheet, frame);
  const firstPlace = (context.chapters ?? []).map(placeFacts).find((facts) => facts.region || facts.name);
  strikePostmark(
    sheet,
    [
      { cx: 0.17, cy: 0.6 },
      { cx: 0.16, cy: 0.64 },
      { cx: 0.84, cy: 0.62 },
    ],
    (at) =>
      postmark({
        ...at,
        r: 0.058,
        rotation: -10,
        top: petName(context),
        bottom: firstPlace?.region?.split(",")[0] ?? firstPlace?.name ?? "WITH LOVE",
        middle: context.meta.birthYear.trim() ? ["EST.", context.meta.birthYear.trim()] : ["", ""],
        color: style.colors.deep,
        font: style.fonts.label,
        style,
        lines: false,
      }),
  );

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.sun, { cx: 0.13, cy: 0.125, size: 0.12 }, style));
  decorator.addShrinking(ornament(ORN.gulls, { cx: 0.85, cy: 0.56, size: 0.11 }, style));
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, 2);
  decorator.corner({ art: ORN.seaGrassSmall, spot: "foot", size: [0.22, 0.12], tilt: 4 }, 3);
  for (const [art, cx, cy, size, rotation] of [
    [ORN.scallop, 0.27, 0.905, 0.085, -15],
    [ORN.starfish, 0.72, 0.9, 0.08, 20],
    [ORN.auger, 0.19, 0.915, 0.06, 30],
    [ORN.sandDollar, 0.37, 0.915, 0.05, 10],
  ] as const) {
    decorator.addShrinking(ornament(art, { cx, cy, size, rotation }, style), 0.55);
  }
  sheet.adorn(decorator);
  return sheet.design;
}

function seasideOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.46), shore(style, 0.835));

  sheet.text(
    lineAt({
      baseline: 0.105,
      x: 0.12,
      paragraph: { text: chapterWord(chapter).toUpperCase(), font: style.fonts.label, size: 10, tracking: 3, color: style.colors.deep, align: "center" },
    }),
  );
  sheet.text(
    lineAt({
      baseline: 0.172,
      x: 0.12,
      paragraph: { text: facts.name ? "Greetings from" : chapter.title, font: style.fonts.display, size: 30, shrinkTo: 16, color: style.colors.title, align: "center" },
    }),
  );
  // The big postcard letters say where, or else when; a chapter with
  // neither leaves the sky to the title above it rather than print nothing.
  if (!nothingToSay(facts)) sheet.text(
    lineAt({
      baseline: 0.29,
      x: SAFE + 0.012,
      paragraph: {
        text: (facts.name ?? facts.when).toUpperCase(),
        font: "alfaSlab",
        size: 66,
        shrinkTo: 22,
        tracking: 1.5,
        color: "#7CC4B4",
        align: "center",
        outline: { color: "#ffffff", width: 2.6 },
        shadow: { dx: 3, dy: 3, color: style.tint.shell },
      },
    }),
  );

  // Alternate chapters mirror the composition.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.27),
    cy: 0.585,
    window: [0.31, 0.32],
    rotation: mirror ? 4 : -4,
    polaroid: true,
    tape: "top",
  });
  sheet.print(hero);
  sheet.piece(admitOne({ cx: X(0.7), cy: 0.47, w: 0.4, rotation: mirror ? -2.5 : 2.5, facts, title: chapter.title, style }));
  sheet.text(
    stack(0.585, mirror ? 0.205 : 0.505, 0.29, [
      { text: chapter.blurb, font: style.fonts.body, size: 11, leading: 17.5, color: style.colors.ink, maxLines: 9 },
    ], 0.24).block,
  );
  // The postmark is struck by the print's top corner, never across its photograph or the words.
  const top = hero.cy - hero.h / 2;
  // A postmark with no place and no date on it would be an empty ring.
  if (!nothingToSay(facts)) strikePostmark(
    sheet,
    [
      { cx: hero.cx - hero.w / 2 + 0.01, cy: top - 0.045 },
      { cx: hero.cx - hero.w / 2 + 0.03, cy: top - 0.06 },
      { cx: hero.cx + hero.w / 2 + 0.045, cy: top - 0.03 },
      { cx: hero.cx + hero.w / 2 + 0.06, cy: top - 0.05 },
    ],
    (at) =>
      postmark({
        ...at,
        r: 0.052,
        rotation: -8,
        top: facts.name ?? facts.when,
        bottom: facts.region?.split(",")[0] ?? facts.year ?? "",
        middle: facts.month ? (facts.month.split(" ") as [string, string]) : ["", ""],
        color: style.colors.deep,
        font: style.fonts.label,
        style,
        lines: false,
      }),
  );

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.stamp, { cx: X(0.86), cy: 0.71, size: 0.11, rotation: mirror ? -8 : 8 }, style));
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, mirror ? 3 : 2);
  for (const [art, cx, cy, size, rotation] of [
    [ORN.scallop, 0.6, 0.915, 0.07, -10],
    [ORN.starfish, 0.69, 0.925, 0.055, 20],
    [ORN.auger, 0.77, 0.915, 0.055, 40],
  ] as const) {
    decorator.addShrinking(ornament(art, { cx: X(cx), cy, size, rotation }, style), 0.55);
  }
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 0, loose: 1, sticker: false });
  return sheet.design;
}

function seasideClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.5), shore(style, 0.78));
  const orientation = heroOf(page) ? context.orientationOf(heroOf(page)!) : undefined;
  sheet.print({
    ...themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.4,
      window: orientation === "portrait" ? [0.38, 0.48] : [0.52, 0.4],
      rotation: 2,
      polaroid: false,
      tape: "top",
      shape: "rounded",
    }),
    radius: 0.014,
  });
  closingWords(sheet, context, {
    baseline: 0.755,
    // A long line stays on the sand-coloured sky, above the waves.
    bottom: 0.772,
    paragraph: {
      font: style.fonts.display,
      size: 34,
      color: style.tint.shell,
      align: "center",
      outline: { color: "#ffffff", width: 3.5 },
      shadow: { dx: 2.5, dy: 2.5, color: style.colors.deep },
    },
  });
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, 2);
  decorator.corner({ art: ORN.seaGrassSmall, spot: "foot", size: [0.2, 0.12], tilt: 4 }, 3);
  decorator.addShrinking(ornament(ORN.scallop, { cx: 0.4, cy: 0.905, size: 0.075, rotation: -12 }, style), 0.55);
  decorator.addShrinking(ornament(ORN.starfish, { cx: 0.58, cy: 0.91, size: 0.065, rotation: 18 }, style), 0.55);
  decorator.addShrinking(ornament(ORN.sun, { cx: 0.14, cy: 0.13, size: 0.1 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const SEASIDE_THEME = defineScrapbookTheme({
  id: "seaside",
  style: STYLE,
  kits: KITS,
  backgrounds: BACKGROUNDS,
  growsUp: true,
  motif: ORN.shells,
  pages: { title: seasideTitle, opener: seasideOpener, closing: seasideClosing },
  tagline: { cheerful: "salty kisses & sandy paws", memorial: "always by the sea", font: "hand", size: 19, color: "ink", years: true, yearsColor: "deep" },
  imprint: () => [ORN.shells, 0.17],
  back: { paper: (style) => [sky(style, 0.5)], scriptHeading: false, closingFont: "hand" },
  cover: { ground: "sky", wreath: { cheerful: ORN.wreathShells, memorial: ORN.wreathShells }, topper: { cheerful: ORN.starfish, memorial: ORN.scallop }, label: "ticket", portrait: "arch" },
});
