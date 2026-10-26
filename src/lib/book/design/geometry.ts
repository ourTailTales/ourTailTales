import { FACE_METRICS } from "@/lib/book/design/font-metrics";
import { artOf, inkOf } from "@/lib/book/design/ornaments/art";
import {
  archPath,
  ellipsePath,
  normalizePath,
  rectPath,
  roundedRectPath,
} from "@/lib/book/design/paths";
import {
  PAGE_PT,
  photoWindow,
  type ArcText,
  type FontRole,
  type OrnamentShape,
  type Print,
  type Rotated,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { faceFor, layoutTextBlock, measure } from "@/lib/book/design/text";

/**
 * The shared geometry the designs, the renderers and the tests all lean on:
 * where an ornament's ink really is, whether two things touch, where each
 * letter of a postmark goes, what outline a shaped print has.
 */

export type Vec = [number, number];
/** A convex polygon, normalized page space. */
export type Polygon = Vec[];

/* ------------------------------ footprints ------------------------------ */

/** A turned rectangle's four corners. */
export function boxPolygon(box: Rotated): Polygon {
  const radians = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const hw = box.w / 2;
  const hh = box.h / 2;
  return ([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] as Vec[]).map(([x, y]) => [
    box.cx + x * cos - y * sin,
    box.cy + x * sin + y * cos,
  ]);
}

const HULLS = new Map<string, Vec[]>();

/** The convex hull of every point (control points too) a drawing's ink passes through, in its own units. */
function artHull(id: string, sticker: boolean): Vec[] {
  const key = `${id}|${sticker}`;
  let hull = HULLS.get(key);
  if (hull) return hull;
  const def = artOf(id);
  const points: Vec[] = [];
  for (const layer of def.layers) {
    if (layer.kind !== "shape") continue;
    const pad = layer.stroke ? (layer.width ?? 1) / 2 : 0;
    for (const command of normalizePath(layer.d)) {
      if (command.op === "Z") continue;
      const all: Vec[] = command.op === "C" ? [[command.x1, command.y1], [command.x2, command.y2], [command.x, command.y]] : [[command.x, command.y]];
      for (const [x, y] of all) {
        if (pad) points.push([x - pad, y - pad], [x + pad, y - pad], [x + pad, y + pad], [x - pad, y + pad]);
        else points.push([x, y]);
      }
    }
  }
  hull = convexHull(points);
  if (sticker) {
    // The die-cut edge grows the outline evenly; its box says by how much.
    const ink = inkOf(def, true);
    hull = convexHull([...hull, [ink.x, ink.y], [ink.x + ink.w, ink.y], [ink.x + ink.w, ink.y + ink.h], [ink.x, ink.y + ink.h]]);
  }
  HULLS.set(key, hull);
  return hull;
}

function convexHull(points: Vec[]): Vec[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const cross = (o: Vec, a: Vec, b: Vec) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec[] = [];
  for (const p of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * How an ornament's own units map to the page: centred on its box, scaled
 * to `size`, mirrored, turned. The renderers apply exactly this.
 */
export function ornamentPoint(shape: OrnamentShape, x: number, y: number): Vec {
  const def = artOf(shape.art);
  const k = shape.size / def.w;
  let lx = (x - def.w / 2) * k;
  const ly = (y - def.h / 2) * k;
  if (shape.flip) lx = -lx;
  const radians = (shape.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [shape.cx + lx * cos - ly * sin, shape.cy + lx * sin + ly * cos];
}

/** Where an ornament's ink lands on the page, as a convex outline. */
export function ornamentPolygon(shape: OrnamentShape): Polygon {
  return artHull(shape.art, Boolean(shape.sticker)).map(([x, y]) => ornamentPoint(shape, x, y));
}

/** The height of an ornament's box on the page. */
export function ornamentHeight(shape: Pick<OrnamentShape, "art" | "size">): number {
  const def = artOf(shape.art);
  return (shape.size * def.h) / def.w;
}

/**
 * A shaped print's outline (or its photograph's) on the page, as the hull of
 * its path — an oval's ellipse, an arch's round top — so a flower can sit in
 * the corner an arch leaves empty.
 */
function shapedPolygon(print: Print, which: "outer" | "window"): Polygon {
  const points: Vec[] = [];
  for (const command of normalizePath(printOutline(print, which))) {
    if (command.op === "Z") continue;
    points.push([command.x, command.y]);
    if (command.op === "C") points.push([command.x1, command.y1], [command.x2, command.y2]);
  }
  return convexHull(points).map(([x, y]) => {
    const point = rotatedPoint(print, x / PAGE_PT - print.w / 2, y / PAGE_PT - print.h / 2);
    return [point.cx, point.cy] as Vec;
  });
}

/** A whole print, border and all, on the page. */
export function printPolygon(print: Print): Polygon {
  return print.shape && print.shape !== "rect" ? shapedPolygon(print, "outer") : boxPolygon(print);
}

/** A print's photograph, on the page. */
export function photoPolygon(print: Print): Polygon {
  if (print.shape && print.shape !== "rect") return shapedPolygon(print, "window");
  const window = photoWindow(print);
  return boxPolygon({
    ...rotatedPoint(print, window.x + window.w / 2 - print.w / 2, window.y + window.h / 2 - print.h / 2),
    w: window.w,
    h: window.h,
    rotation: print.rotation,
  });
}

function rotatedPoint(box: Rotated, dx: number, dy: number): { cx: number; cy: number } {
  const radians = (box.rotation * Math.PI) / 180;
  return {
    cx: box.cx + dx * Math.cos(radians) - dy * Math.sin(radians),
    cy: box.cy + dx * Math.sin(radians) + dy * Math.cos(radians),
  };
}

/**
 * Where a text block's words actually are: the box round the lines it sets,
 * not the room it was given. A caption allowed half the page but holding one
 * line stops at that line.
 */
export function textPolygon(block: TextBlock): Polygon | null {
  const laid = layoutTextBlock(block);
  if (laid.lines.length === 0) return null;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const line of laid.lines) {
    const metrics = FACE_METRICS[line.font];
    const start =
      line.align === "center"
        ? line.left + (line.width - line.textWidth) / 2
        : line.align === "right"
          ? line.left + line.width - line.textWidth
          : line.left;
    left = Math.min(left, start);
    right = Math.max(right, start + line.textWidth);
    top = Math.min(top, line.baseline - metrics.ascent * line.size);
    bottom = Math.max(bottom, line.baseline + metrics.descent * line.size);
  }
  for (const pill of laid.pills) {
    left = Math.min(left, pill.cx - pill.w / 2);
    right = Math.max(right, pill.cx + pill.w / 2);
  }
  const blockCx = laid.left + laid.width / 2;
  const blockCy = laid.top + laid.height / 2;
  const cx = laid.left + (left + right) / 2;
  const cy = laid.top + (top + bottom) / 2;
  const turned = rotatedPoint({ cx: blockCx / PAGE_PT, cy: blockCy / PAGE_PT, w: 0, h: 0, rotation: laid.rotation }, (cx - blockCx) / PAGE_PT, (cy - blockCy) / PAGE_PT);
  return boxPolygon({ ...turned, w: (right - left) / PAGE_PT, h: (bottom - top) / PAGE_PT, rotation: laid.rotation });
}

/** The ring an arc of text occupies, as the square round its outer edge. */
export function arcPolygon(arc: ArcText): Polygon {
  const outer = (arc.r + arc.size) / PAGE_PT;
  return boxPolygon({ cx: arc.cx, cy: arc.cy, w: outer * 2, h: outer * 2, rotation: 0 });
}

/* ------------------------------ touching ------------------------------ */

function project(polygon: Polygon, axis: Vec): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of polygon) {
    const value = x * axis[0] + y * axis[1];
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return [min, max];
}

/** Whether two convex polygons come within `pad` of each other (separating axes). */
export function polygonsTouch(a: Polygon, b: Polygon, pad = 0): boolean {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i += 1) {
      const p = polygon[i]!;
      const q = polygon[(i + 1) % polygon.length]!;
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (length < 1e-12) continue;
      const axis: Vec = [-(q[1] - p[1]) / length, (q[0] - p[0]) / length];
      const [minA, maxA] = project(a, axis);
      const [minB, maxB] = project(b, axis);
      if (maxA + pad <= minB || maxB + pad <= minA) return false;
    }
  }
  return true;
}

export function polygonBounds(polygon: Polygon): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of polygon) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/** Whether a polygon keeps `edge` clear of every side of the page. */
export function insidePage(polygon: Polygon, edge: number): boolean {
  const { minX, minY, maxX, maxY } = polygonBounds(polygon);
  return minX >= edge - 1e-9 && minY >= edge - 1e-9 && maxX <= 1 - edge + 1e-9 && maxY <= 1 - edge + 1e-9;
}

/* ------------------------------ shaped prints ------------------------------ */

/** A print's outline (`which: "outer"`) or its photograph's (`"window"`), in points from the print's own top-left. */
export function printOutline(print: Print, which: "outer" | "window"): string {
  const shape = print.shape ?? "rect";
  const window = photoWindow(print);
  const x = which === "outer" ? 0 : window.x * PAGE_PT;
  const y = which === "outer" ? 0 : window.y * PAGE_PT;
  const w = (which === "outer" ? print.w : window.w) * PAGE_PT;
  const h = (which === "outer" ? print.h : window.h) * PAGE_PT;
  switch (shape) {
    case "oval":
      return ellipsePath(x + w / 2, y + h / 2, w / 2, h / 2);
    case "arch": {
      const foot = which === "outer" ? 6 : 3;
      return archPath(w, h, foot, x, y);
    }
    case "rounded": {
      const r = (print.radius ?? 0.012) * PAGE_PT - (which === "window" ? print.side * PAGE_PT * 0.6 : 0);
      return roundedRectPath(w, h, Math.max(1, r), x, y);
    }
    default:
      return rectPath(w, h, x, y);
  }
}

/* ------------------------------ captions on prints ------------------------------ */

/**
 * The caption written on a print's deep bottom edge, sized once for both
 * renderers: as large as the border allows (or the design asks), and
 * smaller if the words would run past the photograph's width.
 */
export function printCaption(
  print: Print,
): { text: string; font: FontRole; size: number; baselineFromBottom: number } | null {
  if (!print.caption) return null;
  const bottomPt = print.bottom * PAGE_PT;
  const font = faceFor(print.captionFont ?? "hand", print.caption);
  let size = print.captionSize ?? Math.min(bottomPt * 0.52, 20);
  const room = Math.max(10, (print.w - print.side * 2) * PAGE_PT * 0.94);
  const width = measure(print.caption, font, size);
  if (width > room) size *= room / width;
  const metrics = FACE_METRICS[font];
  // The words' own height, centred in the border.
  const capHeight = (metrics.ascent * 0.72) * size;
  const baselineFromBottom = Math.max(bottomPt * 0.3, (bottomPt - capHeight) / 2);
  return { text: print.caption, font, size, baselineFromBottom };
}

/* ------------------------------ arc text ------------------------------ */

export type ArcGlyph = { char: string; x: number; y: number; rotation: number };

/**
 * Each letter of an arc of text: its baseline-left point in points on the
 * page and the angle it is turned to (degrees clockwise). Widths are the
 * book's own (`font-metrics.ts`), so the PDF and the screen agree.
 */
export function layoutArc(arc: ArcText): ArcGlyph[] {
  const characters = [...arc.text];
  const tracking = arc.tracking ?? 0;
  const font = faceFor(arc.font, arc.text);
  const advances = characters.map((character) => measure(character, font, arc.size) + tracking);
  const total = advances.reduce((sum, value) => sum + value, 0) - tracking;
  const cx = arc.cx * PAGE_PT;
  const cy = arc.cy * PAGE_PT;
  const glyphs: ArcGlyph[] = [];
  if (!arc.bottom) {
    // Clockwise along the top, the letters' feet towards the centre.
    let angle = (arc.at ?? 0) - ((total / arc.r) * 180) / Math.PI / 2;
    for (const [index, character] of characters.entries()) {
      const radians = ((angle - 90) * Math.PI) / 180;
      glyphs.push({ char: character, x: cx + Math.cos(radians) * arc.r, y: cy + Math.sin(radians) * arc.r, rotation: angle });
      angle += ((advances[index]! / arc.r) * 180) / Math.PI;
    }
  } else {
    // Counter-clockwise along the bottom, the letters' heads towards the
    // centre, so the words read left to right the right way up.
    let angle = (arc.at ?? 180) + ((total / arc.r) * 180) / Math.PI / 2;
    for (const [index, character] of characters.entries()) {
      const radians = ((angle - 90) * Math.PI) / 180;
      glyphs.push({ char: character, x: cx + Math.cos(radians) * arc.r, y: cy + Math.sin(radians) * arc.r, rotation: angle - 180 });
      angle -= ((advances[index]! / arc.r) * 180) / Math.PI;
    }
  }
  return glyphs;
}
