import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { leafPath } from "@/lib/book/design/ornaments/garden";
import { artRandom, blob, num, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Forget-Me-Not: a soft watercolour sky for remembering. Clouds, sprays
 * of forget-me-nots with their curled buds, a posy tied with ribbon, a
 * faint rainbow, small stars and a crescent moon, a feather, and a trail
 * of little paw prints. Tender rather than solemn: nothing here is a
 * church, a grave or a pair of wings.
 *
 * Original vector drawings for this book. Colour roles: `blue` the
 * flowers, `sky` and `white` the clouds, `lilac` and `petal` the soft
 * accents, `center` the stars.
 */

const f = num;

/* ------------------------------ parts ------------------------------ */

/** One forget-me-not floret: five rounded petals, a white ring and a yellow eye. */
export function floret(pen: Pen, x: number, y: number, r: number, seed = 1, color: Paint = "blue"): void {
  const random = artRandom(seed);
  for (let i = 0; i < 5; i += 1) {
    const a = ((i * 72 + random() * 10 - 90) * Math.PI) / 180;
    pen.path(blob(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.5, r * 0.47, { seed: seed + i * 3, wobble: 0.06, n: 8 }), {
      fill: color,
      op: 0.9,
      stroke: "blueDeep",
      sop: 0.45,
      width: 1.1,
    });
  }
  pen.circle(x, y, r * 0.3, { fill: "white" });
  pen.circle(x, y, r * 0.16, { fill: "center" });
}

/** A forget-me-not stem: a curving spray of florets ending in a curl of pink buds. */
function fmnStem(pen: Pen, x: number, y: number, length: number, angle: number, seed = 1, size = 9): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    const curve: Point[] = [[0, 0], [length * 0.08, -length * 0.4], [length * 0.02, -length * 0.75], [length * 0.14, -length]];
    pen.path(smoothPath(curve, false, 1), { stroke: "leafDeep", width: 2, cap: "round", sop: 0.8 });
    for (const [t, side] of [[0.25, -1], [0.45, 1]] as const) {
      pen.at(length * 0.05, -length * t, side * 55, () => pen.wash(leafPath(length * 0.2, length * 0.08, seed + t * 10), "leaf", { op: 0.75, edge: 0.4, edgeWidth: 1.2 }));
    }
    const florets = 6;
    for (let i = 0; i < florets; i += 1) {
      const t = 0.5 + (i / florets) * 0.45;
      const side = i % 2 ? 1 : -1;
      const px = length * 0.06 + side * size * (0.7 + random() * 0.4);
      const py = -length * t;
      pen.path(`M${f(length * 0.05)} ${f(py + 4)} L${f(px)} ${f(py)}`, { stroke: "leafDeep", width: 1.2, sop: 0.6 });
      floret(pen, px, py, size * (1 - t * 0.35), seed + i * 5);
    }
    // The curled tip, still in bud: pink turning blue, as they do.
    for (let i = 0; i < 4; i += 1) {
      const a = -100 + i * 55;
      const radians = (a * Math.PI) / 180;
      pen.circle(length * 0.14 + Math.cos(radians) * 5, -length - 4 + Math.sin(radians) * 5, 2.6 - i * 0.3, { fill: i < 2 ? "petal" : "blue", op: 0.9 });
    }
  });
}

/** A watercolour cloud: overlapping soft lobes, white over a blue shadow, w × h. */
function cloud(pen: Pen, w: number, h: number, seed = 1): void {
  const random = artRandom(seed);
  const lobes: [number, number, number][] = [];
  const n = 5;
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n;
    const r = h * (0.28 + Math.sin(t * Math.PI) * 0.22) * (0.9 + random() * 0.2);
    lobes.push([w * (0.12 + t * 0.76), h * 0.68 - r * 0.55, r]);
  }
  const base = blob(w / 2, h * 0.68, w * 0.42, h * 0.16, { seed: seed + 3, wobble: 0.05 });
  for (const [x, y, r] of lobes) pen.path(blob(x + 3, y + 9, r, r * 0.88, { seed: seed + x, wobble: 0.06 }), { fill: "sky", op: 0.85 });
  pen.path(blob(w / 2 + 3, h * 0.74, w * 0.42, h * 0.16, { seed: seed + 3, wobble: 0.05 }), { fill: "sky", op: 0.85 });
  for (const [x, y, r] of lobes) pen.path(blob(x, y, r, r * 0.88, { seed: seed + x, wobble: 0.06 }), { stroke: "seaDeep", sop: 0.28, width: 3 });
  pen.path(base, { stroke: "seaDeep", sop: 0.28, width: 3 });
  for (const [x, y, r] of lobes) pen.path(blob(x, y, r, r * 0.88, { seed: seed + x, wobble: 0.06 }), { fill: "white" });
  pen.path(base, { fill: "white" });
  pen.path(`M${f(w * 0.2)} ${f(h * 0.78)} C${f(w * 0.42)} ${f(h * 0.84)} ${f(w * 0.62)} ${f(h * 0.84)} ${f(w * 0.8)} ${f(h * 0.77)}`, { stroke: "sky", width: 4, cap: "round" });
}

/** A soft four-pointed star, centred at (x, y). */
function softStar(pen: Pen, x: number, y: number, r: number, color: Paint = "center", op = 0.95): void {
  const k = r * 0.16;
  pen.path(`M${f(x)} ${f(y - r)} C${f(x + k)} ${f(y - k)} ${f(x + k)} ${f(y - k)} ${f(x + r)} ${f(y)} C${f(x + k)} ${f(y + k)} ${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)} C${f(x - k)} ${f(y + k)} ${f(x - k)} ${f(y + k)} ${f(x - r)} ${f(y)} C${f(x - k)} ${f(y - k)} ${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}Z`, { fill: color, op });
}

/** A faint watercolour rainbow, w × w/2. */
function rainbow(pen: Pen, w: number): void {
  const bands: Paint[] = ["petal", "center", "leafLight", "blue", "lilac"];
  const cx = w / 2;
  const cy = w / 2;
  bands.forEach((color, i) => {
    const r = w * 0.48 - i * w * 0.045;
    const t = w * 0.042;
    pen.path(`M${f(cx - r)} ${f(cy)} A${f(r)} ${f(r)} 0 0 1 ${f(cx + r)} ${f(cy)} L${f(cx + r - t)} ${f(cy)} A${f(r - t)} ${f(r - t)} 0 0 0 ${f(cx - r + t)} ${f(cy)}Z`, { fill: color, op: 0.42 });
  });
}

/** A feather, drifting, 60 × 160. */
function feather(pen: Pen): void {
  const vane = "M30 10 C46 30 48 70 40 110 C36 130 32 142 30 150 C26 140 18 128 16 110 C10 72 14 32 30 10Z";
  pen.path(vane, { fill: "white", stroke: "lilacDeep", sop: 0.5, width: 1.4 });
  pen.clip(vane, () => {
    for (let i = 0; i < 14; i += 1) {
      const y = 24 + i * 9;
      pen.path(`M30 ${y + 8} C36 ${y + 2} 42 ${y} 48 ${y - 4}`, { stroke: "lilac", sop: 0.7, width: 1.2 });
      pen.path(`M30 ${y + 8} C24 ${y + 2} 18 ${y} 12 ${y - 4}`, { stroke: "lilac", sop: 0.7, width: 1.2 });
    }
    pen.path("M20 96 C26 92 34 96 40 92 L44 110 L16 112Z", { fill: "blue", op: 0.25 });
  });
  pen.path("M30 12 C31 60 31 110 30 158", { stroke: "lilacDeep", width: 1.8, cap: "round", sop: 0.8 });
  pen.path("M38 122 L46 128 M22 118 L14 124", { stroke: "lilacDeep", sop: 0.5, width: 1.2, cap: "round" });
}

/** A paw print, small, at (x, y), turned. */
function pawPrint(pen: Pen, x: number, y: number, s: number, angle: number, color: Paint, op: number): void {
  pen.at(x, y, angle, () => {
    pen.ellipse(0, 4, 9, 7.6, { fill: color, op });
    pen.ellipse(-10, -6, 3.4, 4.4, { fill: color, op }, -15);
    pen.ellipse(-3.6, -12, 3.4, 4.6, { fill: color, op }, -5);
    pen.ellipse(3.6, -12, 3.4, 4.6, { fill: color, op }, 5);
    pen.ellipse(10, -6, 3.4, 4.4, { fill: color, op }, 15);
  }, s);
}

/** A crescent moon with a star, 100 box. */
function moon(pen: Pen): void {
  pen.path("M60 12 C34 14 18 34 18 56 C18 80 38 96 62 94 C46 86 38 72 38 54 C38 36 46 22 60 12Z", { fill: "center", stroke: "centerDeep", sop: 0.45, width: 1.6 });
  softStar(pen, 76, 34, 10);
  softStar(pen, 84, 70, 6, "center", 0.8);
}

/* ------------------------------ arrangements ------------------------------ */

/** A spray of forget-me-nots from a corner, 400 box. */
function fmnSpray(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const fan = [160, 190, 215, 240, 265, 290, 315, 345, 20];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 24;
    const y = 200 + Math.sin(radians) * 24;
    if (i % 3 === 1) pen.at(x, y, a, () => pen.wash(leafPath(90 + random() * 30, 30, seed + i), i % 2 ? "leafLight" : "leaf", { op: 0.65, edge: 0.4 }));
    else fmnStem(pen, x, y, 150 + random() * 50, a, seed + i, 10);
  });
  for (const [x, y, r] of [[200, 196, 20], [232, 176, 16], [176, 222, 15], [220, 226, 13], [178, 172, 12], [256, 206, 11]] as const) floret(pen, x, y, r, seed + x);
  softStar(pen, 300, 120, 9);
  softStar(pen, 116, 290, 7, "center", 0.8);
}

/** A posy of forget-me-nots tied with a ribbon, 140 × 170. */
function posy(pen: Pen, seed = 3): void {
  for (const [a, l] of [[-24, 120], [-8, 140], [8, 134], [22, 118], [-38, 96], [36, 98]] as const) fmnStem(pen, 70, 160, l, a, seed + a, 9);
  pen.path("M58 132 C66 128 74 128 82 132 L80 142 C74 139 66 139 60 142Z", { fill: "ribbon", stroke: "ribbonDeep", width: 1.2 });
  pen.path("M70 136 C56 122 42 126 46 136 C50 144 62 140 70 136Z M70 136 C84 122 98 126 94 136 C90 144 78 140 70 136Z", { fill: "ribbon", stroke: "ribbonDeep", width: 1.4 });
  pen.path("M68 138 C64 150 58 160 52 168 M72 138 C76 150 84 158 90 166", { stroke: "ribbonDeep", width: 2.4, cap: "round" });
  pen.circle(70, 136, 4, { fill: "ribbonDeep" });
}

/** A ring of forget-me-nots and leaves round (cx, cy) radius R, a gap at the foot. */
function fmnWreath(pen: Pen, cx: number, cy: number, R: number, seed = 1): void {
  const random = artRandom(seed);
  const steps = 56;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * 360 + 90;
    const norm = ((a % 360) + 360) % 360;
    if (norm > 66 && norm < 114) continue;
    const radians = (a * Math.PI) / 180;
    const x = cx + Math.cos(radians) * R;
    const y = cy + Math.sin(radians) * R;
    pen.at(x, y, a + 140 + (i % 2 ? 30 : -10), () => pen.wash(leafPath(40 + random() * 14, 17, seed + i), i % 3 ? "leafLight" : "leaf", { op: 0.7, edge: 0.4, edgeWidth: 1.4 }));
    if (i % 2 === 0) floret(pen, x + (random() - 0.5) * 14, y + (random() - 0.5) * 14, 9 + random() * 5, seed + i);
  }
  for (const a of [200, 255, 310, 350, 150, 20]) {
    const radians = (a * Math.PI) / 180;
    softStar(pen, cx + Math.cos(radians) * (R + 34), cy + Math.sin(radians) * (R + 34), 8, "center", 0.8);
  }
}

/** A band of soft clouds along a page's foot, 1200 × 260. */
function cloudBand(pen: Pen, seed = 1): void {
  pen.at(-40, 110, 0, () => cloud(pen, 420, 170, seed), 1);
  pen.at(300, 140, 0, () => cloud(pen, 360, 140, seed + 4), 1);
  pen.at(600, 100, 0, () => cloud(pen, 420, 180, seed + 8), 1);
  pen.at(900, 130, 0, () => cloud(pen, 380, 150, seed + 12), 1);
  pen.path("M0 220 H1200 V260 H0Z", { fill: "white", op: 0.95 });
}

/** Small stars and dots scattered over a 600 box. */
function starfall(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 44; i += 1) {
    const x = 10 + random() * 580;
    const y = 10 + random() * 580;
    if (i % 3 === 0) softStar(pen, x, y, 5 + random() * 5, i % 2 ? "center" : "lilac", 0.75);
    else pen.circle(x, y, 1.6 + random() * 2, { fill: i % 2 ? "blue" : "center", op: 0.5 });
  }
}

/* ------------------------------ the library ------------------------------ */

export const FORGETMENOT = {
  fmnSprig: defineArt("fmn-sprig", 90, 200, (pen) => fmnStem(pen, 40, 196, 180, 4, 3, 11)),
  fmnSprigB: defineArt("fmn-sprig-b", 90, 200, (pen) => fmnStem(pen, 46, 196, 176, -6, 9, 11)),
  fmnFlowers: defineArt("fmn-flowers", 100, 100, (pen) => {
    floret(pen, 40, 42, 20, 2);
    floret(pen, 70, 58, 16, 3);
    floret(pen, 42, 74, 12, 4);
    floret(pen, 70, 28, 11, 5);
  }),
  fmnPosy: defineArt("fmn-posy", 140, 170, (pen) => posy(pen)),
  fmnCloud: defineArt("fmn-cloud", 220, 130, (pen) => cloud(pen, 220, 130, 3)),
  fmnCloudB: defineArt("fmn-cloud-b", 260, 130, (pen) => cloud(pen, 260, 130, 11)),
  fmnCloudBand: defineArt("fmn-cloud-band", 1200, 260, (pen) => cloudBand(pen, 3)),
  fmnRainbow: defineArt("fmn-rainbow", 400, 200, (pen) => rainbow(pen, 400)),
  fmnStar: defineArt("fmn-star", 100, 100, (pen) => softStar(pen, 50, 50, 44)),
  fmnStars: defineArt("fmn-stars", 120, 100, (pen) => {
    softStar(pen, 38, 44, 30);
    softStar(pen, 88, 30, 16, "lilac");
    softStar(pen, 82, 78, 12);
  }),
  fmnMoon: defineArt("fmn-moon", 100, 100, (pen) => moon(pen)),
  fmnFeather: defineArt("fmn-feather", 60, 160, (pen) => feather(pen)),
  fmnPaws: defineArt("fmn-paws", 240, 120, (pen) => {
    for (const [x, y, a, op] of [[20, 96, 60, 0.35], [70, 70, 70, 0.45], [120, 74, 80, 0.55], [170, 48, 72, 0.65], [220, 40, 80, 0.75]] as const) pawPrint(pen, x, y, 0.9, a, "lilacDeep", op);
  }),
  fmnSpray: defineArt("fmn-spray", 400, 400, (pen) => fmnSpray(pen, 3)),
  fmnSprayB: defineArt("fmn-spray-b", 400, 400, (pen) => fmnSpray(pen, 13)),
  fmnWreath: defineArt("fmn-wreath", 600, 600, (pen) => fmnWreath(pen, 300, 300, 250, 5)),
  fmnStarfall: defineArt("fmn-starfall", 600, 600, (pen) => starfall(pen, 3)),
  fmnStarfallB: defineArt("fmn-starfall-b", 600, 600, (pen) => starfall(pen, 17)),
  fmnWash: defineArt("fmn-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "sky", 7, 0.7)),
  fmnWashLilac: defineArt("fmn-wash-lilac", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "lilac", 21, 0.32)),
  fmnWashPink: defineArt("fmn-wash-pink", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "petalLight", 27, 0.45)),
};
