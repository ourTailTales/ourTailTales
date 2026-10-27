import { fromPt, heroOf, lineAt, nameLines, toPt } from "@/lib/book/design/common";
import { FACES } from "@/lib/book/design/faces";
import { defineScrapbookTheme } from "@/lib/book/design/designs/define";
import {
  Sheet,
  closingWords,
  adornFrame,
  bookScene,
  chapterWord,
  frameDecorator,
  petName,
  placeFacts,
  rootedAt,
  stack,
  titleWords,
  type Setting,
} from "@/lib/book/design/designs/sheet";
import { ORN } from "@/lib/book/design/ornaments";
import {
  between,
  lifespanText,
  type DesignContext,
  type OrnamentShape,
  type PageDesign,
  type Shape,
} from "@/lib/book/design/primitives";
import {
  laid,
  layered,
  side,
  strip,
  texture,
  washes,
  type BackgroundRecipe,
} from "@/lib/book/design/themes/backgrounds";
import { Decorator } from "@/lib/book/design/themes/decorate";
import { FALL, WOODS, item, type Kit } from "@/lib/book/design/themes/kits";
import { ornament, ringWords, themedPrint, trailPass } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { BookPage } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * Cozy Woodland: ferns, pine, mushrooms, acorns and leaves; moss, rust and mustard on topographic paper; a stitched patch, trail passes and wooden signs.
 */

const STYLE: ThemeStyle = {
  id: "woodland",
  colors: {
    paper: "#FAF3E7",
    ink: "#2E3422",
    inkSoft: "#4F5542",
    title: "#9A4027",
    deep: "#56663A",
    card: "#FFF9EF",
    rule: "#E6DDC8",
    wash: "#F1E6D2",
    soft: "#B4BF8E",
  },
  fonts: {
    display: "youngSerif",
    script: "kaushan",
    hand: "kalam",
    body: "alegreya",
    bodyItalic: "alegreyaItalic",
    label: "alegreyaSC",
  },
  handSize: 11,
  frames: { single: ["rect", "deckle", "stamp"], pair: ["rect", "deckle"], hero: ["deckle", "oval"] },
  card: { header: "FIELD NOTES", texture: "grid" },
  tint: {
    petal: "#E39A72",
    petalLight: "#F2C9A6",
    petalDeep: "#C66A43",
    lilac: "#B9A3C9",
    lilacDeep: "#8C6FA0",
    blue: "#9DB5C9",
    blueDeep: "#6A8AA6",
    center: "#DDA645",
    centerDeep: "#A9742A",
    white: "#FFFAF0",
    edge: "#D8C3A8",
    berry: "#A9492F",
    ribbon: "#C66A43",
    ribbonDeep: "#9A4027",
    leaf: "#7C8C4A",
    leafLight: "#B4BF8E",
    leafDeep: "#56663A",
    stem: "#7A5236",
    shell: "#E39A72",
    shellLight: "#F2D3B4",
    shellDeep: "#A9492F",
    sea: "#9CCFC2",
    seaDeep: "#5F9A8E",
    sand: "#E6DDC8",
    rock: "#6E7B80",
    sun: "#DDA645",
    sky: "#DCE6DA",
    fern: "#8FA05A",
    moss: "#7C8C4A",
    mossDeep: "#56663A",
    autumn: "#C66A43",
    autumnDeep: "#A9492F",
    gold: "#DDA645",
    goldDeep: "#C98A2E",
    bark: "#7A5236",
    barkDeep: "#4E3423",
    cap: "#C8423B",
    cream: "#FFF8EC",
    ink: "#2E3422",
    accent: "#9A4027",
    pet: "#C8423B",
    paper: "#FAF3E7",
  },
  tapes: [
    { color: "#DDA645", pattern: "leaves" },
    { color: "#B4BF8E", pattern: "gingham" },
    { color: "#C66A43", pattern: "stripes" },
    { color: "#F1E6D2", pattern: "dots" },
  ],
  papers: [
    { base: "#F1E6D2", pattern: { id: "grid", ink: "#E3D5BC" } },
    { base: "#EEF0E2", pattern: { id: "gingham", ink: "#DCE0C4" } },
    { base: "#F6E9DA", pattern: { id: "pinstripe", ink: "#EBD6BF" } },
  ],
};

const KITS: { cheerful: Kit; gentle: Kit } = {
    cheerful: {
      corner: [
        item("fern", "foot", [0.16, 0.09], { tilt: 22, ...WOODS }),
        item("fernMoss", "foot", [0.16, 0.09], { tilt: 22, ...WOODS }),
        item("fallenLeaves", "corner", [0.24, 0.13], { ...FALL, ...WOODS }),
        item("forestFloorLeft", "foot", [0.4, 0.24], { tilt: 3, ...WOODS }),
      ],
      loose: [
        item("maple", "loose", [0.09, 0.055], FALL),
        item("mapleGold", "loose", [0.085, 0.05], FALL),
        item("oak", "loose", [0.055, 0.035], FALL),
        item("aspen", "loose", [0.055, 0.035], FALL),
        item("acorn", "loose", [0.07, 0.045], { seasons: ["autumn", "winter"] }),
        item("pinecone", "loose", [0.075, 0.045], WOODS),
        item("mushrooms", "loose", [0.1, 0.06], { tilt: 4, ...WOODS, seasons: ["spring", "summer", "autumn"] }),
        item("toadstool", "loose", [0.09, 0.055], { tilt: 4, ...WOODS, seasons: ["spring", "summer", "autumn"] }),
      ],
    },
    gentle: {
      corner: [item("fern", "foot", [0.16, 0.09], { tilt: 22, ...WOODS }), item("fernMoss", "foot", [0.16, 0.09], { tilt: 22, ...WOODS })],
      loose: [item("forgetMeNots", "loose", [0.08, 0.05]), item("acorn", "loose", [0.065, 0.045], { seasons: ["autumn", "winter"] }), item("aspen", "loose", [0.055, 0.035], FALL)],
    },
  };

const BACKGROUNDS: readonly BackgroundRecipe[] = [
    { name: "topo", draw: ({ style, random }) => [laid(random() < 0.5 ? ORN.topo : ORN.topoB, style, { cx: 0.5, cy: 0.5, size: 1.04, rotation: random() < 0.5 ? 0 : 180, opacity: 0.55 })] },
    { name: "grid-strip", draw: ({ style, random }) => [strip({ edge: random() < 0.5 ? "left" : "right", depth: between(random, 0.14, 0.18), fill: style.papers[0]!.base, pattern: style.papers[0]!.pattern, cut: "torn", tilt: side(random) * 1.4, random })] },
    { name: "washes", draw: ({ style, random }) => washes(style, random, ORN.mossWash, ORN.rustWash) },
    { name: "torn-bottom", draw: ({ style, random }) => layered(style, random, "bottom", 2, 1) },
    { name: "pinstripe", draw: () => [texture({ id: "pinstripe", ink: "#F1E6D2", opacity: 0.8 })] },
  ];

/* ------------------------------ pages ------------------------------ */

function topoBackground(style: ThemeStyle, random: () => number, opacity: number): Shape {
  return {
    kind: "ornament",
    art: random() < 0.5 ? ORN.topo : ORN.topoB,
    cx: 0.5,
    cy: 0.5,
    size: 1.04,
    rotation: random() < 0.5 ? 0 : 180,
    tint: style.tint,
    opacity,
    bleed: true,
  };
}

/* ------------------------------ Cozy Woodland ------------------------------ */

/** The terracotta ring a woodland portrait sits in, stitched round with cream. */
function patchRing(sheet: Sheet, style: ThemeStyle, cx: number, cy: number, r: number): void {
  sheet.design.under.push(
    { kind: "circle", cx, cy, r: r + 0.028, fill: style.tint.autumn, shadow: true },
    { kind: "circle", cx, cy, r: r + 0.016, stroke: { color: style.tint.cream, width: 1.8, dash: 4.5 } },
  );
}

function woodlandTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 1));
  const r = 0.235;
  patchRing(sheet, style, 0.5, 0.37, r);
  sheet.print(
    themedPrint({
      photoId: context.meta.coverPhotoId ?? undefined,
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.37,
      window: [r * 2 - 0.022, r * 2 - 0.022],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 62, baseline: 0.765, nameColor: style.colors.ink });
  const years = lifespanText(context.meta);
  const decorator = sheet.decorator(random, style);
  if (years) {
    const sign = ornament(ORN.trailSign, { cx: 0.5, cy: 0.878, size: 0.21 }, style);
    if (decorator.add(sign, 0)) {
      sheet.text(
        lineAt({
          baseline: 0.878 + fromPt(4.2),
          x: 0.4,
          w: 0.19,
          paragraph: { text: years, font: style.fonts.label, size: 11, tracking: 1.5, color: style.tint.cream, align: "center", shrinkTo: 7 },
        }),
      );
    }
  }
  const frame = new Decorator(random, [...sheet.windows(), ...sheet.words()], style.tint);
  const leaves: [string, number, number, number, number][] = [
    [ORN.maple, 0.225, 0.15, 0.1, -30],
    [ORN.oak, 0.17, 0.29, 0.065, 25],
    [ORN.aspen, 0.75, 0.13, 0.07, 35],
    [ORN.mapleGold, 0.79, 0.29, 0.09, 60],
    [ORN.aspen, 0.2, 0.53, 0.06, -60],
    [ORN.oak, 0.79, 0.5, 0.065, 10],
  ];
  // A round patch in the corner, stitched with the name and the year they came.
  const birth = context.meta.birthYear.trim();
  const patch = ornament(bookScene(context) === "beach" ? ORN.patchBeach : ORN.patchMountain, { cx: 0.83, cy: 0.135, size: 0.15, rotation: 10 }, style);
  if (frame.add(patch)) {
    const rPt = toPt((patch.size * 96) / 200);
    // A long name round the foot of the patch is left to the page, where it is printed large.
    const { top, bottom, topSize, bottomSize } = ringWords({
      top: birth ? `EST. ${birth}` : "GOOD COMPANY",
      bottom: petName(context).toUpperCase(),
      font: style.fonts.label,
      rTop: rPt * 0.73,
      rBottom: rPt * 0.86,
      topSize: 7.5,
      bottomSize: 7,
    });
    sheet.arc(
      ...[
        { cx: patch.cx, cy: patch.cy, r: rPt * 0.73, text: top, font: style.fonts.label, size: topSize, tracking: topSize * 0.12, color: style.tint.cream, at: patch.rotation },
        { cx: patch.cx, cy: patch.cy, r: rPt * 0.86, text: bottom, font: style.fonts.label, size: bottomSize, tracking: bottomSize * 0.12, color: style.tint.cream, at: 180 + patch.rotation, bottom: true },
      ].filter((arc) => arc.text.trim().length > 0),
    );
  }
  for (const [art, cx, cy, size, rotation] of leaves) frame.addShrinking(ornament(art, { cx, cy, size, rotation }, style));
  adornFrame(sheet, frame);
  const fresh = sheet.decorator(random, style);
  fresh.add(rootedAt(ORN.fern, [56, 316], { x: 0.13, y: 0.78, size: 0.13, rotation: -30 }, style));
  fresh.add(rootedAt(ORN.fernMoss, [56, 316], { x: 0.19, y: 0.78, size: 0.11, rotation: 5 }, style));
  fresh.add(rootedAt(ORN.fern, [56, 316], { x: 0.87, y: 0.78, size: 0.13, rotation: 30, flip: true }, style));
  fresh.add(rootedAt(ORN.fernMoss, [56, 316], { x: 0.81, y: 0.78, size: 0.11, rotation: -5, flip: true }, style));
  fresh.addShrinking(ornament(ORN.toadstool, { cx: 0.15, cy: 0.8, size: 0.09 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.mushrooms, { cx: 0.22, cy: 0.83, size: 0.065 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.pinecone, { cx: 0.82, cy: 0.8, size: 0.07, rotation: -25 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.acorn, { cx: 0.88, cy: 0.83, size: 0.05, rotation: 15 }, style), 0.5);
  if (!memorial) fresh.addShrinking(ornament(ORN.petHeart, { cx: 0.11, cy: 0.1, size: 0.06, rotation: -12, sticker: true }, style));
  sheet.adorn(fresh);
  sheet.adorn(decorator);
  return sheet.design;
}

const WOOD_PASS: Partial<Record<SceneId, string>> = {
  mountains: "TRAIL PASS",
  forest: "TRAIL PASS",
  snow: "SNOW PASS",
  beach: "DAY PASS",
  lake: "DAY PASS",
  park: "PARK PASS",
  city: "TOWN PASS",
};

function woodlandOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, scene } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 0.8));
  // Alternate chapters mirror the composition, so a book of twelve openers
  // is not one opener twelve times.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const column = mirror ? 0.085 : 0.54;
  const hero = {
    ...themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: X(0.285),
      cy: 0.36,
      window: [0.355, 0.47],
      rotation: mirror ? 2 : -2,
      polaroid: false,
      tape: "none",
    }),
    corners: { color: style.tint.autumn, opacity: 1, size: 0.045 },
  };
  sheet.print(hero);

  const head = stack(0.1, column, 0.38, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 27, leading: 34, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 29, leading: 34, color: style.colors.ink, maxLines: 3, gap: 2 },
  ]);
  sheet.text(head.block);
  const blurbTop = head.bottom + 0.02;
  sheet.text({
    x: column,
    y: blurbTop,
    w: 0.38,
    // Down to just above the trail pass.
    h: Math.max(0.05, 0.515 - blurbTop),
    valign: "top",
    paragraphs: [{ text: chapter.blurb, font: style.fonts.body, size: 12, leading: 18, color: style.colors.ink, fill: true }],
  });
  const species = context.meta.species?.trim().toLowerCase() || "pet";
  sheet.piece(
    trailPass({
      cx: X(0.73),
      cy: 0.615,
      w: 0.37,
      rotation: mirror ? -2 : 2,
      facts,
      kind: WOOD_PASS[scene] ?? "FIELD PASS",
      validFor: `valid for: one very good ${species}`,
      style,
    }),
  );

  // The patch stitched on the print's corner, its scene the chapter's —
  // close enough to read as sewn on, never over the photograph.
  const patchArt = scene === "beach" ? ORN.patchBeach : scene === "lake" ? ORN.patchLake : scene === "forest" ? ORN.patchForest : ORN.patchMountain;
  const frame = frameDecorator(sheet, setting);
  const side = mirror ? -1 : 1;
  const corner = { x: hero.cx + (side * hero.w) / 2, y: hero.cy + hero.h / 2 };
  let patch: OrnamentShape | null = null;
  for (const size of [0.15, 0.135, 0.12]) {
    for (const [dx, dy] of [
      [0.01, -0.03],
      [0.03, -0.01],
      [0.03, 0.02],
      [0.05, 0.0],
      [0.0, 0.04],
      // Below the print, where the pass leaves the corner no room.
      [-0.04, 0.07],
      [-0.1, 0.08],
      [-0.16, 0.08],
    ] as const) {
      const r = size * 0.48;
      const candidate = ornament(patchArt, { cx: corner.x + side * (dx + r * 0.3), cy: corner.y + dy, size, rotation: 8 * side }, style);
      if (frame.add(candidate)) {
        patch = candidate;
        break;
      }
    }
    if (patch) break;
  }
  if (patch) {
    const rPt = toPt((patch.size * 96) / 200);
    const label = (facts.name ?? facts.when).toUpperCase();
    const under = (facts.region?.split(",")[0] ?? facts.year ?? "").toUpperCase();
    // A region too long to share the patch with the place is left to the pass beside it.
    const ring = ringWords({ top: label, bottom: under, font: style.fonts.label, rTop: rPt * 0.73, rBottom: rPt * 0.86, topSize: 8.5, bottomSize: 7.5 });
    const top = ring.topSize;
    const bottom = ring.bottomSize;
    sheet.arc(
      ...[
        { cx: patch.cx, cy: patch.cy, r: rPt * 0.73, text: label, font: style.fonts.label, size: top, tracking: top * 0.12, color: style.tint.cream, at: patch.rotation },
        { cx: patch.cx, cy: patch.cy, r: rPt * 0.86, text: ring.bottom, font: style.fonts.label, size: bottom, tracking: bottom * 0.12, color: style.tint.cream, at: 180 + patch.rotation, bottom: true },
      ].filter((arc) => arc.text.trim().length > 0),
    );
  }
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  if (scene === "mountains" || scene === "forest" || scene === "snow") {
    if (decorator.add(ornament(ORN.elevation, { cx: X(0.73), cy: 0.775, size: 0.36, flip: mirror }, style), 0)) {
      sheet.text(lineAt({ baseline: 0.735, x: mirror ? 0.08 : 0.75, w: 0.17, paragraph: { text: "up we go!", font: style.fonts.hand, size: 13, color: style.colors.title, align: mirror ? "left" : "right" } }));
    }
  } else if (scene === "beach" || scene === "lake") {
    if (decorator.add(ornament(ORN.seaLevel, { cx: X(0.73), cy: 0.78, size: 0.36, flip: mirror }, style), 0)) {
      sheet.text(lineAt({ baseline: 0.745, x: mirror ? 0.08 : 0.75, w: 0.17, paragraph: { text: scene === "beach" ? "sea level!" : "on the water", font: style.fonts.hand, size: 13, color: style.colors.title, align: mirror ? "left" : "right" } }));
    }
  }
  decorator.add({ ...ornament(ORN.forestFloorLeft, { cx: 0.17, cy: 0.86, size: 0.32 }, style), bleed: true });
  decorator.add({ ...ornament(ORN.forestFloorRight, { cx: 0.83, cy: 0.86, size: 0.32 }, style), bleed: true });
  const sign = ornament(ORN.trailSign, { cx: X(0.42), cy: 0.875, size: 0.2, rotation: mirror ? 3 : -3 }, style);
  if (facts.when && decorator.add(sign, 0)) {
    // The date on the board: one line, or a long one on two about its middle.
    const date = nameLines({
      baseline: 0.875 + fromPt(4),
      x: X(0.42) - 0.075,
      w: 0.15,
      rotation: mirror ? 3 : -3,
      oneLine: FACES[style.fonts.hand].minSize,
      leading: 1.02,
      paragraph: { text: facts.when, font: style.fonts.hand, size: 11, color: style.tint.cream, align: "center" },
    });
    const second = date.paragraphs[0]?.maxLines === 2 ? fromPt(date.paragraphs[0].leading! / 2) : 0;
    sheet.text({ ...date, y: date.y + second });
  }
  sheet.adorn(decorator);
  return sheet.design;
}

function woodlandClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 0.9));
  const r = 0.22;
  patchRing(sheet, style, 0.5, 0.41, r);
  sheet.print(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.41,
      window: [r * 2 - 0.022, r * 2 - 0.022],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  closingWords(sheet, context, { baseline: 0.8, paragraph: { font: style.fonts.script, size: 30, color: style.colors.title, align: "center" } });
  const decorator = sheet.decorator(random, style);
  decorator.add({ ...ornament(ORN.forestFloorLeft, { cx: 0.17, cy: 0.87, size: 0.3 }, style), bleed: true });
  decorator.add({ ...ornament(ORN.forestFloorRight, { cx: 0.83, cy: 0.87, size: 0.3 }, style), bleed: true });
  decorator.addShrinking(ornament(ORN.fallenLeaves, { cx: 0.2, cy: 0.14, size: 0.2, rotation: -10 }, style));
  decorator.addShrinking(ornament(ORN.maple, { cx: 0.8, cy: 0.13, size: 0.08, rotation: 25 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

export const WOODLAND_THEME = defineScrapbookTheme({
  id: "woodland",
  style: STYLE,
  kits: KITS,
  backgrounds: BACKGROUNDS,
  growsUp: true,
  motif: ORN.mushrooms,
  pages: { title: woodlandTitle, opener: woodlandOpener, closing: woodlandClosing },
  tagline: { cheerful: "trails, tails & cozy days", memorial: "every trail, together", font: "script", size: 19, color: "title", years: false },
  imprint: () => [ORN.fallenLeaves, 0.17],
  back: { paper: (style, random) => [topoBackground(style, random, 0.9)], scriptHeading: false, closingFont: "hand" },
  cover: { ground: "topo", wreath: null, topper: { cheerful: ORN.patchForest, memorial: ORN.patchForest }, label: "deckle", portrait: "oval" },
});
