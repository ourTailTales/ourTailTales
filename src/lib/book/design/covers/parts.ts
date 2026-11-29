import { fromPt, lineAt, nameLines, toPt } from "@/lib/book/design/common";
import type { CoverLabelEdge } from "@/lib/book/design/designs/define";
import { FACES, type FaceId } from "@/lib/book/design/faces";
import { FACE_METRICS } from "@/lib/book/design/font-metrics";
import { boxPolygon, type Polygon } from "@/lib/book/design/geometry";
import { cloudPath, decklePath, rectPath, roundedRectPath, scallopRectPath, ticketPath } from "@/lib/book/design/paths";
import {
  between,
  pick,
  rotateAround,
  type DesignContext,
  type Paragraph,
  type PathShape,
  type PatternPaint,
  type Print,
  type Rotated,
  type TapeShape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { faceFor } from "@/lib/book/design/text";
import type { Piece } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";

/**
 * The pieces every cover style is built from: the name with the lines under
 * it, set to fit the room the composition gives them; a label cut the
 * theme's way; tape; and the safe crop of a photograph.
 */

/** Half an inch inside the 8.5in trim: where a cover's words must stay. */
export const COVER_SAFE = 0.5 / 8.5;
/** The words' own margin: a little inside the safe line, so nothing sits on it. */
export const WORDS_EDGE = COVER_SAFE + 0.012;

/* ------------------------------ the name ------------------------------ */

export type TitleLines = {
  /** The name, then the tagline and the years when there are any. */
  blocks: TextBlock[];
  /** How far down the page the words reach, from the top of the name to the foot of the last line. */
  top: number;
  bottom: number;
  /** The widest line, as a share of the page. */
  width: number;
};

type Line = { text: string; font: FaceId; size: number; color: string; tracking?: number; uppercase?: boolean };

function ascent(font: FaceId, text: string, size: number): number {
  return FACE_METRICS[faceFor(font, text)].ascent * size;
}

function descent(font: FaceId, text: string, size: number): number {
  return FACE_METRICS[faceFor(font, text)].descent * size;
}

/**
 * The pet's name, as large as the room allows up to `size`, with the
 * tagline and the years under it: one line when it fits, two balanced lines
 * when it does not, stepping down until the whole group stands inside
 * `top`..`bottom` — never under what its face reads at, never cut. The
 * group is centred in the room (or set at its top or foot).
 */
export function titleLines(args: {
  name: string;
  face: FaceId;
  size: number;
  color: string;
  x: number;
  w: number;
  top: number;
  bottom: number;
  align?: "center" | "left";
  valign?: "middle" | "top" | "bottom";
  outline?: Paragraph["outline"];
  tracking?: number;
  uppercase?: boolean;
  tagline?: Line | null;
  years?: Line | null;
  /** Space between the name and the line under it, points. */
  gap?: number;
}): TitleLines {
  const align = args.align ?? "center";
  const floor = Math.max(FACES[args.face].minSize, 14);
  const fit = (tagline: Line | null | undefined) => {
    let found: { blocks: TextBlock[]; top: number; bottom: number; size: number } | null = null;
    for (let size = args.size; ; size = Math.max(floor, size - 2)) {
      found = { ...setAt(size, tagline), size };
      if (found.bottom - found.top <= args.bottom - args.top || size <= floor) break;
    }
    return found!;
  };
  // The theme's line under the name gives way to the name itself, when keeping
  // it would set a long name much smaller than the room was meant for.
  let best = fit(args.tagline);
  if (args.tagline && best.size < args.size * 0.6) {
    const without = fit(null);
    if (without.size > best.size + 4) best = without;
  }
  const room = args.bottom - args.top;
  const used = best.bottom - best.top;
  const valign = args.valign ?? "middle";
  const shift = (valign === "top" ? args.top : valign === "bottom" ? args.bottom - used : args.top + (room - used) / 2) - best.top;
  const blocks = best.blocks.map((block) => ({ ...block, y: block.y + shift }));
  return { blocks, top: best.top + shift, bottom: best.bottom + shift, width: Math.max(...blocks.map((block) => block.w)) };

  function setAt(size: number, tagline: Line | null | undefined): { blocks: TextBlock[]; top: number; bottom: number } {
    const name = nameLines({
      baseline: 0,
      x: args.x,
      w: args.w,
      // A long name goes onto two lines before it is set much smaller than the room was meant for.
      oneLine: Math.min(size, Math.max(floor, 26, Math.round(size * 0.62))),
      paragraph: {
        text: args.name,
        font: args.face,
        size,
        color: args.color,
        align,
        ...(args.outline ? { outline: args.outline } : {}),
        ...(args.tracking ? { tracking: args.tracking } : {}),
        ...(args.uppercase ? { uppercase: true } : {}),
      },
    });
    const nameSize = name.paragraphs[0]!.size;
    const blocks: TextBlock[] = [name];
    let top = name.y;
    let baseline = 0;
    // A script's longest descenders are rare; most names clear the line under them at two thirds of its depth.
    let lastDescent = Math.max(descent(args.face, args.name, nameSize) * 0.68, nameSize * 0.12) + (args.outline?.width ?? 0);
    let bottom = Math.max(name.y + name.h, fromPt(lastDescent));
    const under = (line: Line, gap: number) => {
      baseline += fromPt(lastDescent + gap + ascent(line.font, line.text, line.size) * 0.86);
      const block = lineAt({
        baseline,
        x: args.x,
        w: args.w,
        paragraph: {
          text: line.text,
          font: line.font,
          size: line.size,
          color: line.color,
          align,
          shrinkTo: Math.max(FACES[line.font].minSize, line.size * 0.72),
          ...(line.tracking ? { tracking: line.tracking } : {}),
          ...(line.uppercase ? { uppercase: true } : {}),
        },
      });
      blocks.push(block);
      lastDescent = descent(line.font, line.text, line.size);
      bottom = block.y + block.h;
    };
    if (tagline) under(tagline, args.gap ?? Math.max(5, nameSize * 0.06));
    if (args.years) under(args.years, tagline ? 5 : (args.gap ?? Math.max(6, nameSize * 0.08)));
    top = Math.min(top, ...blocks.map((block) => block.y));
    return { blocks, top, bottom };
  }
}

/* ------------------------------ labels ------------------------------ */

/** A label's outline, cut the theme's way, in points from its top-left. */
export function labelPath(edge: CoverLabelEdge, w: number, h: number, random: () => number): string {
  switch (edge) {
    case "scallop":
      return scallopRectPath(w, h, Math.min(7, h / 7));
    case "deckle":
      return decklePath(w, h, 2.6, random);
    case "cloud":
      return cloudPath(w, h, Math.min(9, h * 0.14), 0, 0, Math.max(9, Math.round(w / 34)));
    case "ticket":
      return ticketPath(w, h, Math.min(10, h * 0.16), 0.5, 0);
    case "rounded":
    default:
      return roundedRectPath(w, h, Math.min(14, h * 0.22));
  }
}

/** A label of the theme's card, in its outline, with a faint shadow. */
export function label(args: {
  box: Rotated;
  edge: CoverLabelEdge;
  fill: string;
  random: () => number;
  pattern?: PatternPaint;
  stroke?: PathShape["stroke"];
  shadow?: boolean;
}): PathShape {
  const { box } = args;
  // A cloud's bumps reach past its box; a little more box keeps the words inside them.
  return {
    kind: "path",
    ...box,
    d: labelPath(args.edge, toPt(box.w), toPt(box.h), args.random),
    fill: args.fill,
    ...(args.pattern ? { pattern: args.pattern } : {}),
    ...(args.stroke ? { stroke: args.stroke } : {}),
    shadow: args.shadow ?? true,
  };
}

/** A fine line inside a label, round its words: stitching, or a printed keyline. */
export function keyline(box: Rotated, inset: number, color: string, dashed: boolean): PathShape {
  const w = toPt(box.w - inset * 2);
  const h = toPt(box.h - inset * 2);
  return {
    kind: "path",
    ...box,
    w: box.w - inset * 2,
    h: box.h - inset * 2,
    d: rectPath(w, h),
    stroke: { color, width: 0.8, opacity: 0.75, ...(dashed ? { dash: [4, 3] as const } : {}) },
  };
}

/** A strip of the theme's washi tape across a point, at a turn. */
export function tapeAt(args: { cx: number; cy: number; rotation: number; style: ThemeStyle; random: () => number; length?: number }): TapeShape {
  const roll = pick(args.random, args.style.tapes);
  return {
    kind: "tape",
    cx: args.cx,
    cy: args.cy,
    w: args.length ?? 0.12,
    h: 0.032,
    rotation: args.rotation,
    color: roll.color,
    opacity: 0.85,
    pattern: { id: roll.pattern, ink: "#ffffff" },
  };
}

/** Tape over both short ends of a label, a little askew. */
export function tapeEnds(box: Rotated, style: ThemeStyle, random: () => number): TapeShape[] {
  return [-1, 1].map((end) => {
    const at = rotateAround(box.cx, box.cy, end * (box.w / 2 - 0.006), between(random, -0.01, 0.01), box.rotation);
    return tapeAt({ cx: at.x, cy: at.y, rotation: box.rotation + 90 + end * between(random, 6, 14), style, random, length: Math.min(box.h + 0.04, 0.13) });
  });
}

/** A piece made of shapes under, tape over, and its words. */
export function piece(under: PathShape[], over: TapeShape[], texts: TextBlock[], blocks: Polygon[] = []): Piece {
  return { under, over, texts, blocks: [...blocks, ...under.map((shape) => boxPolygon(shape)), ...over.map((tape) => boxPolygon(tape))] };
}

/* ------------------------------ photographs ------------------------------ */

/**
 * Where the subject of a photograph probably is, for a frame that has to
 * crop it: the subject the book was told about (`DesignContext.focusOf`),
 * or — knowing nothing — the middle across, and a little above the middle
 * of a tall picture, where a pet's head is in nearly every portrait of one.
 * The crop is made with the photograph's real shape, so it takes off no
 * more than the frame needs. Nothing, when the shape is unknown: both
 * renderers then crop about the middle, as they always have.
 */
export function safeCrop(context: DesignContext, photoId: string | undefined): Pick<Print, "focus" | "photoAspect"> {
  if (!photoId) return {};
  const aspect = context.aspectOf?.(photoId);
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) return {};
  const known = context.focusOf?.(photoId);
  const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
  const focus = known ? { x: clamp(known.x), y: clamp(known.y) } : { x: 0.5, y: aspect < 0.95 ? 0.42 : 0.5 };
  return { focus, photoAspect: aspect };
}

/**
 * The part of a photograph its subject is kept in, as an outline on the
 * page: the middle of the window, a little high, with room round the face.
 * Ornaments laid over an edge-to-edge photograph keep off it.
 */
export function subjectZone(print: Print): Polygon {
  // An edge-to-edge photograph is carried past the trim onto the part of the
  // board that overhangs (`design/cover.ts`); the subject is kept in the
  // part that is the board's face, as it was before it was carried out.
  if (print.edgeToEdge && !(print.rotation ?? 0)) {
    const left = Math.max(0, print.cx - print.w / 2);
    const right = Math.min(1, print.cx + print.w / 2);
    const top = Math.max(0, print.cy - print.h / 2);
    const bottom = Math.min(1, print.cy + print.h / 2);
    if (right > left && bottom > top) {
      print = { ...print, cx: (left + right) / 2, cy: (top + bottom) / 2, w: right - left, h: bottom - top };
    }
  }
  const w = print.w - print.side * 2;
  const h = print.h - print.side - print.bottom;
  return boxPolygon({ cx: print.cx, cy: print.cy - (print.bottom - print.side) / 2 - h * 0.06, w: w * 0.64, h: h * 0.62, rotation: print.rotation });
}
