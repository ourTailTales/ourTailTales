import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, blob, num, rotate, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Cozy Winter: the snug side of the cold. Chunky knitted snowflakes, a pair
 * of fair-isle mittens on their string, a mug of cocoa with marshmallows,
 * a wooden sled, pine sprigs with red berries, a bobble hat, a knitted
 * heart, little snowy pines and drifts — in cranberry, navy and cream.
 *
 * Original vector drawings for this book. Colour roles: `petal` is
 * cranberry, `ink` navy, `cream` the wool, `leaf` the pine, `berry` the
 * berries, `sky` and `blue` the snow's shadows.
 */

const f = num;

/* ------------------------------ parts ------------------------------ */

/** A knitted-looking snowflake: thick rounded arms, a heart of dots, 100 box. */
export function knitFlake(pen: Pen, color: Paint = "blueDeep", fill: Paint = "white"): void {
  for (let i = 0; i < 6; i += 1) {
    pen.with(rotate(i * 60, 50, 50), () => {
      pen.path("M50 50 L50 10", { stroke: color, width: 7, cap: "round" });
      pen.path("M50 50 L50 10", { stroke: fill, width: 3.4, cap: "round" });
      pen.path("M50 26 L41 18 M50 26 L59 18", { stroke: color, width: 5, cap: "round", join: "round" });
      pen.path("M50 26 L41 18 M50 26 L59 18", { stroke: fill, width: 2, cap: "round" });
      pen.circle(50, 8, 3.6, { fill: color });
    });
  }
  pen.circle(50, 50, 9, { fill: color });
  pen.circle(50, 50, 4.5, { fill: fill });
}

/** One pine bough: a stem with soft needles both sides, pointing up from (x, y). */
export function bough(pen: Pen, x: number, y: number, length: number, angle: number, seed = 1, color: Paint = "leaf"): void {
  const random = artRandom(seed);
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 Q${f(length * 0.05)} ${f(-length * 0.5)} 0 ${f(-length)}`, { stroke: "stem", width: 2.6, cap: "round" });
    const n = Math.round(length / 6.5);
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      const yy = -length * t;
      const l = length * 0.22 * (1 - t * 0.5) + 6;
      for (const side of [-1, 1]) {
        const a = side * (40 + random() * 16);
        const radians = ((a - 90) * Math.PI) / 180;
        const ex = Math.cos(radians) * l;
        const ey = yy + Math.sin(radians) * l;
        // A soft needle: thick at the stem, tapering, drawn as a filled sliver.
        pen.path(`M${f(-1.6)} ${f(yy)} Q${f(ex * 0.5)} ${f((yy + ey) / 2 - 1.5)} ${f(ex)} ${f(ey)} Q${f(ex * 0.5)} ${f((yy + ey) / 2 + 1.5)} ${f(1.6)} ${f(yy + 1.5)}Z`, {
          fill: (i + (side > 0 ? 1 : 0)) % 3 === 0 ? "leafDeep" : color,
          op: 0.92,
        });
      }
    }
    pen.path(`M0 ${f(-length)} l0 -7`, { stroke: color, width: 3, cap: "round" });
  });
}

/** Three red berries with a glint, round (x, y). */
function berryCluster(pen: Pen, x: number, y: number, r: number): void {
  for (const [dx, dy] of [[0, 0], [r * 1.6, r * 0.5], [r * 0.6, r * 1.5]] as const) {
    pen.circle(x + dx, y + dy, r, { fill: "berry", stroke: "petalDeep", sop: 0.6, width: 1.2 });
    pen.circle(x + dx - r * 0.3, y + dy - r * 0.35, r * 0.28, { fill: "#ffffff", op: 0.75 });
  }
}

/** A mitten, cuff at the bottom, thumb on the left, in its own 60 × 90 frame. */
function mitten(pen: Pen, body: Paint, band: Paint): void {
  const shape = "M12 70 L12 30 C12 10 50 6 52 30 L52 70 Z M12 44 C2 40 0 26 8 22 C14 20 16 30 16 36Z";
  pen.path(shape, { fill: body, stroke: "petalDeep", sop: 0.55, width: 1.6, join: "round" });
  pen.clip("M12 70 L12 30 C12 10 50 6 52 30 L52 70 Z", () => {
    pen.path("M0 40 H60 V54 H0Z", { fill: band });
    for (let i = 0; i < 6; i += 1) {
      const x = 14 + i * 7;
      pen.path(`M${x} 47 l3 -3 l3 3 l-3 3Z`, { fill: body });
    }
  });
  pen.path("M8 70 H56 V84 H8Z", { fill: band, stroke: "petalDeep", sop: 0.45, width: 1.4 });
  for (let i = 0; i < 8; i += 1) pen.path(`M${f(12 + i * 6)} 72 V82`, { stroke: body, sop: 0.6, width: 2, cap: "round" });
}

/* ------------------------------ things ------------------------------ */

/** A pair of mittens hanging from their string, 160 × 130. */
function mittens(pen: Pen): void {
  pen.path("M30 34 C40 4 120 4 130 34", { stroke: "ink", sop: 0.7, width: 2, cap: "round" });
  pen.at(4, 36, -8, () => mitten(pen, "petal", "cream"));
  pen.at(156, 36, 8, () => pen.with([-1, 0, 0, 1, 0, 0], () => mitten(pen, "petal", "cream")));
  pen.circle(30, 34, 3, { fill: "ink", op: 0.7 });
  pen.circle(130, 34, 3, { fill: "ink", op: 0.7 });
}

/** A mug of cocoa, marshmallows bobbing, steam curling up, 120 × 130. */
function cocoa(pen: Pen): void {
  pen.path("M40 30 C34 20 46 14 40 4 M58 32 C52 20 64 14 58 2 M76 30 C70 20 82 14 76 6", { stroke: "rock", sop: 0.5, width: 2.6, cap: "round" });
  pen.path("M94 64 C118 62 120 98 92 98", { stroke: "petalDeep", width: 8, cap: "round" });
  pen.path("M94 64 C118 62 120 98 92 98", { stroke: "petal", width: 4.4, cap: "round" });
  pen.path("M18 44 L100 44 L94 112 C93 120 86 124 78 124 L40 124 C32 124 25 120 24 112 Z", { fill: "petal", stroke: "petalDeep", width: 2, join: "round" });
  pen.ellipse(59, 44, 41, 8, { fill: "bark" });
  pen.ellipse(59, 44, 41, 8, { stroke: "petalDeep", width: 2 });
  for (const [x, y, a] of [[44, 40, 10], [62, 42, -15], [76, 39, 20], [54, 36, 40]] as const) {
    pen.at(x, y, a, () => pen.path("M-6 -5 H6 V5 H-6Z", { fill: "white", stroke: "edge", width: 1 }));
  }
  // A knitted heart on the mug, and a band of dots round its foot.
  pen.path("M59 98 C46 89 42 80 48 74 C52 70 57 72 59 77 C61 72 66 70 70 74 C76 80 72 89 59 98Z", { fill: "cream" });
  for (let i = 0; i < 9; i += 1) pen.circle(32 + i * 7, 114, 1.8, { fill: "cream", op: 0.9 });
}

/** A wooden sled, curled runners and a red scarf left on it, 160 × 90. */
function sled(pen: Pen): void {
  pen.path("M14 64 C4 64 4 50 14 50 M14 64 L140 64 C154 64 156 44 146 40", { stroke: "petalDeep", width: 4, cap: "round" });
  for (const x of [34, 70, 106]) pen.path(`M${x} 64 L${x + 4} 48`, { stroke: "petalDeep", width: 3.4, cap: "round" });
  for (const [y, op] of [[34, 1], [44, 0.85]] as const) {
    pen.path(`M24 ${y} L136 ${y} L136 ${y + 8} L24 ${y + 8}Z`, { fill: "bark", stroke: "barkDeep", width: 1.6, op });
  }
  pen.path("M28 30 L132 30 L132 36 L28 36Z", { fill: "sand", stroke: "barkDeep", width: 1.2 });
  pen.path("M146 40 C152 22 130 14 120 22", { stroke: "petal", width: 2.4, cap: "round" });
  pen.at(84, 22, -4, () => knitHeart(pen, "petal"), 0.22);
}

/** A knitted heart: the outline, and rows of little V stitches inside it, 100 box. */
function knitHeart(pen: Pen, color: Paint = "petal"): void {
  const shape = "M50 88 C18 65 6 46 17 29 C27 14 44 19 50 34 C56 19 73 14 83 29 C94 46 82 65 50 88Z";
  pen.path(shape, { fill: color, stroke: "petalDeep", width: 2 });
  pen.clip(shape, () => {
    for (let row = 0; row < 9; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const x = 10 + col * 9 + (row % 2 ? 4.5 : 0);
        const y = 18 + row * 8;
        pen.path(`M${f(x - 3)} ${f(y - 3)} L${f(x)} ${f(y + 3)} L${f(x + 3)} ${f(y - 3)}`, { stroke: "petalDeep", sop: 0.45, width: 1.6, cap: "round", join: "round" });
      }
    }
  });
  pen.path("M26 32 C30 26 36 25 40 28", { stroke: "#ffffff", sop: 0.6, width: 3, cap: "round" });
}

/** A bobble hat, ribbed brim and a fluffy pompom, 120 × 120. */
function bobbleHat(pen: Pen): void {
  const random = artRandom(4);
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = 14 + random() * 4;
    pen.path(`M60 22 L${f(60 + Math.cos(a) * r)} ${f(22 + Math.sin(a) * r)}`, { stroke: "edge", width: 8, cap: "round" });
  }
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    pen.path(`M60 22 L${f(60 + Math.cos(a) * 14)} ${f(22 + Math.sin(a) * 14)}`, { stroke: "white", width: 5.4, cap: "round" });
  }
  pen.circle(60, 22, 12, { fill: "white" });
  pen.path("M18 92 C18 50 36 32 60 32 C84 32 102 50 102 92Z", { fill: "ink", stroke: "ink", width: 1.6 });
  pen.clip("M18 92 C18 50 36 32 60 32 C84 32 102 50 102 92Z", () => {
    pen.path("M0 58 H120 V72 H0Z", { fill: "cream" });
    for (let i = 0; i < 9; i += 1) pen.path(`M${f(14 + i * 11)} 65 l5 -5 l5 5 l-5 5Z`, { fill: "petal" });
  });
  pen.path("M12 90 H108 V108 C108 112 104 114 100 114 H20 C16 114 12 112 12 108Z", { fill: "petal", stroke: "petalDeep", width: 1.6 });
  for (let i = 0; i < 12; i += 1) pen.path(`M${f(18 + i * 7.6)} 94 V110`, { stroke: "petalDeep", sop: 0.4, width: 2.2, cap: "round" });
}

/** A little snowy pine, 80 × 120. */
function snowyPine(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  pen.path("M38 106 H42 V118 H38Z", { fill: "bark" });
  const tiers: [number, number][] = [[106, 36], [80, 28], [56, 20], [34, 13]];
  for (const [y, w] of tiers) {
    pen.path(`M${f(40 - w)} ${f(y)} L40 ${f(y - 34)} L${f(40 + w)} ${f(y)} Z`, { fill: "leaf", stroke: "leafDeep", width: 1.6, join: "round" });
    // Snow lying on the tier: a lumpy band along its foot.
    const points: Point[] = [];
    for (let i = 0; i <= 6; i += 1) {
      const x = 40 - w * 0.95 + (i / 6) * w * 1.9;
      points.push([x, y - 3 - random() * 4]);
    }
    pen.path(`${smoothPath(points, false, 1)} L${f(40 + w)} ${f(y + 2)} L${f(40 - w)} ${f(y + 2)} Z`, { fill: "white", stroke: "edge", width: 1 });
  }
  pen.path("M40 6 l2 5 l5 0 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 l5 0Z", { fill: "center" });
}

/** A snow drift along the foot of a page, 1200 × 220, a few small pines standing in it. */
function snowDrift(pen: Pen, seed = 3): void {
  const random = artRandom(seed);
  for (const [x, s] of [[110, 1.5], [196, 1.05], [1040, 1.4], [1120, 0.95], [620, 0.8]] as const) {
    pen.at(x - 40 * s, 150 - 118 * s, 0, () => snowyPine(pen, seed + x), s);
  }
  const ridge = (y: number, amp: number, s: number): Point[] => {
    const points: Point[] = [];
    for (let i = 0; i <= 12; i += 1) points.push([i * 100, y - Math.sin(i * 0.8 + s) * amp - random() * amp * 0.4]);
    return points;
  };
  pen.path(`${smoothPath(ridge(130, 26, 1), false, 1)} L1200 220 L0 220Z`, { fill: "sky", op: 0.85 });
  pen.path(`${smoothPath(ridge(162, 22, 3), false, 1)} L1200 220 L0 220Z`, { fill: "white", stroke: "edge", width: 2 });
}

/** A pine bough corner with berries and a pinecone, 400 box. */
function pineCorner(pen: Pen, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  const fan = [160, 195, 228, 258, 288, 318, 350, 25];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    bough(pen, 200 + Math.cos(radians) * 24, 200 + Math.sin(radians) * 24, 150 + random() * 60, a, seed + i, i % 2 ? "leaf" : "leafLight");
  });
  if (!gentle) {
    berryCluster(pen, 190, 186, 10);
    berryCluster(pen, 252, 230, 8);
    berryCluster(pen, 150, 236, 8);
  }
  // A pinecone tucked in, scales in rows.
  pen.at(232, 170, -30, () => {
    pen.ellipse(0, 0, 18, 28, { fill: "bark", stroke: "barkDeep", width: 1.6 });
    for (let row = -2; row <= 2; row += 1) pen.path(`M-16 ${row * 10} Q0 ${row * 10 + 8} 16 ${row * 10}`, { stroke: "barkDeep", width: 1.4, sop: 0.8 });
  });
  pen.at(210, 236, 20, () => knitFlake(pen, "blueDeep", "white"), 0.42);
  if (gentle) pen.at(150, 150, -10, () => knitFlake(pen, "blue", "white"), 0.3);
}

/** A pine wreath with berries and a cranberry bow at its foot, round (cx, cy) radius R. */
function pineWreath(pen: Pen, cx: number, cy: number, R: number, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  for (let i = 0; i < 44; i += 1) {
    const a = (i / 44) * 360;
    const radians = (a * Math.PI) / 180;
    bough(pen, cx + Math.cos(radians) * (R - 8), cy + Math.sin(radians) * (R - 8), 66 + random() * 14, a + 150, seed + i, i % 3 ? "leaf" : "leafLight");
    if (i % 2) bough(pen, cx + Math.cos(radians) * (R + 10), cy + Math.sin(radians) * (R + 10), 44 + random() * 10, a + 215, seed + i + 50, "leafDeep");
  }
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    if (Math.abs(a - Math.PI / 2) < 0.4) continue;
    if (gentle) pen.at(cx + Math.cos(a) * R - 12, cy + Math.sin(a) * R - 12, a * 30, () => knitFlake(pen, "blue", "white"), 0.24);
    else berryCluster(pen, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 7);
  }
  // The bow at the foot.
  pen.at(cx - 60, cy + R - 30, 0, () => {
    pen.path("M60 22 C40 -6 6 -4 6 18 C6 38 40 40 60 30Z M60 22 C80 -6 114 -4 114 18 C114 38 80 40 60 30Z", { fill: gentle ? "blue" : "petal", stroke: gentle ? "blueDeep" : "petalDeep", width: 1.8 });
    pen.path("M54 30 C46 50 40 64 30 76 L44 72 L48 82 C58 66 62 50 62 32Z M66 30 C74 50 80 64 90 76 L76 72 L72 82 C62 66 58 50 58 32Z", { fill: gentle ? "blue" : "petal", stroke: gentle ? "blueDeep" : "petalDeep", width: 1.6 });
    pen.ellipse(60, 26, 9, 8, { fill: gentle ? "blueDeep" : "petalDeep" });
  });
}

/** Snow falling: soft dots of several sizes over a 600 box. */
function snowfall(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 70; i += 1) {
    const x = 8 + random() * 584;
    const y = 8 + random() * 584;
    const r = 2 + random() * 4.5;
    pen.circle(x, y, r, { fill: i % 3 ? "sky" : "blue", op: i % 3 ? 0.9 : 0.45 });
  }
  for (let i = 0; i < 6; i += 1) pen.at(40 + random() * 520, 40 + random() * 520, random() * 60, () => knitFlake(pen, "sky", "white"), 0.16 + random() * 0.08);
}

/** Knitted stars and dots, for a page with no snow on it, 600 box. */
function starsAndDots(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 30; i += 1) {
    const x = 10 + random() * 580;
    const y = 10 + random() * 580;
    if (i % 3 === 0) {
      const r = 5 + random() * 4;
      pen.path(`M${f(x)} ${f(y - r)} L${f(x + r * 0.3)} ${f(y - r * 0.3)} L${f(x + r)} ${f(y)} L${f(x + r * 0.3)} ${f(y + r * 0.3)} L${f(x)} ${f(y + r)} L${f(x - r * 0.3)} ${f(y + r * 0.3)} L${f(x - r)} ${f(y)} L${f(x - r * 0.3)} ${f(y - r * 0.3)}Z`, { fill: i % 2 ? "center" : "petalLight", op: 0.8 });
    } else {
      pen.circle(x, y, 2.4 + random() * 2, { fill: i % 2 ? "sky" : "petalLight", op: 0.75 });
    }
  }
}

/** A string of knitted bunting for the top of a page, 600 × 110. */
function bunting(pen: Pen): void {
  pen.path("M0 14 C150 60 450 60 600 14", { stroke: "ink", sop: 0.6, width: 2 });
  const colors: Paint[] = ["petal", "cream", "blue", "leafLight", "petal", "cream", "blue"];
  for (let i = 0; i < 7; i += 1) {
    const t = (i + 0.5) / 7;
    const x = t * 600;
    const y = 14 + Math.sin(t * Math.PI) * 34;
    pen.at(x, y, (t - 0.5) * -24, () => {
      pen.path("M-26 0 L26 0 L0 44Z", { fill: colors[i]!, stroke: colors[i] === "cream" ? "edge" : "ink", sop: 0.35, width: 1.4, join: "round" });
      for (let r = 0; r < 3; r += 1) pen.path(`M${-14 + r * 7} 8 l3.5 6 l3.5 -6`, { stroke: colors[i] === "petal" ? "cream" : "petal", sop: 0.7, width: 1.6, cap: "round" });
    });
  }
}

/** A garland of felt stars and pom-poms on a string, hanging from the top of a page, 300 × 130. */
function starGarland(pen: Pen): void {
  pen.path("M0 8 C80 70 220 70 300 8", { stroke: "ink", sop: 0.55, width: 1.8 });
  const colors: Paint[] = ["petal", "center", "blue", "petal", "cream", "center", "blue"];
  for (let i = 0; i < 7; i += 1) {
    const t = (i + 0.5) / 7;
    const x = t * 300;
    const y = 8 + Math.sin(t * Math.PI) * 48;
    pen.path(`M${f(x)} ${f(y)} L${f(x)} ${f(y + 14)}`, { stroke: "ink", sop: 0.5, width: 1.2 });
    if (i % 2 === 0) {
      const r = 13;
      const cy = y + 26;
      let d = "";
      for (let k = 0; k < 10; k += 1) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r * 0.45 : r;
        d += `${k ? "L" : "M"}${f(x + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`;
      }
      pen.path(`${d}Z`, { fill: colors[i]!, stroke: colors[i] === "cream" ? "edge" : "ink", sop: 0.3, width: 1.2, join: "round" });
      pen.path(`${d}Z`, { stroke: "#ffffff", sop: 0.55, width: 0.9, dash: [1.4, 2] });
    } else {
      pen.circle(x, y + 22, 9, { fill: colors[i]!, stroke: colors[i] === "cream" ? "edge" : "ink", sop: 0.25, width: 1 });
      pen.circle(x - 3, y + 19, 2.4, { fill: "#ffffff", op: 0.5 });
    }
  }
}

/** A square knitted patch with a fair-isle star, its edge blanket-stitched, 100 box. */
function knitPatch(pen: Pen): void {
  pen.path("M12 12 H88 V88 H12Z", { fill: "cream", stroke: "edge", width: 1.4 });
  pen.clip("M12 12 H88 V88 H12Z", () => {
    for (let row = 0; row < 10; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const x = 14 + col * 8;
        const y = 16 + row * 8;
        pen.path(`M${x} ${y} l3 4 l3 -4`, { stroke: "edge", sop: 0.7, width: 1.1, cap: "round" });
      }
    }
  });
  const star = "M50 24 L55 43 L74 38 L60 50 L74 62 L55 57 L50 76 L45 57 L26 62 L40 50 L26 38 L45 43Z";
  pen.path(star, { fill: "petal", stroke: "petalDeep", sop: 0.6, width: 1.2, join: "round" });
  pen.circle(50, 50, 4, { fill: "cream" });
  for (const [x, y] of [[22, 22], [78, 22], [22, 78], [78, 78]] as const) pen.circle(x, y, 2.6, { fill: "blue" });
  pen.path("M12 12 H88 V88 H12Z", { stroke: "petalDeep", sop: 0.7, width: 1.6, dash: [3, 3.4] });
}

/* ------------------------------ the library ------------------------------ */

export const WINTER = {
  winterFlake: defineArt("winter-flake", 100, 100, (pen) => knitFlake(pen, "blueDeep", "white")),
  winterFlakeRed: defineArt("winter-flake-red", 100, 100, (pen) => knitFlake(pen, "petal", "cream")),
  winterMittens: defineArt("winter-mittens", 160, 130, (pen) => mittens(pen)),
  winterCocoa: defineArt("winter-cocoa", 120, 130, (pen) => cocoa(pen)),
  winterSled: defineArt("winter-sled", 160, 90, (pen) => sled(pen)),
  winterKnitHeart: defineArt("winter-knit-heart", 100, 100, (pen) => knitHeart(pen)),
  winterHat: defineArt("winter-hat", 120, 120, (pen) => bobbleHat(pen)),
  winterPine: defineArt("winter-pine", 80, 120, (pen) => snowyPine(pen, 3)),
  winterSprig: defineArt("winter-sprig", 100, 190, (pen) => {
    bough(pen, 50, 186, 170, 4, 5, "leaf");
    bough(pen, 50, 150, 70, -40, 6, "leafLight");
    berryCluster(pen, 40, 92, 7);
  }),
  winterCorner: defineArt("winter-corner", 400, 400, (pen) => pineCorner(pen, 3)),
  winterCornerB: defineArt("winter-corner-b", 400, 400, (pen) => pineCorner(pen, 11)),
  winterCornerGentle: defineArt("winter-corner-gentle", 400, 400, (pen) => pineCorner(pen, 7, true)),
  winterDrift: defineArt("winter-drift", 1200, 220, (pen) => snowDrift(pen, 3)),
  winterWreath: defineArt("winter-wreath", 600, 600, (pen) => pineWreath(pen, 300, 300, 248, 5)),
  winterWreathGentle: defineArt("winter-wreath-gentle", 600, 600, (pen) => pineWreath(pen, 300, 300, 248, 5, true)),
  winterSnowfall: defineArt("winter-snowfall", 600, 600, (pen) => snowfall(pen, 3)),
  winterSnowfallB: defineArt("winter-snowfall-b", 600, 600, (pen) => snowfall(pen, 19)),
  winterStars: defineArt("winter-stars", 600, 600, (pen) => starsAndDots(pen, 5)),
  winterBunting: defineArt("winter-bunting", 600, 110, (pen) => bunting(pen)),
  winterGarland: defineArt("winter-garland", 300, 130, (pen) => starGarland(pen)),
  winterPatch: defineArt("winter-patch", 100, 100, (pen) => knitPatch(pen)),
  winterWash: defineArt("winter-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "sky", 17, 0.55)),
  winterWashRose: defineArt("winter-wash-rose", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "petalLight", 23, 0.3)),
  winterCloud: defineArt("winter-cloud", 200, 110, (pen) => {
    pen.path(blob(100, 64, 84, 34, { seed: 5, wobble: 0.1 }), { fill: "white", stroke: "edge", width: 1.6 });
    pen.path(blob(76, 46, 40, 30, { seed: 6 }), { fill: "white" });
    pen.path(blob(124, 42, 34, 28, { seed: 7 }), { fill: "white" });
  }),
};
