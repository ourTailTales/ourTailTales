import { definePattern, defineTapePattern, type Tile, type TileShape } from "@/lib/book/design/patterns";
import { circlePath, ellipsePath, num, pathThrough, rectPath, rotate, roundedRectPath } from "@/lib/book/design/paths";

/**
 * The papers and washi tapes the five later themes bring with them, as
 * pattern tiles (`patterns.ts` has the rules: a few flat shapes, each inside
 * its tile).
 *
 * - `quilt`: Sweet Dreams' stitched quilt — a diamond of running stitches
 *   with a tuft where they cross.
 * - `ripples`: Lake Days' rings on still water.
 * - `plumeria`: Tropical Getaway's little five-petalled flowers.
 * - `retro`: Road Trip's 70s ticket stripes, a broad band and a fine one.
 * - `sprinkles`: Sweet Treats' scattered sprinkles in two colours.
 *
 * And for tape: `moonStars`, `ripples`, `plumeria` and `sprinkles`, drawn in
 * the tape's ink (white, mostly) over its colour.
 */

const f = num;

/** A short stitch: a thin rounded bar, turned about its own middle. */
function stitch(cx: number, cy: number, length: number, width: number, degrees: number, fill: string, op?: number): TileShape {
  return { d: pathThrough(roundedRectPath(length, width, width / 2, cx - length / 2, cy - width / 2), rotate(degrees, cx, cy)), fill, op };
}

/** A ring on still water, as a thin crescent: the top of an ellipse, thicker in the middle. */
function ripple(cx: number, cy: number, rx: number, ry: number, thickness: number): string {
  return `M${f(cx - rx)} ${f(cy)} C${f(cx - rx)} ${f(cy - ry * 1.33)} ${f(cx + rx)} ${f(cy - ry * 1.33)} ${f(cx + rx)} ${f(cy)} C${f(cx + rx - thickness)} ${f(cy - ry * 1.33 + thickness * 1.6)} ${f(cx - rx + thickness)} ${f(cy - ry * 1.33 + thickness * 1.6)} ${f(cx - rx)} ${f(cy)}Z`;
}

/** Five round petals and a centre. */
function flower(cx: number, cy: number, r: number, petal: string, centre: string, op?: number): TileShape[] {
  const shapes: TileShape[] = [];
  for (let i = 0; i < 5; i += 1) shapes.push({ d: pathThrough(ellipsePath(cx, cy - r * 0.9, r * 0.62, r), rotate(i * 72 + 18, cx, cy)), fill: petal, op });
  shapes.push({ d: circlePath(cx, cy, r * 0.42), fill: centre, op });
  return shapes;
}

/** A four-pointed star. */
function twinkle(cx: number, cy: number, r: number): string {
  const w = r * 0.16;
  return `M${f(cx)} ${f(cy - r)} Q${f(cx + w)} ${f(cy - w)} ${f(cx + r)} ${f(cy)} Q${f(cx + w)} ${f(cy + w)} ${f(cx)} ${f(cy + r)} Q${f(cx - w)} ${f(cy + w)} ${f(cx - r)} ${f(cy)} Q${f(cx - w)} ${f(cy - w)} ${f(cx)} ${f(cy - r)}Z`;
}

/** A small crescent moon. */
function crescent(cx: number, cy: number, r: number): string {
  return `M${f(cx + r * 0.2)} ${f(cy - r)} C${f(cx - r * 0.9)} ${f(cy - r * 0.9)} ${f(cx - r * 0.9)} ${f(cy + r * 0.9)} ${f(cx + r * 0.2)} ${f(cy + r)} C${f(cx - r * 0.35)} ${f(cy + r * 0.55)} ${f(cx - r * 0.35)} ${f(cy - r * 0.55)} ${f(cx + r * 0.2)} ${f(cy - r)}Z`;
}

const SPRINKLES: readonly [number, number, number][] = [
  [0.18, 0.2, 30],
  [0.62, 0.14, -40],
  [0.4, 0.46, 80],
  [0.82, 0.5, 10],
  [0.16, 0.74, -20],
  [0.58, 0.82, 55],
];

function sprinkleTile(size: number, ink: string, ink2: string | undefined, op?: number): Tile {
  return {
    w: size,
    h: size,
    shapes: SPRINKLES.map(([x, y, a], i) => stitch(x * size, y * size, size * 0.17, size * 0.065, a, i % 2 && ink2 ? ink2 : ink, op)),
  };
}

/* ------------------------------ papers ------------------------------ */

definePattern("quilt", (paint) => {
  const s = 26 * (paint.scale ?? 1);
  const op = paint.opacity;
  // The diamond's four sides, as dashes running corner to corner.
  const shapes: TileShape[] = [];
  for (const [x, y, a] of [
    [0.25, 0.25, 45],
    [0.75, 0.25, -45],
    [0.25, 0.75, -45],
    [0.75, 0.75, 45],
  ] as const) {
    shapes.push(stitch(x * s, y * s, s * 0.2, s * 0.045, a, paint.ink, op));
  }
  shapes.push({ d: circlePath(s * 0.5, s * 0.5, s * 0.05), fill: paint.ink2 ?? paint.ink, op });
  return { w: s, h: s, shapes };
});

definePattern("ripples", (paint) => {
  const s = 40 * (paint.scale ?? 1);
  const op = paint.opacity;
  return {
    w: s,
    h: s * 0.75,
    shapes: [
      { d: ripple(s * 0.28, s * 0.24, s * 0.16, s * 0.06, s * 0.02), fill: paint.ink, op },
      { d: ripple(s * 0.28, s * 0.3, s * 0.08, s * 0.03, s * 0.014), fill: paint.ink, op },
      { d: ripple(s * 0.74, s * 0.6, s * 0.13, s * 0.05, s * 0.018), fill: paint.ink2 ?? paint.ink, op },
    ],
  };
});

definePattern("plumeria", (paint) => {
  const s = 34 * (paint.scale ?? 1);
  const op = paint.opacity;
  return {
    w: s,
    h: s,
    shapes: [
      ...flower(s * 0.28, s * 0.3, s * 0.11, paint.ink, paint.ink2 ?? paint.ink, op),
      ...flower(s * 0.76, s * 0.76, s * 0.08, paint.ink, paint.ink2 ?? paint.ink, op),
      { d: circlePath(s * 0.78, s * 0.2, s * 0.025), fill: paint.ink, op },
      { d: circlePath(s * 0.2, s * 0.8, s * 0.03), fill: paint.ink2 ?? paint.ink, op },
    ],
  };
});

definePattern("retro", (paint) => {
  const s = 30 * (paint.scale ?? 1);
  const op = paint.opacity;
  return {
    w: s,
    h: s,
    shapes: [
      { d: rectPath(s, s * 0.22, 0, s * 0.18), fill: paint.ink, op },
      { d: rectPath(s, s * 0.06, 0, s * 0.5), fill: paint.ink2 ?? paint.ink, op },
      { d: rectPath(s, s * 0.06, 0, s * 0.62), fill: paint.ink, op },
    ],
  };
});

definePattern("sprinkles", (paint) => sprinkleTile(30 * (paint.scale ?? 1), paint.ink, paint.ink2, paint.opacity));

/* ------------------------------ tape ------------------------------ */

defineTapePattern("moonStars", (ink) => {
  const s = 18;
  return {
    w: s,
    h: s,
    shapes: [
      { d: twinkle(s * 0.28, s * 0.3, s * 0.16), fill: ink },
      { d: crescent(s * 0.72, s * 0.72, s * 0.15), fill: ink },
      { d: circlePath(s * 0.78, s * 0.22, s * 0.04), fill: ink },
      { d: circlePath(s * 0.22, s * 0.8, s * 0.04), fill: ink },
    ],
  };
});

defineTapePattern("ripples", (ink) => {
  const s = 16;
  return {
    w: s,
    h: s * 0.75,
    shapes: [
      { d: ripple(s * 0.3, s * 0.3, s * 0.18, s * 0.08, s * 0.05), fill: ink },
      { d: ripple(s * 0.76, s * 0.62, s * 0.14, s * 0.06, s * 0.045), fill: ink },
    ],
  };
});

defineTapePattern("plumeria", (ink) => {
  const s = 18;
  return { w: s, h: s, shapes: [...flower(s * 0.3, s * 0.32, s * 0.15, ink, ink, 1), { d: circlePath(s * 0.76, s * 0.74, s * 0.06), fill: ink }] };
});

defineTapePattern("sprinkles", (ink) => sprinkleTile(16, ink, undefined));
