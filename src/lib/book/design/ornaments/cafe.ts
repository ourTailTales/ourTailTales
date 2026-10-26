import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { leafPath } from "@/lib/book/design/ornaments/garden";
import { artRandom, blob, num, rotate } from "@/lib/book/design/paths";

/**
 * Café in the City: the pretty side of a town. A striped awning with a
 * scalloped valance, a cup and saucer with a heart in the foam, a
 * croissant, macarons, a bicycle with a basket of flowers, a street lamp,
 * café lights strung overhead, a window box, a zinc bucket of tulips, a
 * metro ticket and a stamp. No real landmark, shop or logo anywhere: every
 * street here is made up.
 *
 * Original vector drawings for this book. Colour roles: `petal` is blush,
 * `ink` the black, `gold` the warm gold, `cream` the porcelain.
 */

const f = num;

/* ------------------------------ things ------------------------------ */

/** A striped awning with a scalloped valance, `w` wide and 140 deep. */
function awning(pen: Pen, w: number, stripes = 12): void {
  const stripe = w / stripes;
  // The canopy, slightly flared, then the valance of half-rounds.
  for (let i = 0; i < stripes; i += 1) {
    const x = i * stripe;
    pen.path(`M${f(x)} 0 L${f(x + stripe)} 0 L${f(x + stripe)} 92 L${f(x)} 92Z`, { fill: i % 2 ? "white" : "petal" });
    pen.path(`M${f(x)} 92 A${f(stripe / 2)} ${f(stripe * 0.62)} 0 0 0 ${f(x + stripe)} 92Z`, { fill: i % 2 ? "white" : "petal", stroke: "petalDeep", sop: 0.45, width: 1.4 });
  }
  pen.path(`M0 92 L${f(w)} 92`, { stroke: "petalDeep", sop: 0.5, width: 1.4 });
  pen.path(`M0 0 L${f(w)} 0 L${f(w)} 10 L0 10Z`, { fill: "ink", op: 0.85 });
  // Shade under the folds.
  for (let i = 0; i < stripes; i += 1) pen.path(`M${f(i * stripe)} 10 L${f(i * stripe)} 92`, { stroke: "petalDeep", sop: 0.25, width: 1.2 });
}

/** A cup and saucer, a heart drawn in the foam, steam rising, 130 × 110. */
function cafeCup(pen: Pen): void {
  pen.path("M50 26 C44 16 56 10 50 2 M70 26 C64 16 76 10 70 0", { stroke: "rock", sop: 0.45, width: 2.4, cap: "round" });
  pen.ellipse(62, 92, 56, 13, { fill: "cream", stroke: "ink", width: 2 });
  pen.ellipse(62, 90, 30, 6, { stroke: "edge", width: 1.4 });
  pen.path("M98 46 C122 44 122 74 98 72", { stroke: "ink", width: 7, cap: "round" });
  pen.path("M98 46 C122 44 122 74 98 72", { stroke: "cream", width: 3.6, cap: "round" });
  pen.path("M24 36 L100 36 C100 66 88 88 62 88 C36 88 24 66 24 36Z", { fill: "cream", stroke: "ink", width: 2, join: "round" });
  pen.clip("M24 36 L100 36 C100 66 88 88 62 88 C36 88 24 66 24 36Z", () => pen.path("M0 54 H130 V62 H0Z", { fill: "petal" }));
  pen.ellipse(62, 36, 38, 8, { fill: "bark", stroke: "ink", width: 2 });
  pen.ellipse(62, 36, 30, 5.6, { fill: "sand" });
  pen.path("M62 41 C55 37 54 33 57 31 C59 30 61 31 62 33 C63 31 65 30 67 31 C70 33 69 37 62 41Z", { fill: "white" });
  pen.path("M36 44 C38 60 44 72 54 78", { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
}

/** A croissant, golden and flaky, 140 × 80. */
function croissant(pen: Pen): void {
  const segments: [number, number, number, number, number][] = [
    [22, 52, 18, 13, -40],
    [44, 40, 20, 18, -20],
    [70, 34, 24, 22, 0],
    [96, 40, 20, 18, 20],
    [118, 52, 18, 13, 40],
  ];
  for (const [x, y, rx, ry, a] of segments) pen.ellipse(x, y, rx, ry, { fill: "gold", stroke: "goldDeep", width: 1.8 }, a);
  for (const [x, y, rx, ry, a] of segments) pen.ellipse(x, y - ry * 0.25, rx * 0.6, ry * 0.4, { fill: "center", op: 0.7 }, a);
  for (const [x, y, , ry, a] of segments.slice(1, 4)) {
    pen.with(rotate(a, x, y), () => pen.path(`M${f(x - 4)} ${f(y - ry * 0.8)} Q${f(x + 2)} ${f(y)} ${f(x - 4)} ${f(y + ry * 0.8)}`, { stroke: "goldDeep", sop: 0.7, width: 1.6, cap: "round" }));
  }
  pen.path("M8 62 C40 74 100 74 132 62", { stroke: "goldDeep", sop: 0.35, width: 2, cap: "round" });
}

/** Three macarons stacked, 100 × 110. */
function macarons(pen: Pen): void {
  const macaron = (x: number, y: number, shell: Paint, filling: Paint) => {
    pen.path(`M${x - 30} ${y} C${x - 30} ${y - 18} ${x + 30} ${y - 18} ${x + 30} ${y} Z`, { fill: shell, stroke: "ink", sop: 0.25, width: 1.4 });
    pen.path(`M${x - 31} ${y + 1} H${x + 31} V${y + 7} H${x - 31}Z`, { fill: filling });
    pen.path(`M${x - 31} ${y + 1} H${x + 31}`, { stroke: shell, width: 3, cap: "round" });
    pen.path(`M${x - 30} ${y + 8} C${x - 30} ${y + 20} ${x + 30} ${y + 20} ${x + 30} ${y + 8} Z`, { fill: shell, stroke: "ink", sop: 0.25, width: 1.4 });
    pen.path(`M${x - 18} ${y - 9} C${x - 10} ${y - 13} ${x} ${y - 13} ${x + 6} ${y - 12}`, { stroke: "#ffffff", sop: 0.5, width: 2.4, cap: "round" });
  };
  macaron(50, 92, "lilac", "cream");
  macaron(50, 62, "petal", "white");
  macaron(50, 32, "center", "cream");
}

/** A bicycle with a basket of flowers on the front, 180 × 120. */
function bicycle(pen: Pen, seed = 3): void {
  const random = artRandom(seed);
  const wheel = (cx: number) => {
    pen.circle(cx, 86, 28, { stroke: "ink", width: 3.4 });
    pen.circle(cx, 86, 3, { fill: "ink" });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      pen.path(`M${f(cx)} 86 L${f(cx + Math.cos(a) * 27)} ${f(86 + Math.sin(a) * 27)}`, { stroke: "ink", sop: 0.4, width: 0.9 });
    }
  };
  wheel(38);
  wheel(142);
  pen.path("M38 86 L72 50 L120 50 L90 86 Z M72 50 L66 36 M58 36 L76 36 M120 50 L142 86 M120 50 L124 32 L136 30", { stroke: "petalDeep", width: 4, cap: "round", join: "round" });
  pen.circle(90, 86, 6, { stroke: "ink", width: 2 });
  // The basket: wicker, and a bunch of blooms over its rim.
  for (const [x, y, r, color] of [[132, 22, 9, "petal"], [146, 18, 8, "center"], [158, 24, 9, "petalLight"], [140, 10, 7, "lilac"], [152, 8, 6, "petal"]] as const) {
    for (let p = 0; p < 5; p += 1) {
      const a = (p * 72 + random() * 20) * (Math.PI / 180);
      pen.circle(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.55, { fill: color, op: 0.95 });
    }
    pen.circle(x, y, r * 0.3, { fill: color === "center" ? "goldDeep" : "petalDeep", op: 0.8 });
  }
  pen.at(128, 30, -60, () => pen.wash(leafPath(18, 8, 2), "leaf", { op: 0.9, edge: 0.4, edgeWidth: 1.2 }));
  pen.at(162, 32, 60, () => pen.wash(leafPath(18, 8, 3), "leafLight", { op: 0.9, edge: 0.4, edgeWidth: 1.2 }));
  pen.path("M126 30 L166 30 L162 50 L130 50 Z", { fill: "sand", stroke: "bark", width: 1.8, join: "round" });
  for (let i = 0; i < 4; i += 1) pen.path(`M128 ${34 + i * 4.5} L164 ${34 + i * 4.5}`, { stroke: "bark", sop: 0.55, width: 1.2 });
}

/** A street lamp, its glass glowing, 70 × 260. */
function streetLamp(pen: Pen): void {
  pen.circle(35, 40, 30, { fill: "center", op: 0.18 });
  pen.circle(35, 40, 20, { fill: "center", op: 0.22 });
  pen.path("M30 70 H40 V240 H30Z", { fill: "ink" });
  pen.path("M22 240 H48 L52 258 H18Z", { fill: "ink" });
  pen.path("M26 120 H44 M26 200 H44", { stroke: "ink", width: 4, cap: "round" });
  pen.path("M18 62 H52 L48 70 H22Z", { fill: "ink" });
  pen.path("M22 28 H48 L52 62 H18Z", { fill: "center", op: 0.9, stroke: "ink", width: 2.4, join: "round" });
  pen.path("M35 28 V62 M26 44 H44", { stroke: "ink", width: 1.6, sop: 0.7 });
  pen.path("M16 28 L35 12 L54 28Z", { fill: "ink" });
  pen.circle(35, 8, 4, { fill: "ink" });
  // A curl of iron, and a little wreath of ivy round the post.
  pen.path("M40 110 C56 104 60 90 50 86 C44 84 42 92 48 94", { stroke: "ink", width: 2.4, cap: "round" });
  for (let i = 0; i < 6; i += 1) pen.at(35 + (i % 2 ? 6 : -6), 150 + i * 12, i % 2 ? 50 : -50, () => pen.wash(leafPath(12, 7, i + 2), i % 2 ? "leaf" : "leafLight", { op: 0.9, edge: 0.4, edgeWidth: 1 }));
}

/** Café lights strung across the top of a page, 600 × 90. */
function stringLights(pen: Pen): void {
  pen.path("M0 10 C120 60 240 60 300 30 C360 60 480 60 600 10", { stroke: "ink", sop: 0.7, width: 1.8 });
  for (let i = 1; i < 12; i += 1) {
    const t = i / 12;
    const half = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const x = t * 600;
    const sag = Math.sin(half * Math.PI) * 34;
    const y = (t < 0.5 ? 10 + (30 - 10) * half : 30 + (10 - 30) * half) + sag;
    pen.circle(x, y + 12, 11, { fill: "center", op: 0.22 });
    pen.path(`M${f(x - 3)} ${f(y)} H${f(x + 3)} V${f(y + 5)} H${f(x - 3)}Z`, { fill: "ink" });
    pen.ellipse(x, y + 12, 5, 7.5, { fill: i % 3 === 1 ? "petalLight" : "center", stroke: "goldDeep", width: 1 });
  }
}

/** A window box of geranium-pink blooms and trailing ivy, 220 × 150. */
function windowBox(pen: Pen, seed = 5): void {
  const random = artRandom(seed);
  for (let i = 0; i < 7; i += 1) {
    const x = 30 + i * 27;
    pen.path(`M${x} 90 C${x - 6} 112 ${x + 8} 128 ${x - 2} 146`, { stroke: "leafDeep", width: 1.6, sop: 0.8 });
    for (let k = 0; k < 4; k += 1) pen.at(x - 2 + (k % 2 ? 5 : -5), 100 + k * 12, k % 2 ? 60 : -60, () => pen.wash(leafPath(11, 7, i * 4 + k), k % 2 ? "leaf" : "leafLight", { op: 0.9, edge: 0.4, edgeWidth: 1 }));
  }
  for (let i = 0; i < 9; i += 1) pen.at(20 + i * 22, 74, (random() - 0.5) * 50, () => pen.wash(leafPath(30, 18, i + 1), i % 2 ? "leaf" : "leafDeep", { op: 0.85, edge: 0.4, edgeWidth: 1.2 }));
  for (const [x, y, r] of [[44, 40, 22], [96, 30, 26], [152, 38, 23], [190, 52, 16], [20, 58, 14]] as const) {
    for (let i = 0; i < 10; i += 1) {
      const a = random() * Math.PI * 2;
      const d = random() * r * 0.7;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      for (let p = 0; p < 4; p += 1) {
        const pa = (p * 90 + i * 17) * (Math.PI / 180);
        pen.circle(px + Math.cos(pa) * r * 0.14, py + Math.sin(pa) * r * 0.14, r * 0.14, { fill: p % 2 ? "petal" : "petalDeep", op: 0.9 });
      }
    }
  }
  pen.path("M6 74 H214 L206 100 H14Z", { fill: "ink", stroke: "ink", width: 1.6, join: "round" });
  pen.path("M14 82 H206", { stroke: "gold", width: 1.6, sop: 0.8 });
}

/** A zinc bucket of tulips from the flower stall, 120 × 180. */
function tulipBucket(pen: Pen, seed = 7): void {
  const random = artRandom(seed);
  const tulips: [number, number, Paint][] = [[30, 40, "petal"], [52, 22, "petalLight"], [76, 30, "petal"], [96, 48, "center"], [44, 60, "lilac"], [68, 54, "petalDeep"], [86, 70, "petalLight"]];
  for (const [x, y] of tulips) pen.path(`M${x} ${y + 10} C${x + (random() - 0.5) * 10} ${y + 50} 60 ${120} 60 130`, { stroke: "leafDeep", width: 2.2, sop: 0.85 });
  for (let i = 0; i < 6; i += 1) pen.at(40 + i * 8, 124, -40 + i * 16, () => pen.wash(leafPath(54, 14, i + 3, 0.2), i % 2 ? "leaf" : "leafLight", { op: 0.85, edge: 0.4, edgeWidth: 1.2 }));
  for (const [x, y, color] of tulips) {
    pen.path(`M${x - 10} ${y} C${x - 11} ${y + 14} ${x + 11} ${y + 14} ${x + 10} ${y} L${x + 6} ${y - 6} L${x + 2} ${y + 1} L${x} ${y - 9} L${x - 2} ${y + 1} L${x - 6} ${y - 6}Z`, { fill: color, stroke: color === "center" ? "goldDeep" : "petalDeep", sop: 0.6, width: 1.4, join: "round" });
  }
  pen.path("M22 120 H98 L92 176 H28Z", { fill: "rock", stroke: "ink", sop: 0.5, width: 1.8, join: "round" });
  pen.path("M20 120 H100 V128 H20Z", { fill: "rock", stroke: "ink", sop: 0.5, width: 1.6 });
  pen.path("M30 134 V170 M40 134 V172", { stroke: "#ffffff", sop: 0.4, width: 2.4, cap: "round" });
  pen.path("M24 124 C10 100 110 100 96 124", { stroke: "ink", sop: 0.5, width: 1.6 });
}

/** A paper metro ticket, gold-edged, a little bent, 160 × 70 — decoration only, no words. */
function ticket(pen: Pen): void {
  pen.path("M6 6 H154 V64 H6Z", { fill: "cream", stroke: "goldDeep", width: 1.6 });
  pen.path("M6 46 H154 V54 H6Z", { fill: "ink", op: 0.85 });
  pen.path("M14 14 H94 M14 22 H70 M14 30 H84", { stroke: "ink", sop: 0.5, width: 2.6, cap: "round" });
  pen.circle(132, 26, 14, { stroke: "petalDeep", width: 2, dash: [3, 2.4] });
  pen.path("M132 34 C123 28 122 22 126 20 C128 19 131 20 132 23 C133 20 136 19 138 20 C142 22 141 28 132 34Z", { fill: "petal" });
  pen.path("M110 6 V64", { stroke: "goldDeep", sop: 0.6, width: 1.2, dash: [2, 3] });
}

/** A perforated stamp with a cup of coffee on it, 120 × 140. */
function cafeStamp(pen: Pen): void {
  let edge = "M0 0";
  const bite = (x: number, y: number, horizontal: boolean) => (horizontal ? ` L${x - 4} ${y} A4 4 0 0 0 ${x + 4} ${y}` : ` L${x} ${y - 4} A4 4 0 0 0 ${x} ${y + 4}`);
  for (let x = 10; x < 120; x += 12) edge += bite(x, 0, true);
  edge += " L120 0";
  for (let y = 10; y < 140; y += 12) edge += bite(120, y, false);
  edge += " L120 140";
  for (let x = 110; x > 0; x -= 12) edge += ` L${x + 4} 140 A4 4 0 0 0 ${x - 4} 140`;
  edge += " L0 140";
  for (let y = 130; y > 0; y -= 12) edge += ` L0 ${y + 4} A4 4 0 0 0 0 ${y - 4}`;
  pen.path(`${edge} Z`, { fill: "white", stroke: "edge", width: 1.2 });
  pen.path("M12 12 H108 V128 H12Z", { fill: "petalLight" });
  pen.at(16, 34, 0, () => cafeCup(pen), 0.68);
  pen.path("M20 116 H100", { stroke: "goldDeep", width: 2, sop: 0.8 });
  pen.circle(96, 24, 6, { fill: "gold" });
}

/** A bunch from the flower stall, wrapped in paper and tied with a black ribbon, 260 box. */
function wrappedBouquet(pen: Pen, seed = 9): void {
  const random = artRandom(seed);
  for (let i = 0; i < 6; i += 1) pen.at(130, 150, -70 + i * 28, () => pen.wash(leafPath(90 + random() * 30, 26, seed + i, 0.15), i % 2 ? "leaf" : "leafLight", { op: 0.8, edge: 0.4 }));
  const bloom = (x: number, y: number, r: number, color: Paint, deep: Paint) => {
    for (let ring = 0; ring < 3; ring += 1) {
      const n = 7 - ring * 2;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + ring;
        const d = r * (0.6 - ring * 0.22);
        pen.path(blob(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.5 - ring * 0.1), r * (0.42 - ring * 0.08), { seed: seed + i + ring * 10 + x, wobble: 0.1 }), {
          fill: ring === 2 ? deep : color,
          op: 0.92,
          stroke: deep,
          sop: 0.4,
          width: 1.2,
        });
      }
    }
  };
  bloom(96, 78, 34, "petalLight", "petal");
  bloom(152, 66, 30, "petal", "petalDeep");
  bloom(126, 104, 26, "white", "petalLight");
  bloom(178, 108, 20, "lilac", "lilacDeep");
  bloom(80, 120, 18, "center", "centerDeep");
  pen.path("M70 120 L190 120 L142 250 L118 250Z", { fill: "cream", stroke: "edge", width: 1.6, join: "round" });
  pen.path("M70 120 L130 250 M190 120 L136 250", { stroke: "edge", sop: 0.8, width: 1.2 });
  pen.path("M110 196 C120 190 140 190 150 196", { stroke: "ink", width: 4, cap: "round" });
  pen.path("M130 194 C116 176 100 180 104 190 C108 198 122 196 130 194Z M130 194 C144 176 160 180 156 190 C152 198 138 196 130 194Z", { fill: "ink" });
  pen.path("M128 196 C122 210 116 220 110 228 M132 196 C138 210 146 218 152 226", { stroke: "ink", width: 2.6, cap: "round" });
}

/** A heart-and-dot confetti in gold and blush, 600 box. */
function goldConfetti(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 52; i += 1) {
    const x = 10 + random() * 580;
    const y = 10 + random() * 580;
    if (i % 6 === 0) {
      pen.at(x, y, (random() - 0.5) * 40, () => pen.path("M0 6 C-8 0 -8 -6 -4 -6 C-2 -6 0 -4 0 -3 C0 -4 2 -6 4 -6 C8 -6 8 0 0 6Z", { fill: "petal", op: 0.75 }));
    } else if (i % 3 === 0) {
      pen.ellipse(x, y, 2, 6, { fill: "gold", op: 0.7 }, random() * 180);
    } else {
      pen.circle(x, y, 1.6 + random() * 2.2, { fill: i % 2 ? "gold" : "petal", op: 0.6 });
    }
  }
}

/** A blush wash with a scatter of gold, behind a title. */
function blushWash(pen: Pen, seed = 3): void {
  pen.washBlob(100, 80, 92, 70, "petalLight", seed, 0.7);
}

/* ------------------------------ the library ------------------------------ */

export const CAFE = {
  cafeAwning: defineArt("cafe-awning", 600, 140, (pen) => awning(pen, 600, 14)),
  cafeAwningShort: defineArt("cafe-awning-short", 300, 140, (pen) => awning(pen, 300, 7)),
  cafeCup: defineArt("cafe-cup", 130, 110, (pen) => cafeCup(pen)),
  cafeCroissant: defineArt("cafe-croissant", 140, 80, (pen) => croissant(pen)),
  cafeMacarons: defineArt("cafe-macarons", 100, 110, (pen) => macarons(pen)),
  cafeBicycle: defineArt("cafe-bicycle", 180, 120, (pen) => bicycle(pen)),
  cafeLamp: defineArt("cafe-lamp", 70, 260, (pen) => streetLamp(pen)),
  cafeLights: defineArt("cafe-lights", 600, 90, (pen) => stringLights(pen)),
  cafeWindowBox: defineArt("cafe-window-box", 220, 150, (pen) => windowBox(pen)),
  cafeTulips: defineArt("cafe-tulips", 120, 180, (pen) => tulipBucket(pen)),
  cafeTicket: defineArt("cafe-ticket", 160, 70, (pen) => ticket(pen)),
  cafeStamp: defineArt("cafe-stamp", 120, 140, (pen) => cafeStamp(pen)),
  cafeBouquet: defineArt("cafe-bouquet", 260, 260, (pen) => wrappedBouquet(pen)),
  cafeConfetti: defineArt("cafe-confetti", 600, 600, (pen) => goldConfetti(pen, 3)),
  cafeConfettiB: defineArt("cafe-confetti-b", 600, 600, (pen) => goldConfetti(pen, 13)),
  cafeWash: defineArt("cafe-wash", 200, 160, (pen) => blushWash(pen, 5)),
  cafeWashGold: defineArt("cafe-wash-gold", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "center", 9, 0.3)),
  cafeBlossom: defineArt("cafe-blossom", 100, 100, (pen) => {
    for (let i = 0; i < 5; i += 1) {
      const a = (i * 72 * Math.PI) / 180;
      pen.path(blob(50 + Math.cos(a) * 18, 50 + Math.sin(a) * 18, 17, 15, { seed: i + 2, wobble: 0.08 }), { fill: "petalLight", stroke: "petal", width: 1.6 });
    }
    pen.circle(50, 50, 8, { fill: "gold" });
  }),
};
