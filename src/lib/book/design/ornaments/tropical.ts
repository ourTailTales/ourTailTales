import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, multiply, num, scale, smoothPath, translate, type Point } from "@/lib/book/design/paths";

/**
 * Tropical Getaway: warm-weather trips. Ruffled hibiscus, pinwheel
 * plumeria, split monstera leaves and drooping palm fronds, a pineapple, a
 * paper cocktail umbrella, a coconut drink, a flamingo pool float, heart
 * sunglasses, a straw sun hat with a flower in its band, a plumeria lei, and
 * a sunset seen through a round window over a turquoise lagoon.
 *
 * Original vector drawings for this book. Roles keep their meanings:
 * `petal` is the coral hibiscus, `lilac` the pink of the plumeria and the
 * flamingo, `center` mango yellow, `leaf` the palm and monstera, `sea` the
 * lagoon, `sand` straw and beach, `bark` the coconut.
 */

const f = num;

function inset(pen: Pen, x: number, y: number, s: number, dx: number, dy: number, body: () => void): void {
  pen.with(multiply(translate(x + dx, y + dy), multiply(scale(s), translate(-x, -y))), body);
}

/** An ellipse traced the other way round from `ellipsePath`, to cut a hole in one. */
function ellipseReversed(cx: number, cy: number, rx: number, ry: number): string {
  return `M${f(cx + rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}Z`;
}

function ellipseForward(cx: number, cy: number, rx: number, ry: number): string {
  return `M${f(cx + rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 1 ${f(cx - rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 1 ${f(cx + rx)} ${f(cy)}Z`;
}

/** A four-pointed glint. */
function glint(pen: Pen, cx: number, cy: number, r: number, color: Paint = "#ffffff", op = 1): void {
  const w = r * 0.18;
  pen.path(
    `M${f(cx)} ${f(cy - r)} Q${f(cx + w)} ${f(cy - w)} ${f(cx + r)} ${f(cy)} Q${f(cx + w)} ${f(cy + w)} ${f(cx)} ${f(cy + r)} Q${f(cx - w)} ${f(cy + w)} ${f(cx - r)} ${f(cy)} Q${f(cx - w)} ${f(cy - w)} ${f(cx)} ${f(cy - r)}Z`,
    { fill: color, op },
  );
}

/* ------------------------------ flowers ------------------------------ */

/** A hibiscus: five broad ruffled petals with a dark eye and veins, and its long stamen column. */
export function hibiscus(
  pen: Pen,
  cx: number,
  cy: number,
  R: number,
  seed = 1,
  options: { turn?: number; light?: Paint; color?: Paint; deep?: Paint } = {},
): void {
  const random = artRandom(seed);
  const { turn = 0, light = "petalLight", color = "petal", deep = "petalDeep" } = options;
  const petal = `M0 0 C${f(-R * 0.4)} ${f(-R * 0.22)} ${f(-R * 0.68)} ${f(-R * 0.56)} ${f(-R * 0.56)} ${f(-R * 0.84)} C${f(-R * 0.44)} ${f(-R * 1.06)} ${f(-R * 0.16)} ${f(-R * 1.02)} ${f(-R * 0.04)} ${f(-R * 0.92)} C${f(R * 0.06)} ${f(-R * 1.04)} ${f(R * 0.38)} ${f(-R * 1.08)} ${f(R * 0.54)} ${f(-R * 0.86)} C${f(R * 0.7)} ${f(-R * 0.6)} ${f(R * 0.42)} ${f(-R * 0.22)} 0 0Z`;
  for (let i = 0; i < 5; i += 1) {
    pen.at(cx, cy, turn + i * 72 + (random() - 0.5) * 10, () => {
      pen.path(petal, { fill: color });
      inset(pen, 0, -R * 0.5, 0.9, -R * 0.03, -R * 0.03, () => pen.path(petal, { fill: light, op: 0.75 }));
      pen.path(petal, { stroke: deep, sop: 0.55, width: Math.max(1.2, R * 0.03), join: "round" });
      for (const a of [-14, 0, 14]) {
        pen.at(0, 0, a, () => pen.path(`M0 ${f(-R * 0.2)} Q${f(R * 0.04)} ${f(-R * 0.5)} 0 ${f(-R * 0.78)}`, { stroke: deep, sop: 0.35, width: Math.max(1, R * 0.022), cap: "round" }));
      }
      pen.path(`M${f(-R * 0.4)} ${f(-R * 0.8)} Q${f(-R * 0.2)} ${f(-R * 0.96)} ${f(-R * 0.04)} ${f(-R * 0.86)}`, { stroke: "#ffffff", sop: 0.6, width: Math.max(1.2, R * 0.04), cap: "round" });
    });
  }
  pen.circle(cx, cy, R * 0.3, { fill: deep, op: 0.75 });
  pen.circle(cx, cy, R * 0.14, { fill: deep });
  const a = ((turn - 50) * Math.PI) / 180;
  const tip: Point = [cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82];
  pen.path(`M${f(cx)} ${f(cy)} Q${f(cx + Math.cos(a) * R * 0.4 + R * 0.08)} ${f(cy + Math.sin(a) * R * 0.4)} ${f(tip[0])} ${f(tip[1])}`, {
    stroke: light,
    width: Math.max(2, R * 0.07),
    cap: "round",
  });
  for (let i = 0; i < 7; i += 1) {
    const t = 0.55 + i * 0.05;
    const px = cx + Math.cos(a) * R * 0.82 * t + (random() - 0.5) * R * 0.14;
    const py = cy + Math.sin(a) * R * 0.82 * t + (random() - 0.5) * R * 0.14;
    pen.circle(px, py, Math.max(1.4, R * 0.035), { fill: "center" });
  }
  for (let i = 0; i < 5; i += 1) {
    const b = a + (i - 2) * 0.35;
    pen.circle(tip[0] + Math.cos(b) * R * 0.06, tip[1] + Math.sin(b) * R * 0.06, Math.max(1.4, R * 0.04), { fill: "berry" });
  }
}

/** A plumeria: five overlapping pinwheel petals, white flushing to a yellow heart (or pink, `color`). */
export function plumeria(pen: Pen, cx: number, cy: number, R: number, turn = 0, color: Paint = "white", heart: Paint = "center"): void {
  const w = R * 0.42;
  const l = R;
  const petal = `M0 0 C${f(-w * 0.7)} ${f(-l * 0.2)} ${f(-w * 1.15)} ${f(-l * 0.72)} ${f(-w * 0.35)} ${f(-l * 0.98)} C${f(w * 0.35)} ${f(-l * 1.1)} ${f(w * 1.05)} ${f(-l * 0.82)} ${f(w * 0.6)} ${f(-l * 0.4)} C${f(w * 0.42)} ${f(-l * 0.2)} ${f(w * 0.2)} ${f(-l * 0.05)} 0 0Z`;
  for (let i = 0; i < 5; i += 1) {
    pen.at(cx, cy, turn + i * 72, () => {
      pen.path(petal, { fill: color, stroke: "edge", width: Math.max(1, R * 0.045), join: "round" });
      pen.at(0, 0, 0, () => pen.path(petal, { fill: heart, op: 0.85 }), 0.5);
      pen.path(`M${f(-w * 0.5)} ${f(-l * 0.78)} Q${f(-w * 0.1)} ${f(-l * 0.98)} ${f(w * 0.35)} ${f(-l * 0.88)}`, { stroke: "#ffffff", sop: 0.7, width: Math.max(1, R * 0.05), cap: "round" });
    });
  }
  pen.circle(cx, cy, R * 0.1, { fill: "centerDeep", op: 0.6 });
}

/* ------------------------------ leaves ------------------------------ */

/** A monstera leaf, `L` long, growing up from (x, y): split lobes round a solid middle, a pale midrib. */
export function monstera(pen: Pen, x: number, y: number, L: number, angle: number, color: Paint = "leaf", seed = 1): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    const cy = -L * 0.52;
    const rx = L * 0.47;
    const ry = L * 0.5;
    const at = (deg: number, k: number): Point => [Math.cos((deg * Math.PI) / 180) * rx * k, cy + Math.sin((deg * Math.PI) / 180) * ry * k];
    pen.path(`M0 0 L0 ${f(-L * 0.18)}`, { stroke: "leafDeep", width: Math.max(2, L * 0.03), cap: "round" });
    pen.path(smoothPath([at(-90, 0.62), at(-30, 0.58), at(30, 0.58), at(80, 0.5), [0, -L * 0.14], at(100, 0.5), at(150, 0.58), at(210, 0.58)], true, 1), { fill: color });
    const lobes = (from: number, to: number, mirror: boolean) => {
      const n = 5;
      const span = (to - from) / n;
      for (let i = 0; i < n; i += 1) {
        const a0 = from + i * span + 2.5;
        const a1 = from + (i + 1) * span - 2.5;
        const flip = (deg: number) => (mirror ? 180 - deg : deg);
        const outer: Point[] = [];
        for (let k = 0; k <= 4; k += 1) outer.push(at(flip(a0 + ((a1 - a0) * k) / 4), 1 - (k === 0 || k === 4 ? 0.03 : 0) + (random() - 0.5) * 0.02));
        const inner = [at(flip(a1 - 6), 0.5), at(flip(a0 - 6), 0.5)];
        const d = smoothPath([...outer, ...inner], true, 0.6);
        pen.path(d, { fill: color });
        const mid = at(flip((a0 + a1) / 2), 0.95);
        const base = at(flip((a0 + a1) / 2 - 6), 0.3);
        pen.path(`M${f(base[0])} ${f(base[1])} L${f(mid[0])} ${f(mid[1])}`, { stroke: "leafDeep", sop: 0.4, width: Math.max(1.2, L * 0.012), cap: "round" });
      }
    };
    lobes(-84, 74, false);
    lobes(-84, 74, true);
    pen.path(`M0 ${f(-L * 0.14)} C${f(L * 0.02)} ${f(-L * 0.5)} 0 ${f(-L * 0.8)} 0 ${f(-L * 0.98)}`, { stroke: "leafLight", width: Math.max(1.6, L * 0.022), cap: "round" });
    for (const [hx, hy] of [[-0.14, -0.62], [0.13, -0.42], [-0.12, -0.36], [0.14, -0.7]] as const) {
      pen.ellipse(hx * L, hy * L, L * 0.035, L * 0.022, { fill: "leafDeep", op: 0.5 }, hx > 0 ? -30 : 30);
    }
  });
}

/** A palm frond growing from (x, y): a curved stem with drooping leaflets either side. */
export function palmFrond(pen: Pen, x: number, y: number, L: number, angle: number, seed = 1, bend = 0.25): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    const tip: Point = [L * bend, -L];
    const ctrl: Point = [L * bend * 0.1, -L * 0.6];
    const at = (t: number): Point => [2 * (1 - t) * t * ctrl[0] + t * t * tip[0], 2 * (1 - t) * t * ctrl[1] + t * t * tip[1]];
    pen.path(`M0 0 Q${f(ctrl[0])} ${f(ctrl[1])} ${f(tip[0])} ${f(tip[1])}`, { stroke: "leafDeep", width: Math.max(2, L * 0.022), cap: "round" });
    const n = 16;
    for (let i = 1; i <= n; i += 1) {
      const t = i / (n + 1);
      const [px, py] = at(t);
      const [qx, qy] = at(Math.min(1, t + 0.02));
      const dir = (Math.atan2(qy - py, qx - px) * 180) / Math.PI + 90;
      const length = L * 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.6) * (1 - t * 0.25) + L * 0.06;
      for (const side of [-1, 1]) {
        const color: Paint = (i + (side > 0 ? 1 : 0)) % 3 === 0 ? "leafDeep" : (i + (side > 0 ? 1 : 0)) % 3 === 1 ? "leaf" : "leafLight";
        pen.at(px, py, dir + side * (52 + t * 10) + (random() - 0.5) * 8, () => {
          const w = length * 0.11;
          pen.path(`M0 0 C${f(-w)} ${f(-length * 0.3)} ${f(-w * 0.6 + side * length * 0.08)} ${f(-length * 0.8)} ${f(side * length * 0.14)} ${f(-length)} C${f(w * 0.6 + side * length * 0.06)} ${f(-length * 0.75)} ${f(w)} ${f(-length * 0.3)} 0 0Z`, {
            fill: color,
            op: 0.95,
          });
        });
      }
    }
  });
}

/* ------------------------------ things ------------------------------ */

/** A pineapple with its crown of spiky leaves, in a 100 × 150 box. */
export function pineapple(pen: Pen): void {
  for (const [a, l, c] of [[-50, 34, "leafLight"], [50, 34, "leafLight"], [-30, 46, "leaf"], [30, 46, "leaf"], [-12, 56, "leafDeep"], [12, 54, "leaf"], [0, 62, "leafLight"]] as const) {
    pen.at(50, 62, a, () => {
      const w = 8.5;
      pen.path(`M${-w} 0 C${-w} ${-l * 0.4} ${-2} ${-l * 0.8} 0 ${-l} C2 ${-l * 0.8} ${w} ${-l * 0.4} ${w} 0Z`, { fill: c, stroke: "leafDeep", sop: 0.4, width: 1.2 });
      pen.path(`M0 -4 L0 ${-l * 0.8}`, { stroke: "leafDeep", sop: 0.35, width: 1.1 });
    });
  }
  const body = "M50 56 C76 56 84 80 84 102 C84 128 70 146 50 146 C30 146 16 128 16 102 C16 80 24 56 50 56Z";
  pen.path(body, { fill: "goldDeep" });
  inset(pen, 50, 100, 0.92, -2, -2, () => pen.path(body, { fill: "gold" }));
  // The diamond hatching, each line cut to the body's box first: clipped
  // shapes still count towards a drawing's ink box.
  pen.clip(body, () => {
    for (let k = -7; k <= 7; k += 1) {
      for (const slope of [1, -1]) {
        const c = 50 + k * 13;
        const yAt = (x: number) => 101 + (x - c) * slope;
        let x0 = 16;
        let x1 = 84;
        // Keep the segment between y = 56 and y = 146.
        const xa = c + (56 - 101) * slope;
        const xb = c + (146 - 101) * slope;
        x0 = Math.max(x0, Math.min(xa, xb));
        x1 = Math.min(x1, Math.max(xa, xb));
        if (x1 <= x0) continue;
        pen.path(`M${f(x0)} ${f(yAt(x0))} L${f(x1)} ${f(yAt(x1))}`, { stroke: "goldDeep", sop: 0.5, width: 1.6 });
      }
    }
  });
  for (let row = 0; row < 7; row += 1) {
    for (let col = -3; col <= 3; col += 1) {
      const x = 50 + col * 13 + (row % 2) * 6.5;
      const y = 66 + row * 12.5;
      const dx = (x - 50) / 34;
      const dy = (y - 101) / 45;
      if (dx * dx + dy * dy > 0.82) continue;
      pen.path(`M${f(x - 2.4)} ${f(y - 1)} L${f(x)} ${f(y + 2)} L${f(x + 2.4)} ${f(y - 1)}`, { stroke: "barkDeep", sop: 0.55, width: 1.4, cap: "round", join: "round" });
    }
  }
  pen.path("M28 82 C24 96 24 114 30 128", { stroke: "#ffffff", sop: 0.5, width: 4, cap: "round" });
  pen.path(body, { stroke: "goldDeep", width: 1.8 });
}

/** A paper cocktail umbrella seen from the side, open, on its toothpick, in a 100 × 120 box. */
export function umbrella(pen: Pen, colors: readonly Paint[] = ["petal", "center", "lilac"]): void {
  pen.path("M52 48 L68 116", { stroke: "bark", width: 3, cap: "round" });
  pen.path("M52 48 L68 116", { stroke: "#ffffff", sop: 0.35, width: 1, cap: "round" });
  const apex: Point = [50, 14];
  const n = 6;
  const rim = (i: number): Point => {
    const a = Math.PI - (i * Math.PI) / n;
    return [50 + Math.cos(a) * 46, 46 + Math.sin(a) * 13];
  };
  pen.path(`M4 46 C10 28 30 16 50 14 C70 16 90 28 96 46Z`, { fill: colors[0]!, op: 0.55 });
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = rim(i);
    const [x1, y1] = rim(i + 1);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2 + 7;
    pen.path(`M${apex[0]} ${apex[1]} L${f(x0)} ${f(y0)} Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}Z`, { fill: colors[i % colors.length]!, stroke: "#ffffff", sop: 0.8, width: 1.2, join: "round" });
    pen.path(`M${apex[0]} ${apex[1]} L${f(x0)} ${f(y0)}`, { stroke: "ink", sop: 0.15, width: 1 });
  }
  pen.path("M30 24 Q38 18 46 17", { stroke: "#ffffff", sop: 0.65, width: 2.4, cap: "round" });
  pen.circle(50, 12, 3.4, { fill: "berry" });
}

/** A coconut cup with a pink drink, a striped straw, a tiny umbrella and a plumeria, in a 120 × 130 box. */
export function coconutDrink(pen: Pen): void {
  pen.path("M80 66 L90 18 L104 8", { stroke: "white", width: 7, cap: "round", join: "round" });
  pen.path("M80 66 L90 18 L104 8", { stroke: "petal", width: 7, cap: "butt", join: "round", dash: [5, 6] });
  pen.at(30, 0, -14, () => umbrella(pen), 0.55);
  const bowl = "M14 68 C14 100 34 122 60 122 C86 122 106 100 106 68Z";
  pen.path(bowl, { fill: "barkDeep" });
  inset(pen, 60, 92, 0.94, -2, -1, () => pen.path(bowl, { fill: "bark" }));
  for (const [x, y] of [[30, 92], [46, 108], [72, 112], [88, 92], [58, 96], [40, 80], [80, 80]] as const) {
    pen.path(`M${x - 4} ${y} q4 -3 8 0`, { stroke: "barkDeep", sop: 0.5, width: 1.6, cap: "round" });
  }
  pen.path("M24 84 C26 98 34 110 44 116", { stroke: "#ffffff", sop: 0.3, width: 3.4, cap: "round" });
  pen.ellipse(60, 68, 46, 10, { fill: "cream", stroke: "barkDeep", sop: 0.4, width: 1.6 });
  pen.ellipse(60, 69, 39, 7, { fill: "shellLight" });
  pen.ellipse(60, 70, 30, 4.5, { fill: "shell", op: 0.6 });
  plumeria(pen, 22, 66, 16, 10, "white");
  pen.at(32, 70, 40, () => pen.path("M0 0 C-4 -8 -2 -16 4 -20 C8 -14 6 -6 0 0Z", { fill: "leaf" }));
}

/** An inflatable flamingo pool ring, floating, in a 160 × 150 box. */
export function flamingoFloat(pen: Pen): void {
  for (const [w, y] of [[150, 136], [110, 144]] as const) pen.path(`M${80 - w / 2} ${y} q${w / 8} -5 ${w / 4} 0 t${w / 4} 0 t${w / 4} 0 t${w / 4} 0`, { stroke: "seaDeep", sop: 0.55, width: 2.4, cap: "round" });
  const ring = `${ellipseForward(80, 108, 68, 30)} ${ellipseReversed(80, 108, 34, 12)}`;
  pen.at(0, 3, 0, () => pen.path(ring, { fill: "lilacDeep" }));
  pen.path(ring, { fill: "lilac" });
  pen.path("M20 100 C30 86 54 80 80 80", { stroke: "#ffffff", sop: 0.7, width: 5, cap: "round" });
  for (const x of [34, 126]) pen.path(`M${x} 90 Q${x + (x < 80 ? 6 : -6)} 108 ${x} 126`, { stroke: "lilacDeep", sop: 0.35, width: 1.4 });
  pen.path("M14 98 L2 86 L18 92 L8 78 L24 90Z", { fill: "lilacDeep", stroke: "lilacDeep", width: 2, join: "round" });
  const neck = "M110 92 C128 74 114 56 106 44 C98 30 108 14 124 14 C136 14 142 24 140 32 L130 32 C130 26 126 22 120 24 C114 26 112 34 118 44 C128 60 140 80 126 98Z";
  pen.path(neck, { fill: "lilac", stroke: "lilacDeep", sop: 0.55, width: 1.8, join: "round" });
  pen.path("M116 84 C124 72 116 60 110 50", { stroke: "#ffffff", sop: 0.6, width: 3, cap: "round" });
  pen.path("M138 24 C150 24 156 34 150 46 C146 40 140 36 134 34Z", { fill: "white", stroke: "lilacDeep", sop: 0.5, width: 1.4, join: "round" });
  pen.path("M150 46 C154 40 154 32 151 27 C148 30 146 36 146 40Z", { fill: "ink" });
  pen.circle(127, 20, 2.4, { fill: "ink" });
  pen.circle(126.4, 19.4, 0.8, { fill: "#ffffff" });
  pen.ellipse(124, 27, 3.4, 2.2, { fill: "petal", op: 0.7 });
}

/** Heart-shaped sunglasses, in a 120 × 60 box. */
export function sunglasses(pen: Pen): void {
  const heartAt = (cx: number, cy: number, s: number) =>
    `M${f(cx)} ${f(cy + s * 0.8)} C${f(cx - s * 1.1)} ${f(cy + s * 0.1)} ${f(cx - s * 1.1)} ${f(cy - s * 0.85)} ${f(cx - s * 0.5)} ${f(cy - s * 0.85)} C${f(cx - s * 0.2)} ${f(cy - s * 0.85)} ${f(cx)} ${f(cy - s * 0.6)} ${f(cx)} ${f(cy - s * 0.4)} C${f(cx)} ${f(cy - s * 0.6)} ${f(cx + s * 0.2)} ${f(cy - s * 0.85)} ${f(cx + s * 0.5)} ${f(cy - s * 0.85)} C${f(cx + s * 1.1)} ${f(cy - s * 0.85)} ${f(cx + s * 1.1)} ${f(cy + s * 0.1)} ${f(cx)} ${f(cy + s * 0.8)}Z`;
  pen.path("M8 22 L2 18 M112 22 L118 18", { stroke: "petal", width: 4, cap: "round" });
  pen.path("M50 24 Q60 16 70 24", { stroke: "petal", width: 4, cap: "round" });
  for (const x of [32, 88]) {
    const d = heartAt(x, 32, 24);
    pen.path(d, { fill: "petal" });
    inset(pen, x, 32, 0.8, 0, 0.5, () => pen.path(d, { fill: "lilacDeep", op: 0.9 }));
    pen.path(`M${x - 14} ${22} Q${x - 10} ${16} ${x - 4} ${18}`, { stroke: "#ffffff", sop: 0.8, width: 3, cap: "round" });
    pen.circle(x + 8, 38, 2, { fill: "#ffffff", op: 0.6 });
  }
}

/** A wide straw sun hat with a ribbon band and a hibiscus, in a 140 × 100 box. */
export function sunHat(pen: Pen): void {
  pen.ellipse(70, 66, 66, 20, { fill: "goldDeep", op: 0.6 });
  pen.ellipse(70, 64, 64, 18, { fill: "sand" });
  for (const k of [0.85, 0.7, 0.55]) pen.ellipse(70, 64, 64 * k, 18 * k, { stroke: "goldDeep", sop: 0.3, width: 1.4 });
  const crown = "M38 64 C36 30 104 30 102 64Z";
  pen.path(crown, { fill: "sand", stroke: "goldDeep", sop: 0.5, width: 1.6 });
  for (const y of [42, 50]) pen.path(`M${y === 42 ? 46 : 40} ${y} Q70 ${y - 6} ${y === 42 ? 94 : 100} ${y}`, { stroke: "goldDeep", sop: 0.3, width: 1.4 });
  pen.path("M38 56 C50 62 90 62 102 56 L102 64 C90 70 50 70 38 64Z", { fill: "petal" });
  pen.path("M50 46 C56 41 64 39 72 39", { stroke: "#ffffff", sop: 0.6, width: 2.6, cap: "round" });
  pen.ellipse(70, 64, 64, 18, { stroke: "goldDeep", sop: 0.5, width: 1.6 });
  pen.path("M44 64 C40 72 34 82 28 90 L36 89 L37 97 C44 86 48 76 50 66Z", { fill: "petal", stroke: "petalDeep", sop: 0.5, width: 1.2, join: "round" });
  pen.path("M48 66 C50 76 50 86 48 96 L54 92 L58 98 C58 86 56 76 54 66Z", { fill: "petalDeep", op: 0.9 });
  hibiscus(pen, 96, 58, 14, 3, { turn: 20 });
}

/* ------------------------------ scenes ------------------------------ */

/** A palm tree leaning out of the sand, coconuts under its fronds, in a 160 × 240 box. */
export function palmTree(pen: Pen, seed = 1): void {
  pen.ellipse(70, 232, 56, 10, { fill: "sand" });
  const trunk = "M58 232 C62 180 72 120 104 66 L112 70 C84 124 76 182 76 232Z";
  pen.path(trunk, { fill: "bark" });
  for (let i = 0; i < 12; i += 1) {
    const t = i / 12;
    const x = 67 + t * 40 - t * t * 4;
    const y = 228 - t * 162;
    pen.path(`M${f(x - 9)} ${f(y)} Q${f(x)} ${f(y - 5)} ${f(x + 9)} ${f(y - 3)}`, { stroke: "barkDeep", sop: 0.55, width: 1.8, cap: "round" });
  }
  pen.path("M64 220 C66 180 72 140 90 104", { stroke: "#ffffff", sop: 0.3, width: 2.6, cap: "round" });
  for (const [a, l, b] of [[-100, 96, 0.3], [-60, 92, 0.3], [-20, 82, 0.2], [20, 90, -0.2], [60, 92, -0.3], [100, 84, -0.3], [-140, 70, 0.4]] as const) {
    palmFrond(pen, 108, 68, l, a, seed + a, b);
  }
  for (const [x, y] of [[100, 76], [112, 78], [106, 86]] as const) {
    pen.circle(x, y, 7, { fill: "barkDeep" });
    pen.circle(x - 2, y - 2, 2, { fill: "#ffffff", op: 0.4 });
  }
}

/** A sunset through a round window: rings of warm sky, the sun sinking into a turquoise sea, a palm islet. 300 × 240. */
export function sunsetHero(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const window = ellipseForward(150, 120, 116, 116);
  pen.circle(150, 120, 116, { fill: "sky" });
  pen.clip(window, () => {
    pen.circle(150, 150, 120, { fill: "petalLight", op: 0.7 });
    pen.circle(150, 150, 92, { fill: "center", op: 0.45 });
    pen.circle(150, 150, 66, { fill: "autumn", op: 0.35 });
    pen.circle(150, 150, 44, { fill: "sun" });
    pen.path("M126 132 A30 30 0 0 1 146 112", { stroke: "#ffffff", sop: 0.6, width: 4, cap: "round" });
    pen.path("M20 150 H280 V250 H20Z", { fill: "sea" });
    pen.path("M20 186 H280 V250 H20Z", { fill: "seaDeep", op: 0.3 });
    for (let i = 0; i < 6; i += 1) {
      const w = 74 - i * 11;
      pen.path(`M${f(150 - w / 2)} ${158 + i * 10} H${f(150 + w / 2)}`, { stroke: i % 2 ? "sun" : "center", width: 4, cap: "round" });
    }
    for (let i = 0; i < 10; i += 1) {
      const x = 50 + random() * 200;
      const y = 166 + random() * 60;
      pen.path(`M${f(x)} ${f(y)} h${f(10 + random() * 20)}`, { stroke: "#ffffff", sop: 0.7, width: 2.4, cap: "round" });
    }
    pen.path("M30 168 C46 150 96 150 112 168Z", { fill: "sand" });
    pen.path("M66 160 C66 130 72 108 86 92", { stroke: "barkDeep", width: 4.5, cap: "round" });
    for (const [a, l] of [[-110, 40], [-70, 44], [-30, 38], [20, 40], [70, 36]] as const) palmFrond(pen, 86, 92, l, a, seed + a, a < 0 ? 0.3 : -0.3);
    pen.path("M196 70 q6 -7 12 0 q6 -7 12 0 M226 52 q5 -6 10 0 q5 -6 10 0", { stroke: "ink", sop: 0.55, width: 2.2, cap: "round" });
  });
  pen.circle(150, 120, 116, { stroke: "petal", width: 4 });
  pen.circle(150, 120, 124, { stroke: "petal", sop: 0.5, width: 1.6, dash: [3, 7], cap: "round" });
}

/** A turquoise lagoon for a page's foot: a foam line, glints and sparkles, 1200 × 220. */
export function lagoon(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  let top = "M-10 46";
  let end = -10;
  for (let x = -10; x < 1210; x += 60) {
    top += ` C${f(x + 15)} ${f(34 + random() * 6)} ${f(x + 45)} ${f(54 + random() * 6)} ${f(x + 60)} 46`;
    end = x + 60;
  }
  pen.path(`${top} L${end} 230 L-10 230Z`, { fill: "sea", op: 0.75 });
  pen.path(`${top}`, { stroke: "#ffffff", width: 6, cap: "round", sop: 0.95 });
  pen.path("M-10 120 C200 110 420 130 620 118 S1000 108 1210 122 V230 H-10Z", { fill: "seaDeep", op: 0.22 });
  for (let i = 0; i < 26; i += 1) {
    const x = random() * 1200;
    const y = 70 + random() * 140;
    if (i % 3 === 0) glint(pen, x, y, 9 + random() * 8, "#ffffff", 0.9);
    else pen.path(`M${f(x)} ${f(y)} h${f(20 + random() * 50)}`, { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
  }
  for (let i = 0; i < 30; i += 1) pen.circle(random() * 1200, 50 + random() * 18, 2 + random() * 3, { fill: "#ffffff", op: 0.9 });
}

/** Big pale palm fronds reaching in from two corners, to lie under the photographs, 1200 box. */
export function frondShade(pen: Pen, seed = 1): void {
  for (const [x, y, l, a] of [[-40, 1240, 760, 40], [-60, 1100, 560, 70], [1240, -40, 700, 220], [1260, 120, 520, 250]] as const) {
    palmFrondShadow(pen, x, y, l, a, seed + x);
  }
}

function palmFrondShadow(pen: Pen, x: number, y: number, L: number, angle: number, seed: number): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    const n = 18;
    pen.path(`M0 0 Q${f(L * 0.04)} ${f(-L * 0.6)} ${f(L * 0.2)} ${f(-L)}`, { stroke: "leafLight", sop: 0.35, width: L * 0.02, cap: "round" });
    for (let i = 1; i <= n; i += 1) {
      const t = i / (n + 1);
      const px = 2 * (1 - t) * t * L * 0.04 + t * t * L * 0.2;
      const py = 2 * (1 - t) * t * -L * 0.6 + t * t * -L;
      const length = L * 0.38 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.6) + L * 0.05;
      for (const side of [-1, 1]) {
        pen.at(px, py, side * (55 + t * 10) + (random() - 0.5) * 6, () =>
          pen.path(`M0 0 C${f(-length * 0.1)} ${f(-length * 0.3)} ${f(side * length * 0.04)} ${f(-length * 0.8)} ${f(side * length * 0.14)} ${f(-length)} C${f(side * length * 0.1 + length * 0.06)} ${f(-length * 0.75)} ${f(length * 0.1)} ${f(-length * 0.3)} 0 0Z`, {
            fill: "leafLight",
            op: 0.28,
          }),
        );
      }
    }
  });
}

/* ------------------------------ arrangements ------------------------------ */

/** A tropical corner, 400 box: a big hibiscus, plumerias, monstera and palm leaves fanning out. */
export function tropicalCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  for (const [a, kind] of [[150, "p"], [190, "m"], [235, "p"], [280, "m"], [325, "p"], [10, "m"], [55, "p"], [100, "m"]] as const) {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 40;
    const y = 200 + Math.sin(radians) * 40;
    if (kind === "p") palmFrond(pen, x, y, 160 + random() * 40, a, seed + a, (random() - 0.5) * 0.5);
    else monstera(pen, x, y, 120 + random() * 30, a, Math.round(a) % 20 ? "leaf" : "leafDeep", seed + a);
  }
  if (memorial) {
    plumeria(pen, 196, 200, 56, 10);
    plumeria(pen, 280, 150, 38, 40);
    plumeria(pen, 130, 264, 34, -20);
    plumeria(pen, 258, 270, 28, 60, "lilac");
    plumeria(pen, 128, 150, 26, 20);
    return;
  }
  hibiscus(pen, 200, 200, 84, seed + 1, { turn: 10 });
  plumeria(pen, 290, 140, 40, 30);
  plumeria(pen, 120, 272, 36, -10, "lilac", "center");
  plumeria(pen, 270, 284, 30, 50);
  hibiscus(pen, 112, 138, 40, seed + 2, { turn: -30, light: "shellLight", color: "lilac", deep: "lilacDeep" });
  for (let i = 0; i < 5; i += 1) {
    const a = random() * Math.PI * 2;
    const d = 150 + random() * 30;
    pen.circle(200 + Math.cos(a) * d, 200 + Math.sin(a) * d, 4 + random() * 3, { fill: i % 2 ? "center" : "petal" });
  }
}

/** A plumeria lei looping across, 600 × 130. */
export function lei(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const at = (t: number): Point => [t * 600, 20 + Math.sin(t * Math.PI) * 70];
  pen.path("M0 20 Q300 160 600 20", { stroke: "leafDeep", sop: 0.5, width: 2 });
  const n = 15;
  for (let i = 0; i <= n; i += 1) {
    const [x, y] = at(i / n);
    if (i % 2) {
      pen.at(x, y, random() * 360, () => pen.path("M0 0 C-6 -10 -2 -22 6 -26 C10 -16 8 -6 0 0Z", { fill: i % 4 === 1 ? "leaf" : "leafLight" }));
    }
    const colors: [Paint, Paint][] = [["white", "center"], ["lilac", "center"], ["center", "autumn"], ["white", "lilac"]];
    const [c, h] = colors[i % colors.length]!;
    plumeria(pen, x, y, 20 + random() * 4, random() * 72, c, h);
  }
}

/** Plumeria, palm and monstera leaves and hibiscus round a circle of radius 252 in a 600 box, a gap at the lower right. */
export function tropicalWreath(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const R = 252;
  const inGap = (a: number) => {
    const norm = ((a % 360) + 360) % 360;
    return norm > 22 && norm < 70;
  };
  const point = (a: number, r = R): Point => [300 + Math.cos((a * Math.PI) / 180) * r, 300 + Math.sin((a * Math.PI) / 180) * r];
  for (let a = 74; a < 74 + 360; a += 9) {
    if (inGap(a) || inGap(a + 6)) continue;
    const [x, y] = point(a);
    const step = Math.round(a / 9);
    const out = a + 90 + (step % 2 ? 48 : -48);
    if (step % 4 === 0) monstera(pen, x, y, 62 + random() * 16, out, random() < 0.5 ? "leaf" : "leafDeep", seed + a);
    else palmFrond(pen, x, y, 74 + random() * 20, out, seed + a, (step % 2 ? 1 : -1) * 0.25);
  }
  const flowers: [number, "h" | "p" | "q", number][] = memorial
    ? [[200, "p", 40], [226, "p", 26], [262, "p", 30], [300, "p", 24], [330, "p", 30], [150, "p", 34], [120, "p", 24], [6, "p", 26], [96, "p", 22]]
    : [[200, "h", 52], [232, "p", 28], [264, "q", 26], [300, "h", 36], [334, "p", 26], [150, "p", 32], [124, "h", 34], [8, "q", 24], [96, "p", 22], [176, "q", 22]];
  for (const [a, kind, size] of flowers) {
    if (inGap(a)) continue;
    const [x, y] = point(a);
    if (kind === "h") hibiscus(pen, x, y, size, seed + a, { turn: a });
    else plumeria(pen, x, y, size, a, kind === "q" ? "lilac" : "white");
  }
}

/* ------------------------------ paper things ------------------------------ */

/** A strip of mango washi tape printed with little white plumeria and dots, ends torn, 240 × 60. */
export function plumeriaTape(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const edge = (x: number, from: number, to: number) => {
    const out: string[] = [];
    const step = from < to ? 5 : -5;
    for (let y = from; step > 0 ? y <= to : y >= to; y += step) out.push(`L${f(x + (random() - 0.5) * 6)} ${y}`);
    return out.join(" ");
  };
  pen.path(`M14 11 L226 11 ${edge(226, 11, 49)} L14 49 ${edge(14, 49, 11)}Z`, { fill: "center", op: 0.88 });
  for (let i = 0; i < 6; i += 1) {
    const x = 30 + i * 36;
    const y = i % 2 ? 35 : 25;
    for (let k = 0; k < 5; k += 1) {
      pen.at(x, y, k * 72 + i * 20, () => pen.ellipse(0, -4.5, 3, 4.6, { fill: "#ffffff", op: 0.92 }));
    }
    pen.circle(x, y, 1.6, { fill: "centerDeep", op: 0.6 });
    pen.circle(x + 18, i % 2 ? 20 : 40, 1.8, { fill: "#ffffff", op: 0.85 });
  }
}

/** A coral ribbon banner with folded tails, a palm leaflet and a plumeria tucked behind its end, 280 × 100. */
export function ribbonBanner(pen: Pen): void {
  pen.at(30, 30, -70, () => pen.path("M0 0 C-8 -20 -4 -50 6 -70 C14 -48 12 -20 0 0Z", { fill: "leaf" }));
  pen.at(36, 34, -40, () => pen.path("M0 0 C-6 -16 -3 -40 5 -56 C11 -38 9 -16 0 0Z", { fill: "leafLight" }));
  pen.path("M8 40 L44 40 L44 82 L8 82 L22 61Z", { fill: "petalDeep" });
  pen.path("M272 40 L236 40 L236 82 L272 82 L258 61Z", { fill: "petalDeep" });
  pen.path("M36 74 L44 82 L44 74Z M244 74 L236 82 L236 74Z", { fill: "ink", op: 0.25 });
  pen.path("M36 26 C100 20 180 20 244 26 L244 74 C180 68 100 68 36 74Z", { fill: "petal" });
  pen.path("M44 32 C104 27 176 27 236 32 M44 68 C104 63 176 63 236 68", { stroke: "#ffffff", sop: 0.7, width: 1.6, dash: [5, 4] });
  plumeria(pen, 36, 28, 18, 18);
}

/** Hibiscus petals, small plumerias and dots, scattered, 160 × 120. */
export function petalConfetti(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const petal = (x: number, y: number, a: number, c: Paint) =>
    pen.at(x, y, a, () => {
      pen.path("M0 0 C-9 -5 -14 -15 -10 -22 C-6 -28 6 -28 10 -22 C14 -15 9 -5 0 0Z", { fill: c, stroke: "petalDeep", sop: 0.4, width: 1.2 });
      pen.path("M0 -4 L0 -20", { stroke: "petalDeep", sop: 0.3, width: 1 });
    });
  petal(30, 40, -30, "petal");
  petal(120, 30, 40, "lilac");
  petal(96, 100, 160, "petal");
  plumeria(pen, 70, 60, 16, 20);
  plumeria(pen, 140, 84, 11, 50, "lilac");
  plumeria(pen, 26, 96, 10, 10, "center", "autumn");
  for (let i = 0; i < 8; i += 1) pen.circle(10 + random() * 140, 10 + random() * 100, 2 + random() * 2.5, { fill: i % 3 === 0 ? "sea" : i % 3 === 1 ? "center" : "petal" });
}

/* ------------------------------ the library ------------------------------ */

export const TROPICAL = {
  tropicalHibiscus: defineArt("tropical-hibiscus", 100, 100, (pen) => hibiscus(pen, 50, 52, 44, 3, { turn: 8 })),
  tropicalHibiscusPink: defineArt("tropical-hibiscus-pink", 100, 100, (pen) => hibiscus(pen, 50, 52, 44, 5, { turn: -14, light: "shellLight", color: "lilac", deep: "lilacDeep" })),
  tropicalPlumeria: defineArt("tropical-plumeria", 100, 100, (pen) => {
    pen.at(28, 76, -50, () => pen.path("M0 0 C-10 -14 -6 -36 6 -48 C16 -32 12 -12 0 0Z", { fill: "leaf" }));
    plumeria(pen, 46, 44, 32, 12);
    plumeria(pen, 76, 72, 20, 40, "lilac");
  }),
  tropicalMonstera: defineArt("tropical-monstera", 120, 140, (pen) => monstera(pen, 60, 136, 130, 0, "leaf", 2)),
  tropicalPalmFrond: defineArt("tropical-palm-frond", 120, 220, (pen) => palmFrond(pen, 40, 216, 200, 6, 3, 0.25)),
  tropicalPineapple: defineArt("tropical-pineapple", 100, 150, (pen) => pineapple(pen)),
  tropicalUmbrella: defineArt("tropical-umbrella", 100, 120, (pen) => umbrella(pen)),
  tropicalCoconutDrink: defineArt("tropical-coconut-drink", 120, 130, (pen) => coconutDrink(pen)),
  tropicalFlamingoFloat: defineArt("tropical-flamingo-float", 160, 150, (pen) => flamingoFloat(pen)),
  tropicalSunglasses: defineArt("tropical-sunglasses", 120, 60, (pen) => sunglasses(pen)),
  tropicalSunHat: defineArt("tropical-sun-hat", 140, 100, (pen) => sunHat(pen)),
  tropicalPalmTree: defineArt("tropical-palm-tree", 160, 240, (pen) => palmTree(pen, 4)),
  tropicalPetalConfetti: defineArt("tropical-petal-confetti", 160, 120, (pen) => petalConfetti(pen, 6)),
  tropicalCorner: defineArt("tropical-corner", 400, 400, (pen) => tropicalCorner(pen, 3)),
  tropicalCornerMemorial: defineArt("tropical-corner-memorial", 400, 400, (pen) => tropicalCorner(pen, 3, true)),
  tropicalSunsetHero: defineArt("tropical-sunset-hero", 300, 240, (pen) => sunsetHero(pen, 2)),
  tropicalLei: defineArt("tropical-lei", 600, 130, (pen) => lei(pen, 5)),
  tropicalLagoon: defineArt("tropical-lagoon", 1200, 220, (pen) => lagoon(pen, 4)),
  tropicalFrondShade: defineArt("tropical-frond-shade", 1200, 1200, (pen) => frondShade(pen, 2)),
  tropicalTape: defineArt("tropical-tape-plumeria", 240, 60, (pen) => plumeriaTape(pen, 2)),
  tropicalBanner: defineArt("tropical-ribbon-banner", 280, 100, (pen) => ribbonBanner(pen), { textBoxes: { label: { x: 56, y: 32, w: 172, h: 36 } } }),
  tropicalWreath: defineArt("tropical-wreath", 600, 600, (pen) => tropicalWreath(pen, 5)),
  tropicalWreathMemorial: defineArt("tropical-wreath-memorial", 600, 600, (pen) => tropicalWreath(pen, 5, true)),
};

/** The pieces drawn to be stuck on with a white die-cut edge. */
export const TROPICAL_STICKERS: readonly (keyof typeof TROPICAL)[] = [
  "tropicalHibiscus", "tropicalPineapple", "tropicalCoconutDrink", "tropicalFlamingoFloat", "tropicalSunglasses", "tropicalSunHat", "tropicalPlumeria",
];
