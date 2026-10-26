import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, blob, num, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Garden Party's flowers: watercolour peonies, daisies with buttery centres,
 * forget-me-nots, lavender, leafy sprigs, berries, a butterfly, a satin bow,
 * and the bouquets, wreaths and garlands made of them.
 *
 * Original vector drawings made for this book (ported from the theme
 * mockups). Every colour is a role, so the same peony is blush in a garden
 * book and coral in a seaside one.
 */

const f = num;

/* ------------------------------ leaves ------------------------------ */

/** A leaf pointing up from (0, 0). */
export function leafPath(length: number, width: number, seed = 1, bend = 0.15): string {
  const random = artRandom(seed);
  const b = bend * length;
  const points: Point[] = [
    [0, 0],
    [-width * 0.55, -length * 0.25],
    [-width * (0.5 + random() * 0.1) + b * 0.3, -length * 0.6],
    [b, -length],
    [width * (0.45 + random() * 0.1) + b * 0.4, -length * 0.62],
    [width * 0.5, -length * 0.25],
  ];
  return smoothPath(points, true, 0.9);
}

export function leaf(
  pen: Pen,
  x: number,
  y: number,
  length: number,
  width: number,
  angle: number,
  color: Paint,
  seed = 1,
  options: { vein?: boolean; op?: number } = {},
): void {
  const { vein = true, op = 0.8 } = options;
  pen.at(x, y, angle, () => {
    pen.wash(leafPath(length, width, seed), color, { op, edge: 0.45, edgeWidth: 2 });
    if (vein) {
      pen.path(`M0 0 Q${f(length * 0.06)} ${f(-length * 0.5)} ${f(length * 0.15)} ${f(-length * 0.92)}`, {
        stroke: "leafDeep",
        sop: 0.45,
        width: 2,
        cap: "round",
      });
    }
  });
}

/* ------------------------------ flowers ------------------------------ */

/** Three rings of ruffled, cupped petals over a pooled centre. */
export function peony(
  pen: Pen,
  cx: number,
  cy: number,
  R: number,
  seed = 1,
  colors: { light?: Paint; mid?: Paint; deep?: Paint } = {},
): void {
  const random = artRandom(seed);
  const light = colors.light ?? "petalLight";
  const mid = colors.mid ?? "petal";
  const deep = colors.deep ?? "petalDeep";
  pen.wash(blob(cx, cy, R * 1.05, R * 0.98, { seed: seed + 1, wobble: 0.1 }), light, { op: 0.35, edge: 0 });
  const ring = (count: number, distance: number, rx: number, ry: number, color: Paint, op: number, base: number, outlined: boolean) => {
    const offset = random() * 360;
    for (let i = 0; i < count; i += 1) {
      const a = offset + (i * 360) / count + (random() - 0.5) * 16;
      const radians = (a * Math.PI) / 180;
      const px = cx + Math.cos(radians) * distance;
      const py = cy + Math.sin(radians) * distance * 0.92;
      const d = blob(px, py, rx * (0.9 + random() * 0.2), ry * (0.9 + random() * 0.2), {
        seed: base + i * 3,
        wobble: 0.16,
        rotation: a + 90,
        n: 12,
      });
      pen.wash(d, color, { op, edge: 0.4, edgeWidth: 2 });
      if (outlined) pen.path(d, { stroke: deep, sop: 0.28, width: 1.8 });
    }
  };
  ring(9, R * 0.58, R * 0.44, R * 0.36, light, 0.85, seed * 10, false);
  ring(8, R * 0.42, R * 0.36, R * 0.3, mid, 0.55, seed * 20, true);
  ring(7, R * 0.24, R * 0.3, R * 0.24, mid, 0.6, seed * 30, true);
  ring(5, R * 0.1, R * 0.2, R * 0.16, deep, 0.55, seed * 40, true);
  for (let i = 0; i < 6; i += 1) {
    const a = random() * Math.PI * 2;
    const d = random() * R * 0.16;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    pen.path(`M${f(x - R * 0.12)} ${f(y)} Q${f(x)} ${f(y + R * 0.1)} ${f(x + R * 0.12)} ${f(y - R * 0.02)}`, {
      stroke: deep,
      width: 2.6,
      sop: 0.55,
      cap: "round",
    });
  }
  for (let i = 0; i < 4; i += 1) {
    const a = random() * Math.PI * 2;
    const d = R * (0.35 + random() * 0.3);
    pen.path(
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * 0.1, R * 0.05, {
        seed: seed + 50 + i,
        rotation: (a * 180) / Math.PI + 90,
      }),
      { fill: "#ffffff", op: 0.35 },
    );
  }
}

/** A rosebud on its stem. */
export function bud(pen: Pen, x: number, y: number, R: number, angle: number, seed = 2, color: Paint = "petal"): void {
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q${f(R * 0.3)} ${f(R * 1.6)} ${f(R * 0.1)} ${f(R * 3)}`, { stroke: "leaf", width: 3, cap: "round" });
    pen.wash(blob(0, 0, R * 0.62, R * 0.8, { seed, wobble: 0.1 }), color, { op: 0.75, edge: 0.5 });
    pen.wash(blob(-R * 0.15, R * 0.15, R * 0.4, R * 0.62, { seed: seed + 4 }), "petalDeep", { op: 0.4, edge: 0 });
    pen.at(-R * 0.1, R * 0.6, -140, () => pen.path(leafPath(R * 0.9, R * 0.5, 9), { fill: "leafLight", op: 0.8 }));
    pen.at(R * 0.1, R * 0.6, 140, () => pen.path(leafPath(R * 0.9, R * 0.5, 11), { fill: "leaf", op: 0.75 }));
  });
}

/** White petals with a faint warm edge round a buttery, domed centre. */
export function daisy(
  pen: Pen,
  cx: number,
  cy: number,
  R: number,
  seed = 1,
  options: { petals?: number; tilt?: number; squash?: number; petal?: Paint } = {},
): void {
  const { petals = 15, tilt = 0, squash = 1, petal = "white" } = options;
  const random = artRandom(seed);
  pen.at(
    cx,
    cy,
    tilt,
    () => {
      for (let i = 0; i < petals; i += 1) {
        const a = (i * 360) / petals + (random() - 0.5) * 10;
        const length = R * (0.82 + random() * 0.2);
        const w = R * 0.17;
        const d = `M0 ${f(-R * 0.15)} C${f(-w)} ${f(-length * 0.35)} ${f(-w * 0.9)} ${f(-length * 0.9)} 0 ${f(-length)} C${f(w * 0.9)} ${f(-length * 0.9)} ${f(w)} ${f(-length * 0.35)} 0 ${f(-R * 0.15)}Z`;
        pen.at(0, 0, a, () => pen.path(d, { fill: petal, stroke: "edge", width: 1.6, sop: 0.9 }));
      }
      pen.circle(0, 0, R * 0.27, { fill: "center" });
      pen.at(R * 0.05, R * 0.06, 0, () => pen.circle(0, 0, R * 0.27, { fill: "centerDeep", op: 0.35 }), 0.8);
      for (let i = 0; i < 9; i += 1) {
        const a = random() * Math.PI * 2;
        const d = random() * R * 0.18;
        pen.circle(Math.cos(a) * d, Math.sin(a) * d, R * 0.03 + 1, { fill: "centerDeep", op: 0.6 });
      }
    },
    1,
    squash,
  );
}

/** A forget-me-not: five round petals and a yellow eye. */
export function forgetMeNot(pen: Pen, cx: number, cy: number, R: number, seed = 1, color: Paint = "blue"): void {
  const random = artRandom(seed);
  for (let i = 0; i < 5; i += 1) {
    const a = ((i * 72 + random() * 10) * Math.PI) / 180;
    pen.path(
      blob(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.5, R * 0.48, { seed: seed + i, wobble: 0.08, n: 8 }),
      { fill: color, op: 0.85, stroke: color === "blue" ? "blueDeep" : "petalDeep", sop: 0.5, width: 1.6 },
    );
  }
  pen.circle(cx, cy, R * 0.28, { fill: "center" });
  pen.circle(cx, cy, R * 0.12, { fill: "centerDeep" });
}

/** A spike of lavender, or any small wildflower spike in another colour. */
export function lavender(
  pen: Pen,
  x: number,
  y: number,
  length: number,
  angle: number,
  seed = 1,
  colors: { light?: Paint; deep?: Paint } = {},
): void {
  const random = artRandom(seed);
  const light = colors.light ?? "lilac";
  const deep = colors.deep ?? "lilacDeep";
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q${f(length * 0.08)} ${f(-length * 0.5)} 0 ${f(-length)}`, { stroke: "leaf", width: 3, cap: "round" });
    const n = 9;
    for (let i = 0; i < n; i += 1) {
      const t = 0.45 + (i / n) * 0.55;
      const yy = -length * t;
      const size = 9 * (1 - t * 0.5);
      for (const side of [-1, 1]) {
        pen.ellipse(side * size * 0.7 + length * 0.02, yy, size * 0.65, size, { fill: i % 2 ? light : deep, op: 0.6 + random() * 0.3 }, side * 25);
      }
    }
  });
}

/** A curved stem with alternating little leaves. */
export function sprig(pen: Pen, x: number, y: number, length: number, angle: number, seed = 1, color: Paint = "leafLight"): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q${f(length * 0.15)} ${f(-length * 0.5)} ${f(length * 0.05)} ${f(-length)}`, {
      stroke: "leafDeep",
      sop: 0.7,
      width: 2.6,
      cap: "round",
    });
    const n = 7;
    for (let i = 1; i <= n; i += 1) {
      const t = i / (n + 0.6);
      const yy = -length * t;
      const xx = length * 0.15 * Math.sin(t * Math.PI) * 0.9;
      const side = i % 2 ? 1 : -1;
      const size = length * 0.2 * (1 - t * 0.45);
      pen.at(xx, yy, side * (48 + random() * 15), () =>
        pen.wash(leafPath(size, size * 0.55, seed + i, 0.1), i % 3 ? color : "leaf", { op: 0.8, edge: 0.4, edgeWidth: 1.6 }),
      );
    }
    pen.at(length * 0.05, -length, 5, () =>
      pen.wash(leafPath(length * 0.16, length * 0.09, seed + 30), color, { op: 0.8, edge: 0.4, edgeWidth: 1.6 }),
    );
  });
}

/** A sprig of berries. */
export function berries(pen: Pen, x: number, y: number, length: number, angle: number, seed = 1, color: Paint = "berry"): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q${f(length * 0.1)} ${f(-length * 0.6)} 0 ${f(-length)}`, { stroke: "stem", width: 2.4, cap: "round" });
    for (let i = 0; i < 6; i += 1) {
      const t = 0.35 + i * 0.12;
      const yy = -length * t;
      const side = i % 2 ? 1 : -1;
      const xx = side * (10 + random() * 6);
      pen.path(`M0 ${f(yy + 6)} Q${f(xx * 0.5)} ${f(yy)} ${f(xx)} ${f(yy - 4)}`, { stroke: "stem", width: 2 });
      pen.circle(xx, yy - 4, 6.5, { fill: color, op: 0.85 });
      pen.circle(xx - 2, yy - 6, 2, { fill: "#ffffff", op: 0.7 });
    }
  });
}

/** A butterfly, in a 100 box. */
export function butterfly(pen: Pen, seed = 4): void {
  pen.wash(blob(30, 36, 24, 20, { seed, rotation: -30 }), "petal", { op: 0.75 });
  pen.wash(blob(70, 36, 24, 20, { seed: seed + 1, rotation: 30 }), "petal", { op: 0.75 });
  pen.wash(blob(36, 64, 15, 13, { seed: seed + 2, rotation: 30 }), "petalLight", { op: 0.85 });
  pen.wash(blob(64, 64, 15, 13, { seed: seed + 3, rotation: -30 }), "petalLight", { op: 0.85 });
  pen.circle(24, 30, 4, { fill: "#ffffff", op: 0.7 });
  pen.circle(76, 30, 4, { fill: "#ffffff", op: 0.7 });
  pen.path("M50 30 Q51 50 50 74", { stroke: "ink", width: 3.2, cap: "round", sop: 0.75 });
  pen.path("M50 30 Q44 14 36 10 M50 30 Q56 14 64 10", { stroke: "ink", width: 2.4, cap: "round", sop: 0.75 });
  pen.circle(36, 10, 2.6, { fill: "ink", op: 0.75 });
  pen.circle(64, 10, 2.6, { fill: "ink", op: 0.75 });
}

/** A satin bow, in a 200 × 140 box. */
export function bow(pen: Pen, color: Paint = "ribbon", deep: Paint = "ribbonDeep"): void {
  pen.path("M100 62 C70 20 18 14 14 46 C10 76 62 86 100 70Z", { fill: color });
  pen.path("M100 62 C130 20 182 14 186 46 C190 76 138 86 100 70Z", { fill: color });
  pen.path("M100 64 C76 36 38 34 32 50 C46 52 74 58 100 68Z", { fill: deep, op: 0.35 });
  pen.path("M100 64 C124 36 162 34 168 50 C154 52 126 58 100 68Z", { fill: deep, op: 0.35 });
  pen.path("M92 70 C80 96 66 118 52 134 L70 128 L76 140 C90 118 100 96 102 74Z", { fill: color });
  pen.path("M108 70 C118 96 132 116 150 130 L132 126 L128 138 C112 118 102 96 100 74Z", { fill: color });
  pen.ellipse(100, 66, 14, 13, { fill: deep, op: 0.85 });
  pen.path("M36 40 C50 30 70 36 84 50", { stroke: "#ffffff", sop: 0.55, width: 3, cap: "round" });
  pen.path("M164 40 C150 30 130 36 116 50", { stroke: "#ffffff", sop: 0.55, width: 3, cap: "round" });
}

/* ------------------------------ arrangements ------------------------------ */

/**
 * A corner bouquet in a 400 box, flowers clustered round the middle and
 * greenery fanning out. `memorial` swaps the peonies for forget-me-nots and
 * small white flowers: gentler, and still unmistakably a garden.
 */
export function bouquet(pen: Pen, seed = 1, variant = 0, memorial = false): void {
  const random = artRandom(seed);
  const fan = variant === 1 ? [200, 230, 260, 290, 320, 350, 20] : [150, 190, 220, 250, 280, 310, 340, 30, 70];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 40;
    const y = 200 + Math.sin(radians) * 40;
    if (i % 3 === 0) sprig(pen, x, y, 170 + random() * 50, a, seed + i);
    else if (i % 3 === 1) leaf(pen, x, y, 110 + random() * 40, 46, a, i % 2 ? "leafLight" : "leaf", seed + i);
    else lavender(pen, x, y, 160 + random() * 40, a, seed + i);
  });
  if (memorial) {
    daisy(pen, 205, 195, 62, seed + 11, { tilt: 8 });
    daisy(pen, 292, 145, 40, seed + 12, { tilt: -12 });
    forgetMeNot(pen, 150, 240, 26, seed + 13);
    forgetMeNot(pen, 250, 280, 22, seed + 14);
    forgetMeNot(pen, 120, 170, 18, seed + 15);
    forgetMeNot(pen, 300, 230, 16, seed + 16);
    forgetMeNot(pen, 200, 300, 15, seed + 17);
    daisy(pen, 125, 262, 34, seed + 21, { tilt: 15 });
    return;
  }
  berries(pen, 170, 230, 150, -150, seed + 3);
  peony(pen, 205, 195, 92, seed + 11);
  peony(pen, 300, 140, 52, seed + 12, { light: "petalLight", mid: "petalLight", deep: "petal" });
  bud(pen, 120, 120, 22, -40, seed + 5);
  daisy(pen, 118, 250, 46, seed + 21, { tilt: 15 });
  daisy(pen, 290, 265, 36, seed + 22, { tilt: -20, squash: 0.85 });
  forgetMeNot(pen, 255, 300, 15, seed + 31);
  forgetMeNot(pen, 280, 320, 11, seed + 32);
  forgetMeNot(pen, 150, 330, 12, seed + 33);
  forgetMeNot(pen, 110, 175, 12, seed + 34);
}

/** Flowers in a ring round a circle of radius R at (cx, cy), with a gap left at `gap` degrees. */
export function wreath(
  pen: Pen,
  cx: number,
  cy: number,
  R: number,
  seed = 1,
  options: { gap?: [number, number]; memorial?: boolean; shells?: boolean } = {},
  extra?: (x: number, y: number, a: number) => void,
): void {
  const { gap = [60, 120], memorial = false } = options;
  const random = artRandom(seed);
  const steps = 52;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * 360 + 90;
    const norm = ((a % 360) + 360) % 360;
    if (norm > gap[0] && norm < gap[1]) continue;
    const radians = (a * Math.PI) / 180;
    const x = cx + Math.cos(radians) * R;
    const y = cy + Math.sin(radians) * R;
    leaf(pen, x, y, 44 + random() * 18, 19, a + 140 + (i % 2 ? 40 : -10), i % 3 ? "leafLight" : "leaf", seed + i, { op: 0.72 });
    if (i % 4 === 1) leaf(pen, x, y, 34 + random() * 10, 15, a - 30 - random() * 20, "leaf", seed + i + 99, { op: 0.6, vein: false });
  }
  const flowers: [number, "p" | "d" | "f" | "b", number][] = memorial
    ? [
        [200, "d", 34],
        [228, "f", 16],
        [252, "f", 13],
        [270, "d", 26],
        [292, "f", 12],
        [312, "f", 15],
        [338, "d", 30],
        [8, "f", 13],
        [150, "f", 15],
        [128, "f", 12],
        [172, "d", 30],
        [358, "f", 11],
      ]
    : [
        [200, "p", 52],
        [228, "d", 32],
        [252, "f", 13],
        [270, "p", 30],
        [292, "f", 11],
        [312, "d", 26],
        [338, "p", 40],
        [8, "f", 13],
        [150, "d", 30],
        [128, "f", 12],
        [172, "p", 42],
        [100, "f", 11],
        [358, "d", 22],
        [112, "b", 0],
      ];
  for (const [a, kind, size] of flowers) {
    const norm = ((a % 360) + 360) % 360;
    if (norm > gap[0] && norm < gap[1] && kind !== "b") continue;
    const radians = (a * Math.PI) / 180;
    const x = cx + Math.cos(radians) * R;
    const y = cy + Math.sin(radians) * R;
    if (extra && (kind === "p" || kind === "d") && a % 3 === 0) {
      extra(x, y, a);
      continue;
    }
    if (kind === "p") peony(pen, x, y, size, seed + a);
    if (kind === "d") daisy(pen, x, y, size, seed + a, { tilt: a });
    if (kind === "f") forgetMeNot(pen, x, y, size, seed + a);
    if (kind === "b") lavender(pen, x, y, 90, a + 90, seed);
  }
}

/** A trailing garland, 0..W × 0..120. */
export function garland(pen: Pen, W: number, seed = 1): void {
  const random = artRandom(seed);
  pen.path(`M0 60 C${f(W * 0.25)} 30 ${f(W * 0.5)} 90 ${f(W * 0.75)} 50 S${f(W)} 70 ${f(W)} 60`, {
    stroke: "leafDeep",
    sop: 0.6,
    width: 2.6,
  });
  const steps = Math.floor(W / 46);
  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * W;
    const y = 60 + Math.sin((i / steps) * Math.PI * 2.2) * 18;
    const k = i % 6;
    if (k === 0) daisy(pen, x, y, 20, seed + i);
    else if (k === 3) peony(pen, x, y, 26, seed + i);
    else if (k === 1 || k === 4) leaf(pen, x, y, 40, 18, (i % 2 ? 1 : -1) * (60 + random() * 30), "leafLight", seed + i);
    else forgetMeNot(pen, x, y + 8, 9, seed + i);
  }
}

/** Rose petals — round, notched at the tip — with leaves and lilac buds, scattered over a 600 box. */
function petalDrift(pen: Pen, seed: number): void {
  const random = artRandom(seed);
  for (let i = 0; i < 42; i += 1) {
    const x = 14 + random() * 572;
    const y = 14 + random() * 572;
    const r = 7 + random() * 7;
    const a = random() * 360;
    if (i % 4 === 3) {
      pen.at(x, y, a, () => pen.path(leafPath(r * 1.6, r * 0.8, seed + i), { fill: "leafLight", op: 0.55 }));
    } else if (i % 5 === 4) {
      pen.circle(x, y, 2.4, { fill: "lilac", op: 0.6 });
    } else {
      pen.at(x, y, a, () =>
        pen.path(`M0 ${f(r)} C${f(-r * 1.1)} ${f(r * 0.2)} ${f(-r * 0.8)} ${f(-r)} ${f(-r * 0.15)} ${f(-r * 0.75)} L0 ${f(-r * 0.45)} L${f(r * 0.15)} ${f(-r * 0.75)} C${f(r * 0.8)} ${f(-r)} ${f(r * 1.1)} ${f(r * 0.2)} 0 ${f(r)}Z`, {
          fill: i % 3 ? "petalLight" : "petal",
          op: 0.6,
        }),
      );
    }
  }
}

/* ------------------------------ the library ------------------------------ */

export const GARDEN = {
  peony: defineArt("peony", 100, 100, (pen) => peony(pen, 50, 50, 40, 3)),
  peonyPale: defineArt("peony-pale", 100, 100, (pen) =>
    peony(pen, 50, 50, 40, 8, { light: "petalLight", mid: "petalLight", deep: "petal" }),
  ),
  rosebud: defineArt("rosebud", 60, 100, (pen) => bud(pen, 30, 30, 18, 0, 3)),
  daisy: defineArt("daisy", 100, 100, (pen) => daisy(pen, 50, 50, 44, 5)),
  forgetMeNots: defineArt("forget-me-nots", 100, 100, (pen) => {
    forgetMeNot(pen, 38, 40, 18, 2);
    forgetMeNot(pen, 66, 56, 14, 3);
    forgetMeNot(pen, 40, 72, 12, 4);
    forgetMeNot(pen, 70, 28, 10, 5);
  }),
  lavender: defineArt("lavender", 60, 200, (pen) => {
    lavender(pen, 22, 196, 170, -6, 3);
    lavender(pen, 34, 196, 150, 8, 5);
  }),
  sprig: defineArt("leaf-sprig", 80, 200, (pen) => sprig(pen, 30, 196, 180, 6, 4)),
  berries: defineArt("berries", 80, 200, (pen) => berries(pen, 40, 196, 180, 0, 6)),
  leaf: defineArt("leaf", 60, 100, (pen) => leaf(pen, 30, 96, 88, 38, 4, "leafLight", 4)),
  butterfly: defineArt("butterfly", 100, 100, (pen) => butterfly(pen)),
  bow: defineArt("bow", 200, 140, (pen) => bow(pen)),
  bouquet: defineArt("bouquet", 400, 400, (pen) => bouquet(pen, 5, 0)),
  bouquetB: defineArt("bouquet-b", 400, 400, (pen) => bouquet(pen, 11, 1)),
  bouquetMemorial: defineArt("bouquet-memorial", 400, 400, (pen) => bouquet(pen, 7, 0, true)),
  garland: defineArt("garland", 600, 120, (pen) => garland(pen, 600, 3)),
  /** Pressed flowers along a page's foot: lavender, a sprig, berries, two daisies. */
  wildflowers: defineArt("wildflowers", 380, 330, (pen) => {
    lavender(pen, 150, 320, 270, -24, 3);
    lavender(pen, 170, 320, 250, -8, 5);
    sprig(pen, 190, 320, 240, 14, 4);
    berries(pen, 185, 320, 200, 32, 6);
    daisy(pen, 240, 120, 44, 40, { tilt: 10 });
    daisy(pen, 110, 150, 34, 41, { tilt: -20 });
    forgetMeNot(pen, 190, 190, 14, 3);
    forgetMeNot(pen, 150, 110, 11, 4);
  }),
  /** A daisy pressed flat with two leaves, for taping to a page. */
  pressedDaisy: defineArt("pressed-daisy", 100, 160, (pen) => {
    leaf(pen, 50, 150, 60, 22, -20, "leafLight", 31);
    leaf(pen, 50, 140, 50, 18, 30, "leaf", 32);
    pen.path("M50 160 Q46 110 50 60", { stroke: "leafDeep", width: 3 });
    daisy(pen, 50, 48, 40, 31);
  }),
  /** A soft wash of colour to set something on, 200 × 160. */
  wash: defineArt("wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "petalLight", 21, 0.8)),
  /** Rose petals and tiny leaves drifting over a page, 600 box. */
  gardenPetals: defineArt("garden-petals", 600, 600, (pen) => petalDrift(pen, 7)),
  washLeaf: defineArt("wash-green", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "leafLight", 9, 0.45)),
};

/** Wreaths are sized to the photograph they ring, so each is drawn round a 600 box. */
export const WREATHS = {
  garden: defineArt("wreath", 600, 600, (pen) => wreath(pen, 300, 300, 252, 7, { gap: [22, 70] })),
  memorial: defineArt("wreath-memorial", 600, 600, (pen) => wreath(pen, 300, 300, 252, 7, { gap: [22, 70], memorial: true })),
};
