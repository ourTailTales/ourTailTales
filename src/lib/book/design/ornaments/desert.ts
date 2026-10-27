import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { leafPath } from "@/lib/book/design/ornaments/garden";
import { artRandom, blob, num, rotate, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Desert Bloom: the desert in flower. A prickly pear in pink bloom, a
 * saguaro crowned with white flowers, a barrel cactus, echeveria rosettes,
 * desert marigolds, a hummingbird, a big soft sun, layered mesas, and the
 * things a road trip collects — a curvy-road sign and a mile marker. In
 * terracotta, peach and sage.
 *
 * Original vector drawings for this book. Colour roles: `leaf` is sage,
 * `petal` the cactus flower, `sun` and `center` the sun, `autumn` and
 * `shell` the terracotta and peach of the rocks.
 */

const f = num;

/* ------------------------------ parts ------------------------------ */

/** A cactus flower: a cup of pointed petals, seen a little from the side. */
function cactusFlower(pen: Pen, x: number, y: number, r: number, color: Paint = "petal", light: Paint = "petalLight", seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 7; i += 1) {
    const a = -150 + i * 20 + (random() - 0.5) * 8;
    pen.with(rotate(a + 90, x, y), () =>
      pen.path(`M${f(x)} ${f(y)} C${f(x - r * 0.28)} ${f(y - r * 0.4)} ${f(x - r * 0.22)} ${f(y - r * 0.85)} ${f(x)} ${f(y - r)} C${f(x + r * 0.22)} ${f(y - r * 0.85)} ${f(x + r * 0.28)} ${f(y - r * 0.4)} ${f(x)} ${f(y)}Z`, {
        fill: i % 2 ? color : light,
        stroke: "petalDeep",
        sop: 0.5,
        width: 1.2,
      }),
    );
  }
  pen.circle(x, y - r * 0.08, r * 0.18, { fill: "center" });
}

/** A prickly pear: flat paddles with dotted spines, flowers and a fruit on the rims, 160 × 170. */
function pricklyPear(pen: Pen, seed = 2, gentle = false): void {
  const random = artRandom(seed);
  const pads: [number, number, number, number, number][] = [
    [80, 128, 34, 42, 0],
    [48, 82, 24, 30, -28],
    [112, 80, 26, 32, 24],
    [80, 50, 20, 26, 6],
  ];
  for (const [x, y, rx, ry, a] of pads) {
    pen.path(blob(x, y, rx, ry, { seed: seed + x, wobble: 0.05, rotation: a, n: 10 }), { fill: "leaf", stroke: "leafDeep", width: 2 });
    pen.path(blob(x - rx * 0.2, y - ry * 0.2, rx * 0.5, ry * 0.55, { seed: seed + y, rotation: a }), { fill: "leafLight", op: 0.5 });
    for (let i = 0; i < 7; i += 1) {
      const px = x + (random() - 0.5) * rx * 1.3;
      const py = y + (random() - 0.5) * ry * 1.3;
      pen.path(`M${f(px - 2)} ${f(py - 2)} L${f(px + 2)} ${f(py + 2)} M${f(px + 2)} ${f(py - 2)} L${f(px - 2)} ${f(py + 2)}`, { stroke: "cream", width: 1.1, sop: 0.9 });
    }
  }
  pen.path("M40 170 H124", { stroke: "autumn", width: 3, cap: "round", sop: 0.6 });
  const bloom: Paint = gentle ? "white" : "petal";
  cactusFlower(pen, 40, 56, 18, bloom, gentle ? "cream" : "petalLight", seed);
  cactusFlower(pen, 84, 26, 16, gentle ? "cream" : "center", gentle ? "white" : "petalLight", seed + 1);
  cactusFlower(pen, 128, 52, 15, bloom, gentle ? "cream" : "petalLight", seed + 2);
  if (!gentle) pen.ellipse(100, 30, 6, 8, { fill: "petalDeep", stroke: "petalDeep", width: 1 }, 20);
}

/** A saguaro, arms up, a crown of white flowers, 110 × 210. */
function saguaro(pen: Pen): void {
  const body = "M44 206 L44 40 C44 22 66 22 66 40 L66 206Z";
  const left = "M44 128 L30 128 C20 128 18 120 18 112 L18 80 C18 70 30 70 30 80 L30 112 L44 112Z";
  const right = "M66 104 L80 104 L80 66 C80 56 92 56 92 66 L92 108 C92 116 88 120 80 120 L66 120Z";
  for (const d of [left, right, body]) pen.path(d, { fill: "leaf", stroke: "leafDeep", width: 2, join: "round" });
  for (const x of [50, 55, 60]) pen.path(`M${x} 36 V200`, { stroke: "leafDeep", sop: 0.35, width: 1.4 });
  pen.path("M24 80 V118 M86 66 V110", { stroke: "leafDeep", sop: 0.35, width: 1.4 });
  for (const [x, y] of [[48, 28], [56, 22], [64, 28], [24, 72], [86, 58]] as const) {
    pen.circle(x, y, 6, { fill: "white", stroke: "edge", width: 1.2 });
    pen.circle(x, y, 2, { fill: "center" });
  }
}

/** A barrel cactus: round and ribbed, a ring of flowers on top, 110 × 110. */
function barrel(pen: Pen, seed = 4): void {
  pen.path("M14 74 C14 36 34 22 55 22 C76 22 96 36 96 74 C96 98 80 106 55 106 C30 106 14 98 14 74Z", { fill: "leaf", stroke: "leafDeep", width: 2 });
  for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) {
    pen.path(`M${f(55 + k * 10)} 24 C${f(55 + k * 52)} 46 ${f(55 + k * 52)} 92 ${f(55 + k * 36)} 104`, { stroke: "leafDeep", sop: 0.45, width: 1.6 });
  }
  for (let i = 0; i < 5; i += 1) cactusFlower(pen, 33 + i * 11, 26 + Math.abs(i - 2) * 3, 10, i % 2 ? "center" : "petal", "petalLight", seed + i);
  pen.path("M8 106 H102", { stroke: "autumn", width: 3, cap: "round", sop: 0.6 });
}

/** An echeveria rosette: fleshy pointed leaves in rings, pink at the tips, 100 box. */
function echeveria(pen: Pen, seed = 2): void {
  const random = artRandom(seed);
  for (const [n, l, w, color, offset] of [
    [10, 46, 20, "leafLight", 0],
    [8, 34, 17, "leaf", 22],
    [6, 22, 13, "leafLight", 10],
  ] as const) {
    for (let i = 0; i < n; i += 1) {
      const a = offset + (i * 360) / n + (random() - 0.5) * 8;
      pen.with(rotate(a, 50, 50), () => {
        const d = `M50 50 C${f(50 - w * 0.6)} ${f(50 - l * 0.4)} ${f(50 - w * 0.4)} ${f(50 - l * 0.9)} 50 ${f(50 - l)} C${f(50 + w * 0.4)} ${f(50 - l * 0.9)} ${f(50 + w * 0.6)} ${f(50 - l * 0.4)} 50 50Z`;
        pen.path(d, { fill: color, stroke: "leafDeep", sop: 0.45, width: 1.2 });
        pen.path(`M50 ${f(50 - l * 0.82)} L50 ${f(50 - l)}`, { stroke: "petal", width: 3.4, cap: "round", sop: 0.75 });
      });
    }
  }
  pen.circle(50, 50, 5, { fill: "leafLight" });
}

/** Desert marigolds: yellow daisies on long grey stems, 100 × 150. */
function marigolds(pen: Pen): void {
  for (const [x, y, r, lean] of [[30, 40, 15, -18], [64, 26, 17, 10], [76, 64, 12, 22]] as const) {
    pen.path(`M50 148 C${f(50 + lean * 0.2)} 110 ${f(x - lean * 0.2)} ${f(y + 40)} ${x} ${y}`, { stroke: "leafDeep", width: 2, sop: 0.8 });
    for (let i = 0; i < 12; i += 1) {
      pen.with(rotate(i * 30, x, y), () => pen.path(`M${x} ${y} C${f(x - r * 0.2)} ${f(y - r * 0.5)} ${f(x - r * 0.18)} ${f(y - r)} ${x} ${f(y - r)} C${f(x + r * 0.18)} ${f(y - r)} ${f(x + r * 0.2)} ${f(y - r * 0.5)} ${x} ${y}Z`, { fill: "center", stroke: "centerDeep", sop: 0.6, width: 1 }));
    }
    pen.circle(x, y, r * 0.3, { fill: "centerDeep" });
  }
  for (let i = 0; i < 4; i += 1) pen.at(50, 146, -60 + i * 40, () => pen.wash(leafPath(28, 9, i + 4), "leafLight", { op: 0.85, edge: 0.4, edgeWidth: 1 }));
}

/** A hummingbird at a flower, 120 × 90. */
function hummingbird(pen: Pen): void {
  pen.path("M58 46 C40 24 18 18 6 22 C18 30 30 40 44 50Z", { fill: "blue", stroke: "blueDeep", width: 1.4, op: 0.85 });
  pen.path("M58 48 C46 64 46 76 52 86 C60 74 64 62 66 54Z", { fill: "leaf", op: 0.8 });
  pen.ellipse(68, 50, 20, 11, { fill: "leaf", stroke: "leafDeep", width: 1.6 }, -20);
  pen.ellipse(70, 54, 12, 6, { fill: "petal", op: 0.85 }, -20);
  pen.circle(86, 40, 9, { fill: "leaf", stroke: "leafDeep", width: 1.6 });
  pen.circle(89, 38, 1.8, { fill: "ink" });
  pen.path("M94 38 L118 30", { stroke: "ink", width: 2, cap: "round" });
  pen.path("M62 44 C66 30 80 22 86 26 C80 32 72 40 64 48Z", { fill: "blue", op: 0.6 });
}

/** A big, soft sun: rings of warm wash with a few rays, 300 box. */
function bigSun(pen: Pen): void {
  pen.circle(150, 150, 140, { fill: "sun", op: 0.12 });
  pen.circle(150, 150, 110, { fill: "sun", op: 0.18 });
  pen.circle(150, 150, 80, { fill: "sun", op: 0.35 });
  pen.circle(150, 150, 56, { fill: "sun", op: 0.75 });
  pen.circle(150, 150, 56, { stroke: "goldDeep", sop: 0.3, width: 2 });
}

/** A small sun with soft rounded rays, 100 box. */
function smallSun(pen: Pen): void {
  for (let i = 0; i < 12; i += 1) pen.with(rotate(i * 30, 50, 50), () => pen.path("M50 4 C55 12 55 18 50 22 C45 18 45 12 50 4Z", { fill: i % 2 ? "sun" : "autumn", op: 0.9 }));
  pen.circle(50, 50, 22, { fill: "sun", stroke: "goldDeep", sop: 0.5, width: 1.6 });
  pen.path("M40 50 C44 56 56 56 60 50", { stroke: "goldDeep", width: 2, cap: "round", sop: 0.7 });
  pen.circle(42, 44, 2, { fill: "goldDeep", op: 0.7 });
  pen.circle(58, 44, 2, { fill: "goldDeep", op: 0.7 });
}

/** Mesas and hills in layers along a page's foot, 1200 × 300. */
function mesas(pen: Pen, seed = 3): void {
  const random = artRandom(seed);
  pen.path("M0 170 L80 170 L110 120 L250 116 L280 170 L420 176 C520 160 600 150 700 162 L760 104 L900 100 L940 160 L1200 150 L1200 300 L0 300Z", { fill: "shellLight", op: 0.9 });
  pen.path("M0 210 C140 186 260 196 360 210 L420 160 L520 158 L560 206 C700 190 860 196 1000 212 L1060 176 L1160 178 L1200 200 L1200 300 L0 300Z", { fill: "shell", op: 0.8 });
  const front: Point[] = [];
  for (let i = 0; i <= 12; i += 1) front.push([i * 100, 246 + Math.sin(i * 1.1 + seed) * 10 + random() * 6]);
  pen.path(`${smoothPath(front, false, 1)} L1200 300 L0 300Z`, { fill: "autumn", op: 0.75 });
  // Tiny cacti on the far ridge.
  for (const x of [160, 640, 980]) pen.path(`M${x} 210 V188 M${x} 198 H${x - 6} V192 M${x} 196 H${x + 6} V190`, { stroke: "leafDeep", width: 3, cap: "round", sop: 0.6 });
}

/** A curvy-road sign on its post, 90 × 170. */
function roadSign(pen: Pen): void {
  pen.path("M42 80 H48 V168 H42Z", { fill: "rock" });
  pen.path("M45 6 L84 45 L45 84 L6 45Z", { fill: "center", stroke: "ink", width: 2.4, join: "round" });
  pen.path("M45 12 L78 45 L45 78 L12 45Z", { stroke: "ink", sop: 0.6, width: 1.4, join: "round" });
  pen.path("M40 68 C40 58 52 54 50 46 C48 38 38 38 40 28 L36 30 L44 20 L48 32 L44 30 C42 38 54 38 54 46 C56 56 46 58 46 68Z", { fill: "ink" });
}

/** A short mile-marker post, 50 × 120. */
function mileMarker(pen: Pen): void {
  pen.path("M14 20 H36 V118 H14Z", { fill: "white", stroke: "ink", sop: 0.5, width: 1.6 });
  pen.path("M14 20 H36 V40 H14Z", { fill: "leafDeep" });
  pen.circle(25, 30, 4, { fill: "cream" });
  pen.path("M10 118 H40", { stroke: "autumn", width: 3, cap: "round" });
}

/* ------------------------------ arrangements ------------------------------ */

/** A corner of desert bloom: prickly pear, echeveria, marigolds and a stone, 400 box. */
function desertCorner(pen: Pen, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  for (let i = 0; i < 8; i += 1) {
    const a = 150 + i * 30;
    const radians = ((a - 90) * Math.PI) / 180;
    pen.at(200 + Math.cos(radians) * 40, 200 + Math.sin(radians) * 40, a, () => pen.wash(leafPath(110 + random() * 40, 22, seed + i, 0.1), i % 2 ? "leafLight" : "leaf", { op: 0.55, edge: 0.3 }));
  }
  pen.at(118, 108, -10, () => pricklyPear(pen, seed + 2, gentle), 1.05);
  pen.at(206, 196, 0, () => echeveria(pen, seed + 3), 1.15);
  pen.at(128, 232, 20, () => echeveria(pen, seed + 4), 0.75);
  pen.at(250, 120, 25, () => marigolds(pen), 0.9);
  pen.path(blob(268, 268, 36, 20, { seed: seed + 9 }), { fill: "shell", stroke: "shellDeep", width: 1.4, op: 0.85 });
  pen.path(blob(300, 250, 18, 12, { seed: seed + 10 }), { fill: "shellLight", stroke: "shellDeep", width: 1.2 });
}

/** A spray of desert wildflowers and sage leaves — no cactus — for chapters away from the desert, 400 box. */
function bloomSpray(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 9; i += 1) {
    const a = 150 + i * 28;
    const radians = ((a - 90) * Math.PI) / 180;
    pen.at(200 + Math.cos(radians) * 30, 200 + Math.sin(radians) * 30, a, () => pen.wash(leafPath(100 + random() * 50, 16, seed + i, 0.12), i % 2 ? "leafLight" : "leaf", { op: 0.7, edge: 0.35 }));
  }
  pen.at(150, 92, -20, () => marigolds(pen), 1.1);
  pen.at(214, 96, 18, () => marigolds(pen), 0.95);
  pen.at(184, 186, 0, () => echeveria(pen, seed + 2), 0.9);
  for (const [x, y, r] of [[136, 214, 16], [252, 190, 14], [112, 168, 12], [236, 246, 12]] as const) cactusFlower(pen, x, y, r, "petal", "petalLight", seed + x);
}

/** Desert growing up from the foot of a page: saguaro, barrel, pear, flowers, stones, 440 × 300. */
function desertFoot(pen: Pen, seed = 1, gentle = false): void {
  pen.path("M0 296 C80 280 340 280 440 296 L440 300 L0 300Z", { fill: "shellLight" });
  pen.at(40, 88, 0, () => saguaro(pen), 1);
  pen.at(260, 140, 0, () => pricklyPear(pen, seed, gentle), 0.95);
  pen.at(140, 196, 0, () => barrel(pen, seed + 2), 0.95);
  pen.at(360, 230, 0, () => echeveria(pen, seed + 3), 0.7);
  pen.at(340, 160, 0, () => marigolds(pen), 0.85);
  pen.path(blob(120, 292, 30, 12, { seed: seed + 5 }), { fill: "shell", stroke: "shellDeep", width: 1.2 });
  pen.path(blob(410, 290, 22, 10, { seed: seed + 6 }), { fill: "autumn", op: 0.7 });
}

/** A sandy scatter: tiny dots and flecks, 600 box. */
function sandSpeckle(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 80; i += 1) {
    const x = 6 + random() * 588;
    const y = 6 + random() * 588;
    if (i % 9 === 0) pen.ellipse(x, y, 3, 5, { fill: "petal", op: 0.45 }, random() * 180);
    else pen.circle(x, y, 1.2 + random() * 2, { fill: i % 3 ? "shell" : "leaf", op: 0.5 });
  }
}

/** Sun rays fanning down from the top of a page, soft, 600 × 300. */
function sunRays(pen: Pen): void {
  for (let i = 0; i < 9; i += 1) {
    const a = 25 + i * 16.25;
    const radians = (a * Math.PI) / 180;
    const x = 300 + Math.cos(radians) * 340;
    const y = Math.sin(radians) * 340;
    const x2 = 300 + Math.cos(radians + 0.07) * 340;
    const y2 = Math.sin(radians + 0.07) * 340;
    pen.path(`M300 -20 L${f(x)} ${f(y)} L${f(x2)} ${f(y2)}Z`, { fill: "sun", op: 0.14 });
  }
  pen.circle(300, -20, 90, { fill: "sun", op: 0.35 });
  pen.circle(300, -20, 60, { fill: "sun", op: 0.5 });
}

/* ------------------------------ the library ------------------------------ */

export const DESERT = {
  desertPear: defineArt("desert-pear", 160, 175, (pen) => pricklyPear(pen, 2)),
  desertPearGentle: defineArt("desert-pear-gentle", 160, 175, (pen) => pricklyPear(pen, 2, true)),
  desertSaguaro: defineArt("desert-saguaro", 110, 210, (pen) => saguaro(pen)),
  desertBarrel: defineArt("desert-barrel", 110, 110, (pen) => barrel(pen)),
  desertEcheveria: defineArt("desert-echeveria", 100, 100, (pen) => echeveria(pen)),
  desertMarigolds: defineArt("desert-marigolds", 100, 150, (pen) => marigolds(pen)),
  desertHummingbird: defineArt("desert-hummingbird", 120, 90, (pen) => hummingbird(pen)),
  desertSun: defineArt("desert-sun", 300, 300, (pen) => bigSun(pen)),
  desertSmallSun: defineArt("desert-small-sun", 100, 100, (pen) => smallSun(pen)),
  desertMesas: defineArt("desert-mesas", 1200, 300, (pen) => mesas(pen)),
  desertRoadSign: defineArt("desert-road-sign", 90, 170, (pen) => roadSign(pen)),
  desertMileMarker: defineArt("desert-mile-marker", 50, 120, (pen) => mileMarker(pen)),
  desertCorner: defineArt("desert-corner", 400, 400, (pen) => desertCorner(pen, 3)),
  desertBloomSpray: defineArt("desert-bloom-spray", 400, 400, (pen) => bloomSpray(pen, 5)),
  desertCornerGentle: defineArt("desert-corner-gentle", 400, 400, (pen) => desertCorner(pen, 5, true)),
  desertFoot: defineArt("desert-foot", 440, 300, (pen) => desertFoot(pen, 3)),
  desertFootGentle: defineArt("desert-foot-gentle", 440, 300, (pen) => desertFoot(pen, 7, true)),
  desertSpeckle: defineArt("desert-speckle", 600, 600, (pen) => sandSpeckle(pen, 3)),
  desertRays: defineArt("desert-rays", 600, 300, (pen) => sunRays(pen)),
  desertWash: defineArt("desert-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "shellLight", 11, 0.6)),
  desertWashSage: defineArt("desert-wash-sage", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "leafLight", 19, 0.4)),
};
