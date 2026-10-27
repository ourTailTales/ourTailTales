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
import { ornamentPolygon, polygonsTouch, textPolygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { rectPath } from "@/lib/book/design/paths";
import { between, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import {
  confetti,
  layered,
  side,
  strip,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { GROWING, item, type Kit } from "@/lib/book/design/themes/kits";
import { luggageTag, ornament, themedPrint } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import { mixHex } from "@/lib/book/palette";

/**
 * Garden Party: soft peonies, daisies, lavender and leafy sprigs; blush, sage, lilac and butter on cream; a floral arch on the title page, a wreath round every opener's photograph and a luggage tag naming the place.
 */

const STYLE: ThemeStyle = {
  id: "garden",
  colors: {
    paper: "#FCF7F2",
    ink: "#3B2A31",
    inkSoft: "#6A4C57",
    title: "#A9475F",
    deep: "#94405A",
    card: "#FFFDF9",
    rule: "#F1D6D3",
    wash: "#F9E3DF",
    soft: "#F4C7C3",
  },
  fonts: {
    display: "fraunces",
    script: "parisienne",
    hand: "playwrite",
    body: "lora",
    bodyItalic: "loraItalic",
    label: "lora",
  },
  handSize: 10.5,
  frames: { single: ["rect", "scallop", "arch", "rounded", "heart"], pair: ["rect", "scallop", "rounded"], hero: ["arch", "scallop", "oval"] },
  card: { ruled: true },
  tint: {
    petal: "#E8A0A4",
    petalLight: "#F4C7C3",
    petalDeep: "#D77A8A",
    lilac: "#B9A3DA",
    lilacDeep: "#8C76BE",
    blue: "#9CB9E3",
    blueDeep: "#6F93CB",
    center: "#F2D27E",
    centerDeep: "#B07D2A",
    white: "#FFFEFA",
    edge: "#D9B9B0",
    berry: "#D77A8A",
    ribbon: "#E8A0A4",
    ribbonDeep: "#B85C70",
    leaf: "#7E9F78",
    leafLight: "#A8BF9A",
    leafDeep: "#5C7D58",
    stem: "#8A6A5E",
    shell: "#E8A0A4",
    shellLight: "#F7D9D2",
    shellDeep: "#C97A86",
    sea: "#B8D4EC",
    seaDeep: "#7FA3CC",
    sand: "#F3E6D8",
    rock: "#A89490",
    sun: "#F2D27E",
    sky: "#E3ECF6",
    fern: "#A8BF9A",
    moss: "#7E9F78",
    mossDeep: "#5C7D58",
    autumn: "#E39A7B",
    autumnDeep: "#B8664F",
    gold: "#F2D27E",
    goldDeep: "#C99A3C",
    bark: "#9B7563",
    barkDeep: "#6B4E44",
    cap: "#D77A8A",
    cream: "#FFF9F1",
    ink: "#6B4A4F",
    accent: "#A9475F",
    pet: "#C8576B",
    paper: "#FCF7F2",
  },
  tapes: [
    { color: "#F4C7C3", pattern: "flowers" },
    { color: "#A8BF9A", pattern: "gingham" },
    { color: "#B9A3DA", pattern: "dots" },
    { color: "#F2D9A0", pattern: "stripes" },
    { color: "#F4C7C3", pattern: "hearts" },
  ],
  papers: [
    { base: "#F8E4E0", pattern: { id: "gingham", ink: "#EDBFB9" } },
    { base: "#EEE8F6", pattern: { id: "dots", ink: "#DCD0EE" } },
    { base: "#F7E7E2", pattern: { id: "pinstripe", ink: "#F0D3CD" } },
    { base: "#EEF3E8", pattern: { id: "gingham", ink: "#D3E2C8" } },
    { base: "#FBEFD6", pattern: { id: "dots", ink: "#F2DDAA" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("bouquet", "corner", [0.44, 0.24]),
        item("bouquetB", "corner", [0.44, 0.24]),
        item("wildflowers", "foot", [0.3, 0.18], { tilt: 6 }),
      ],
      loose: [
        item("peony", "loose", [0.1, 0.06]),
        item("daisy", "loose", [0.085, 0.05]),
        item("forgetMeNots", "loose", [0.09, 0.05]),
        item("butterfly", "loose", [0.08, 0.05], GROWING),
        item("posy", "loose", [0.12, 0.07]),
      ],
    },
    gentle: {
      corner: [item("bouquetMemorial", "corner", [0.42, 0.24]), item("wildflowers", "foot", [0.28, 0.18], { tilt: 6 })],
      loose: [item("forgetMeNots", "loose", [0.09, 0.05]), item("daisy", "loose", [0.08, 0.05]), item("posy", "loose", [0.12, 0.07])],
    },
  };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "ditsy", draw: () => [texture({ id: "ditsy", ink: "#F5E4DF", ink2: "#ffffff" })] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.wash, ORN.washLeaf) },
    {
      name: "gingham-strip",
      draw: ({ style, random }) => [strip({ edge: "top", depth: between(random, 0.15, 0.2), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "scallop", tilt: side(random) * 1.2, random })],
    },
    { name: "petals", draw: ({ style, random }) => [confetti(ORN.gardenPetals, style, random)] },
    { name: "torn-left", draw: ({ style, random }) => layered(style, random, "left", 1, 4) },
  ];

/* ------------------------------ pages ------------------------------ */

function ditsyBackground(): Shape {
  return {
    kind: "path",
    cx: 0.5,
    cy: 0.5,
    w: 1,
    h: 1,
    rotation: 0,
    d: rectPath(630, 630),
    pattern: { id: "ditsy", ink: "#F5E4DF", ink2: "#ffffff" },
  };
}

/* ------------------------------ Garden Party ------------------------------ */

function gardenTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(
    ditsyBackground(),
    wash(ORN.wash, 0.5, 0.39, 0.74, style),
    wash(ORN.washLeaf, 0.17, 0.74, 0.44, style, 12),
  );
  const photoId = context.meta.coverPhotoId ?? undefined;
  const arch = themedPrint({
    photoId,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.375,
    window: [0.37, 0.45],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
  });
  sheet.print(arch);
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 90, baseline: 0.785, nameColor: style.colors.title });

  const frame = frameDecorator(sheet, setting);
  // The bow sits on the arch's crown, its tails clear of the photograph.
  const crown = arch.cy - arch.h / 2;
  for (const lift of [0.012, 0.024, 0.036, 0.05]) {
    if (frame.add(ornament(ORN.bow, { cx: 0.5, cy: crown - lift, size: 0.13 }, style))) break;
  }
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: 0.69, cy: 0.6, size: 0.075, rotation: 12, sticker: true }, style));
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  const corner = memorial ? ORN.bouquetMemorial : ORN.bouquet;
  for (const [cx, cy, size, rotation, flip] of [
    [0.13, 0.66, 0.36, -10, false],
    [0.87, 0.2, 0.3, 160, true],
    [0.9, 0.93, 0.27, -35, true],
  ] as const) {
    tryAround(decorator, ornament(corner === ORN.bouquet && flip ? ORN.bouquetB : corner, { cx, cy, size, rotation, flip, bleed: true }, style));
  }
  if (!memorial) decorator.addShrinking(ornament(ORN.butterfly, { cx: 0.18, cy: 0.21, size: 0.09, rotation: -18 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

function gardenOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial, scene } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.wash, 0.5, 0.62, 0.7, style));

  const head = stack(0.1, 0.1, 0.8, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 40, leading: 46, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 30, leading: 34, color: style.colors.ink, align: "center", maxLines: 2, gap: 2 },
  ]);
  sheet.text(head.block);
  sheet.design.under.push(ornament(ORN.swash, { cx: 0.5, cy: head.bottom + 0.022, size: 0.2 }, style));
  // Up to five lines: the longest introduction the book writes, whole.
  const blurb = stack(head.bottom + 0.045, 0.19, 0.62, [
    { text: chapter.blurb, font: style.fonts.bodyItalic, size: 11.5, leading: 17, color: style.colors.ink, align: "center", maxLines: 5 },
  ]);
  sheet.text(blurb.block);

  // Alternate chapters mirror the composition, so a book of twelve openers
  // is not one opener twelve times.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  // A long introduction pushes the photograph down, and a little smaller
  // where it must, so its wreath still ends above the foot of the page.
  const r = Math.min(0.17, Math.max(0.14, (0.905 - blurb.bottom - 0.06) / 2.2));
  // The wreath reaches further than the photograph (the seaside one's
  // shells furthest of all), so the pair steps down until the ring clears
  // the blurb rather than tucking a shell under its last line.
  const wreathArt = memorial ? ORN.memorial : scene === "beach" || scene === "lake" ? ORN.wreathShells : ORN.garden;
  const wreathSize = (r * 600) / 212;
  const words = textPolygon(blurb.block);
  let cy = Math.max(0.6, blurb.bottom + 0.06 + r);
  while (
    cy < 0.76 &&
    words &&
    polygonsTouch(ornamentPolygon(ornament(wreathArt, { cx: X(0.45), cy, size: wreathSize, flip: mirror }, style)), words, 0.004)
  ) {
    cy += 0.01;
  }
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.45),
    cy,
    window: [r * 2 - 0.022, r * 2 - 0.022],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "oval",
  });
  sheet.print(photo);
  // The wreath rings the photograph (its leaves sit 252 units out on a 600
  // box, the photo at 225), mirrored so its gap stays where the tag hangs.
  sheet.design.over.push(ornament(wreathArt, { cx: photo.cx, cy: photo.cy, size: wreathSize, flip: mirror }, style));

  sheet.piece(luggageTag({ cx: X(0.755), cy: Math.min(0.83, photo.cy + 0.15), w: 0.28, rotation: mirror ? -7 : 7, facts, style }));

  const frame = frameDecorator(sheet, setting);
  frame.addShrinking(ornament(ORN.bow, { cx: X(0.6), cy: Math.min(0.75, photo.cy + 0.08), size: 0.075, rotation: mirror ? 10 : -10, flip: mirror }, style));
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.sparkle, { cx: X(0.83), cy: cy - 0.12, size: 0.06 }, style));
  decorator.addShrinking(ornament(ORN.sparkleLilac, { cx: X(0.15), cy: cy - 0.15, size: 0.045 }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false });
  return sheet.design;
}

function gardenClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(ditsyBackground(), wash(ORN.wash, 0.5, 0.42, 0.66, style, 20));
  const orientation = heroOf(page) ? context.orientationOf(heroOf(page)!) : undefined;
  sheet.print(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.42,
      window: orientation === "landscape" ? [0.5, 0.4] : [0.38, 0.48],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  const words = closingWords(sheet, context, { baseline: 0.82, paragraph: { font: style.fonts.script, size: 40, color: style.colors.title, align: "center" } });
  // The flourish tucks under the line, however many lines it took — or is left out.
  const swash = words.y + words.h + 0.03;
  if (swash < 0.9) sheet.design.under.push(ornament(ORN.swash, { cx: 0.5, cy: swash, size: 0.2 }, style));
  const decorator = sheet.decorator(random, style);
  const corner = memorial ? ORN.bouquetMemorial : ORN.bouquet;
  tryAround(decorator, ornament(corner, { cx: 0.1, cy: 0.92, size: 0.34, rotation: 20, bleed: true }, style));
  tryAround(decorator, ornament(memorial ? corner : ORN.bouquetB, { cx: 0.9, cy: 0.92, size: 0.32, rotation: -30, flip: true, bleed: true }, style));
  decorator.addShrinking(ornament(ORN.forgetMeNots, { cx: 0.5, cy: 0.93, size: 0.08 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const GARDEN_THEME = defineScrapbookTheme({
  id: "garden",
  style: STYLE,
  kits: KITS,
  backgrounds: BACKGROUNDS,
  growsUp: false,
  motif: ORN.peony,
  pages: { title: gardenTitle, opener: gardenOpener, closing: gardenClosing },
  tagline: { cheerful: "a sweet little life, in chapters", memorial: "a sweet life, remembered in chapters", font: "display", size: 17, color: "ink", years: true },
  imprint: (memorial) => [memorial ? ORN.forgetMeNots : ORN.posy, 0.13],
  back: { paper: () => [ditsyBackground()], scriptHeading: true, closingFont: "display" },
  // A garden book ties its bows in the pet's colour, softened.
  petTint: (pet) => ({ ribbon: mixHex(pet, "#ffffff", 0.35), ribbonDeep: mixHex(pet, "#000000", 0.08) }),
  cover: { ground: "ditsy", wreath: { cheerful: ORN.garden, memorial: ORN.memorial }, topper: { cheerful: ORN.bow, memorial: ORN.bow }, label: "scallop", portrait: "arch" },
});
