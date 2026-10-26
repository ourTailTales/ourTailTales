import { circlePath, ellipsePath, num, rectPath, rotate, pathThrough } from "@/lib/book/design/paths";
import type { BuiltinPatternId, BuiltinTapePattern, PatternPaint, PatternId, TapePattern } from "@/lib/book/design/primitives";

/**
 * The patterns papers and tape are printed with, as one repeating tile each.
 *
 * A tile is a few flat shapes in a small box, in points. The screen fills an
 * outline with it as an SVG `<pattern>`; the PDF lays the same tile out
 * edge to edge as a reusable sheet and clips it to the same outline — so the
 * two start from the same corner, repeat at the same pitch and agree to the
 * point. Every shape stays inside its tile: an SVG pattern cuts off anything
 * that strays over the edge, and the PDF must not draw what it does not.
 *
 * Sizes follow the theme mockups (1200px to the 8.5in page, so about half a
 * point per pixel).
 */

export type TileShape = { d: string; fill: string; op?: number };
export type Tile = { w: number; h: number; shapes: TileShape[] };

const WHITE = "#ffffff";

/** A band across the tile, cut to it — for stripes that run at an angle. */
function diagonalBands(size: number, width: number, color: string, op?: number): TileShape[] {
  // Stripes at 45°, period `size` along x: the band x + y ∈ [c, c + width],
  // repeated every `size`, clipped to the square by hand.
  const shapes: TileShape[] = [];
  for (const c of [-size, 0, size]) {
    const polygon = clipToSquare(
      [
        [c, 0],
        [c + width, 0],
        [c + width - size, size],
        [c - size, size],
      ],
      size,
    );
    if (polygon.length >= 3) {
      shapes.push({ d: `M${polygon.map(([x, y]) => `${num(x)} ${num(y)}`).join("L")}Z`, fill: color, op });
    }
  }
  return shapes;
}

/** Sutherland–Hodgman against the square 0..size. */
function clipToSquare(points: [number, number][], size: number): [number, number][] {
  const edges: [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]][] = [
    [(p) => p[0] >= 0, (a, b) => cut(a, b, 0, (p) => p[0])],
    [(p) => p[0] <= size, (a, b) => cut(a, b, size, (p) => p[0])],
    [(p) => p[1] >= 0, (a, b) => cut(a, b, 0, (p) => p[1])],
    [(p) => p[1] <= size, (a, b) => cut(a, b, size, (p) => p[1])],
  ];
  let out = points;
  for (const [inside, intersect] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i += 1) {
      const current = input[i]!;
      const previous = input[(i + input.length - 1) % input.length]!;
      if (inside(current)) {
        if (!inside(previous)) out.push(intersect(previous, current));
        out.push(current);
      } else if (inside(previous)) {
        out.push(intersect(previous, current));
      }
    }
  }
  return out;
}

function cut(a: [number, number], b: [number, number], at: number, axis: (p: [number, number]) => number): [number, number] {
  const t = (at - axis(a)) / (axis(b) - axis(a));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Five round petals and a centre. */
function smallFlower(cx: number, cy: number, r: number, petal: string, centre: string, op?: number): TileShape[] {
  const shapes: TileShape[] = [];
  for (let i = 0; i < 5; i += 1) {
    shapes.push({ d: pathThrough(ellipsePath(cx, cy - r * 0.95, r * 0.72, r), rotate(i * 72, cx, cy)), fill: petal, op });
  }
  shapes.push({ d: circlePath(cx, cy, r * 0.52), fill: centre, op: 0.85 });
  return shapes;
}

const HEART = (x: number, y: number, k: number) =>
  pathThrough("M13 16 C6 11 6 6 9.5 6 C11.5 6 13 8 13 8 C13 8 14.5 6 16.5 6 C20 6 20 11 13 16Z", [k, 0, 0, k, x, y]);

/* ------------------------------ registered patterns ------------------------------ */

const PAPERS = new Map<string, (paint: PatternPaint) => Tile>();
const TAPES = new Map<string, (ink: string) => Tile>();

const BUILTIN_PAPERS: ReadonlySet<string> = new Set<BuiltinPatternId>([
  "gingham", "dots", "stripes", "pinstripe", "grid", "ditsy", "cabana", "waves", "hearts", "flowers", "leaves",
  "linen", "speckle", "plaid", "fairisle", "knit", "stars",
]);
const BUILTIN_TAPES: ReadonlySet<string> = new Set<BuiltinTapePattern>(["dots", "stripes", "grid", "hearts", "flowers", "waves", "leaves", "gingham"]);

/**
 * Adds a paper pattern a theme brings with it — a quilt, ripples, sprinkles.
 * The tile follows the same rules as the built-in ones: a few flat shapes,
 * every one inside the tile.
 */
export function definePattern(id: PatternId, tile: (paint: PatternPaint) => Tile): PatternId {
  if (BUILTIN_PAPERS.has(id) || PAPERS.has(id)) throw new Error(`Pattern ${id} is defined twice.`);
  PAPERS.set(id, tile);
  return id;
}

/** Adds a print for washi tape, drawn in `ink` (white, mostly) over the tape's colour. */
export function defineTapePattern(id: TapePattern, tile: (ink: string) => Tile): TapePattern {
  if (BUILTIN_TAPES.has(id) || TAPES.has(id)) throw new Error(`Tape pattern ${id} is defined twice.`);
  TAPES.set(id, tile);
  return id;
}

/** A tile with nothing on it: what an unknown pattern prints, rather than failing a whole book. */
const EMPTY: Tile = { w: 10, h: 10, shapes: [] };

/** A paper pattern's tile. */
export function paperTile(paint: PatternPaint): Tile {
  if (!BUILTIN_PAPERS.has(paint.id)) return PAPERS.get(paint.id)?.(paint) ?? EMPTY;
  return builtinPaperTile({ ...paint, id: paint.id as BuiltinPatternId });
}

function builtinPaperTile(paint: PatternPaint & { id: BuiltinPatternId }): Tile {
  const k = paint.scale ?? 1;
  const ink = paint.ink;
  const op = paint.opacity;
  const id: BuiltinPatternId = paint.id;
  switch (id) {
    case "gingham": {
      const s = 14 * k;
      return {
        w: s,
        h: s,
        shapes: [
          { d: rectPath(s / 2, s), fill: ink, op: 0.45 * (op ?? 1) },
          { d: rectPath(s, s / 2), fill: ink, op: 0.45 * (op ?? 1) },
        ],
      };
    }
    case "dots": {
      const s = 13.3 * k;
      return {
        w: s,
        h: s,
        shapes: [
          { d: circlePath(s * 0.23, s * 0.23, s * 0.13), fill: ink, op },
          { d: circlePath(s * 0.73, s * 0.73, s * 0.13), fill: ink, op },
        ],
      };
    }
    case "stripes": {
      const s = 22.4 * k;
      return { w: s, h: s, shapes: [{ d: rectPath(s / 2, s), fill: ink, op }] };
    }
    case "cabana": {
      const s = 26 * k;
      return { w: s, h: s, shapes: [{ d: rectPath(s * 0.42, s), fill: ink, op }, { d: rectPath(s * 0.06, s, s * 0.6), fill: ink, op: 0.6 * (op ?? 1) }] };
    }
    case "pinstripe": {
      const s = 9.2 * k;
      return { w: s, h: s, shapes: [{ d: rectPath(1.6 * k, s), fill: ink, op }] };
    }
    case "grid": {
      const s = 15.3 * k;
      const line = 0.82 * k;
      return {
        w: s,
        h: s,
        shapes: [
          { d: rectPath(line, s, s - line, 0), fill: ink, op },
          { d: rectPath(s - line, line, 0, s - line), fill: ink, op },
        ],
      };
    }
    case "ditsy": {
      const s = 32.6 * k;
      const r = 2.6 * k;
      return {
        w: s,
        h: s,
        shapes: [
          ...smallFlower(s * 0.22, s * 0.27, r, ink, paint.ink2 ?? WHITE, op),
          ...smallFlower(s * 0.72, s * 0.71, r, ink, paint.ink2 ?? WHITE, op),
          { d: pathThrough(`M${num(s * 0.6)} ${num(s * 0.24)} q${num(3 * k)} ${num(-3 * k)} ${num(5 * k)} ${num(1 * k)} q${num(-2 * k)} ${num(2.4 * k)} ${num(-5 * k)} ${num(-1 * k)}Z`), fill: ink, op: 0.7 * (op ?? 1) },
          { d: pathThrough(`M${num(s * 0.12)} ${num(s * 0.76)} q${num(3 * k)} ${num(-3 * k)} ${num(5 * k)} ${num(1 * k)} q${num(-2 * k)} ${num(2.4 * k)} ${num(-5 * k)} ${num(-1 * k)}Z`), fill: ink, op: 0.7 * (op ?? 1) },
        ],
      };
    }
    case "waves": {
      const w = 24.5 * k;
      const h = 13.3 * k;
      const y = h * 0.62;
      const amp = 3.1 * k;
      const t = 1.25 * k;
      // A wave band of thickness `t`, built as a filled outline so it can be
      // clipped to the tile like everything else.
      const top = `M0 ${num(y - t)} C${num(w * 0.17)} ${num(y - t - amp * 1.3)} ${num(w * 0.33)} ${num(y - t - amp * 1.3)} ${num(w * 0.5)} ${num(y - t)} C${num(w * 0.67)} ${num(y - t + amp * 1.3)} ${num(w * 0.83)} ${num(y - t + amp * 1.3)} ${num(w)} ${num(y - t)}`;
      const bottom = `L${num(w)} ${num(y + t)} C${num(w * 0.83)} ${num(y + t + amp * 1.3)} ${num(w * 0.67)} ${num(y + t + amp * 1.3)} ${num(w * 0.5)} ${num(y + t)} C${num(w * 0.33)} ${num(y + t - amp * 1.3)} ${num(w * 0.17)} ${num(y + t - amp * 1.3)} 0 ${num(y + t)}Z`;
      return { w, h, shapes: [{ d: pathThrough(top + bottom), fill: ink, op }] };
    }
    case "hearts": {
      const s = 13 * k;
      return { w: s, h: s * 0.85, shapes: [{ d: HEART(0, -1 * k, 0.5 * k), fill: ink, op }] };
    }
    case "flowers": {
      const s = 14 * k;
      return { w: s, h: s * 0.86, shapes: smallFlower(s / 2, s * 0.43, 1.9 * k, ink, paint.ink2 ?? "#f3d27a", op) };
    }
    case "leaves": {
      const s = 13 * k;
      return { w: s, h: s * 0.77, shapes: [{ d: pathThrough(`M${num(2.5 * k)} ${num(7 * k)} Q${num(5.5 * k)} ${num(1 * k)} ${num(10.5 * k)} ${num(3 * k)} Q${num(7.5 * k)} ${num(8 * k)} ${num(2.5 * k)} ${num(7 * k)}Z`), fill: ink, op }] };
    }
    case "linen": {
      // A loose weave: fine threads both ways, a few slubbed thicker.
      const s = 12 * k;
      const t = 0.55 * k;
      return {
        w: s,
        h: s,
        shapes: [
          { d: rectPath(s, t, 0, s * 0.1), fill: ink, op: 0.8 * (op ?? 1) },
          { d: rectPath(s, t * 0.8, 0, s * 0.43), fill: ink, op: 0.55 * (op ?? 1) },
          { d: rectPath(s, t * 1.4, 0, s * 0.74), fill: ink, op: 0.65 * (op ?? 1) },
          { d: rectPath(t, s, s * 0.22, 0), fill: ink, op: 0.7 * (op ?? 1) },
          { d: rectPath(t * 1.3, s, s * 0.6, 0), fill: ink, op: 0.5 * (op ?? 1) },
          { d: rectPath(t * 0.8, s, s * 0.86, 0), fill: ink, op: 0.6 * (op ?? 1) },
        ],
      };
    }
    case "speckle": {
      // Kraft paper's flecks: small dots of several sizes, scattered by hand.
      const s = 26 * k;
      const flecks: [number, number, number][] = [
        [0.12, 0.2, 0.7], [0.4, 0.08, 0.45], [0.7, 0.26, 0.9], [0.9, 0.62, 0.5], [0.25, 0.55, 0.55],
        [0.55, 0.5, 0.4], [0.78, 0.86, 0.75], [0.1, 0.84, 0.45], [0.45, 0.8, 0.6], [0.62, 0.66, 0.35],
      ];
      return {
        w: s,
        h: s,
        shapes: flecks.map(([x, y, r]) => ({ d: circlePath(x * s, y * s, r * k), fill: ink, op: (op ?? 1) * 0.85 })),
      };
    }
    case "plaid": {
      // Tartan: a broad band and a fine line each way, the crossing darker.
      const s = 24 * k;
      return {
        w: s,
        h: s,
        shapes: [
          { d: rectPath(s * 0.34, s, s * 0.08, 0), fill: ink, op: 0.45 * (op ?? 1) },
          { d: rectPath(s, s * 0.34, 0, s * 0.08), fill: ink, op: 0.45 * (op ?? 1) },
          { d: rectPath(s * 0.05, s, s * 0.7, 0), fill: ink, op: 0.8 * (op ?? 1) },
          { d: rectPath(s, s * 0.05, 0, s * 0.7), fill: ink, op: 0.8 * (op ?? 1) },
        ],
      };
    }
    case "fairisle": {
      // A fair-isle row: a little eight-point star between dotted bands.
      const s = 22 * k;
      const c = s / 2;
      const r = s * 0.24;
      const star = pathThrough(
        `M${num(c)} ${num(c - r)} L${num(c + r * 0.3)} ${num(c - r * 0.3)} L${num(c + r)} ${num(c)} L${num(c + r * 0.3)} ${num(c + r * 0.3)} L${num(c)} ${num(c + r)} L${num(c - r * 0.3)} ${num(c + r * 0.3)} L${num(c - r)} ${num(c)} L${num(c - r * 0.3)} ${num(c - r * 0.3)}Z`,
      );
      return {
        w: s,
        h: s,
        shapes: [
          { d: star, fill: ink, op },
          { d: rectPath(s * 0.12, s * 0.12, s * 0.06, s * 0.06), fill: ink, op: 0.7 * (op ?? 1) },
          { d: rectPath(s * 0.12, s * 0.12, s * 0.56, s * 0.06), fill: ink, op: 0.7 * (op ?? 1) },
        ],
      };
    }
    case "knit": {
      // Stockinette: rows of little Vs, as a sweater looks close up.
      const w = 10 * k;
      const h = 9 * k;
      const v = (x: number) =>
        pathThrough(
          `M${num(x)} ${num(h * 0.15)} L${num(x + w * 0.25)} ${num(h * 0.85)} L${num(x + w * 0.5)} ${num(h * 0.15)} L${num(x + w * 0.38)} ${num(h * 0.15)} L${num(x + w * 0.25)} ${num(h * 0.55)} L${num(x + w * 0.12)} ${num(h * 0.15)}Z`,
        );
      return { w, h, shapes: [{ d: v(0), fill: ink, op }, { d: v(w * 0.5), fill: ink, op: 0.75 * (op ?? 1) }] };
    }
    case "stars": {
      const s = 24 * k;
      const star = (cx: number, cy: number, r: number) =>
        pathThrough(
          `M${num(cx)} ${num(cy - r)} C${num(cx + r * 0.12)} ${num(cy - r * 0.12)} ${num(cx + r * 0.12)} ${num(cy - r * 0.12)} ${num(cx + r)} ${num(cy)} C${num(cx + r * 0.12)} ${num(cy + r * 0.12)} ${num(cx + r * 0.12)} ${num(cy + r * 0.12)} ${num(cx)} ${num(cy + r)} C${num(cx - r * 0.12)} ${num(cy + r * 0.12)} ${num(cx - r * 0.12)} ${num(cy + r * 0.12)} ${num(cx - r)} ${num(cy)} C${num(cx - r * 0.12)} ${num(cy - r * 0.12)} ${num(cx - r * 0.12)} ${num(cy - r * 0.12)} ${num(cx)} ${num(cy - r)}Z`,
        );
      return {
        w: s,
        h: s,
        shapes: [
          { d: star(s * 0.25, s * 0.3, s * 0.13), fill: ink, op },
          { d: star(s * 0.75, s * 0.75, s * 0.09), fill: ink, op },
          { d: circlePath(s * 0.72, s * 0.22, s * 0.03), fill: ink, op },
          { d: circlePath(s * 0.2, s * 0.8, s * 0.035), fill: ink, op },
        ],
      };
    }
  }
}

/** Washi tape's printed pattern: the paper patterns, smaller, mostly in white. */
export function tapeTile(pattern: TapePattern, ink: string): Tile {
  if (!BUILTIN_TAPES.has(pattern)) return TAPES.get(pattern)?.(ink) ?? EMPTY;
  switch (pattern as BuiltinTapePattern) {
    case "stripes": {
      const s = 7.2;
      return { w: s, h: s, shapes: diagonalBands(s, s * 0.36, ink) };
    }
    case "dots":
      return paperTile({ id: "dots", ink, scale: 0.62 });
    case "grid": {
      const s = 7.2;
      return {
        w: s,
        h: s,
        shapes: [
          { d: rectPath(s, s * 0.36), fill: ink, op: 0.55 },
          { d: rectPath(s * 0.36, s), fill: ink, op: 0.55 },
        ],
      };
    }
    case "gingham":
      return paperTile({ id: "gingham", ink, scale: 0.58 });
    case "hearts":
      return paperTile({ id: "hearts", ink });
    case "flowers":
      return paperTile({ id: "flowers", ink });
    case "waves":
      return paperTile({ id: "waves", ink, scale: 0.5 });
    case "leaves":
      return paperTile({ id: "leaves", ink });
  }
}

/** A stable name for a tile, for SVG ids and the PDF's sheet cache. */
export function tileKey(tile: Tile): string {
  let hash = 2166136261;
  const text = `${tile.w}|${tile.h}|${tile.shapes.map((shape) => `${shape.d}${shape.fill}${shape.op ?? 1}`).join("|")}`;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
