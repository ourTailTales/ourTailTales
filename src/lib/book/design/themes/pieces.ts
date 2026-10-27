import { captionWords, fitWords, fromPt, lineAt, noteParagraphs, textHeight, toPt, type PageNote } from "@/lib/book/design/common";
import { boxPolygon, insidePage, printPolygon, textPolygon, type Polygon } from "@/lib/book/design/geometry";
import { FACES } from "@/lib/book/design/faces";
import { ORN } from "@/lib/book/design/ornaments";
import {
  decklePath,
  passPath,
  rectPath,
  roundedRectPath,
  scallopRectPath,
  stampPath,
  tagPath,
  ticketPath,
} from "@/lib/book/design/paths";
import {
  between,
  keepOnPage,
  pick,
  rotateAround,
  type ArcText,
  type DesignContext,
  type OrnamentShape,
  type PathShape,
  type Print,
  type PrintShape,
  type Rotated,
  type Shape,
  type Tape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { faceFor, layoutTextBlock, measure } from "@/lib/book/design/text";
import { DECOR_EDGE } from "@/lib/book/design/themes/decorate";
import type { CardStyle, ThemeStyle } from "@/lib/book/design/themes/styles";
import type { Orientation } from "@/types/photo";

/**
 * The paper things the scrapbook themes are made of: prints and the tape
 * holding them, patterned scraps, the cards notes are written on, and the
 * badges that name a place — a luggage tag, an admit-one ticket, a trail
 * pass, a postmark, a stamp.
 *
 * Each is drawn from the theme's style, so the same piece is a gingham
 * scrap with a peony in one book and a striped cabana scrap in the next.
 */

/** What a piece adds to the page, and the outlines the ornaments must keep off. */
export type Piece = {
  under?: Shape[];
  over?: Shape[];
  texts?: TextBlock[];
  arcs?: ArcText[];
  /** Words and other things ornaments keep clear of. */
  blocks: Polygon[];
};

/* ------------------------------ tape ------------------------------ */

export type TapeStyle = "top" | "corners" | "diagonal";

export function tapesFor(
  print: Rotated,
  random: () => number,
  style: ThemeStyle,
  shape: TapeStyle = pick(random, ["top", "top", "corners", "diagonal"] as const),
): Tape[] {
  const length = Math.min(Math.max(print.w * 0.3, 0.07), 0.15);
  const thickness = Math.max(length * 0.28, 0.026);
  const roll = pick(random, style.tapes);

  const place = (dx: number, dy: number, turn: number): Tape => {
    const point = rotateAround(print.cx, print.cy, dx, dy, print.rotation);
    return {
      cx: point.x,
      cy: point.y,
      w: length,
      h: thickness,
      rotation: print.rotation + turn,
      color: roll.color,
      opacity: 0.85,
      pattern: { id: roll.pattern, ink: "#ffffff" },
    };
  };

  switch (shape) {
    case "corners":
      return [
        place(-print.w / 2 + length * 0.18, -print.h / 2 + length * 0.18, -42 + between(random, -5, 5)),
        place(print.w / 2 - length * 0.18, -print.h / 2 + length * 0.18, 42 + between(random, -5, 5)),
      ];
    case "diagonal":
      return [
        place(-print.w / 2 + length * 0.18, -print.h / 2 + length * 0.18, -42 + between(random, -5, 5)),
        place(print.w / 2 - length * 0.18, print.h / 2 - length * 0.18, -42 + between(random, -5, 5)),
      ];
    case "top":
    default:
      return [place(between(random, -0.2, 0.2) * print.w * 0.3, -print.h / 2, between(random, -6, 6))];
  }
}

/* ------------------------------ prints ------------------------------ */

export type HeroSizes = { landscape: [number, number]; portrait: [number, number]; square: [number, number] };

export function heroWindow(orientation: Orientation | undefined, sizes: HeroSizes): [number, number] {
  if (orientation === "portrait") return sizes.portrait;
  if (orientation === "square") return sizes.square;
  return sizes.landscape;
}

/** A photograph's own width over its height: the context's, or a fair guess from which way it faces. */
export function photoAspect(context: DesignContext, photoId: string | undefined): number {
  const known = photoId ? context.aspectOf?.(photoId) : undefined;
  if (known && Number.isFinite(known) && known > 0) return Math.min(Math.max(known, 0.4), 2.6);
  const orientation = photoId ? context.orientationOf(photoId) : undefined;
  return orientation === "portrait" ? 3 / 4 : orientation === "square" ? 1 : 4 / 3;
}

/**
 * The largest window inside `room` whose shape is the photograph's own, give
 * or take `crop` — so a tall photograph gets a tall frame and loses at most
 * a sliver off its edges, rather than having its head cut off to fill a
 * wide slot. Pictures are always cropped about their middle (the print
 * renderer and the screen both centre-crop), so the less is cropped the
 * safer the pet's face.
 */
export function fitWindow(room: readonly [number, number], aspect: number, crop = 0.16): [number, number] {
  const [w, h] = room;
  if (w <= 0 || h <= 0) return [Math.max(w, 0.01), Math.max(h, 0.01)];
  const roomAspect = w / h;
  const target = Math.min(Math.max(roomAspect, aspect * (1 - crop)), aspect / (1 - crop));
  return target > roomAspect ? [w, w / target] : [h * target, h];
}

/**
 * The outline a photograph can be cut to here: an arch over a wide picture
 * reads as a squashed dome, so a landscape photograph that drew one gets
 * rounded corners instead.
 */
export function shapeFor(shape: PrintShape | undefined, aspect: number): PrintShape {
  if (shape === "arch" && aspect > 1.12) return "rounded";
  return shape ?? "rect";
}

/** The window shape a cut needs: a heart, a circle or a doily is only kind to a nearly square picture. */
function aspectFor(shape: PrintShape, aspect: number): { aspect: number; crop: number } {
  if (shape === "heart") return { aspect: 1.04, crop: 0 };
  if (shape === "circle" || shape === "doily") return { aspect: 1, crop: 0 };
  return { aspect, crop: 0.16 };
}

/** The mat a shaped edge needs, so a scallop, a torn edge or lace has paper to bite into. */
function borderFor(shape: PrintShape, base: number): number {
  if (shape === "scallop" || shape === "deckle") return Math.max(base, 0.019);
  if (shape === "stamp") return Math.max(base, 0.016);
  if (shape === "doily") return Math.max(base * 2.2, 0.04);
  if (shape === "thick") return Math.max(base * 1.8, 0.03);
  return base;
}

/** Outlines with no corners for tape to hold: one strip over the top does. */
const ROUND: ReadonlySet<PrintShape> = new Set(["oval", "circle", "heart", "cloud", "doily"]);

/** What a print knows about its photograph's subject, so it can be cropped round it. */
function focusFor(context: DesignContext, photoId: string | undefined, aspect: number): Pick<Print, "focus" | "photoAspect"> {
  const focus = photoId ? context.focusOf?.(photoId) : undefined;
  if (!focus) return {};
  return { focus: { x: Math.min(Math.max(focus.x, 0), 1), y: Math.min(Math.max(focus.y, 0), 1) }, photoAspect: aspect };
}

/**
 * A print: a photograph in a cream border, a polaroid's deep foot where
 * there is room for a caption, tilted a little and taped down. With `fit`,
 * `window` is the most room it may take, and the photograph's own shape
 * decides the frame inside it.
 */
export function themedPrint(args: {
  photoId: string | undefined;
  context: DesignContext;
  style: ThemeStyle;
  random: () => number;
  cx: number;
  cy: number;
  window: [number, number];
  rotation: number;
  polaroid: boolean;
  tape?: TapeStyle | "none";
  shape?: PrintShape;
  caption?: string | null;
  edge?: number;
  fit?: boolean;
}): Print {
  const aspect = photoAspect(args.context, args.photoId);
  const shape = args.fit ? shapeFor(args.shape, aspect) : (args.shape ?? "rect");
  const polaroid = args.polaroid && shape === "rect";
  const wanted = aspectFor(shape, aspect);
  const [windowW, windowH] = args.fit ? fitWindow(args.window, wanted.aspect, wanted.crop) : args.window;
  const side = borderFor(shape, Math.min(Math.max(Math.min(windowW, windowH) * 0.045, 0.012), 0.022));
  const bottom = polaroid ? side * 3.6 : side;
  const base = keepOnPage(
    { cx: args.cx, cy: args.cy, w: windowW + side * 2, h: windowH + side + bottom, rotation: args.rotation },
    args.edge ?? DECOR_EDGE,
  );
  const caption =
    args.caption !== undefined ? args.caption : polaroid && args.photoId ? args.context.captionOf(args.photoId) : null;
  return {
    ...base,
    side,
    bottom,
    border: args.style.colors.card,
    shadow: true,
    photoId: args.photoId,
    caption: polaroid ? caption : null,
    captionFont: args.style.fonts.hand,
    captionColor: args.style.colors.inkSoft,
    captionSize: Math.min(toPt(bottom) * 0.42, args.style.handSize * 1.25),
    tapes: args.tape === "none" ? [] : tapesFor(base, args.random, args.style, ROUND.has(shape) ? "top" : args.tape),
    ...(shape !== "rect" ? { shape } : {}),
    ...(shape === "rounded" ? { radius: 0.016 } : {}),
    ...focusFor(args.context, args.photoId, aspect),
  };
}

/**
 * A print filling a layout slot, set slightly unevenly and leaning, as a
 * hand lays them down — its frame cut to the photograph's own shape, so a
 * portrait stands tall in its slot and a landscape lies wide.
 */
export function slotPrint(args: {
  slot: { x: number; y: number; w: number; h: number };
  photoId: string | undefined;
  context: DesignContext;
  style: ThemeStyle;
  random: () => number;
  index: number;
  polaroid: boolean;
  shape?: PrintShape;
  tape?: TapeStyle;
}): Print {
  const { slot, random } = args;
  const aspect = photoAspect(args.context, args.photoId);
  const shape = shapeFor(args.shape, aspect);
  const polaroid = args.polaroid && shape === "rect";
  const inset = Math.min(slot.w, slot.h) * between(random, 0.035, 0.07);
  const roomW = slot.w - inset * 2;
  const roomH = slot.h - inset * 2;
  const side = borderFor(shape, Math.min(Math.max(Math.min(roomW, roomH) * 0.045, 0.011), 0.02));
  const bottom = polaroid ? side * 3.4 : side;
  const wanted = aspectFor(shape, aspect);
  const [windowW, windowH] = fitWindow([roomW - side * 2, roomH - side - bottom], wanted.aspect, wanted.crop);
  const w = windowW + side * 2;
  const h = windowH + side + bottom;
  const lean = (args.index % 2 === 0 ? 1 : -1) * (random() < 0.5 ? 1 : -1);
  // Where the frame is narrower than its slot, it leans to one side of it
  // rather than floating in the middle: prints laid by hand line up loosely.
  const slackX = (roomW - w) / 2;
  const slackY = (roomH - h) / 2;
  const base = keepOnPage(
    {
      cx: slot.x + slot.w / 2 + slackX * between(random, -0.6, 0.6) + between(random, -0.005, 0.005),
      cy: slot.y + slot.h / 2 + slackY * between(random, -0.6, 0.6) + between(random, -0.005, 0.005),
      w,
      h,
      rotation: lean * between(random, 0.8, 2.6) * (ROUND.has(shape) ? 0.5 : 1),
    },
    DECOR_EDGE,
  );
  return {
    ...base,
    side,
    bottom,
    border: args.style.colors.card,
    shadow: true,
    photoId: args.photoId,
    caption: polaroid && args.photoId ? args.context.captionOf(args.photoId) : null,
    captionFont: args.style.fonts.hand,
    captionColor: args.style.colors.inkSoft,
    captionSize: Math.min(toPt(bottom) * 0.42, args.style.handSize * 1.2),
    tapes: tapesFor(base, random, args.style, ROUND.has(shape) ? "top" : args.tape),
    ...(shape !== "rect" ? { shape } : {}),
    ...(shape === "rounded" ? { radius: 0.014 } : {}),
    ...focusFor(args.context, args.photoId, aspect),
  };
}

/**
 * What ornaments keep off: the whole print — photograph, border and the
 * caption on its foot — and the tape holding it. Leaving the border free
 * would let a flower sit over the corner of a face cropped tight.
 */
export function printBlocks(print: Print): Polygon[] {
  return [printPolygon(print), ...print.tapes.map((tape) => boxPolygon(tape))];
}

/* ------------------------------ papers ------------------------------ */

type Edge = "straight" | "scallop" | "deckle";

/** A sheet of patterned paper, any outline. */
export function paperSheet(args: {
  box: Rotated;
  style: ThemeStyle;
  random: () => number;
  edge?: Edge;
  paper?: ThemeStyle["papers"][number];
  shadow?: boolean;
}): PathShape {
  const { box, random, style } = args;
  const paper = args.paper ?? pick(random, style.papers);
  const w = toPt(box.w);
  const h = toPt(box.h);
  const edge = args.edge ?? "straight";
  const d = edge === "scallop" ? scallopRectPath(w, h, 6) : edge === "deckle" ? decklePath(w, h, 2.4, random) : rectPath(w, h);
  return {
    kind: "path",
    ...box,
    d,
    fill: paper.base,
    pattern: paper.pattern,
    shadow: args.shadow ?? true,
  };
}

/**
 * Patterned paper under the photographs: a sheet behind the first print,
 * set off it the other way, and on roomier pages a second tucked under a
 * corner of another.
 */
export function backingPapers(prints: Print[], style: ThemeStyle, random: () => number): Shape[] {
  const shapes: Shape[] = [];
  const first = prints[0];
  if (!first) return shapes;
  const used = new Set<number>();
  const paperAt = (): ThemeStyle["papers"][number] => {
    let index = Math.floor(random() * style.papers.length);
    while (used.has(index) && used.size < style.papers.length) index = (index + 1) % style.papers.length;
    used.add(index);
    return style.papers[index]!;
  };
  const behind = (print: Print, scale: number, edge: Edge) => {
    const box = keepOnPage(
      {
        cx: print.cx + between(random, -0.025, 0.025),
        cy: print.cy + between(random, -0.02, 0.02),
        w: print.w * scale + 0.03,
        h: print.h * scale + 0.03,
        rotation: -print.rotation * 1.6 + between(random, -2, 2),
      },
      0.03,
    );
    shapes.push(paperSheet({ box, style, random, edge, paper: paperAt() }));
  };
  behind(first, 1.04, random() < 0.3 ? "scallop" : "straight");
  if (prints.length >= 2 && prints.length <= 3 && random() < 0.6) {
    behind(prints[prints.length - 1]!, 0.9, random() < 0.5 ? "scallop" : "deckle");
  }
  return shapes;
}

/* ------------------------------ notes ------------------------------ */

const NOTE_PAD = 15;

/**
 * The owner's words on a card, taped to the page — each theme's own card:
 * a ruled index card in the garden, the back of a postcard at the seaside,
 * a field-notes page under a moss-green label bar in the woods.
 */
export function noteCard(args: {
  slot: { x: number; y: number; w: number; h: number };
  note: PageNote;
  context: DesignContext;
  style: ThemeStyle;
  random: () => number;
  index: number;
  place: string | null;
}): Piece {
  const { slot, note, style, random, index } = args;
  const written = Boolean(note.text);
  const { colors, fonts } = style;
  const look = style.card;
  const header = look.header ? 24 : 0;
  const postcard = Boolean(look.postcard);

  const paragraphs = noteParagraphs(note, {
    body: { font: fonts.body, size: style.bodySize ?? 10.5, leading: (style.bodySize ?? 10.5) * 1.62, color: colors.ink, maxLines: 11 },
    meta: { font: fonts.hand, size: Math.max(style.handSize, 10), color: colors.title },
    alone: { font: fonts.hand, size: style.handSize * 1.3, color: colors.title },
    align: written ? "left" : "center",
  });
  if (paragraphs.length === 0) return { blocks: [] };

  const pad = fromPt(NOTE_PAD);
  let top = pad + fromPt(header);
  // The card is a little narrower than its slot; its words are measured at
  // the card's own width, or a note sized for the slot comes out a line
  // longer than its card and is cut short.
  const cardW = slot.w - Math.min(slot.w * 0.06, fromPt(12));
  // A postcard keeps its right side for the stamp. A note too long for the
  // column beside it is written across the card, under the stamp instead.
  let right = postcard && written ? fromPt(58) : 0;
  if (right > 0) {
    const beside = layoutTextBlock({ x: 0, y: 0, w: cardW - pad * 2 - right, h: Math.max(slot.h - pad - top, pad), valign: "top", paragraphs });
    const body = paragraphs[0]!;
    if (beside.cut || beside.lines.some((line) => line.paragraph === 0 && line.size < body.size - 1 - 1e-6)) {
      right = 0;
      top += fromPt(56);
    }
  }
  const words = textHeight({ x: 0, y: 0, w: cardW - pad * 2 - right, h: Math.max(slot.h - pad - top, pad), valign: "top", paragraphs });
  const cardH = Math.min(slot.h, Math.max(words + pad + top, fromPt(written ? (postcard ? 96 : 80) : 60)));
  const rotation = (index % 2 === 0 ? -1 : 1) * between(random, 0.5, 1.8);
  const card = keepOnPage(
    { cx: slot.x + slot.w / 2, cy: slot.y + slot.h / 2, w: cardW, h: cardH, rotation },
    DECOR_EDGE,
  );
  const w = toPt(card.w);
  const h = toPt(card.h);

  const under: Shape[] = [];
  const over: Shape[] = [];
  const texts: TextBlock[] = [];
  const outline = cardOutline(look.outline, w, h);
  under.push({ kind: "path", ...card, d: outline, fill: colors.card, shadow: true });
  if (look.texture === "linen") under.push({ kind: "path", ...card, d: outline, pattern: { id: "linen", ink: colors.rule, opacity: 0.6 } });
  if (look.texture === "grid") under.push({ kind: "path", ...card, d: outline, pattern: { id: "grid", ink: colors.rule, opacity: 0.7 } });
  if (look.keyline) {
    under.push({ kind: "path", ...card, w: card.w - fromPt(8), h: card.h - fromPt(8), d: rectPath(w - 8, h - 8), stroke: { color: colors.ink, width: 0.7, opacity: 0.8 } });
  }
  // A card under a label bar is taped across one top corner, so the tape
  // holds the card without lying over the label; the label moves aside.
  const corner = look.header ? (random() < 0.5 ? -1 : 1) : 0;
  const cornerRoom = fromPt(24);
  if (look.header) {
    const bar = rotateAround(card.cx, card.cy, 0, -card.h / 2 + fromPt(header / 2), rotation);
    under.push({ kind: "path", cx: bar.x, cy: bar.y, w: card.w, h: fromPt(header), rotation, d: rectPath(w, header), fill: colors.deep });
    // The place joins the label when it fits at a readable size; a long one
    // leaves the label to say just what the card is.
    const room = toPt(card.w - pad * 2 - cornerRoom);
    const full = (args.place ? `${look.header} · ${args.place}` : look.header).toUpperCase();
    const label = measure(full, faceFor(fonts.label, full), 7, 1.6) <= room ? full : look.header.toUpperCase();
    const line = lineAt({
      baseline: 0,
      w: card.w - pad * 2 - cornerRoom,
      paragraph: { text: label, font: fonts.label, size: 8, tracking: 1.6, color: colors.card, shrinkTo: 6.5 },
    });
    const at = rotateAround(card.cx, card.cy, (-corner * cornerRoom) / 2, -card.h / 2 + fromPt(header / 2), rotation);
    texts.push({ ...line, x: at.x - line.w / 2, y: at.y - line.h / 2 + fromPt(0.6), rotation });
  }
  if (postcard && written) {
    const stampAt = rotateAround(card.cx, card.cy, card.w / 2 - fromPt(32), -card.h / 2 + fromPt(36), rotation);
    over.push({
      kind: "ornament",
      art: ORN.stamp,
      cx: stampAt.x,
      cy: stampAt.y,
      size: fromPt(40),
      rotation: rotation + 4,
      tint: style.tint,
    });
  }

  const tapeAt = corner
    ? rotateAround(card.cx, card.cy, corner * (card.w / 2 - fromPt(7)), -card.h / 2 + fromPt(6), rotation)
    : rotateAround(card.cx, card.cy, between(random, -0.16, 0.16) * card.w, -card.h / 2, rotation);
  const roll = pick(random, style.tapes);
  over.push({
    kind: "tape",
    cx: tapeAt.x,
    cy: tapeAt.y,
    w: corner ? Math.min(Math.max(card.w * 0.24, 0.06), 0.08) : Math.min(Math.max(card.w * 0.32, 0.07), 0.13),
    h: 0.028,
    rotation: rotation + (corner ? corner * between(random, 38, 46) : between(random, -7, 7)),
    color: roll.color,
    opacity: 0.85,
    pattern: { id: roll.pattern, ink: "#ffffff" },
  });

  const block: TextBlock = {
    x: card.cx - card.w / 2 + pad,
    y: card.cy - card.h / 2 + top,
    w: card.w - pad * 2 - right,
    h: card.h - top - pad,
    valign: written ? "top" : "middle",
    rotation,
    ...(written && look.ruled ? { ruled: { color: colors.rule, opacity: 1 } } : {}),
    paragraphs,
  };
  // A text block turns about its own centre; the card about its own. Put the
  // block's centre where the card's turn would carry it.
  const offset = rotateAround(card.cx, card.cy, block.x + block.w / 2 - card.cx, block.y + block.h / 2 - card.cy, rotation);
  const placed = { ...block, x: offset.x - block.w / 2, y: offset.y - block.h / 2 };
  texts.push(placed);
  const blocks = [boxPolygon(card)];
  return { under, over, texts, blocks };
}

/** A note card's outline, in points: straight, scalloped, softly or roundly cornered. */
function cardOutline(outline: CardStyle["outline"], w: number, h: number): string {
  switch (outline) {
    case "scallop":
      return scallopRectPath(w, h, 5);
    case "round":
      return roundedRectPath(w, h, 10);
    case "soft":
      return roundedRectPath(w, h, 4);
    default:
      return rectPath(w, h);
  }
}

/* ------------------------------ a page's caption ------------------------------ */

const LABEL_PAD_X = 14;
const LABEL_PAD_Y = 8;

/** The words on a caption label, set for a label at most `w` wide. */
function labelWords(caption: string, date: string | null, style: ThemeStyle, w: number, rotation = 0): TextBlock {
  const { colors, fonts } = style;
  return captionWords({
    caption,
    date,
    x: 0,
    w: w - fromPt(LABEL_PAD_X * 2),
    top: 0,
    bottom: 0.12,
    body: { font: fonts.hand, size: Math.max(style.handSize * 1.5, 15), color: colors.ink, minSize: style.handSize },
    meta: { font: fonts.label, size: 8, color: colors.title, tracking: 1.6, uppercase: true },
    rotation,
  });
}

/** How tall a page's caption label stands, so the photographs can leave room for it. */
export function captionLabelHeight(caption: string, date: string | null, style: ThemeStyle, w: number): number {
  return labelWords(caption, date, style, w).h + fromPt(LABEL_PAD_Y * 2);
}

/**
 * The line the book wrote about a page of photographs alone, on a slip of
 * the theme's card taped along one edge of the page — the edge away from
 * its flowers — with the date under it when no polaroid foot already
 * carries one. As wide as its words, never wider than the photographs.
 */
export function captionLabel(args: {
  caption: string;
  date: string | null;
  style: ThemeStyle;
  random: () => number;
  x: number;
  w: number;
  /** Which edge of the photographs' frame it sits on, and where that edge is. */
  edge: "top" | "bottom";
  at: number;
}): Piece {
  const { style, random, x, w, edge, at } = args;
  const { colors } = style;
  const look = style.card;
  const rotation = (random() < 0.5 ? -1 : 1) * between(random, 0.4, 1.3);
  const words = labelWords(args.caption, args.date, style, w, rotation);
  const laid = layoutTextBlock(words);
  const widest = Math.max(...laid.lines.map((line) => line.textWidth), 0);
  const padX = fromPt(LABEL_PAD_X);
  const padY = fromPt(LABEL_PAD_Y);
  const cardW = Math.min(w, Math.max(fromPt(widest) + padX * 2, Math.min(w, 0.3)));
  const cardH = words.h + padY * 2;
  const slack = (w - cardW) / 2;
  const card = keepOnPage(
    {
      cx: x + w / 2 + slack * between(random, -0.5, 0.5),
      cy: edge === "bottom" ? at - cardH / 2 : at + cardH / 2,
      w: cardW,
      h: cardH,
      rotation,
    },
    DECOR_EDGE,
  );
  const pw = toPt(card.w);
  const ph = toPt(card.h);
  const outline = cardOutline(look.outline === "round" ? "soft" : look.outline, pw, ph);
  const under: Shape[] = [{ kind: "path", ...card, d: outline, fill: colors.card, shadow: true }];
  if (look.texture === "linen") under.push({ kind: "path", ...card, d: outline, pattern: { id: "linen", ink: colors.rule, opacity: 0.6 } });
  if (look.texture === "grid") under.push({ kind: "path", ...card, d: outline, pattern: { id: "grid", ink: colors.rule, opacity: 0.7 } });
  if (look.keyline) {
    under.push({ kind: "path", ...card, w: card.w - fromPt(6), h: card.h - fromPt(6), d: rectPath(pw - 6, ph - 6), stroke: { color: colors.ink, width: 0.6, opacity: 0.7 } });
  }
  // A strip of tape across one end, clear of the words.
  const end = random() < 0.5 ? -1 : 1;
  const tapeAt = rotateAround(card.cx, card.cy, end * (card.w / 2 - 0.002), 0, rotation);
  const roll = pick(random, style.tapes);
  const tape = {
    kind: "tape" as const,
    cx: tapeAt.x,
    cy: tapeAt.y,
    w: 0.026,
    h: Math.min(card.h + 0.03, 0.1),
    rotation: rotation + end * between(random, 4, 10),
    color: roll.color,
    opacity: 0.85,
    pattern: { id: roll.pattern, ink: "#ffffff" },
  };
  const text: TextBlock = { ...words, x: card.cx - words.w / 2, y: card.cy - words.h / 2 };
  return { under, over: [tape], texts: [text], blocks: [boxPolygon(card), boxPolygon(tape)] };
}

/* ------------------------------ the date in hand ------------------------------ */

const STAMP_SPOTS: readonly [number, number][] = [
  [0.5, 0.945],
  [0.5, 0.06],
  [0.27, 0.945],
  [0.73, 0.945],
  [0.27, 0.06],
  [0.73, 0.06],
];

/**
 * The month, written on the page by hand, in a gap the photographs left —
 * for a page that carries no polaroid date and keeps no room for words.
 */
export function dateInHand(args: {
  label: string | null;
  style: ThemeStyle;
  random: () => number;
  occupied: Polygon[];
}): Piece {
  const { label, style, random, occupied } = args;
  if (!label) return { blocks: [] };
  const size = style.handSize * 1.35;
  const width = 0.36;
  for (const [x, y] of STAMP_SPOTS) {
    const rotation = (random() < 0.5 ? -1 : 1) * between(random, 0.6, 2);
    // Pulled in until the line's whole box clears the safe margin.
    for (const nudge of [0, 0.01, 0.02, 0.03]) {
      const cy = y < 0.5 ? y + nudge : y - nudge;
      const block = lineAt({
        baseline: cy + fromPt(size * 0.3),
        x: x - width / 2,
        w: width,
        rotation,
        paragraph: { text: label, font: style.fonts.hand, size, color: style.colors.title, align: "center" },
      });
      const footprint = textPolygon(block);
      if (!footprint || !insidePage(footprint, 0.0714 + 0.002)) continue;
      if (occupied.some((other) => touches(footprint, other))) break;
      return { texts: [block], blocks: [footprint] };
    }
  }
  return { blocks: [] };
}

function touches(a: Polygon, b: Polygon): boolean {
  // Local import cycle avoided: a box test is all this needs.
  const box = (polygon: Polygon) => {
    const xs = polygon.map((point) => point[0]);
    const ys = polygon.map((point) => point[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  };
  const [ax0, ay0, ax1, ay1] = box(a);
  const [bx0, by0, bx1, by1] = box(b);
  return ax0 < bx1 + 0.006 && bx0 < ax1 + 0.006 && ay0 < by1 + 0.006 && by0 < ay1 + 0.006;
}

/* ------------------------------ place badges ------------------------------ */

export type PlaceFacts = {
  /** "Cannon Beach" — the most photographed place, by its smallest name. */
  name: string | null;
  /** "Oregon, United States". */
  region: string | null;
  /** The chapter's own date label: "Summer 2019". */
  when: string;
  /** "Jul 2019", from the chapter's start. */
  month: string | null;
  /** "2019". */
  year: string | null;
  number: number;
};

/**
 * Whether a chapter's badge would have nothing to say: no place named and no
 * date known. A chapter of copied files with no coordinates is both, and a
 * luggage tag reading "THE TIME" over an empty line is worse than no tag, so
 * every place badge is left off such a chapter — the same on screen and in
 * print, since both draw this same description.
 */
export function nothingToSay(facts: PlaceFacts): boolean {
  return !facts.name?.trim() && !facts.when.trim();
}

/** The badge left off a chapter that has nothing to put on it. */
const NO_BADGE: Piece = { blocks: [] };

/** A badge's text lines, as a block inside its card. */
function badgeBlock(x: number, y: number, w: number, h: number, rotation: number, paragraphs: TextBlock["paragraphs"]): TextBlock {
  return { x, y, w, h, valign: "top", rotation, paragraphs };
}

/**
 * Garden Party's place badge: a luggage tag, tied on, with the place, the
 * region and the dates written on it.
 */
export function luggageTag(args: { cx: number; cy: number; w: number; rotation: number; facts: PlaceFacts; style: ThemeStyle }): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return NO_BADGE;
  const h = w * 0.52;
  const box = { cx, cy, w, h, rotation };
  const under: Shape[] = [
    { kind: "path", ...box, d: tagPath(toPt(w), toPt(h), 0.18, 8), fill: style.colors.card, shadow: true, stroke: { color: style.colors.title, width: 1.2, opacity: 0.85 } },
  ];
  // The eyelet, as a small ring near the clipped end.
  const hole = rotateAround(cx, cy, -w / 2 + h * 0.17, 0, rotation);
  under.push({ kind: "circle", cx: hole.x, cy: hole.y, r: h * 0.075, fill: style.colors.paper, stroke: { color: style.colors.title, width: 1.4 } });
  const inset = h * 0.34;
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ? "THE PLACE" : "THE TIME", font: style.fonts.label, size: 7.2, tracking: 1.6, color: style.colors.title, leading: 10 },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 17, leading: 20, color: style.colors.ink, shrinkTo: 11, gap: 2 },
  ];
  if (facts.region) lines.push({ text: facts.region, font: style.fonts.body, size: 8.6, leading: 12, color: style.colors.inkSoft, gap: 1, maxLines: 1 });
  if (facts.name) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 15, color: style.colors.title, gap: 3, maxLines: 1 });
  const left = cx - w / 2 + inset;
  const top = cy - h / 2 + h * 0.16;
  const blockW = w - inset - h * 0.12;
  const blockH = h * 0.74;
  const centre = rotateAround(cx, cy, left + blockW / 2 - cx, top + blockH / 2 - cy, rotation);
  const text = fitWords(badgeBlock(centre.x - blockW / 2, centre.y - blockH / 2, blockW, blockH, rotation, lines));
  return { under, texts: [text], blocks: [boxPolygon(box)] };
}

/**
 * Seaside Summer's: an "ADMIT ONE" ticket stub, the stub coloured, with the
 * region, the chapter, the dates and the chapter's number.
 */
export function admitOne(args: { cx: number; cy: number; w: number; rotation: number; facts: PlaceFacts; title: string; style: ThemeStyle }): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  const h = w * 0.44;
  const box = { cx, cy, w, h, rotation };
  const wPt = toPt(w);
  const hPt = toPt(h);
  const stub = 0.18;
  const under: Shape[] = [
    { kind: "path", ...box, d: ticketPath(wPt, hPt, 7), fill: style.colors.card, shadow: true },
  ];
  const stubBox = rotateAround(cx, cy, -w / 2 + (w * stub) / 2, 0, rotation);
  under.push({
    kind: "path",
    cx: stubBox.x,
    cy: stubBox.y,
    w: w * stub,
    h,
    rotation,
    d: ticketPath(wPt * stub, hPt, 7),
    fill: style.colors.soft,
  });
  const perforation = rotateAround(cx, cy, -w / 2 + w * stub, 0, rotation);
  under.push({
    kind: "path",
    cx: perforation.x,
    cy: perforation.y,
    w: fromPt(2),
    h: h * 0.9,
    rotation,
    d: `M1 0L1 ${hPt * 0.9}`,
    stroke: { color: style.colors.deep, width: 1.4, dash: [1.5, 4.5] },
  });
  const texts: TextBlock[] = [];
  // ADMIT ONE, turned up the stub.
  const stubText = lineAt({
    baseline: 0,
    w: h * 0.86,
    paragraph: { text: "ADMIT ONE", font: style.fonts.label, size: 9, tracking: 2, color: style.colors.ink, align: "center", shrinkTo: 7 },
  });
  const stubH = stubText.h;
  texts.push({ ...stubText, x: stubBox.x - (h * 0.86) / 2, y: stubBox.y - stubH / 2 + fromPt(1), rotation: rotation - 90 });
  const left = -w / 2 + w * stub + fromPt(12);
  const blockW = w * (1 - stub) - fromPt(22);
  const blockH = h - fromPt(20);
  const lines: TextBlock["paragraphs"] = [
    {
      text: (facts.region ?? facts.when).toUpperCase(),
      font: style.fonts.label,
      size: 7.6,
      tracking: 1.4,
      color: style.colors.title,
      leading: 11,
      maxLines: 1,
    },
    { text: args.title, font: style.fonts.display, size: 15, leading: 21, color: style.colors.ink, maxLines: 2, gap: 1 },
    { text: facts.when, font: style.fonts.body, size: 9, leading: 13, color: style.colors.inkSoft, gap: 2, maxLines: 1 },
    {
      text: `NO. ${String(facts.number).padStart(2, "0")}${facts.name ? ` · ${facts.name.toUpperCase()}` : ""}`,
      font: style.fonts.label,
      size: 7.2,
      tracking: 1,
      color: style.colors.deep,
      gap: 4,
      maxLines: 1,
    },
  ];
  const centre = rotateAround(cx, cy, left + blockW / 2, -h / 2 + fromPt(10) + blockH / 2, rotation);
  texts.push(fitWords(badgeBlock(centre.x - blockW / 2, centre.y - blockH / 2, blockW, blockH, rotation, lines)));
  return { under, texts, blocks: [boxPolygon(box)] };
}

/**
 * Cozy Woodland's: a trail pass — notched like a permit, a moss label bar
 * with the pass's name and number, the place, its region and dates.
 */
export function trailPass(args: {
  cx: number;
  cy: number;
  w: number;
  rotation: number;
  facts: PlaceFacts;
  kind: string;
  validFor: string;
  style: ThemeStyle;
}): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  const h = w * 0.46;
  const box = { cx, cy, w, h, rotation };
  const wPt = toPt(w);
  const hPt = toPt(h);
  const bar = 22;
  const under: Shape[] = [
    { kind: "path", ...box, d: passPath(wPt, hPt, 8), fill: style.colors.card, shadow: true },
    {
      kind: "path",
      ...box,
      w: w - fromPt(10),
      h: h - fromPt(10),
      d: rectPath(wPt - 10, hPt - 10),
      stroke: { color: style.tint.moss, width: 1.2, dash: [1, 3.6] },
    },
  ];
  const barAt = rotateAround(cx, cy, 0, -h / 2 + fromPt(bar / 2), rotation);
  under.push({ kind: "path", cx: barAt.x, cy: barAt.y, w, h: fromPt(bar), rotation, d: rectPath(wPt, bar), fill: style.colors.deep });
  const texts: TextBlock[] = [];
  const barLine = (text: string, align: "left" | "right") => {
    const line = lineAt({
      baseline: 0,
      w: w - fromPt(24),
      paragraph: { text, font: style.fonts.label, size: 9, tracking: 1.5, color: style.colors.card, align },
    });
    return { ...line, x: barAt.x - (w - fromPt(24)) / 2, y: barAt.y - line.h / 2 + fromPt(0.8), rotation };
  };
  texts.push(barLine(args.kind, "left"), barLine(`NO. ${String(facts.number).padStart(2, "0")}`, "right"));
  const left = -w / 2 + fromPt(14);
  const blockW = w - fromPt(28);
  const blockH = h - fromPt(bar + 16);
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 15, leading: 19, color: style.colors.ink, shrinkTo: 10 },
    {
      text: [facts.region, facts.name ? facts.when : null].filter(Boolean).join("  ·  ") || " ",
      font: style.fonts.body,
      size: 9,
      leading: 13,
      color: style.colors.inkSoft,
      gap: 2,
      maxLines: 1,
    },
    { text: args.validFor, font: style.fonts.hand, size: style.handSize, leading: 15, color: style.colors.title, gap: 4, maxLines: 1 },
  ];
  const centre = rotateAround(cx, cy, left + blockW / 2, -h / 2 + fromPt(bar + 8) + blockH / 2, rotation);
  texts.push(fitWords(badgeBlock(centre.x - blockW / 2, centre.y - blockH / 2, blockW, blockH, rotation, lines)));
  return { under, texts, blocks: [boxPolygon(box)] };
}

/**
 * A round postmark: two rings and wavy cancel lines, the place round the top
 * and the region round the bottom, the month and year in the middle.
 */
export function postmark(args: {
  cx: number;
  cy: number;
  /** The outer ring's radius, normalized. */
  r: number;
  rotation: number;
  top: string;
  bottom: string;
  middle: [string, string];
  color: string;
  font: ThemeStyle["fonts"]["label"];
  style: ThemeStyle;
  lines?: boolean;
}): Piece {
  const { cx, cy, r, rotation, style } = args;
  const lines = args.lines ?? true;
  // The rings art is drawn round (100, 100) with radius 82 in a 300 × 200 box (200 × 200 without lines).
  const art = lines ? ORN.postmark : ORN.postmarkRing;
  const boxW = lines ? 300 : 200;
  const k = r / 82;
  const size = boxW * k;
  // Turn the art's own centre (100, 100) about the ring's centre.
  const artCentre = rotateAround(cx, cy, (boxW / 2 - 100) * k, 0, rotation);
  const tint = { ...style.tint, ink: args.color };
  const over: Shape[] = [
    { kind: "ornament", art, cx: artCentre.x, cy: artCentre.y, size, rotation, tint, opacity: 0.9 },
  ];
  const rPt = toPt(r);
  const { top: topText, bottom: bottomText, topSize, bottomSize } = ringWords({
    top: args.top.toUpperCase(),
    bottom: args.bottom.toUpperCase(),
    font: args.font,
    rTop: rPt * 0.7,
    rBottom: rPt * 0.78,
    topSize: Math.max(6.5, rPt * 0.2),
    bottomSize: Math.max(6, rPt * 0.18),
  });
  const arcs: ArcText[] = [
    { cx, cy, r: rPt * 0.7, text: topText, font: args.font, size: topSize, tracking: topSize * 0.12, color: args.color, at: rotation, opacity: 0.92 },
    { cx, cy, r: rPt * 0.78, text: bottomText, font: args.font, size: bottomSize, tracking: bottomSize * 0.12, color: args.color, at: 180 + rotation, bottom: true, opacity: 0.92 },
  ].filter((arc) => arc.text.trim().length > 0);
  const mid = Math.max(6.5, rPt * 0.19);
  const texts: TextBlock[] = [
    {
      ...lineAt({
        baseline: cy - fromPt(mid * 0.15),
        x: cx - r * 0.5,
        w: r,
        rotation,
        paragraph: { text: args.middle[0].toUpperCase(), font: args.font, size: mid, color: args.color, align: "center", opacity: 0.92, shrinkTo: 5 },
      }),
    },
    {
      ...lineAt({
        baseline: cy + fromPt(mid * 1.05),
        x: cx - r * 0.5,
        w: r,
        rotation,
        paragraph: { text: args.middle[1].toUpperCase(), font: args.font, size: mid, color: args.color, align: "center", opacity: 0.92, shrinkTo: 5 },
      }),
    },
  ].filter((block) => block.paragraphs[0]!.text.trim().length > 0);
  // The ring and its words, as one round footprint (the cancel lines are allowed over prints' borders).
  return { over, arcs, texts, blocks: [boxPolygon({ cx, cy, w: r * 2.05, h: r * 2.05, rotation: 0 })] };
}

/**
 * The size words round a ring are set at so they take no more than about
 * half of it — a long place name set smaller rather than running into the
 * line round the other side. Tracking is taken as an eighth of the size.
 */
export function fitArc(text: string, font: ThemeStyle["fonts"]["label"], radius: number, size: number): number {
  const room = radius * Math.PI * 0.8;
  const width = measure(text, font, size) + size * 0.12 * Math.max(0, [...text].length - 1);
  return width > room ? Math.max(4.5, size * (room / width)) : size;
}

/**
 * The words round the top and the bottom of one ring — a postmark, a
 * stitched patch — at sizes that read. Each first takes its own half of the
 * ring (`fitArc`); words too long for that — a town of twenty-four letters —
 * share the whole ring between them at the size their face reads at, or
 * larger; and when even the whole ring will not hold both, the top keeps it
 * and the bottom (a region, a name printed larger elsewhere on the page) is
 * left off, rather than either running over the other.
 */
export function ringWords(args: {
  top: string;
  bottom: string;
  font: ThemeStyle["fonts"]["label"];
  rTop: number;
  rBottom: number;
  topSize: number;
  bottomSize: number;
}): { top: string; bottom: string; topSize: number; bottomSize: number } {
  const { top, bottom, font, rTop, rBottom } = args;
  const fitted = { top, bottom, topSize: fitArc(top, font, rTop, args.topSize), bottomSize: fitArc(bottom, font, rBottom, args.bottomSize) };
  const floor = FACES[font].minSize;
  const reads = (text: string, size: number) => !text.trim() || size >= floor - 1e-6;
  if (reads(top, fitted.topSize) && reads(bottom, fitted.bottomSize)) return fitted;
  // The angle a run of words takes round its ring, radians, tracked an eighth of its size.
  const span = (text: string, size: number, r: number) => (text.trim() ? (measure(text, font, size) + size * 0.12 * Math.max(0, [...text].length - 1)) / r : 0);
  const ring = Math.PI * 2 - 0.6;
  for (let size = Math.max(args.topSize, args.bottomSize); size >= floor - 1e-6; size -= 0.25) {
    if (span(top, Math.min(size, args.topSize), rTop) + span(bottom, Math.min(size, args.bottomSize), rBottom) <= ring) {
      return { top, bottom, topSize: Math.min(size, args.topSize), bottomSize: Math.min(size, args.bottomSize) };
    }
  }
  for (let size = args.topSize; size >= floor - 1e-6; size -= 0.25) {
    if (span(top, size, rTop) <= ring) return { top, bottom: "", topSize: size, bottomSize: fitted.bottomSize };
  }
  return fitted;
}

/** A perforated postage stamp with a picture, as a label shape — city chapters and postcards. */
export function stampShape(box: Rotated, color: string): PathShape {
  return { kind: "path", ...box, d: stampPath(toPt(box.w), toPt(box.h), 3, 7.5), fill: color, shadow: true };
}

/** The place an ornament or a badge stands: a convenience for the fixed compositions. */
export function ornament(
  art: string,
  at: { cx: number; cy: number; size: number; rotation?: number; flip?: boolean; bleed?: boolean; sticker?: boolean },
  style: ThemeStyle,
): OrnamentShape {
  return {
    kind: "ornament",
    art,
    cx: at.cx,
    cy: at.cy,
    size: at.size,
    rotation: at.rotation ?? 0,
    tint: style.tint,
    ...(at.flip ? { flip: true } : {}),
    ...(at.bleed ? { bleed: true } : {}),
    ...(at.sticker ? { sticker: true } : {}),
  };
}

