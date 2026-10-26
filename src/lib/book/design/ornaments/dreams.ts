import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, multiply, num, scale, smoothPath, translate, type Point } from "@/lib/book/design/paths";

/**
 * Sweet Dreams: a book of naps, blankets and the sofa's best cushion. A
 * sleepy crescent moon, puffy clouds with lilac undersides, soft stars, a
 * jar of stars glowing like a night-light, a plump pillow, warm milk, a sheep
 * hopping a fence, Zzz's — and the night garden's flowers: moonflowers,
 * chamomile and sweet peas.
 *
 * Original vector drawings for this book. Roles keep their meanings:
 * `sun` and `gold` are moonlight and starlight, `sky` the evening wash,
 * `white` a cloud, `lilac` and `blue` the clouds' shadows and the night,
 * `petal` a rosy cheek and the sweet peas. In another theme's tint the same
 * cloud is still a cloud.
 */

const f = num;

type Circle = readonly [number, number, number];

/* ------------------------------ shapes ------------------------------ */

/**
 * The outline of a union of circles, traced as rays from (cx, cy) — a cloud
 * or a fleece. Anything below `floor` is flattened onto it.
 */
export function puffPath(circles: readonly Circle[], cx: number, cy: number, floor = Infinity, n = 120): string {
  const points: Point[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let reach = 0;
    for (const [x, y, r] of circles) {
      const ox = cx - x;
      const oy = cy - y;
      const b = ox * dx + oy * dy;
      const disc = b * b - (ox * ox + oy * oy - r * r);
      if (disc < 0) continue;
      reach = Math.max(reach, -b + Math.sqrt(disc));
    }
    let px = cx + dx * reach;
    let py = cy + dy * reach;
    if (py > floor && dy > 0) {
      const t = (floor - cy) / dy;
      px = cx + dx * t;
      py = floor;
    }
    points.push([px, py]);
  }
  return smoothPath(points, true, 1);
}

/** Draws `body` shrunk by `s` about (x, y) and nudged by (dx, dy): the lit face over a shadowed edge. */
export function inset(pen: Pen, x: number, y: number, s: number, dx: number, dy: number, body: () => void): void {
  pen.with(multiply(translate(x + dx, y + dy), multiply(scale(s), translate(-x, -y))), body);
}

/**
 * An invisible silhouette for the sticker's die-cut edge. `stickerBacking`
 * builds the white edge from filled shapes only, so a piece drawn in strokes
 * (a Z, a mug handle) lays one of these under them: zero fill opacity, so it
 * prints nothing itself, but the edge follows it.
 */
export function dieCut(pen: Pen, d: string): void {
  pen.path(d, { fill: "white", op: 0 });
}

/** A crescent: a circle of radius R with a circle of radius r at (cx + ox, cy + oy) taken out of it. */
export function crescentPath(cx: number, cy: number, R: number, ox: number, oy: number, r: number): string {
  const d = Math.hypot(ox, oy);
  const a = (R * R - r * r + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, R * R - a * a));
  const ux = ox / d;
  const uy = oy / d;
  const mx = cx + ux * a;
  const my = cy + uy * a;
  const p1: Point = [mx - uy * h, my + ux * h];
  const p2: Point = [mx + uy * h, my - ux * h];
  const large = a > 0 ? 1 : 0;
  const innerLarge = a > d ? 1 : 0;
  return `M${f(p2[0])} ${f(p2[1])} A${f(R)} ${f(R)} 0 ${large} 0 ${f(p1[0])} ${f(p1[1])} A${f(r)} ${f(r)} 0 ${innerLarge} 1 ${f(p2[0])} ${f(p2[1])}Z`;
}

/** A soft five-pointed star with rounded tips. */
export function starPath(cx: number, cy: number, R: number, rotation = 0, inner = 0.5): string {
  const points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + (rotation * Math.PI) / 180;
    const r = i % 2 ? R * inner : R;
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return smoothPath(points, true, 0.32);
}

/** A four-pointed twinkle. */
export function twinklePath(cx: number, cy: number, r: number, waist = 0.16): string {
  const w = r * waist;
  return `M${f(cx)} ${f(cy - r)} C${f(cx + w * 0.4)} ${f(cy - w)} ${f(cx + w)} ${f(cy - w * 0.4)} ${f(cx + r)} ${f(cy)} C${f(cx + w)} ${f(cy + w * 0.4)} ${f(cx + w * 0.4)} ${f(cy + w)} ${f(cx)} ${f(cy + r)} C${f(cx - w * 0.4)} ${f(cy + w)} ${f(cx - w)} ${f(cy + w * 0.4)} ${f(cx - r)} ${f(cy)} C${f(cx - w)} ${f(cy - w * 0.4)} ${f(cx - w * 0.4)} ${f(cy - w)} ${f(cx)} ${f(cy - r)}Z`;
}

/* ------------------------------ the sky ------------------------------ */

/** A puffy star: a plump fill, its lower edge in shadow, a glint on the upper arm. */
export function puffyStar(pen: Pen, cx: number, cy: number, R: number, rotation = 0, color: Paint = "gold", deep: Paint = "goldDeep"): void {
  const d = starPath(cx, cy, R, rotation);
  pen.path(d, { fill: deep, op: 0.55, stroke: deep, sop: 0.55, width: R * 0.2, join: "round" });
  inset(pen, cx, cy, 0.9, -R * 0.03, -R * 0.06, () => pen.path(d, { fill: color, stroke: color, width: R * 0.18, join: "round" }));
  const a = ((rotation - 90 - 72) * Math.PI) / 180;
  pen.path(
    `M${f(cx + Math.cos(a) * R * 0.3)} ${f(cy + Math.sin(a) * R * 0.3)} L${f(cx + Math.cos(a) * R * 0.62)} ${f(cy + Math.sin(a) * R * 0.62)}`,
    { stroke: "#ffffff", sop: 0.75, width: R * 0.12, cap: "round" },
  );
}

/** A twinkle with a soft halo of light round it. */
export function twinkle(pen: Pen, cx: number, cy: number, r: number, color: Paint = "gold", halo = true): void {
  if (halo) pen.circle(cx, cy, r * 0.55, { fill: "sun", op: 0.35 });
  pen.path(twinklePath(cx, cy, r), { fill: color });
  pen.circle(cx, cy, r * 0.09, { fill: "#ffffff", op: 0.9 });
}

/** A cloud in a box `w` wide centred on (cx, cy): white tops, a lilac belly, a faint violet edge. */
export function cloud(pen: Pen, cx: number, cy: number, w: number, seed = 1, colors: { body?: Paint; belly?: Paint; edge?: Paint } = {}): void {
  const body = colors.body ?? "white";
  const belly = colors.belly ?? "lilac";
  const edge = colors.edge ?? "lilacDeep";
  const random = artRandom(seed);
  const k = w / 2;
  const template: Circle[] = [
    [-0.64, 0.06, 0.3],
    [-0.32, -0.18, 0.38],
    [0.08, -0.3, 0.44],
    [0.46, -0.1, 0.36],
    [0.7, 0.08, 0.26],
    [0.02, 0.06, 0.36],
  ];
  const circles = template.map(([x, y, r]) => [cx + (x + (random() - 0.5) * 0.06) * k, cy + (y + (random() - 0.5) * 0.06) * k, r * k * (0.94 + random() * 0.12)] as const);
  const floor = cy + 0.3 * k;
  const d = puffPath(circles, cx, cy - 0.04 * k, floor);
  pen.path(d, { fill: belly, op: 0.9 });
  inset(pen, cx, cy - 0.1 * k, 0.9, -0.02 * k, -0.07 * k, () => pen.path(d, { fill: body }));
  pen.path(d, { stroke: edge, sop: 0.35, width: Math.max(1.4, w * 0.012), join: "round" });
  // Light catching the tops of the two biggest puffs.
  for (const [x, y, r] of [circles[1]!, circles[2]!]) {
    pen.path(
      `M${f(x - r * 0.7)} ${f(y - r * 0.2)} A${f(r * 0.75)} ${f(r * 0.75)} 0 0 1 ${f(x - r * 0.05)} ${f(y - r * 0.72)}`,
      { stroke: "#ffffff", sop: 0.9, width: Math.max(1.6, w * 0.022), cap: "round" },
    );
  }
}

/** The crescent moon: buttery, a darker rim inside, three soft craters. `face` gives it a sleepy smile. */
export function moon(pen: Pen, cx: number, cy: number, R: number, options: { face?: boolean; turn?: number } = {}): void {
  const { face = false, turn = 0 } = options;
  pen.at(cx, cy, turn, () => {
    const d = crescentPath(0, 0, R, R * 0.55, -R * 0.25, R * 0.85);
    pen.path(d, { fill: "gold" });
    // The lit face: a smaller outer circle, nudged up and left, round the same hollow.
    pen.path(crescentPath(-R * 0.04, -R * 0.05, R * 0.9, R * 0.59, -R * 0.2, R * 0.85 * 1.07), { fill: "sun" });
    pen.path(d, { stroke: "goldDeep", sop: 0.5, width: Math.max(1.4, R * 0.045), join: "round" });
    pen.path(`M${f(-R * 0.88)} ${f(-R * 0.1)} A${f(R * 0.9)} ${f(R * 0.9)} 0 0 1 ${f(-R * 0.45)} ${f(-R * 0.72)}`, {
      stroke: "#ffffff",
      sop: 0.75,
      width: R * 0.08,
      cap: "round",
    });
    pen.circle(-R * 0.62, R * 0.42, R * 0.07, { fill: "gold", op: 0.75 });
    pen.circle(-R * 0.3, R * 0.68, R * 0.05, { fill: "gold", op: 0.75 });
    if (face) {
      pen.path(`M${f(-R * 0.58)} ${f(R * 0.06)} Q${f(-R * 0.46)} ${f(R * 0.2)} ${f(-R * 0.34)} ${f(R * 0.04)}`, {
        stroke: "ink",
        width: R * 0.06,
        cap: "round",
      });
      pen.path(`M${f(-R * 0.37)} ${f(R * 0.07)} l${f(R * 0.06)} ${f(-R * 0.05)}`, { stroke: "ink", width: R * 0.04, cap: "round" });
      pen.ellipse(-R * 0.66, R * 0.3, R * 0.11, R * 0.075, { fill: "petal", op: 0.6 });
      pen.path(`M${f(-R * 0.4)} ${f(R * 0.4)} Q${f(-R * 0.32)} ${f(R * 0.47)} ${f(-R * 0.24)} ${f(R * 0.39)}`, {
        stroke: "ink",
        width: R * 0.045,
        cap: "round",
      });
    } else {
      pen.circle(-R * 0.68, -R * 0.02, R * 0.09, { fill: "gold", op: 0.75 });
    }
  });
}

/** Rings of moonlight, faint and wide. */
export function glow(pen: Pen, cx: number, cy: number, r: number, color: Paint = "sun"): void {
  pen.circle(cx, cy, r, { fill: color, op: 0.14 });
  pen.circle(cx, cy, r * 0.78, { fill: color, op: 0.16 });
  pen.circle(cx, cy, r * 0.56, { fill: color, op: 0.2 });
}

/* ------------------------------ the night garden ------------------------------ */

/** A moonflower seen from the front: a pale round trumpet with a five-pointed star in its throat. */
export function moonflower(pen: Pen, cx: number, cy: number, R: number, seed = 1, turn = 0): void {
  const random = artRandom(seed);
  const points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = ((turn - 90 + i * 36) * Math.PI) / 180;
    const r = R * (i % 2 ? 0.93 + random() * 0.05 : 1.02);
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const d = smoothPath(points, true, 0.95);
  pen.path(d, { fill: "lilac", op: 0.55 });
  inset(pen, cx, cy, 0.92, -R * 0.02, -R * 0.04, () => pen.path(d, { fill: "white" }));
  pen.path(d, { stroke: "edge", width: Math.max(1.2, R * 0.045), join: "round" });
  for (let i = 0; i < 5; i += 1) {
    const a = ((turn - 90 + i * 72) * Math.PI) / 180;
    const tip: Point = [cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95];
    const side = R * 0.09;
    const nx = -Math.sin(a) * side;
    const ny = Math.cos(a) * side;
    const mid: Point = [cx + Math.cos(a) * R * 0.38, cy + Math.sin(a) * R * 0.38];
    pen.path(`M${f(cx)} ${f(cy)} Q${f(mid[0] + nx)} ${f(mid[1] + ny)} ${f(tip[0])} ${f(tip[1])} Q${f(mid[0] - nx)} ${f(mid[1] - ny)} ${f(cx)} ${f(cy)}Z`, {
      fill: "center",
      op: 0.45,
    });
  }
  pen.circle(cx, cy, R * 0.26, { fill: "center", op: 0.55 });
  pen.circle(cx + R * 0.03, cy + R * 0.04, R * 0.14, { fill: "leafLight", op: 0.9 });
  for (let i = 0; i < 3; i += 1) pen.circle(cx - R * 0.05 + i * R * 0.06, cy - R * 0.04 + (i % 2) * R * 0.05, R * 0.035, { fill: "#ffffff" });
}

/** A heart-shaped leaf on a short stalk, pointing up from (0, 0). */
export function heartLeaf(pen: Pen, x: number, y: number, s: number, angle: number, color: Paint = "leaf"): void {
  pen.at(x, y, angle, () => {
    const d = `M0 ${f(-s * 0.15)} C${f(-s * 0.15)} ${f(-s * 0.55)} ${f(-s * 0.62)} ${f(-s * 0.6)} ${f(-s * 0.5)} ${f(-s * 0.95)} C${f(-s * 0.4)} ${f(-s * 1.25)} ${f(-s * 0.05)} ${f(-s * 1.2)} 0 ${f(-s * 1.05)} C${f(s * 0.05)} ${f(-s * 1.2)} ${f(s * 0.4)} ${f(-s * 1.25)} ${f(s * 0.5)} ${f(-s * 0.95)} C${f(s * 0.62)} ${f(-s * 0.6)} ${f(s * 0.15)} ${f(-s * 0.55)} 0 ${f(-s * 0.15)}Z`;
    pen.wash(d, color, { op: 0.85, edge: 0.5, edgeWidth: 1.6 });
    pen.path(`M0 ${f(-s * 0.15)} L0 ${f(-s * 0.98)}`, { stroke: "leafDeep", sop: 0.5, width: 1.4, cap: "round" });
    pen.path(`M0 0 L0 ${f(-s * 0.15)}`, { stroke: "leafDeep", width: 2, cap: "round" });
  });
}

/** A chamomile head: a domed golden middle and short white petals, a little reflexed. */
export function chamomile(pen: Pen, cx: number, cy: number, R: number, seed = 1, tilt = 0): void {
  const random = artRandom(seed);
  pen.at(cx, cy, tilt, () => {
    const n = 13;
    for (let i = 0; i < n; i += 1) {
      const a = (i * 360) / n + random() * 8;
      const length = R * (0.95 + random() * 0.15);
      pen.at(0, 0, a, () =>
        pen.path(
          `M0 ${f(-R * 0.3)} C${f(-R * 0.2)} ${f(-length * 0.55)} ${f(-R * 0.14)} ${f(-length)} 0 ${f(-length)} C${f(R * 0.14)} ${f(-length)} ${f(R * 0.2)} ${f(-length * 0.55)} 0 ${f(-R * 0.3)}Z`,
          { fill: "white", stroke: "edge", width: Math.max(1, R * 0.06) },
        ),
      );
    }
    pen.circle(0, 0, R * 0.4, { fill: "centerDeep", op: 0.8 });
    pen.circle(-R * 0.04, -R * 0.06, R * 0.34, { fill: "center" });
    pen.circle(-R * 0.13, -R * 0.15, R * 0.09, { fill: "#ffffff", op: 0.7 });
  }, 1, 0.92);
}

/** A sprig of chamomile: a forked stem, feathery leaves, three heads and a bud, growing up from (x, y). */
export function chamomileSprig(pen: Pen, x: number, y: number, length: number, angle: number, seed = 1): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    const heads: [number, number, number][] = [
      [-length * 0.18, -length * 0.86, length * 0.11],
      [length * 0.16, -length * 0.98, length * 0.095],
      [length * 0.05, -length * 0.62, length * 0.08],
    ];
    for (const [hx, hy] of heads) {
      pen.path(`M0 0 C0 ${f(-length * 0.3)} ${f(hx * 0.6)} ${f(hy * 0.6)} ${f(hx)} ${f(hy)}`, { stroke: "leafDeep", width: 2, cap: "round" });
    }
    for (let i = 0; i < 6; i += 1) {
      const t = 0.15 + i * 0.09;
      const side = i % 2 ? 1 : -1;
      const yy = -length * t;
      const tipX = side * length * (0.16 + random() * 0.05);
      const tipY = yy - length * 0.1;
      pen.path(`M0 ${f(yy)} Q${f(tipX * 0.5)} ${f(yy - length * 0.02)} ${f(tipX)} ${f(tipY)}`, { stroke: "leafLight", width: 2, cap: "round" });
      for (const u of [0.45, 0.75]) {
        const bx = tipX * u;
        const by = yy + (tipY - yy) * u;
        pen.path(`M${f(bx)} ${f(by)} l${f(side * length * 0.04)} ${f(-length * 0.05)}`, { stroke: "leafLight", width: 1.6, cap: "round" });
        pen.path(`M${f(bx)} ${f(by)} l${f(side * length * 0.06)} ${f(length * 0.01)}`, { stroke: "leaf", width: 1.4, cap: "round" });
      }
    }
    heads.forEach(([hx, hy, r], i) => chamomile(pen, hx, hy, r, seed + i, random() * 30 - 15));
    pen.circle(-length * 0.02, -length * 0.4, length * 0.03, { fill: "center" });
    pen.circle(-length * 0.02, -length * 0.4, length * 0.03, { stroke: "leafLight", width: 1.6 });
  });
}

/** A sweet pea: a broad ruffled standard petal notched at the top, two wings and a keel, on a short stalk. */
export function sweetPea(pen: Pen, x: number, y: number, s: number, angle: number, color: Paint = "petal", deep: Paint = "petalDeep"): void {
  pen.at(x, y, angle, () => {
    pen.path(`M0 ${f(s * 1.1)} C${f(s * 0.12)} ${f(s * 0.7)} ${f(-s * 0.05)} ${f(s * 0.45)} 0 ${f(s * 0.3)}`, { stroke: "leaf", width: 2, cap: "round" });
    const standard = `M0 ${f(s * 0.12)} C${f(-s * 0.7)} ${f(s * 0.12)} ${f(-s * 1.05)} ${f(-s * 0.3)} ${f(-s * 0.8)} ${f(-s * 0.62)} C${f(-s * 0.6)} ${f(-s * 0.9)} ${f(-s * 0.2)} ${f(-s * 0.88)} 0 ${f(-s * 0.7)} C${f(s * 0.2)} ${f(-s * 0.88)} ${f(s * 0.6)} ${f(-s * 0.9)} ${f(s * 0.8)} ${f(-s * 0.62)} C${f(s * 1.05)} ${f(-s * 0.3)} ${f(s * 0.7)} ${f(s * 0.12)} 0 ${f(s * 0.12)}Z`;
    pen.wash(standard, color, { op: 0.82, edge: 0.6, edgeWidth: 1.6 });
    pen.path(`M0 ${f(-s * 0.66)} L0 ${f(-s * 0.15)}`, { stroke: deep, sop: 0.45, width: 1.4, cap: "round" });
    for (const side of [-1, 1]) {
      pen.path(`M0 ${f(-s * 0.2)} Q${f(side * s * 0.35)} ${f(-s * 0.45)} ${f(side * s * 0.62)} ${f(-s * 0.5)}`, { stroke: deep, sop: 0.3, width: 1.2, cap: "round" });
    }
    pen.path(`M${f(-s * 0.62)} ${f(-s * 0.62)} Q${f(-s * 0.4)} ${f(-s * 0.8)} ${f(-s * 0.16)} ${f(-s * 0.7)}`, { stroke: "#ffffff", sop: 0.6, width: 1.6, cap: "round" });
    const wing = `M0 ${f(s * 0.3)} C${f(-s * 0.5)} ${f(s * 0.32)} ${f(-s * 0.62)} ${f(-s * 0.1)} ${f(-s * 0.36)} ${f(-s * 0.22)} C${f(-s * 0.16)} ${f(-s * 0.3)} ${f(-s * 0.02)} ${f(-s * 0.04)} 0 ${f(s * 0.3)}Z`;
    pen.path(wing, { fill: deep, op: 0.8 });
    pen.with(scale(-1, 1), () => pen.path(wing, { fill: deep, op: 0.8 }));
    pen.ellipse(0, s * 0.12, s * 0.12, s * 0.22, { fill: "petalLight", op: 0.95 });
    pen.path(`M${f(-s * 0.16)} ${f(s * 0.32)} Q0 ${f(s * 0.5)} ${f(s * 0.16)} ${f(s * 0.32)} L0 ${f(s * 0.56)}Z`, { fill: "leafDeep", op: 0.85 });
  });
}

/** A curling tendril. */
function tendril(pen: Pen, x: number, y: number, s: number, angle: number): void {
  pen.at(x, y, angle, () =>
    pen.path(`M0 0 C${f(s * 0.1)} ${f(-s * 0.5)} ${f(s * 0.7)} ${f(-s * 0.6)} ${f(s * 0.62)} ${f(-s * 0.95)} C${f(s * 0.56)} ${f(-s * 1.18)} ${f(s * 0.3)} ${f(-s * 1.1)} ${f(s * 0.38)} ${f(-s * 0.98)}`, {
      stroke: "leafLight",
      width: 1.8,
      cap: "round",
    }),
  );
}

/* ------------------------------ things at home ------------------------------ */

/** A glass jar of stars with a fabric lid, glowing like a night-light, in a 100 × 140 box. */
export function starJar(pen: Pen): void {
  glow(pen, 50, 90, 50);
  const jar = "M33 48 C24 56 22 68 22 82 L22 118 C22 129 30 135 41 135 L59 135 C70 135 78 129 78 118 L78 82 C78 68 76 56 67 48Z";
  pen.path(jar, { fill: "sky", op: 0.85 });
  pen.path("M24 98 C40 92 60 104 76 96 L78 118 C78 129 70 135 59 135 L41 135 C30 135 22 129 22 118Z", { fill: "blue", op: 0.35 });
  puffyStar(pen, 40, 112, 9, -12);
  puffyStar(pen, 61, 92, 11, 14);
  puffyStar(pen, 46, 78, 6, 4);
  puffyStar(pen, 64, 120, 6, -20);
  twinkle(pen, 36, 94, 6, "gold", false);
  for (const [x, y] of [[54, 108], [33, 70], [68, 74], [52, 126]] as const) pen.circle(x, y, 1.8, { fill: "gold" });
  pen.path(jar, { stroke: "blueDeep", sop: 0.55, width: 2.2, join: "round" });
  pen.path("M30 66 C27 76 27 104 29 120", { stroke: "#ffffff", sop: 0.8, width: 3.6, cap: "round" });
  pen.circle(31, 59, 2, { fill: "#ffffff", op: 0.8 });
  pen.path("M30 38 H70 V50 H30Z", { fill: "lilac", stroke: "lilacDeep", width: 1.8, join: "round" });
  // A gingham cap tied over the lid, its scalloped hem falling over the neck.
  let hem = "M24 40 C26 24 74 24 76 40";
  for (let i = 0; i < 6; i += 1) {
    const x0 = 76 - (i * 52) / 6;
    const x1 = 76 - ((i + 1) * 52) / 6;
    hem += ` Q${f((x0 + x1) / 2)} 52 ${f(x1)} 40`;
  }
  pen.path(`${hem}Z`, { fill: "petalLight" });
  for (const x of [32, 44, 56, 68]) pen.path(`M${x} 30 V46`, { stroke: "petal", sop: 0.55, width: 3 });
  pen.path("M27 37 H73", { stroke: "petal", sop: 0.55, width: 3 });
  pen.path(`${hem}Z`, { stroke: "petalDeep", sop: 0.6, width: 1.6, join: "round" });
  pen.path("M28 44 C40 47 60 47 72 44", { stroke: "lilacDeep", width: 2.4, cap: "round" });
  pen.path("M50 46 C42 38 36 44 42 50 C46 52 48 48 50 46 C52 48 54 52 58 50 C64 44 58 38 50 46Z", { fill: "lilacDeep" });
  pen.path("M49 47 L44 60 M51 47 L57 59", { stroke: "lilacDeep", width: 2, cap: "round" });
}

/** A plump pillow, its corners pulled out, tufted in the middle, in a 160 × 120 box. */
export function pillow(pen: Pen): void {
  const outline = smoothPath(
    [
      [12, 14], [48, 24], [80, 22], [112, 24], [148, 12], [140, 40], [138, 62], [141, 86],
      [150, 110], [112, 98], [80, 100], [48, 98], [10, 108], [20, 84], [22, 60], [20, 36],
    ],
    true,
    0.9,
  );
  pen.path(outline, { fill: "petal" });
  inset(pen, 80, 58, 0.93, -2, -3, () => pen.path(outline, { fill: "petalLight" }));
  inset(pen, 80, 60, 0.82, 0, 0, () => pen.path(outline, { stroke: "petalDeep", sop: 0.45, width: 1.8, dash: [4, 4] }));
  for (const [x, y, r] of [[44, 42, 5], [116, 40, 4.5], [40, 80, 4], [114, 80, 5], [80, 36, 3.6], [80, 84, 3.6]] as const) {
    pen.path(starPath(x, y, r, 8), { fill: "lilac", stroke: "lilac", width: 1.2, join: "round" });
  }
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    pen.path(`M${f(80 + dx * 6)} ${f(60 + dy * 6)} Q${f(80 + dx * 14)} ${f(60 + dy * 8)} ${f(80 + dx * 20)} ${f(60 + dy * 14)}`, {
      stroke: "petalDeep",
      sop: 0.4,
      width: 1.6,
      cap: "round",
    });
  }
  pen.circle(80, 60, 6, { fill: "lilacDeep" });
  pen.circle(78.5, 58.5, 2, { fill: "#ffffff", op: 0.7 });
  pen.path("M26 30 C40 26 56 28 66 30", { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
  pen.path(outline, { stroke: "petalDeep", sop: 0.55, width: 2, join: "round" });
}

/** A mug of warm milk on its saucer, steam curling up, in a 120 box. */
export function mug(pen: Pen): void {
  pen.ellipse(58, 110, 48, 9, { fill: "blue", stroke: "blueDeep", sop: 0.45, width: 1.8 });
  pen.ellipse(58, 108, 30, 4.5, { fill: "blueDeep", op: 0.3 });
  dieCut(pen, "M88 52 C118 48 122 100 86 102Z");
  pen.path("M90 58 C112 56 114 92 88 96", { stroke: "lilacDeep", width: 11, cap: "round" });
  pen.path("M90 58 C112 56 114 92 88 96", { stroke: "lilac", width: 6.5, cap: "round" });
  const body = "M24 44 L27 98 C27 106 34 110 42 110 L74 110 C82 110 89 106 89 98 L92 44Z";
  pen.path(body, { fill: "lilacDeep", op: 0.8 });
  inset(pen, 58, 76, 0.94, -2, -1, () => pen.path(body, { fill: "lilac" }));
  pen.path(body, { stroke: "lilacDeep", sop: 0.7, width: 2, join: "round" });
  pen.ellipse(58, 44, 34, 7.5, { fill: "lilacDeep" });
  pen.ellipse(58, 45, 30, 5.4, { fill: "cream" });
  pen.path("M38 46 C46 49 62 49 72 47", { stroke: "#ffffff", sop: 0.8, width: 2, cap: "round" });
  pen.path("M58 90 C42 79 40 66 50 64 C54 63 57 66 58 69 C59 66 62 63 66 64 C76 66 74 79 58 90Z", { fill: "white" });
  pen.path("M33 56 C32 70 33 84 35 96", { stroke: "#ffffff", sop: 0.55, width: 3.2, cap: "round" });
  for (const [x, h] of [[46, 26], [60, 32], [74, 24]] as const) {
    pen.path(`M${x} 36 C${x - 8} ${36 - h * 0.35} ${x + 8} ${36 - h * 0.6} ${x} ${36 - h}`, { stroke: "lilacDeep", sop: 0.45, width: 3, cap: "round" });
  }
}

/** A sheep hopping a little picket fence — the one you count — in a 140 × 120 box. */
export function sheep(pen: Pen): void {
  for (const x of [34, 70, 106]) {
    pen.path(`M${x - 6} 118 L${x - 6} 92 L${x} 84 L${x + 6} 92 L${x + 6} 118Z`, { fill: "cream", stroke: "bark", sop: 0.7, width: 1.8, join: "round" });
  }
  pen.path("M18 98 H122 V104 H18Z M18 110 H122 V115 H18Z", { fill: "cream", stroke: "bark", sop: 0.7, width: 1.6, join: "round" });
  pen.at(70, 52, -10, () => {
    for (const [x1, y1, x2, y2] of [[-26, 14, -42, 28], [-16, 18, -28, 34], [18, 16, 30, 30], [26, 12, 40, 24]] as const) {
      pen.path(`M${x1} ${y1} L${x2} ${y2}`, { stroke: "rock", width: 7, cap: "round" });
      pen.circle(x2, y2, 3.6, { fill: "barkDeep", op: 0.7 });
    }
    const fleece = puffPath(
      [[-30, 0, 15], [-18, -14, 17], [2, -18, 18], [20, -12, 16], [30, 2, 14], [16, 14, 16], [-6, 16, 16], [-24, 12, 13]],
      0,
      0,
    );
    pen.path(fleece, { fill: "lilac", op: 0.9 });
    inset(pen, 0, -2, 0.9, -1, -3, () => pen.path(fleece, { fill: "white" }));
    pen.path(fleece, { stroke: "lilacDeep", sop: 0.4, width: 1.8, join: "round" });
    pen.circle(-44, -2, 6.5, { fill: "white", stroke: "lilacDeep", sop: 0.4, width: 1.6 });
    pen.ellipse(28, -14, 8, 4, { fill: "rock", stroke: "barkDeep", sop: 0.35, width: 1.2 }, 30);
    pen.ellipse(42, -2, 12.5, 14.5, { fill: "rock", stroke: "barkDeep", sop: 0.35, width: 1.4 }, -25);
    pen.ellipse(46, 6, 7, 5.5, { fill: "petalLight", op: 0.55 }, -25);
    pen.ellipse(54, -12, 8, 4, { fill: "rock", stroke: "barkDeep", sop: 0.35, width: 1.2 }, -30);
    pen.ellipse(54, -12, 4.4, 2, { fill: "petal", op: 0.8 }, -30);
    for (const [x, y, r] of [[34, -14, 5.5], [40, -17, 6], [46, -15, 5]] as const) pen.circle(x, y, r, { fill: "white", stroke: "lilacDeep", sop: 0.3, width: 1 });
    pen.path("M38 -3 q3.5 3.5 7 0", { stroke: "ink", width: 2, cap: "round" });
    pen.circle(36, 4, 2.6, { fill: "petal", op: 0.9 });
    pen.path("M-20 -22 C-10 -28 4 -30 12 -26", { stroke: "#ffffff", sop: 0.9, width: 3, cap: "round" });
  });
  pen.path("M10 66 q4 -4 8 0 M6 54 q3 -3 6 0", { stroke: "lilacDeep", sop: 0.5, width: 1.8, cap: "round" });
}

/** Three puffy Z's drifting up and to the right, in a 100 box. */
export function zzz(pen: Pen): void {
  const z = (x: number, y: number, s: number) => {
    const m = s * 0.12;
    dieCut(pen, `M${f(x - m)} ${f(y - m)} H${f(x + s + m)} V${f(y + s + m)} H${f(x - m)}Z`);
    const d = `M${f(x)} ${f(y)} L${f(x + s)} ${f(y)} L${f(x)} ${f(y + s)} L${f(x + s)} ${f(y + s)}`;
    pen.path(d, { stroke: "lilacDeep", width: s * 0.36, cap: "round", join: "round" });
    pen.path(d, { stroke: "lilac", width: s * 0.22, cap: "round", join: "round" });
    pen.path(`M${f(x + s * 0.08)} ${f(y - s * 0.02)} L${f(x + s * 0.5)} ${f(y - s * 0.02)}`, { stroke: "#ffffff", sop: 0.75, width: s * 0.07, cap: "round" });
  };
  z(12, 60, 28);
  z(50, 34, 20);
  z(76, 12, 13);
  pen.circle(46, 78, 3, { fill: "lilac", op: 0.7 });
  pen.circle(88, 44, 2.4, { fill: "lilac", op: 0.7 });
}

/* ------------------------------ arrangements ------------------------------ */

/** A night-sky corner, 400 box: a cloud, the moon tucked behind it, stars fanning out. */
export function skyCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  glow(pen, 236, 160, 110);
  moon(pen, 236, 158, 74, { turn: -14 });
  cloud(pen, 190, 228, 230, seed + 1);
  cloud(pen, 300, 270, 130, seed + 2, { belly: "blue", edge: "blueDeep" });
  cloud(pen, 96, 150, 110, seed + 3);
  const stars: [number, number, number][] = [
    [96, 66, 20], [330, 70, 14], [356, 176, 18], [60, 270, 13], [150, 330, 11], [330, 350, 12], [260, 52, 9],
  ];
  stars.forEach(([x, y, r], i) => {
    if (memorial && i % 2) twinkle(pen, x, y, r * 1.2);
    else puffyStar(pen, x, y, r, random() * 40 - 20);
  });
  for (let i = 0; i < 9; i += 1) {
    const a = random() * Math.PI * 2;
    const d = 130 + random() * 60;
    twinkle(pen, 200 + Math.cos(a) * d, 200 + Math.sin(a) * d, 5 + random() * 4, i % 2 ? "gold" : "lilacDeep", false);
  }
  pen.path("M96 66 L150 40 L210 46", { stroke: "lilacDeep", sop: 0.4, width: 1.6, dash: [3, 5], cap: "round" });
  twinkle(pen, 150, 40, 7, "gold", false);
}

/** The night garden as a corner, 400 box: moonflowers among chamomile, sweet peas and heart leaves. */
export function flowerCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const fan = [150, 185, 215, 245, 275, 305, 335, 15, 55];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 36;
    const y = 200 + Math.sin(radians) * 36;
    if (i % 3 === 0) chamomileSprig(pen, x, y, 150 + random() * 40, a, seed + i);
    else if (i % 3 === 1) {
      heartLeaf(pen, x, y, 66 + random() * 20, a, i % 2 ? "leaf" : "leafLight");
      tendril(pen, x, y, 90, a + 15);
    } else if (!memorial) {
      pen.at(x, y, a, () => {
        pen.path(`M0 0 C10 -40 -6 -80 4 -140`, { stroke: "leaf", width: 2.2, cap: "round" });
        sweetPea(pen, 4, -146, 24, -10, i % 2 ? "petal" : "lilac", i % 2 ? "petalDeep" : "lilacDeep");
        sweetPea(pen, -4, -106, 20, -50, "lilac", "lilacDeep");
        sweetPea(pen, 6, -70, 17, 40, "petal", "petalDeep");
      });
    } else {
      chamomileSprig(pen, x, y, 130, a, seed + 40 + i);
    }
  });
  for (let i = 0; i < 8; i += 1) {
    const a = i * 45 + 20 + random() * 12;
    const radians = ((a - 90) * Math.PI) / 180;
    heartLeaf(pen, 200 + Math.cos(radians) * 64, 200 + Math.sin(radians) * 64, 46 + random() * 16, a, i % 2 ? "leaf" : "leafLight");
  }
  moonflower(pen, 196, 200, 72, seed + 5, 8);
  moonflower(pen, 292, 146, 44, seed + 6, -20);
  moonflower(pen, 128, 268, 40, seed + 7, 30);
  if (!memorial) {
    sweetPea(pen, 272, 272, 30, 30, "petal", "petalDeep");
    sweetPea(pen, 118, 138, 26, -40, "lilac", "lilacDeep");
  }
  chamomile(pen, 250, 300, 16, seed + 8);
  chamomile(pen, 140, 330, 13, seed + 9);
  chamomile(pen, 300, 220, 12, seed + 10);
  twinkle(pen, 110, 92, 12);
  twinkle(pen, 330, 300, 9);
  if (!memorial) puffyStar(pen, 320, 90, 13, 10);
}

/** Stars and little moons hanging from a looping ribbon, 600 × 170, for the top of a page. */
export function starGarland(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const p0: Point = [-4, 14];
  const p1: Point = [160, 96];
  const p2: Point = [440, 96];
  const p3: Point = [604, 14];
  const at = (t: number): Point => {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ];
  };
  pen.path(`M${p0.join(" ")} C${p1.join(" ")} ${p2.join(" ")} ${p3.join(" ")}`, { stroke: "lilacDeep", sop: 0.7, width: 2.4, cap: "round" });
  const n = 9;
  for (let i = 0; i < n; i += 1) {
    const [x, y] = at((i + 0.5) / n);
    const drop = 24 + (i % 2) * 22 + random() * 10;
    pen.path(`M${f(x)} ${f(y)} L${f(x)} ${f(y + drop)}`, { stroke: "lilacDeep", sop: 0.55, width: 1.4 });
    pen.circle(x, y, 3, { fill: "lilacDeep" });
    const kind = i % 3;
    if (kind === 0) puffyStar(pen, x, y + drop + 14, 15, random() * 20 - 10);
    else if (kind === 1) moon(pen, x + 6, y + drop + 14, 16, { turn: -30 });
    else cloud(pen, x, y + drop + 12, 46, seed + i);
  }
}

/** A bank of clouds for a page's foot, 1200 × 260, the back rows in lilac and periwinkle. */
export function cloudBank(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const row = (top: number, base: number, min: number, max: number, style: { fill: Paint; op: number; edge?: Paint }) => {
    let x = -20;
    let y = top;
    let d = `M-20 ${base} L-20 ${top}`;
    while (x < 1220) {
      const chord = Math.min(1220 - x, min + random() * (max - min));
      const nx = x + chord;
      const ny = top + (random() - 0.5) * 30;
      const rise = Math.max(chord * 0.5, 30);
      // One puff: up from where the last ended and down to the next, round on top.
      d += ` C${f(x - chord * 0.02)} ${f(y - rise)} ${f(nx + chord * 0.02)} ${f(ny - rise)} ${f(nx)} ${f(ny)}`;
      x = nx;
      y = ny;
    }
    d += ` L${f(x)} ${base} Z`;
    pen.path(d, { fill: style.fill, op: style.op });
    if (style.edge) pen.path(d, { stroke: style.edge, sop: 0.35, width: 2.4, join: "round" });
  };
  row(110, 270, 120, 190, { fill: "lilac", op: 0.6 });
  row(150, 270, 100, 170, { fill: "blue", op: 0.55 });
  row(196, 270, 90, 150, { fill: "white", op: 1, edge: "lilacDeep" });
  for (let i = 0; i < 7; i += 1) twinkle(pen, 80 + i * 170 + random() * 60, 40 + random() * 50, 7 + random() * 6, "gold", i % 2 === 0);
}

/** A whole page of faint stars and dots, 1200 box, for under the photographs. */
export function starfield(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const cells = 9;
  const step = 1200 / cells;
  for (let i = 0; i < cells; i += 1) {
    for (let j = 0; j < cells; j += 1) {
      const x = i * step + step * (0.2 + random() * 0.6);
      const y = j * step + step * (0.2 + random() * 0.6);
      const roll = random();
      if (roll < 0.3) pen.path(starPath(x, y, 9 + random() * 6, random() * 40), { fill: "gold", op: 0.7, stroke: "gold", sop: 0.7, width: 2.4, join: "round" });
      else if (roll < 0.6) pen.path(twinklePath(x, y, 10 + random() * 8), { fill: "lilacDeep", op: 0.45 });
      else if (roll < 0.66) pen.path(crescentPath(x, y, 12, 6, -4, 10.5), { fill: "gold", op: 0.7 });
      else pen.circle(x, y, 3 + random() * 2.5, { fill: random() < 0.5 ? "lilac" : "blue", op: 0.7 });
      if (random() < 0.5) pen.circle(x + (random() - 0.5) * 70, y + (random() - 0.5) * 70, 2.2, { fill: "gold", op: 0.6 });
    }
  }
}

/** Clouds, stars and night flowers in a ring round a circle of radius 252 in a 600 box, a gap at the lower right for a tag. */
export function dreamWreath(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const gap: [number, number] = [22, 70];
  const R = 252;
  const inGap = (a: number) => {
    const norm = ((a % 360) + 360) % 360;
    return norm > gap[0] && norm < gap[1];
  };
  const point = (a: number, r = R): Point => [300 + Math.cos((a * Math.PI) / 180) * r, 300 + Math.sin((a * Math.PI) / 180) * r];
  // A dotted orbit under everything.
  pen.circle(300, 300, R, { stroke: "lilacDeep", sop: 0.35, width: 2, dash: [2, 9], cap: "round" });
  for (let a = 74; a < 74 + 360; a += 7) {
    if (inGap(a) || inGap(a + 5)) continue;
    const [x, y] = point(a, R + (random() - 0.5) * 10);
    const out = a + 90 + (a % 2 ? 50 : -50);
    if (Math.round(a / 7) % 3 === 0) chamomileSprig(pen, x, y, 84, out, seed + a);
    else {
      heartLeaf(pen, x, y, 44 + random() * 14, out, random() < 0.5 ? "leaf" : "leafLight");
      if (Math.round(a / 7) % 2) heartLeaf(pen, x, y, 34 + random() * 8, out + (a % 2 ? -80 : 80), "leafLight");
    }
  }
  const clouds = memorial ? [200, 300, 130] : [195, 290, 140, 345];
  for (const a of clouds) {
    const [x, y] = point(a);
    cloud(pen, x, y, 150 + random() * 30, seed + a);
  }
  const flowers: [number, "m" | "c" | "s" | "t", number][] = memorial
    ? [[240, "m", 52], [264, "c", 22], [318, "m", 36], [168, "m", 44], [150, "c", 20], [100, "c", 18], [8, "c", 20], [278, "t", 14], [120, "m", 30], [222, "c", 18]]
    : [[240, "m", 54], [264, "c", 22], [318, "s", 30], [168, "m", 44], [150, "c", 20], [100, "s", 26], [8, "c", 20], [278, "t", 18], [118, "t", 14], [222, "c", 18], [330, "c", 16], [88, "c", 16]];
  for (const [a, kind, size] of flowers) {
    if (inGap(a)) continue;
    const [x, y] = point(a);
    if (kind === "m") moonflower(pen, x, y, size, seed + a, a);
    else if (kind === "c") chamomile(pen, x, y, size, seed + a, a);
    else if (kind === "s") sweetPea(pen, x, y, size, a + 90);
    else puffyStar(pen, x, y, size, a);
  }
  if (!memorial) moon(pen, ...point(215, R + 10), 40, { turn: -20 });
  for (const a of [125, 205, 300, 330, 10]) {
    if (inGap(a)) continue;
    const [x, y] = point(a, R + 34);
    twinkle(pen, x, y, 8 + random() * 4, "gold", false);
  }
}

/* ------------------------------ paper things ------------------------------ */

/** A strip of washi tape printed with stars and moons, its ends torn, 240 × 60. */
export function starTape(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const top = 10;
  const bottom = 50;
  let left = `M14 ${top}`;
  let right = "";
  for (let y = top; y <= bottom; y += 5) right += ` L${f(226 + (random() - 0.5) * 6)} ${y}`;
  const leftEdge: string[] = [];
  for (let y = bottom; y >= top; y -= 5) leftEdge.push(`L${f(14 + (random() - 0.5) * 6)} ${y}`);
  left += ` L226 ${top}${right} L226 ${bottom} ${leftEdge.join(" ")}Z`;
  pen.path(left, { fill: "lilac", op: 0.85 });
  pen.path(`M14 ${top + 3} H226`, { stroke: "#ffffff", sop: 0.35, width: 2 });
  for (let i = 0; i < 7; i += 1) {
    const x = 30 + i * 30;
    const y = i % 2 ? 36 : 24;
    if (i % 3 === 1) pen.path(crescentPath(x, y, 7, 3.5, -2.5, 6), { fill: "#ffffff", op: 0.85 });
    else pen.path(starPath(x, y, 6, i * 10), { fill: "#ffffff", op: 0.85, stroke: "#ffffff", sop: 0.85, width: 1.2, join: "round" });
    pen.circle(x + 15, i % 2 ? 22 : 38, 1.6, { fill: "#ffffff", op: 0.8 });
  }
}

/** A cloud-shaped label to write on, stitched round its edge, 300 × 180. */
export function cloudLabel(pen: Pen): void {
  const d = puffPath(
    [[64, 110, 48], [118, 76, 60], [186, 66, 58], [240, 98, 48], [150, 118, 52], [96, 124, 36], [216, 124, 36]],
    150,
    104,
    154,
  );
  pen.path(d, { fill: "lilac", op: 0.8 });
  inset(pen, 150, 104, 0.95, -2, -4, () => pen.path(d, { fill: "white" }));
  inset(pen, 150, 108, 0.86, 0, 0, () => pen.path(d, { stroke: "lilac", width: 2.2, dash: [6, 6], cap: "round" }));
  pen.path(d, { stroke: "lilacDeep", sop: 0.45, width: 2.2, join: "round" });
  puffyStar(pen, 236, 50, 12, 12);
  twinkle(pen, 262, 76, 7, "gold", false);
}

/** A falling star and its ribbon of light, 200 × 100. */
export function shootingStar(pen: Pen): void {
  pen.path("M152 30 C116 42 70 60 12 82 C70 66 116 56 156 48Z", { fill: "gold", op: 0.45 });
  pen.path("M150 36 C120 46 84 60 40 76", { stroke: "#ffffff", sop: 0.7, width: 2.2, cap: "round" });
  pen.path("M154 50 C122 60 92 72 54 90", { stroke: "lilac", width: 4, cap: "round", sop: 0.7 });
  pen.path("M148 24 C120 28 92 32 60 34", { stroke: "blue", width: 3.4, cap: "round", sop: 0.7 });
  for (const [x, y, r] of [[96, 58, 2.6], [66, 66, 2], [44, 74, 1.6], [110, 40, 2]] as const) pen.circle(x, y, r, { fill: "#ffffff", op: 0.95 });
  puffyStar(pen, 164, 38, 24, 16);
  twinkle(pen, 186, 76, 8, "gold", false);
}

/** A small crescent and two stars, for loose corners of the page, 100 box. */
export function moonAndStars(pen: Pen): void {
  moon(pen, 44, 54, 30, { turn: -24 });
  puffyStar(pen, 78, 30, 11, 14);
  twinkle(pen, 76, 76, 8, "lilacDeep", false);
  pen.circle(20, 18, 2.6, { fill: "gold" });
}

/** A constellation: little stars joined by a dotted line, 200 × 140. */
export function constellation(pen: Pen): void {
  const stars: [number, number, number][] = [[18, 104, 7], [58, 74, 9], [100, 88, 7], [134, 46, 11], [176, 26, 7], [168, 96, 8]];
  pen.path(`M${stars.slice(0, 5).map(([x, y]) => `${x} ${y}`).join(" L")} M134 46 L168 96`, {
    stroke: "lilacDeep",
    sop: 0.55,
    width: 1.8,
    dash: [3, 6],
    cap: "round",
    join: "round",
  });
  stars.forEach(([x, y, r], i) => (i === 3 ? puffyStar(pen, x, y, r * 1.4, 10) : twinkle(pen, x, y, r * 1.5, "gold", i % 2 === 0)));
  for (const [x, y] of [[40, 120], [110, 20], [190, 128], [80, 40]] as const) pen.circle(x, y, 2.2, { fill: "lilac" });
}

/** The moon on a bed of clouds under hanging stars — the hero for an opener or the cover, 400 × 300. */
export function moonHero(pen: Pen, seed = 1): void {
  glow(pen, 210, 140, 140);
  for (const [x, len, r, kind] of [[78, 70, 15, "s"], [128, 34, 10, "s"], [312, 52, 17, "s"], [356, 96, 11, "s"], [262, 20, 9, "s"]] as const) {
    pen.path(`M${x} -10 L${x} ${len}`, { stroke: "lilacDeep", sop: 0.5, width: 1.6 });
    if (kind === "s") puffyStar(pen, x, len + r * 0.9, r, x % 30);
  }
  moon(pen, 214, 136, 100, { turn: -16 });
  cloud(pen, 92, 236, 170, seed + 1, { belly: "blue", edge: "blueDeep" });
  cloud(pen, 316, 230, 180, seed + 2);
  cloud(pen, 206, 262, 230, seed + 3);
  twinkle(pen, 40, 150, 10);
  twinkle(pen, 368, 170, 8, "lilacDeep", false);
  pen.circle(150, 50, 3, { fill: "gold" });
  pen.circle(350, 30, 2.4, { fill: "gold" });
}

/* ------------------------------ the library ------------------------------ */

export const DREAMS = {
  sleepyMoon: defineArt("dreams-sleepy-moon", 100, 100, (pen) => {
    moon(pen, 54, 50, 40, { face: true, turn: -10 });
    puffyStar(pen, 78, 30, 9, 12);
  }),
  moonAndStars: defineArt("dreams-moon-stars", 100, 100, (pen) => moonAndStars(pen)),
  star: defineArt("dreams-star", 100, 100, (pen) => puffyStar(pen, 50, 53, 40, -6)),
  twinkles: defineArt("dreams-twinkles", 120, 120, (pen) => {
    twinkle(pen, 44, 52, 34);
    twinkle(pen, 92, 24, 14, "lilacDeep", false);
    twinkle(pen, 90, 92, 11, "gold", false);
    pen.circle(20, 100, 3, { fill: "lilac" });
    pen.circle(104, 58, 2.4, { fill: "gold" });
  }),
  constellation: defineArt("dreams-constellation", 200, 140, (pen) => constellation(pen)),
  shootingStar: defineArt("dreams-shooting-star", 200, 100, (pen) => shootingStar(pen)),
  cloud: defineArt("dreams-cloud", 160, 100, (pen) => cloud(pen, 80, 56, 150, 3)),
  cloudPeri: defineArt("dreams-cloud-periwinkle", 160, 100, (pen) => cloud(pen, 80, 56, 150, 8, { belly: "blue", edge: "blueDeep" })),
  starJar: defineArt("dreams-star-jar", 100, 140, (pen) => starJar(pen)),
  pillow: defineArt("dreams-pillow", 160, 120, (pen) => pillow(pen)),
  mug: defineArt("dreams-warm-milk", 120, 120, (pen) => mug(pen)),
  sheep: defineArt("dreams-sheep", 140, 120, (pen) => sheep(pen)),
  zzz: defineArt("dreams-zzz", 100, 100, (pen) => zzz(pen)),
  moonflower: defineArt("dreams-moonflower", 100, 100, (pen) => {
    heartLeaf(pen, 50, 70, 34, -125, "leafLight");
    heartLeaf(pen, 50, 70, 30, 130, "leaf");
    moonflower(pen, 50, 46, 34, 4, 6);
  }),
  chamomile: defineArt("dreams-chamomile", 100, 140, (pen) => chamomileSprig(pen, 50, 138, 128, 4, 2)),
  sweetPeas: defineArt("dreams-sweet-peas", 100, 140, (pen) => {
    pen.path("M50 138 C56 100 40 70 52 22", { stroke: "leaf", width: 2.4, cap: "round" });
    tendril(pen, 50, 100, 40, 30);
    tendril(pen, 48, 70, 34, -40);
    heartLeaf(pen, 52, 112, 24, -60, "leafLight");
    sweetPea(pen, 52, 28, 24, -8);
    sweetPea(pen, 34, 64, 20, -40, "lilac", "lilacDeep");
    sweetPea(pen, 64, 90, 18, 36);
  }),
  skyCorner: defineArt("dreams-sky-corner", 400, 400, (pen) => skyCorner(pen, 4)),
  flowerCorner: defineArt("dreams-flower-corner", 400, 400, (pen) => flowerCorner(pen, 6)),
  flowerCornerMemorial: defineArt("dreams-flower-corner-memorial", 400, 400, (pen) => flowerCorner(pen, 9, true)),
  moonHero: defineArt("dreams-moon-hero", 400, 300, (pen) => moonHero(pen, 2)),
  starGarland: defineArt("dreams-star-garland", 600, 170, (pen) => starGarland(pen, 5)),
  cloudBank: defineArt("dreams-cloud-bank", 1200, 260, (pen) => cloudBank(pen, 3)),
  starfield: defineArt("dreams-starfield", 1200, 1200, (pen) => starfield(pen, 7)),
  tape: defineArt("dreams-tape-stars", 240, 60, (pen) => starTape(pen, 2)),
  cloudLabel: defineArt("dreams-cloud-label", 300, 180, (pen) => cloudLabel(pen)),
  wreath: defineArt("dreams-wreath", 600, 600, (pen) => dreamWreath(pen, 5)),
  wreathMemorial: defineArt("dreams-wreath-memorial", 600, 600, (pen) => dreamWreath(pen, 5, true)),
};

/** The pieces drawn to be stuck on with a white die-cut edge (`sticker: true` in a kit). */
export const DREAMS_STICKERS: readonly (keyof typeof DREAMS)[] = [
  "sleepyMoon", "star", "starJar", "pillow", "mug", "sheep", "zzz", "cloud", "moonflower",
];
