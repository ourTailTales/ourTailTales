import { toPt } from "@/lib/book/design/common";
import { ornamentHeight, ornamentPolygon, polygonBounds, printPolygon } from "@/lib/book/design/geometry";
import { archPath, decklePath, ellipsePath, rectPath } from "@/lib/book/design/paths";
import { between, flatPrint, seededRandom, type DesignContext, type OrnamentShape, type PageDesign, type PathShape, type Print, type Shape } from "@/lib/book/design/primitives";
import { Sheet, adornFrame, decoratePage, frameDecorator, tryAround } from "@/lib/book/design/designs/sheet";
import { Decorator, type CornerIndex } from "@/lib/book/design/themes/decorate";
import { STICKERS, type KitItem } from "@/lib/book/design/themes/kits";
import { ornament, paperSheet, themedPrint } from "@/lib/book/design/themes/pieces";
import { coverTexture, nameFace, type CoverDress } from "@/lib/book/design/covers/dress";
import { WORDS_EDGE, label, safeCrop, subjectZone, tapeEnds, titleLines, type TitleLines } from "@/lib/book/design/covers/parts";
import { aspectOf, collagePhotos, coverPhotoOf, initialOf, windowFor } from "@/lib/book/design/covers/photos";

/**
 * The cover styles in a scrapbook theme: five compositions, each dressed in
 * the theme's paper, type, tape, flowers and frames (`dress.ts`). The
 * theme's own cover — its "Classic" — is its title composition, drawn by
 * the theme (`designs/scrapbook.ts`).
 *
 * Every one keeps to the rules every page keeps: nothing over the pet's
 * face or over a word, words half an inch inside the trim, the name as
 * large as its room allows and never cut, a memorial book gentler — the
 * theme's gentle set, no stickers.
 */

/* ------------------------------ shared ------------------------------ */

function grounded(dress: CoverDress): Sheet {
  const sheet = new Sheet(dress.style.colors.paper);
  sheet.design.under.push(...dress.ground());
  return sheet;
}

/** The name, the theme's line under it and the years, in the room given. */
function nameIn(
  dress: CoverDress,
  args: {
    top: number;
    bottom: number;
    size: number;
    lettering: "script" | "display";
    x?: number;
    w?: number;
    tagline?: boolean;
    years?: boolean;
    valign?: "middle" | "top" | "bottom";
    color?: string;
  },
): TitleLines {
  const { style } = dress;
  const x = args.x ?? WORDS_EDGE;
  const tagline = args.tagline === false ? null : dress.tagline;
  return titleLines({
    name: dress.name,
    face: nameFace(dress, args.lettering),
    size: args.size,
    color: args.color ?? style.colors.title,
    x,
    w: args.w ?? 1 - x * 2,
    top: args.top,
    bottom: args.bottom,
    valign: args.valign,
    tagline: tagline ? { ...tagline, size: Math.min(tagline.size, 19) } : null,
    years: args.years !== false && dress.years ? { text: dress.years, font: style.fonts.label, size: 10, tracking: 3, color: style.colors.inkSoft } : null,
  });
}

/**
 * The theme's flowers for a corner of a composition, the gentle ones for a
 * memorial book: its corner sprays first (never one with a sky in it), then
 * what grows up from the ground — grass, ferns, cacti.
 */
function cornerPieces(dress: CoverDress): KitItem[] {
  const sprays = dress.kit.corner.filter((item) => item.spot === "corner" && !item.edge);
  const growing = dress.kit.corner.filter((item) => item.spot === "foot");
  return [...sprays, ...growing];
}

/**
 * A piece tucked in at one side of something: a spray turned in towards it
 * from the outside, or — for what grows up from the ground — standing
 * upright with its root at `foot`.
 */
function tucked(item: KitItem, side: -1 | 1, at: { cx: number; cy: number; foot: number; size: number; bleed?: boolean }, style: CoverDress["style"]): OrnamentShape {
  if (item.spot === "corner") {
    return ornament(item.art, { cx: at.cx, cy: at.cy, size: at.size, rotation: side < 0 ? -18 : 160, flip: side > 0, bleed: at.bleed }, style);
  }
  const size = Math.min(at.size, item.size[0] * 1.25);
  const h = ornamentHeight({ art: item.art, size });
  return ornament(item.art, { cx: at.cx, cy: at.foot - h / 2, size, rotation: side * 3, flip: side > 0, bleed: at.bleed }, style);
}

function stickerFor(dress: CoverDress): KitItem | null {
  return dress.memorial ? null : STICKERS.petHeart;
}

/* ------------------------------ Snapshot ------------------------------ */

/**
 * One big polaroid, tilted and taped at its corners over a scrap of the
 * theme's patterned paper, the years written on its foot; the name in the
 * theme's script under it; a corner of flowers and a few of the theme's
 * stickers in the room left.
 */
export function snapshotCover(dress: CoverDress, context: DesignContext): PageDesign {
  const { style, random, memorial } = dress;
  const sheet = grounded(dress);
  const photoId = coverPhotoOf(context);
  const [w, h] = windowFor(aspectOf(context, photoId), [0.56, 0.5], 0.8, 1.32);
  const side = 0.022;
  const foot = side * 3.7;
  const tall = h + side + foot;
  const print: Print = {
    ...themedPrint({
      photoId,
      context,
      style,
      random,
      cx: 0.5 + between(random, -0.01, 0.01),
      cy: 0.075 + tall / 2,
      window: [w, h],
      rotation: -3.2,
      polaroid: true,
      tape: "corners",
      shape: "rect",
      caption: dress.years || null,
    }),
    ...safeCrop(context, photoId),
  };
  const scrap = paperSheet({
    box: { cx: print.cx + 0.014, cy: print.cy + 0.012, w: print.w + 0.075, h: print.h + 0.065, rotation: 2.6 },
    style,
    random,
    edge: dress.dressing?.label === "deckle" ? "deckle" : "scallop",
    paper: style.papers[1 % style.papers.length],
  });
  sheet.design.under.push(scrap);
  sheet.print(print);
  const below = polygonBounds(printPolygon(print)).maxY;
  sheet.text(...nameIn(dress, { top: below + 0.03, bottom: 0.94, size: 82, lettering: "script", years: false }).blocks);
  decoratePage(sheet, dress.setting!, { corners: memorial ? 1 : 2, loose: memorial ? 1 : 3, sticker: !memorial, corner: 1 });
  return sheet.design;
}

/* ------------------------------ Full photo ------------------------------ */

/**
 * The cover photograph edge to edge, and across its foot a torn band of the
 * theme's card over a strip of its patterned paper, carrying the name, the
 * theme's line and the years; the theme's flowers tucked in at the band's
 * two ends, a sticker on its corner. Nothing comes near the middle of the
 * photograph, where the pet is.
 */
export function fullPhotoCover(dress: CoverDress, context: DesignContext): PageDesign {
  const { style, random, memorial } = dress;
  const sheet = new Sheet(style.colors.paper);
  const photoId = coverPhotoOf(context);
  const print: Print = { ...flatPrint({ x: 0, y: 0, w: 1, h: 1 }, photoId), edgeToEdge: true, ...safeCrop(context, photoId) };
  sheet.design.prints.push(print);

  const words = nameIn(dress, { top: 0.72, bottom: 0.915, size: 84, lettering: "script", w: 0.8, x: 0.1 });
  const top = words.top - 0.034;
  const bottom = words.bottom + 0.03;
  const band = { cx: 0.5, cy: (top + bottom) / 2, w: 1.24, h: bottom - top, rotation: -1.2 };
  const paper = style.papers[0]!;
  const strip: PathShape = {
    kind: "path",
    ...band,
    cy: band.cy - 0.016,
    h: band.h + 0.026,
    rotation: 0.8,
    d: decklePath(toPt(band.w), toPt(band.h + 0.026), 3.2, random),
    fill: paper.base,
    pattern: paper.pattern,
    shadow: true,
  };
  const card = label({ box: band, edge: "deckle", fill: style.colors.card, random });
  sheet.design.over.push(strip, card);
  sheet.text(...words.blocks);

  // Ornaments keep off the pet and off the words; the band itself is theirs to tuck into.
  const decorator = new Decorator(random, [subjectZone(print), ...sheet.words()], style.tint);
  const pieces = cornerPieces(dress);
  const first = pieces[0];
  const second = pieces[1] ?? pieces[0];
  if (first) tryAround(decorator, tucked(first, -1, { cx: 0.07, cy: top + 0.01, foot: bottom + 0.01, size: 0.34, bleed: true }, style));
  if (second) tryAround(decorator, tucked(second, 1, { cx: 0.93, cy: bottom - 0.005, foot: bottom + 0.01, size: 0.32, bleed: true }, style));
  const sticker = stickerFor(dress);
  if (sticker) decorator.addShrinking(ornament(sticker.art, { cx: 0.78, cy: top - 0.025, size: 0.075, rotation: 12, sticker: true }, style));
  if (!memorial) {
    const loose = dress.kit.loose[0];
    if (loose) decorator.addShrinking(ornament(loose.art, { cx: 0.22, cy: top - 0.03, size: 0.08, rotation: -10 }, style), 0.5);
  }
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ Collage ------------------------------ */

type Cell = { x: number; y: number; w: number; h: number; tilt: number };

/** Where three, four or five photographs lie, loosely, above the label. */
const COLLAGE: Record<3 | 4 | 5, Cell[]> = {
  3: [
    { x: 0.07, y: 0.07, w: 0.5, h: 0.6, tilt: -2.6 },
    { x: 0.55, y: 0.06, w: 0.38, h: 0.3, tilt: 3 },
    { x: 0.55, y: 0.37, w: 0.38, h: 0.3, tilt: -1.8 },
  ],
  4: [
    { x: 0.07, y: 0.06, w: 0.44, h: 0.32, tilt: -3 },
    { x: 0.5, y: 0.08, w: 0.43, h: 0.3, tilt: 2.4 },
    { x: 0.08, y: 0.39, w: 0.42, h: 0.3, tilt: 2 },
    { x: 0.5, y: 0.4, w: 0.43, h: 0.3, tilt: -2.6 },
  ],
  5: [
    { x: 0.06, y: 0.06, w: 0.32, h: 0.3, tilt: -3 },
    { x: 0.36, y: 0.08, w: 0.3, h: 0.28, tilt: 2.2 },
    { x: 0.64, y: 0.06, w: 0.3, h: 0.3, tilt: -1.6 },
    { x: 0.1, y: 0.38, w: 0.4, h: 0.31, tilt: 2.4 },
    { x: 0.5, y: 0.39, w: 0.4, h: 0.3, tilt: -2.8 },
  ],
};

/**
 * A few of the book's best photographs — what its chapters open on, never
 * the cover photograph — scattered and taped over the theme's paper, each a
 * little turned, a scrap of patterned paper under one or two; the name on a
 * label of the theme's card taped across the foot.
 */
export function collageCover(dress: CoverDress, context: DesignContext): PageDesign {
  const { style, random, memorial } = dress;
  const sheet = grounded(dress);
  const ids = collagePhotos(context);
  if (ids.length < 2) return snapshotCover(dress, context);
  const cells = COLLAGE[Math.min(5, Math.max(3, ids.length)) as 3 | 4 | 5];
  const tapes = ["top", "corners", "diagonal", "top", "corners"] as const;
  const prints = cells.slice(0, ids.length).map((cell, index) => {
    const photoId = ids[index];
    const side = 0.016;
    const [w, h] = windowFor(aspectOf(context, photoId), [cell.w - side * 2 - 0.02, cell.h - side * 2 - 0.02], 0.72, 1.45);
    return {
      ...themedPrint({
        photoId,
        context,
        style,
        random,
        cx: cell.x + cell.w / 2 + between(random, -0.008, 0.008),
        cy: cell.y + cell.h / 2 + between(random, -0.006, 0.006),
        window: [w, h],
        rotation: cell.tilt,
        polaroid: false,
        tape: tapes[index % tapes.length],
        shape: "rect",
      }),
      ...safeCrop(context, photoId),
    } satisfies Print;
  });
  // Patterned paper under two of them, set off the other way.
  for (const [index, print] of prints.entries()) {
    if (index % 3 !== 0) continue;
    sheet.design.under.push(
      paperSheet({
        box: { cx: print.cx + 0.012, cy: print.cy + 0.01, w: print.w + 0.05, h: print.h + 0.045, rotation: -print.rotation * 1.4 },
        style,
        random,
        edge: index === 0 ? "scallop" : "deckle",
        paper: style.papers[(index + 2) % style.papers.length],
      }),
    );
  }
  for (const print of prints) sheet.print(print);

  const below = Math.max(...prints.map((print) => polygonBounds(printPolygon(print)).maxY));
  const words = nameIn(dress, { top: below + 0.05, bottom: 0.915, size: 74, lettering: "script", x: 0.15, w: 0.7, years: true });
  const padX = 0.05;
  const box = {
    cx: 0.5,
    cy: (words.top + words.bottom) / 2,
    w: Math.min(0.84, Math.max(0.5, words.width + padX * 2)),
    h: words.bottom - words.top + 0.05,
    rotation: -1.4,
  };
  const edge = dress.dressing?.label ?? "rounded";
  sheet.piece({
    under: [label({ box, edge, fill: style.colors.card, random })],
    over: tapeEnds(box, style, random),
    blocks: [],
  });
  sheet.text(...words.blocks);
  decoratePage(sheet, dress.setting!, { corners: memorial ? 1 : 2, loose: memorial ? 0 : 2, sticker: !memorial, corner: 2 });
  return sheet.design;
}

/* ------------------------------ Portrait ------------------------------ */

/**
 * A tall portrait — an arch or an oval, as the theme frames — on a mat of
 * its patterned paper edged in a fine stitched line, the theme's own piece
 * on its crown and its flowers gathered at its foot; the name in the
 * theme's script below.
 */
export function portraitCover(dress: CoverDress, context: DesignContext): PageDesign {
  const { style, random, memorial } = dress;
  const sheet = grounded(dress);
  const photoId = coverPhotoOf(context);
  const oval = dress.dressing?.portrait === "oval";
  const shape = oval ? "oval" : "arch";
  // Tall, whatever the photograph: a portrait frame is a portrait.
  const [w, h] = oval ? [0.42, 0.54] : [0.44, 0.55];
  const cx = 0.5;
  const cy = 0.38;
  const matW = w + 0.12;
  const matH = h + 0.12;
  const paper = style.papers[1 % style.papers.length]!;
  const outline = (mw: number, mh: number) => (oval ? ellipsePath(toPt(mw) / 2, toPt(mh) / 2, toPt(mw) / 2, toPt(mh) / 2) : archPath(toPt(mw), toPt(mh), 14));
  const mat: PathShape = { kind: "path", cx, cy, w: matW, h: matH, rotation: 0, d: outline(matW, matH), fill: paper.base, pattern: paper.pattern, shadow: true };
  const stitch: PathShape = {
    kind: "path",
    cx,
    cy,
    w: matW - 0.028,
    h: matH - 0.028,
    rotation: 0,
    d: outline(matW - 0.028, matH - 0.028),
    stroke: { color: style.colors.deep, width: 0.9, opacity: 0.55, dash: [4, 3] },
  };
  sheet.design.under.push(mat, stitch);
  const print: Print = {
    ...themedPrint({ photoId, context, style, random, cx, cy, window: [w, h], rotation: 0, polaroid: false, tape: "none", shape }),
    ...safeCrop(context, photoId),
  };
  sheet.print(print);
  const matBottom = cy + matH / 2;
  sheet.text(...nameIn(dress, { top: matBottom + 0.035, bottom: 0.94, size: 80, lettering: "script" }).blocks);

  // The crown, then the flowers at the foot of the mat, either side.
  const frame = frameDecorator(sheet, dress.setting!);
  const topper = dress.dressing?.topper[memorial ? "memorial" : "cheerful"];
  if (topper) {
    const crown = cy - matH / 2;
    for (const lift of [0, 0.012, 0.026]) {
      if (frame.add(ornament(topper, { cx, cy: crown - lift, size: 0.12 }, style))) break;
    }
  }
  adornFrame(sheet, frame);
  const decorator = sheet.decorator(random, style);
  const pieces = cornerPieces(dress);
  const left = pieces[0];
  const right = pieces[1] ?? pieces[0];
  if (left) tryAround(decorator, tucked(left, -1, { cx: cx - matW / 2 + 0.01, cy: matBottom - 0.05, foot: matBottom + 0.01, size: 0.3 }, style));
  if (right) tryAround(decorator, tucked(right, 1, { cx: cx + matW / 2 - 0.01, cy: matBottom - 0.05, foot: matBottom + 0.01, size: 0.28 }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, dress.setting!, { corners: 1, loose: memorial ? 0 : 2, sticker: !memorial, corner: 1 });
  return sheet.design;
}

/* ------------------------------ Monogram ------------------------------ */

/**
 * The theme's patterned paper over the whole board, and on it a plate of
 * its card: the photograph as a small round medallion at its head — in the
 * theme's wreath where it has one — the pet's initial set large in the
 * theme's script, and their name, line and years under it.
 */
export function monogramCover(dress: CoverDress, context: DesignContext): PageDesign {
  const { style, random, memorial } = dress;
  const sheet = new Sheet(style.colors.paper);
  const photoId = coverPhotoOf(context);
  const plate = { cx: 0.5, cy: 0.555, w: 0.7, h: 0.73, rotation: 0 };
  sheet.design.under.push(...monogramGround(dress, plate.h, plate));

  const d = 0.2;
  const medallionY = plate.cy - plate.h / 2 - 0.005;
  const print: Print = {
    ...themedPrint({ photoId, context, style, random, cx: 0.5, cy: medallionY, window: [d, d], rotation: 0, polaroid: false, tape: "none", shape: "circle" }),
    ...safeCrop(context, photoId),
  };
  sheet.print(print);
  const wreath = dress.dressing?.wreath?.[memorial ? "memorial" : "cheerful"];
  let ringBottom = print.cy + print.h / 2;
  if (wreath) {
    const ring: OrnamentShape = ornament(wreath, { cx: print.cx, cy: print.cy, size: (print.w / 2) * (600 / 212) }, style);
    sheet.design.over.push(ring);
    sheet.blocks.push(ornamentPolygon(ring));
    ringBottom = polygonBounds(ornamentPolygon(ring)).maxY;
  } else {
    sheet.design.under.push({ kind: "circle", cx: print.cx, cy: print.cy, r: print.w / 2 + 0.014, stroke: { color: style.colors.deep, width: 1, opacity: 0.6, dash: 3 } });
  }

  const initial = initialOf(dress.name, style.fonts.script);
  const words = nameIn(dress, { top: 0.715, bottom: plate.cy + plate.h / 2 - 0.035, size: 46, lettering: "display", x: 0.19, w: 0.62, valign: "top" });
  if (initial) {
    const top = ringBottom + 0.008;
    const letter = titleLines({ name: initial, face: style.fonts.script, size: 320, color: style.colors.title, x: 0.26, w: 0.48, top, bottom: words.top - 0.008 });
    sheet.text(...letter.blocks);
  }
  sheet.text(...words.blocks);

  const decorator = sheet.decorator(random, style);
  const pieces = cornerPieces(dress);
  const corners: [CornerIndex, KitItem | undefined][] = [
    [0, pieces[0]],
    [3, pieces[1] ?? pieces[0]],
  ];
  for (const [corner, item] of corners) if (item) decorator.corner(item, corner);
  if (!memorial && dress.kit.loose[0]) decorator.loose({ ...dress.kit.loose[0], size: [0.08, 0.05] });
  sheet.adorn(decorator);
  return sheet.design;
}

/**
 * A monogram's ground: the theme's patterned paper over the whole board and
 * a plate of its card, cut its way, with a fine rule inside its edge.
 */
export function monogramGround(dress: CoverDress, h: number, at?: { cx: number; cy: number; w: number }): Shape[] {
  const { style } = dress;
  const plate = { cx: at?.cx ?? 0.5, cy: at?.cy ?? 0.5, w: at?.w ?? 0.86, h, rotation: 0 };
  const random = seededRandom(`${dress.theme}:plate`);
  const edge = dress.dressing?.label ?? "rounded";
  const card = label({ box: plate, edge, fill: style.colors.card, random });
  if (edge === "cloud") return [coverTexture(style.papers[0]!, 1.15), card];
  return [
    coverTexture(style.papers[0]!, 1.15),
    card,
    {
      kind: "path",
      ...plate,
      w: plate.w - 0.05,
      h: plate.h - 0.05,
      d: rectPath(toPt(plate.w - 0.05), toPt(plate.h - 0.05)),
      stroke: { color: style.colors.title, width: 0.8, opacity: 0.45 },
    },
  ];
}

/**
 * The full-photo cover's band, brought round to the back: a torn strip of
 * the theme's card over its patterned paper along the foot, under the
 * closing line and the colophon.
 */
export function footBand(dress: CoverDress): Shape[] {
  const { style } = dress;
  const random = seededRandom(`${dress.theme}:back-band`);
  const band = { cx: 0.5, cy: 0.87, w: 1.24, h: 0.19, rotation: -1 };
  const paper = style.papers[0]!;
  return [
    { kind: "path", ...band, cy: band.cy - 0.014, h: band.h + 0.024, rotation: 0.7, d: decklePath(toPt(band.w), toPt(band.h + 0.024), 3.2, random), fill: paper.base, pattern: paper.pattern, shadow: true },
    label({ box: band, edge: "deckle", fill: style.colors.card, random }),
  ];
}

