import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, blob, num, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Cozy Woodland's forest floor: fern fronds, a pinecone, maple, oak and
 * aspen leaves, a toadstool and little mushrooms, an acorn, small pines, a
 * pine sprig, huckleberries, a wooden trail sign, the ring of an
 * embroidered patch and topographic contour lines. Original drawings for
 * this book, ported from the theme mockups.
 */

const f = num;

/** A fern frond growing up from (0, 0): a curved stalk and lobed pinnae. */
export function fern(pen: Pen, length: number, seed = 1, color: Paint = "fern", curl = 0.18): void {
  const random = artRandom(seed);
  const N = 18;
  const spine = (t: number): Point => [Math.sin(t * Math.PI * 0.9) * length * curl, -t * length];
  pen.path(smoothPath(Array.from({ length: 8 }, (_, i) => spine(i / 7)), false), { stroke: "mossDeep", width: 3, cap: "round" });
  for (let i = 1; i < N; i += 1) {
    const t = i / N;
    const [x, y] = spine(t);
    const [x2, y2] = spine(Math.min(1, t + 0.01));
    const angle = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI;
    const pinna = length * 0.27 * Math.sin(Math.PI * (0.15 + t * 0.85)) * (1 - t * 0.35);
    for (const side of [-1, 1]) {
      const turn = angle + side * (70 - t * 25);
      const fill: Paint = i % 3 === 0 ? "moss" : color;
      const op = 0.82 + random() * 0.15;
      pen.at(x, y, turn, () => {
        const lobes = 6;
        for (let k = 0; k < lobes; k += 1) {
          const u = (k + 0.6) / lobes;
          const r = pinna * 0.13 * (1 - u * 0.5);
          pen.ellipse(u * pinna, r * 0.25, r * 1.05, r * 0.85, { fill, op }, 25);
        }
        pen.path(`M0 0 L${f(pinna)} 0`, { stroke: "mossDeep", width: 1.8, sop: 0.7 });
      });
    }
  }
  const [tx, ty] = spine(1);
  pen.ellipse(tx, ty, 5, 8, { fill: color });
}

/** A pinecone, tip down, in a 100 box. */
export function pinecone(pen: Pen): void {
  pen.path("M50 8 L50 0", { stroke: "barkDeep", width: 4, cap: "round" });
  pen.path("M50 6 C78 10 86 40 74 70 C66 88 56 98 50 98 C44 98 34 88 26 70 C14 40 22 10 50 6Z", { fill: "barkDeep" });
  const rows = 8;
  for (let row = 0; row < rows; row += 1) {
    const t = row / rows;
    const y = 16 + t * 76;
    const half = 30 * Math.sin(Math.PI * (0.25 + t * 0.7));
    const n = 3 + (row % 2);
    for (let k = 0; k < n; k += 1) {
      const x = 50 - half + ((k + 0.5) / n) * half * 2;
      const w = ((half * 2) / n) * 0.62;
      const h = 9 - t * 2;
      pen.path(
        `M${f(x - w)} ${f(y - h * 0.4)} Q${f(x)} ${f(y + h * 1.4)} ${f(x + w)} ${f(y - h * 0.4)} Q${f(x)} ${f(y + h * 0.3)} ${f(x - w)} ${f(y - h * 0.4)}Z`,
        { fill: "bark", stroke: "barkDeep", width: 1.4 },
      );
      pen.path(`M${f(x - w * 0.5)} ${f(y + h * 0.35)} Q${f(x)} ${f(y + h * 0.9)} ${f(x + w * 0.5)} ${f(y + h * 0.35)}`, {
        stroke: "gold",
        sop: 0.7,
        width: 2.2,
        cap: "round",
      });
    }
  }
}

/** A maple leaf, stem down, in a 100 box. */
export function maple(pen: Pen, color: Paint = "autumn", vein: Paint = "autumnDeep"): void {
  const points: Point[] = [];
  const N = 70;
  for (let i = 0; i < N; i += 1) {
    const t = i / N;
    const a = -Math.PI / 2 + t * Math.PI * 2;
    const lobe = Math.pow(Math.abs(Math.cos(2.5 * (a + Math.PI / 2))), 0.75);
    let r = 18 + 26 * lobe;
    const tooth = i % 3 === 0 ? 3.5 : 0;
    const bottom = Math.max(0, Math.cos(a - Math.PI / 2));
    r = r * (1 - 0.55 * Math.pow(bottom, 6)) + tooth;
    points.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.95]);
  }
  pen.path(smoothPath(points, true, 0.6), { fill: color, stroke: vein, width: 1.8, join: "round" });
  for (const a of [-90, -18, -162, 40, 140]) {
    const radians = (a * Math.PI) / 180;
    pen.path(`M50 56 L${f(50 + Math.cos(radians) * 34)} ${f(52 + Math.sin(radians) * 34)}`, { stroke: vein, sop: 0.65, width: 1.8, cap: "round" });
  }
  pen.path("M50 56 Q51 74 47 92", { stroke: vein, width: 3, cap: "round" });
}

/** An oak leaf, upright in a 60 × 100 box. */
export function oak(pen: Pen, color: Paint = "gold", vein: Paint = "goldDeep"): void {
  const left: Point[] = [];
  const right: Point[] = [];
  const N = 30;
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    const y = 8 + t * 80;
    const w = Math.sin(Math.PI * Math.min(1, t * 1.05)) * (13 + 8 * Math.abs(Math.sin(t * Math.PI * 4.5)));
    left.push([30 - w, y]);
    right.push([30 + w, y]);
  }
  pen.path(smoothPath([...left, ...right.reverse()], true, 0.8), { fill: color, stroke: vein, width: 1.8 });
  pen.path("M30 6 L30 98", { stroke: vein, width: 2.6, cap: "round" });
  for (const y of [24, 40, 56, 72]) pen.path(`M30 ${y + 6} L18 ${y} M30 ${y + 6} L42 ${y}`, { stroke: vein, sop: 0.6, width: 1.6 });
}

/** An aspen leaf, in a 60 × 100 box. */
export function aspen(pen: Pen, color: Paint = "gold", vein: Paint = "goldDeep"): void {
  pen.wash("M30 92 C10 70 6 40 14 26 C22 12 38 12 46 26 C54 40 50 70 30 92Z", color, { op: 0.9, edge: 0.7, edgeWidth: 1.8 });
  pen.path("M30 90 L30 22 M30 66 L18 52 M30 66 L42 52 M30 48 L20 36 M30 48 L40 36", { stroke: vein, width: 1.8, sop: 0.7 });
  pen.path("M30 92 L30 100", { stroke: vein, width: 3, cap: "round" });
}

/** A spotted toadstool, in a 100 box. */
export function toadstool(pen: Pen): void {
  pen.path("M40 52 C38 70 36 86 34 96 L66 96 C64 86 62 70 60 52Z", { fill: "cream", stroke: "sand", width: 2 });
  pen.path("M38 66 Q50 74 62 66 L63 70 Q50 80 37 70Z", { fill: "sand", op: 0.6 });
  pen.path("M8 54 C10 22 34 8 50 8 C66 8 90 22 92 54 C70 60 30 60 8 54Z", { fill: "cap", stroke: "barkDeep", sop: 0.6, width: 2.2 });
  pen.path("M22 30 C28 22 36 18 44 16", { stroke: "#ffffff", sop: 0.45, width: 4, cap: "round" });
  for (const [x, y, r] of [[30, 34, 5], [52, 24, 6], [70, 36, 5], [44, 44, 3.6], [80, 48, 3.2], [18, 46, 3.4], [60, 46, 3.6]] as const) {
    pen.ellipse(x, y, r, r * 0.8, { fill: "cream" });
  }
}

/** Three little brown mushrooms, in a 100 box. */
export function mushrooms(pen: Pen): void {
  const one = (x: number, h: number, w: number, cap: Paint) => {
    pen.path(`M${x - 4} 96 Q${x - 2} ${96 - h * 0.5} ${x - 3} ${96 - h} L${x + 3} ${96 - h} Q${x + 2} ${96 - h * 0.5} ${x + 4} 96Z`, {
      fill: "cream",
      stroke: "sand",
      width: 1.6,
    });
    pen.path(`M${x - w} ${96 - h + 2} C${x - w} ${f(96 - h - w * 0.9)} ${x + w} ${f(96 - h - w * 0.9)} ${x + w} ${96 - h + 2}Z`, {
      fill: cap,
      stroke: "barkDeep",
      width: 1.6,
    });
  };
  one(30, 46, 18, "autumn");
  one(58, 62, 22, "gold");
  one(80, 30, 12, "autumnDeep");
}

/** An acorn in its cap, in a 100 box. */
export function acorn(pen: Pen): void {
  pen.path("M30 40 C26 64 38 86 50 92 C62 86 74 64 70 40Z", { fill: "gold", stroke: "barkDeep", width: 2 });
  pen.path("M40 50 C38 62 42 74 48 80", { stroke: "#ffffff", sop: 0.4, width: 3.4, cap: "round" });
  pen.path("M22 42 C22 22 78 22 78 42 C70 48 30 48 22 42Z", { fill: "bark", stroke: "barkDeep", width: 2 });
  pen.path("M50 24 Q52 14 58 10", { stroke: "barkDeep", width: 4, cap: "round" });
  for (let i = 0; i < 6; i += 1) pen.path(`M${28 + i * 9} 30 l6 12`, { stroke: "barkDeep", sop: 0.5, width: 1.6 });
}

/** A small pine, in a 60 × 100 box. */
export function pine(pen: Pen): void {
  pen.path("M30 4 L46 34 L38 34 L52 60 L42 60 L56 86 L4 86 L18 60 L8 60 L22 34 L14 34Z", {
    fill: "moss",
    stroke: "mossDeep",
    width: 2,
    join: "round",
  });
  pen.path("M26 86 H34 V98 H26Z", { fill: "bark" });
}

/** A sprig of pine: a twig with tufts of needles, in a 100 × 200 box, growing up. */
export function pineSprig(pen: Pen, seed = 3): void {
  const random = artRandom(seed);
  pen.path("M50 196 C48 150 54 100 50 20", { stroke: "bark", width: 3.2, cap: "round" });
  for (let i = 0; i < 26; i += 1) {
    const t = i / 26;
    const y = 190 - t * 172;
    const x = 50 + Math.sin(t * 3) * 2;
    const side = i % 2 ? 1 : -1;
    const length = 26 + Math.sin(t * Math.PI) * 18;
    for (const spread of [-14, 0, 14]) {
      const a = side * (58 - t * 18) + spread + (random() - 0.5) * 8;
      const radians = ((a - 90) * Math.PI) / 180;
      pen.path(`M${f(x)} ${f(y)} L${f(x + Math.cos(radians) * length)} ${f(y + Math.sin(radians) * length)}`, {
        stroke: i % 3 ? "moss" : "mossDeep",
        width: 2.2,
        cap: "round",
      });
    }
  }
}

/** A wooden trail-sign arrow, W × H; its words are set by the design. */
export function trailSign(pen: Pen, W: number, H: number): void {
  const tip = H * 0.55;
  const d = `M8 6 L${W - tip} 4 L${W - 4} ${H / 2} L${W - tip} ${H - 4} L8 ${H - 6} Q2 ${H / 2} 8 6Z`;
  pen.path(d, { fill: "bark", stroke: "barkDeep", width: 3, join: "round" });
  for (let i = 1; i < 4; i += 1) {
    pen.path(`M18 ${f((H / 4) * i)} q${f(W * 0.2)} -4 ${f(W * 0.4)} 0 t${f(W * 0.35)} 0`, { stroke: "barkDeep", sop: 0.35, width: 2 });
  }
  pen.circle(22, H / 2, 4, { fill: "barkDeep" });
}

/**
 * An embroidered round patch, in a 200 box: a stitched ring, and inside it
 * the scene — a mountain with snow, or (`beach`) a sea stack and waves. Its
 * words go round the ring as arc text.
 */
export function patch(pen: Pen, scene: "mountain" | "beach" | "forest" | "lake"): void {
  pen.circle(100, 100, 96, { fill: "autumn" });
  pen.circle(100, 100, 88, { stroke: "cream", width: 3, dash: [7, 6] });
  pen.circle(100, 100, 60, { fill: "sky" });
  pen.clip("M40 100 A60 60 0 1 0 160 100 A60 60 0 1 0 40 100Z", () => {
    if (scene === "beach") {
      pen.circle(132, 70, 12, { fill: "gold" });
      pen.path("M52 124 C56 96 72 76 92 74 C110 72 120 94 124 124Z", { fill: "rock" });
      pen.path("M128 124 C130 112 134 104 140 104 C146 106 148 116 150 124Z", { fill: "rock" });
      pen.path("M30 122 q10 -7 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V170 H30Z", { fill: "sea" });
      pen.path("M30 140 H170 V170 H30Z", { fill: "sand" });
    } else if (scene === "lake") {
      pen.circle(128, 72, 12, { fill: "gold" });
      pen.path("M30 120 L70 80 L92 100 L118 70 L170 120Z", { fill: "rock" });
      pen.path("M30 118 H170 V170 H30Z", { fill: "sea" });
      pen.path("M44 132 h30 M100 140 h40 M60 152 h26", { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
    } else if (scene === "forest") {
      pen.circle(130, 70, 12, { fill: "gold" });
      pen.path("M30 150 C60 112 140 112 170 150Z", { fill: "moss" });
      for (const [x, s] of [[62, 1], [86, 1.3], [112, 1.1], [138, 0.9]] as const) {
        pen.path(`M${x} ${f(78 - 20 * (s - 1))} l${f(16 * s)} ${f(44 * s)} h${f(-32 * s)}z`, { fill: "mossDeep" });
      }
    } else {
      pen.circle(128, 72, 12, { fill: "gold" });
      pen.path("M30 140 L86 66 L102 82 L112 62 L170 140Z", { fill: "rock" });
      pen.path("M86 66 L76 80 L84 78 L90 86 L96 76 L102 82Z M112 62 L104 76 L110 74 L116 80 L120 72Z", { fill: "#ffffff" });
      pen.path("M30 150 C60 112 140 112 170 150Z", { fill: "moss" });
      [52, 66, 132, 146].forEach((x, i) => pen.path(`M${x} ${116 - (i % 2) * 6} l10 22 h-20z`, { fill: "mossDeep" }));
    }
  });
  pen.circle(100, 100, 60, { stroke: "cream", width: 3 });
}

/** Topographic contour lines over a W × H page. */
export function topo(pen: Pen, W: number, H: number, seed = 3, centres: Point[] = [[W * 0.7, H * 0.35], [W * 0.25, H * 0.7]]): void {
  for (const [cx, cy] of centres) {
    for (let k = 1; k <= 9; k += 1) {
      const d = blob(cx, cy, k * 34, k * 26, { seed: seed + k, wobble: 0.09, n: 13, rotation: 20 });
      pen.path(d, { stroke: "sand", width: k % 4 === 0 ? 2.6 : 1.6, sop: 0.8 });
    }
  }
}

/** A huckleberry sprig, growing up from (x, y). */
export function huckleberry(pen: Pen, x: number, y: number, length: number, angle: number): void {
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q8 ${-length * 0.5} 0 ${-length}`, { stroke: "bark", width: 2.6 });
    ([[-12, -0.35], [12, -0.5], [-10, -0.7], [10, -0.85]] as const).forEach(([dx, t], i) => {
      pen.path(`M0 ${f(length * t)} Q${f(dx * 0.6)} ${f(length * t - 6)} ${f(dx * 1.6)} ${f(length * t - 12)}`, { stroke: "bark", width: 2 });
      pen.path(`M0 ${f(length * t)} l${f(dx * 1.4)} -8 l${f(dx * 0.4)} 10z`, { fill: "moss" });
      pen.circle(dx * 1.6, length * t - 12, 6.5, { fill: i % 2 ? "blueDeep" : "autumnDeep" });
    });
  });
}

export const WOOD = {
  mossWash: defineArt("moss-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "leafLight", 37, 0.35)),
  rustWash: defineArt("rust-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "petalLight", 39, 0.45)),
  fern: defineArt("fern", 140, 320, (pen) => pen.at(56, 316, 0, () => fern(pen, 300, 7))),
  fernMoss: defineArt("fern-moss", 140, 320, (pen) => pen.at(56, 316, 0, () => fern(pen, 300, 8, "moss", 0.22))),
  pinecone: defineArt("pinecone", 100, 100, (pen) => pinecone(pen)),
  maple: defineArt("maple", 100, 100, (pen) => maple(pen)),
  mapleGold: defineArt("maple-gold", 100, 100, (pen) => maple(pen, "gold", "goldDeep")),
  oak: defineArt("oak", 60, 100, (pen) => oak(pen)),
  aspen: defineArt("aspen", 60, 100, (pen) => aspen(pen)),
  toadstool: defineArt("toadstool", 100, 100, (pen) => toadstool(pen)),
  mushrooms: defineArt("mushrooms", 100, 100, (pen) => mushrooms(pen)),
  acorn: defineArt("acorn", 100, 100, (pen) => acorn(pen)),
  pine: defineArt("pine", 60, 100, (pen) => pine(pen)),
  pineSprig: defineArt("pine-sprig", 100, 200, (pen) => pineSprig(pen)),
  trailSign: defineArt("trail-sign", 260, 66, (pen) => trailSign(pen, 260, 66)),
  patchMountain: defineArt("patch-mountain", 200, 200, (pen) => patch(pen, "mountain")),
  patchBeach: defineArt("patch-beach", 200, 200, (pen) => patch(pen, "beach")),
  patchForest: defineArt("patch-forest", 200, 200, (pen) => patch(pen, "forest")),
  patchLake: defineArt("patch-lake", 200, 200, (pen) => patch(pen, "lake")),
  topo: defineArt("topo", 1200, 1200, (pen) => topo(pen, 1200, 1200, 5, [[900, 260], [250, 900], [1100, 1050]])),
  topoB: defineArt("topo-b", 1200, 1200, (pen) => topo(pen, 1200, 1200, 13, [[300, 280], [950, 820]])),
  huckleberry: defineArt("huckleberry", 80, 140, (pen) => huckleberry(pen, 40, 136, 120, 0)),
  /** Autumn leaves fallen together, for a corner. */
  fallenLeaves: defineArt("fallen-leaves", 200, 140, (pen) => {
    pen.at(0, 20, -20, () => maple(pen), 1);
    pen.at(96, 30, 25, () => aspen(pen), 0.9);
    pen.at(140, 18, -15, () => oak(pen, "gold", "goldDeep"), 0.9);
  }),
  /** The forest floor for a page's foot: two ferns either side, a toadstool, mushrooms, a pinecone and an acorn. */
  forestFloorLeft: defineArt("forest-floor-left", 400, 300, (pen) => {
    pen.at(60, 300, -38, () => fern(pen, 260, 1));
    pen.at(140, 300, -14, () => fern(pen, 300, 2, "moss"));
    pen.at(230, 196, 0, () => toadstool(pen), 1.05);
    pen.at(300, 230, 0, () => mushrooms(pen), 0.7);
  }),
  forestFloorRight: defineArt("forest-floor-right", 400, 300, (pen) => {
    pen.at(340, 300, 36, () => fern(pen, 280, 3));
    pen.at(260, 300, 14, () => fern(pen, 220, 4, "leafLight"));
    pen.at(80, 215, -30, () => pinecone(pen), 0.8);
    pen.at(160, 240, 20, () => acorn(pen), 0.6);
  }),
};
