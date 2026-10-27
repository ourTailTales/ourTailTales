import { toPt } from "@/lib/book/design/common";
import { polygonBounds, printPolygon } from "@/lib/book/design/geometry";
import { archPath, rectPath } from "@/lib/book/design/paths";
import { flatPrint, type DesignContext, type PageDesign, type Print, type PrintShape, type RectShape, type Shape } from "@/lib/book/design/primitives";
import { Sheet } from "@/lib/book/design/designs/sheet";
import { nameFace, type CoverDress } from "@/lib/book/design/covers/dress";
import { WORDS_EDGE, safeCrop, titleLines, type TitleLines } from "@/lib/book/design/covers/parts";
import { aspectOf, collagePhotos, coverPhotoOf, initialOf, windowFor } from "@/lib/book/design/covers/photos";
import type { CoverLayoutId } from "@/types/book";

/**
 * Every cover style in Clean Classic and Clean Bold: led by the photograph
 * and by type, with no ornament, no tape and no sticker. Classic is the
 * gallery book — straight prints with a hairline, generous paper, centred
 * Cormorant over small tracked capitals. Bold is the magazine — photographs
 * to the edge, Playfair set big and flush left, a bar of the book's accent.
 * Both in the palette chosen for the pet.
 */
export function cleanCover(layout: CoverLayoutId, dress: CoverDress, context: DesignContext): PageDesign {
  const bold = dress.clean === "bold";
  switch (layout) {
    case "snapshot":
      return snapshot(dress, context, bold);
    case "full-photo":
      return fullPhoto(dress, context, bold);
    case "collage":
      return collage(dress, context, bold);
    case "portrait":
      return portrait(dress, context, bold);
    case "monogram":
      return monogram(dress, context, bold);
    case "classic":
    default:
      return classic(dress, context, bold);
  }
}

/* ------------------------------ shared ------------------------------ */

/** The hairline round a Classic photograph. */
function hairline(dress: CoverDress): Print["keyline"] {
  return { color: dress.style.colors.ink, width: 0.5, opacity: 0.28 };
}

/** The name and the years: Classic's centred serif over tracked capitals, Bold's big flush-left Playfair over the accent. */
function nameIn(
  dress: CoverDress,
  bold: boolean,
  args: { top: number; bottom: number; size?: number; x?: number; w?: number; color?: string; yearsColor?: string; valign?: "middle" | "top" | "bottom"; align?: "center" | "left" },
): TitleLines {
  const { style } = dress;
  const x = args.x ?? (bold ? WORDS_EDGE + 0.01 : WORDS_EDGE);
  const align = args.align ?? (bold ? "left" : "center");
  return titleLines({
    name: dress.name,
    face: nameFace(dress, "display"),
    size: args.size ?? (bold ? 60 : 56),
    color: args.color ?? style.colors.ink,
    x,
    w: args.w ?? 1 - x - (align === "left" ? WORDS_EDGE : x),
    top: args.top,
    bottom: args.bottom,
    align,
    valign: args.valign,
    years: dress.years
      ? bold
        ? { text: dress.years, font: "sansBold", size: 10, tracking: 2.6, color: args.yearsColor ?? style.colors.deep }
        : { text: dress.years, font: "jostMedium", size: 9, tracking: 3, uppercase: true, color: args.yearsColor ?? style.colors.inkSoft }
      : null,
    gap: bold ? 8 : 10,
  });
}

/** Bold's bar of accent, over the words it leads. */
function bar(dress: CoverDress, x: number, y: number, color?: string): RectShape {
  return { kind: "rect", cx: x + 0.045, cy: y, w: 0.09, h: 0.01, rotation: 0, fill: color ?? dress.style.colors.deep };
}

/** Classic's short rule between the name and what is under it. */
function rule(dress: CoverDress, y: number): Shape {
  return { kind: "line", x1: 0.465, y1: y, x2: 0.535, y2: y, color: dress.style.colors.deep, width: 0.75, opacity: 0.7 };
}

function photo(rect: { x: number; y: number; w: number; h: number }, photoId: string | undefined, context: DesignContext, extra: Partial<Print> = {}): Print {
  return { ...flatPrint(rect, photoId, extra), ...safeCrop(context, photoId) };
}

/** A photograph's frame of its own shape inside `room`, centred on (cx, top…). */
function fitted(context: DesignContext, photoId: string | undefined, room: [number, number], cx: number, top: number, least = 0.75, most = 1.35) {
  const [w, h] = windowFor(aspectOf(context, photoId), room, least, most);
  return { x: cx - w / 2, y: top + (room[1] - h) / 2, w, h };
}

/* ------------------------------ Classic ------------------------------ */

function classic(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const sheet = new Sheet(dress.style.colors.paper);
  const photoId = coverPhotoOf(context);
  if (bold) {
    // The photograph across the top and off three edges, the bar, the name big under it.
    sheet.print(photo({ x: 0, y: 0, w: 1, h: 0.62 }, photoId, context, { edgeToEdge: true }));
    sheet.design.under.push(bar(dress, WORDS_EDGE + 0.01, 0.685));
    sheet.text(...nameIn(dress, true, { top: 0.71, bottom: 0.93, valign: "top" }).blocks);
    return sheet.design;
  }
  const rect = fitted(context, photoId, [0.72, 0.6], 0.5, 0.08);
  sheet.print(photo(rect, photoId, context, { keyline: hairline(dress) }));
  const below = rect.y + rect.h;
  const words = nameIn(dress, false, { top: below + 0.05, bottom: 0.93 });
  sheet.design.under.push(rule(dress, below + 0.03));
  sheet.text(...words.blocks);
  return sheet.design;
}

/* ------------------------------ Snapshot ------------------------------ */

function snapshot(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const sheet = new Sheet(dress.style.colors.paper);
  const photoId = coverPhotoOf(context);
  const [w, h] = windowFor(aspectOf(context, photoId), [0.54, 0.5], 0.8, 1.3);
  const side = 0.022;
  const foot = side * 3.6;
  const print: Print = {
    ...flatPrint({ x: 0, y: 0, w: w + side * 2, h: h + side + foot }, photoId, { side, bottom: foot, border: "#ffffff", shadow: true, keyline: bold ? undefined : hairline(dress) }),
    cx: bold ? 0.44 : 0.5,
    cy: 0.08 + (h + side + foot) / 2,
    rotation: bold ? 0 : -2,
    ...safeCrop(context, photoId),
  };
  sheet.print(print);
  const below = polygonBounds(printPolygon(print)).maxY;
  if (bold) {
    sheet.design.under.push(bar(dress, WORDS_EDGE + 0.01, below + 0.045));
    sheet.text(...nameIn(dress, true, { top: below + 0.07, bottom: 0.93, valign: "top" }).blocks);
  } else {
    sheet.text(...nameIn(dress, false, { top: below + 0.04, bottom: 0.93 }).blocks);
  }
  return sheet.design;
}

/* ------------------------------ Full photo ------------------------------ */

function fullPhoto(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const { style } = dress;
  const sheet = new Sheet(style.colors.paper);
  const photoId = coverPhotoOf(context);
  sheet.design.prints.push(photo({ x: 0, y: 0, w: 1, h: 1 }, photoId, context, { edgeToEdge: true }));
  if (bold) {
    // A block of ink at the foot, off the left edge, the name in paper on it.
    const words = nameIn(dress, true, { top: 0.73, bottom: 0.9, x: WORDS_EDGE + 0.03, w: 0.62, color: style.colors.paper, yearsColor: style.colors.paper, valign: "bottom" });
    const top = words.top - 0.06;
    const right = Math.min(0.9, WORDS_EDGE + 0.03 + words.width + 0.06);
    sheet.design.over.push(
      { kind: "rect", cx: right / 2 - 0.06, cy: (top + 1.12) / 2, w: right + 0.12, h: 1.12 - top, rotation: 0, fill: style.colors.ink, opacity: 0.92 },
      bar(dress, WORDS_EDGE + 0.03, top + 0.03),
    );
    sheet.text(...words.blocks);
    return sheet.design;
  }
  // A white card with a hairline, low and centred, the name on it.
  const words = nameIn(dress, false, { top: 0.765, bottom: 0.9, size: 50, x: 0.18, w: 0.64 });
  const box = { cx: 0.5, cy: (words.top + words.bottom) / 2, w: Math.min(0.78, Math.max(0.44, words.width + 0.12)), h: words.bottom - words.top + 0.07, rotation: 0 };
  sheet.design.over.push(
    { kind: "rect", ...box, fill: "#ffffff", opacity: 0.96, shadow: true },
    { kind: "rect", ...box, w: box.w - 0.024, h: box.h - 0.024, stroke: { color: style.colors.ink, width: 0.5, opacity: 0.35 } },
  );
  sheet.text(...words.blocks);
  return sheet.design;
}

/* ------------------------------ Collage ------------------------------ */

function collage(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const sheet = new Sheet(dress.style.colors.paper);
  const ids = collagePhotos(context);
  if (ids.length < 2) return snapshot(dress, context, bold);
  const count = Math.min(ids.length, 4);
  const frame = bold ? { x: 0, y: 0, w: 1, h: 0.66 } : { x: 0.1, y: 0.08, w: 0.8, h: 0.58 };
  const gutter = bold ? 0.012 : 0.018;
  const cells = gridCells(frame, count, gutter);
  cells.forEach((cell, index) => {
    const touches = bold && (cell.x <= 1e-6 || cell.y <= 1e-6 || cell.x + cell.w >= 1 - 1e-6);
    sheet.print(photo(cell, ids[index], context, bold ? (touches ? { edgeToEdge: true } : {}) : { keyline: hairline(dress) }));
  });
  const below = frame.y + frame.h;
  if (bold) {
    sheet.design.under.push(bar(dress, WORDS_EDGE + 0.01, below + 0.05));
    sheet.text(...nameIn(dress, true, { top: below + 0.075, bottom: 0.93, size: 56, valign: "top" }).blocks);
  } else {
    sheet.design.under.push(rule(dress, below + 0.035));
    sheet.text(...nameIn(dress, false, { top: below + 0.055, bottom: 0.93, size: 50 }).blocks);
  }
  return sheet.design;
}

/** Two, three or four photographs in a tidy grid: a large one beside two, or two by two. */
function gridCells(frame: { x: number; y: number; w: number; h: number }, count: number, gutter: number) {
  const { x, y, w, h } = frame;
  if (count === 2) {
    const half = (w - gutter) / 2;
    return [
      { x, y, w: half, h },
      { x: x + half + gutter, y, w: half, h },
    ];
  }
  if (count === 3) {
    const big = (w - gutter) * 0.58;
    const small = w - gutter - big;
    const half = (h - gutter) / 2;
    return [
      { x, y, w: big, h },
      { x: x + big + gutter, y, w: small, h: half },
      { x: x + big + gutter, y: y + half + gutter, w: small, h: half },
    ];
  }
  const cw = (w - gutter) / 2;
  const ch = (h - gutter) / 2;
  return [0, 1, 2, 3].map((index) => ({ x: x + (index % 2) * (cw + gutter), y: y + Math.floor(index / 2) * (ch + gutter), w: cw, h: ch }));
}

/* ------------------------------ Portrait ------------------------------ */

function portrait(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const { style } = dress;
  const sheet = new Sheet(style.colors.paper);
  const photoId = coverPhotoOf(context);
  if (bold) {
    // A tall photograph down the right, off three edges; the name stacked on the left.
    sheet.print(photo({ x: 0.4, y: 0, w: 0.6, h: 1 }, photoId, context, { edgeToEdge: true }));
    const x = WORDS_EDGE + 0.01;
    const w = 0.4 - x - 0.035;
    // The name at the head of the column, the years set large at its foot.
    const words = titleLines({ name: dress.name, face: nameFace(dress, "display"), size: 64, color: style.colors.ink, x, w, top: 0.13, bottom: dress.years ? 0.7 : 0.93, align: "left", valign: dress.years ? "top" : "middle" });
    sheet.design.under.push(bar(dress, x, words.top - 0.035));
    sheet.text(...words.blocks);
    if (dress.years) {
      sheet.text(...titleLines({ name: dress.years, face: "displayBold", size: 34, color: style.colors.deep, x, w, top: 0.76, bottom: 0.93, align: "left", valign: "bottom" }).blocks);
    }
    return sheet.design;
  }
  // A tall arch with a hairline, a second line round it, the name in italic under it.
  const w = 0.46;
  const h = 0.58;
  const cx = 0.5;
  const top = 0.08;
  const shape: PrintShape = "arch";
  sheet.print(photo({ x: cx - w / 2, y: top, w, h }, photoId, context, { shape, keyline: hairline(dress) }));
  const ring = 0.022;
  sheet.design.under.push({
    kind: "path",
    cx,
    cy: top + h / 2,
    w: w + ring * 2,
    h: h + ring * 2,
    rotation: 0,
    d: archPath(toPt(w + ring * 2), toPt(h + ring * 2)),
    stroke: { color: style.colors.deep, width: 0.75, opacity: 0.6 },
  });
  const words = titleLines({
    name: dress.name,
    face: nameFace(dress, "script"),
    size: 58,
    color: style.colors.ink,
    x: WORDS_EDGE,
    w: 1 - WORDS_EDGE * 2,
    top: top + h + ring + 0.04,
    bottom: 0.93,
    years: dress.years ? { text: dress.years, font: "jostMedium", size: 9, tracking: 3, uppercase: true, color: style.colors.inkSoft } : null,
  });
  sheet.text(...words.blocks);
  return sheet.design;
}

/* ------------------------------ Monogram ------------------------------ */

function monogram(dress: CoverDress, context: DesignContext, bold: boolean): PageDesign {
  const { style } = dress;
  const sheet = new Sheet(style.colors.paper);
  const photoId = coverPhotoOf(context);
  if (!bold) {
    // Two ruled frames, as an engraved keepsake has.
    for (const [inset, width, opacity] of [
      [0.075, 1.2, 0.45],
      [0.092, 0.6, 0.32],
    ] as const) {
      sheet.design.under.push({ kind: "path", cx: 0.5, cy: 0.5, w: 1 - inset * 2, h: 1 - inset * 2, rotation: 0, d: rectPath(toPt(1 - inset * 2), toPt(1 - inset * 2)), stroke: { color: style.colors.inkSoft, width, opacity } });
    }
  }
  const d = bold ? 0.3 : 0.2;
  const cx = bold ? 1 - WORDS_EDGE - 0.01 - d / 2 : 0.5;
  const medallion = photo({ x: cx - d / 2, y: bold ? 0.09 : 0.14, w: d, h: d }, photoId, context, { shape: "circle", keyline: hairline(dress) });
  sheet.print(medallion);
  if (!bold) sheet.design.under.push({ kind: "circle", cx: medallion.cx, cy: medallion.cy, r: d / 2 + 0.014, stroke: { color: style.colors.deep, width: 0.75, opacity: 0.6 } });
  // Bold's initial stands beside the medallion, Classic's under it.
  const below = bold ? 0.08 : medallion.cy + d / 2 + 0.03;
  const words = nameIn(dress, bold, {
    top: bold ? 0.72 : 0.7,
    bottom: bold ? 0.93 : 0.87,
    size: bold ? 52 : 44,
    valign: "top",
    ...(bold ? {} : { x: 0.14, w: 0.72 }),
  });
  const initial = initialOf(dress.name, style.fonts.display);
  if (initial) {
    const letter = titleLines({
      name: initial,
      face: style.fonts.display,
      size: bold ? 260 : 220,
      color: style.colors.deep,
      x: bold ? WORDS_EDGE : 0.3,
      w: bold ? 0.5 : 0.4,
      align: bold ? "left" : "center",
      top: below,
      bottom: words.top - 0.02,
    });
    sheet.text(...letter.blocks);
  }
  if (bold) sheet.design.under.push(bar(dress, WORDS_EDGE + 0.01, words.top - 0.012));
  sheet.text(...words.blocks);
  return sheet.design;
}
