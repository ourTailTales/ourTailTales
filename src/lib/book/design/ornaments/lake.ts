import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, blob, multiply, num, scale, smoothPath, translate, type Point } from "@/lib/book/design/paths";

/**
 * Lake Days: summers at the lake and down by the river. Dragonflies with
 * glassy wings, cattails and blue flag irises, water lilies on their pads, a
 * red canoe, a little dock with a lantern, a duck and her ducklings, a frog
 * on a pad, a jumping fish, a bobber, river pebbles, ripples — and a felt
 * camp pennant to write a place on.
 *
 * Original vector drawings for this book. Roles keep their meanings: `sea`
 * and `seaDeep` are the water, `sky` a dragonfly's wing, `leaf` the reeds and
 * pads, `bark` the cattails and the dock, `autumn` the canoe's red paint,
 * `lilac` the iris, `sun` the sun and the ducklings. A Garden Party book's
 * lake chapter draws the same pieces in blush and sage.
 */

const f = num;

function inset(pen: Pen, x: number, y: number, s: number, dx: number, dy: number, body: () => void): void {
  pen.with(multiply(translate(x + dx, y + dy), multiply(scale(s), translate(-x, -y))), body);
}

/* ------------------------------ water ------------------------------ */

/** Rings spreading on still water, flattened by the angle we see them at. */
export function ripples(pen: Pen, cx: number, cy: number, r: number, rings = 3, color: Paint = "seaDeep"): void {
  for (let k = 0; k < rings; k += 1) {
    const rr = r * (0.4 + (k / Math.max(1, rings - 1)) * 0.6);
    pen.ellipse(cx, cy, rr, rr * 0.28, { stroke: color, sop: 0.6 - k * 0.15, width: Math.max(1.4, r * 0.05), cap: "round" });
  }
}

/** A short lit stroke on the water. */
function glint(pen: Pen, x: number, y: number, w: number, color: Paint = "#ffffff", op = 0.85): void {
  pen.path(`M${f(x - w / 2)} ${f(y)} L${f(x + w / 2)} ${f(y)}`, { stroke: color, sop: op, width: Math.max(1.6, w * 0.12), cap: "round" });
}

/* ------------------------------ reeds and flowers ------------------------------ */

/** A reed blade growing up from (x, y). */
export function blade(pen: Pen, x: number, y: number, h: number, lean: number, width: number, color: Paint = "leaf"): void {
  const tipX = x + lean;
  const tipY = y - h;
  const d = `M${f(x - width)} ${f(y)} C${f(x - width)} ${f(y - h * 0.5)} ${f(x + lean * 0.4)} ${f(y - h * 0.85)} ${f(tipX)} ${f(tipY)} C${f(x + lean * 0.4 + width * 1.3)} ${f(y - h * 0.8)} ${f(x + width)} ${f(y - h * 0.45)} ${f(x + width)} ${f(y)}Z`;
  pen.path(d, { fill: color, op: 0.92 });
  pen.path(`M${f(x)} ${f(y)} C${f(x)} ${f(y - h * 0.5)} ${f(x + lean * 0.35)} ${f(y - h * 0.8)} ${f(tipX)} ${f(tipY)}`, {
    stroke: "leafDeep",
    sop: 0.35,
    width: 1.2,
  });
}

/** A cattail: a stem, the velvet brown head two-thirds up and its thin spike. */
export function cattail(pen: Pen, x: number, y: number, h: number, lean: number): void {
  pen.path(`M${f(x)} ${f(y)} C${f(x)} ${f(y - h * 0.5)} ${f(x + lean * 0.5)} ${f(y - h * 0.8)} ${f(x + lean)} ${f(y - h)}`, {
    stroke: "stem",
    width: 2.6,
    cap: "round",
  });
  const hx = x + lean * 0.78;
  const hy = y - h * 0.8;
  const angle = (Math.atan2(lean * 0.3, h * 0.25) * 180) / Math.PI;
  pen.at(hx, hy, angle, () => {
    const length = h * 0.2;
    const w = Math.max(4, h * 0.035);
    pen.path(`M0 ${f(-length)} C${f(w)} ${f(-length)} ${f(w * 1.1)} ${f(-length * 0.7)} ${f(w * 1.1)} 0 C${f(w * 1.1)} ${f(length * 0.7)} ${f(w)} ${f(length)} 0 ${f(length)} C${f(-w)} ${f(length)} ${f(-w * 1.1)} ${f(length * 0.7)} ${f(-w * 1.1)} 0 C${f(-w * 1.1)} ${f(-length * 0.7)} ${f(-w)} ${f(-length)} 0 ${f(-length)}Z`, {
      fill: "bark",
    });
    pen.path(`M${f(w * 0.45)} ${f(length * 0.75)} C${f(w * 0.9)} ${f(length * 0.3)} ${f(w * 0.9)} ${f(-length * 0.3)} ${f(w * 0.45)} ${f(-length * 0.75)}`, {
      stroke: "barkDeep",
      sop: 0.45,
      width: w * 0.5,
      cap: "round",
    });
    pen.path(`M${f(-w * 0.5)} ${f(-length * 0.6)} L${f(-w * 0.5)} ${f(length * 0.1)}`, { stroke: "#ffffff", sop: 0.4, width: w * 0.35, cap: "round" });
  });
}

/** One pointed petal, up from (0, 0). */
function petalPath(length: number, width: number): string {
  return `M0 0 C${f(-width)} ${f(-length * 0.3)} ${f(-width * 0.9)} ${f(-length * 0.85)} 0 ${f(-length)} C${f(width * 0.9)} ${f(-length * 0.85)} ${f(width)} ${f(-length * 0.3)} 0 0Z`;
}

/** A water lily seen a little from the side: a flattened ring of petals, a cup of upright ones, a golden heart. */
export function waterLily(pen: Pen, cx: number, cy: number, R: number, seed = 1): void {
  const random = artRandom(seed);
  pen.at(cx, cy, 0, () => {
    for (let i = 0; i < 10; i += 1) {
      const a = i * 36 + random() * 8;
      pen.at(0, 0, a, () => pen.path(petalPath(R, R * 0.3), { fill: i % 2 ? "petalLight" : "white", stroke: "petal", sop: 0.7, width: 1.4 }));
    }
  }, 1, 0.5);
  for (const a of [-62, 62, -34, 34, 0]) {
    pen.at(cx, cy + R * 0.05, a, () => {
      pen.path(petalPath(R * 0.82, R * 0.26), { fill: Math.abs(a) > 40 ? "petal" : "petalLight", stroke: "petalDeep", sop: 0.55, width: 1.4 });
      pen.path(`M0 ${f(-R * 0.1)} L0 ${f(-R * 0.6)}`, { stroke: "#ffffff", sop: 0.55, width: 1.4, cap: "round" });
    });
  }
  pen.ellipse(cx, cy - R * 0.02, R * 0.2, R * 0.1, { fill: "center" });
  for (let i = 0; i < 7; i += 1) {
    const x = cx - R * 0.15 + (i * R * 0.3) / 6;
    pen.path(`M${f(x)} ${f(cy - R * 0.02)} L${f(x + (i - 3) * R * 0.012)} ${f(cy - R * 0.2)}`, { stroke: "centerDeep", width: 1.6, cap: "round" });
    pen.circle(x + (i - 3) * R * 0.012, cy - R * 0.2, 1.8, { fill: "center" });
  }
}

/** A lily pad: a disc with a notch to its middle, veined, flattened to lie on the water. */
export function lilyPad(pen: Pen, cx: number, cy: number, R: number, notch = 20, color: Paint = "leaf"): void {
  pen.at(cx, cy, 0, () => {
    const a0 = ((notch - 14) * Math.PI) / 180;
    const a1 = ((notch + 14) * Math.PI) / 180;
    const d = `M0 0 L${f(Math.cos(a1) * R)} ${f(Math.sin(a1) * R)} A${R} ${R} 0 1 1 ${f(Math.cos(a0) * R)} ${f(Math.sin(a0) * R)}Z`;
    pen.path(d, { fill: "leafDeep", op: 0.9 });
    inset(pen, 0, 0, 0.93, -R * 0.02, -R * 0.05, () => pen.path(d, { fill: color }));
    for (let k = 0; k < 9; k += 1) {
      const a = ((notch + 30 + k * 34) * Math.PI) / 180;
      pen.path(`M0 0 L${f(Math.cos(a) * R * 0.85)} ${f(Math.sin(a) * R * 0.85)}`, { stroke: "leafDeep", sop: 0.35, width: 1.6, cap: "round" });
    }
    pen.path(`M${f(-R * 0.75)} ${f(-R * 0.3)} A${f(R * 0.8)} ${f(R * 0.8)} 0 0 1 ${f(-R * 0.2)} ${f(-R * 0.78)}`, { stroke: "#ffffff", sop: 0.45, width: R * 0.07, cap: "round" });
    pen.path(d, { stroke: "leafDeep", sop: 0.5, width: 1.6, join: "round" });
  }, 1, 0.5);
}

/** A blue flag iris on its stem, among sword leaves, in a 100 × 180 box. */
export function iris(pen: Pen, x = 50, y = 178, h = 130, seed = 1): void {
  const random = artRandom(seed);
  blade(pen, x - 6, y, h * 0.85, -26, 6, "leaf");
  blade(pen, x + 8, y, h * 0.72, 22, 5, "leafLight");
  pen.path(`M${x} ${y} C${x + 2} ${y - h * 0.5} ${x - 2} ${y - h * 0.8} ${x} ${f(y - h)}`, { stroke: "leafDeep", width: 3, cap: "round" });
  blade(pen, x + 2, y, h * 0.5, -6, 4.5, "leafDeep");
  const fx = x;
  const fy = y - h;
  for (const a of [-36, 36, 0]) {
    pen.at(fx, fy, a, () => {
      pen.path(petalPath(h * 0.24, h * 0.07), { fill: "lilac", stroke: "lilacDeep", sop: 0.6, width: 1.4 });
      pen.path(`M0 ${f(-h * 0.04)} L0 ${f(-h * 0.19)}`, { stroke: "lilacDeep", sop: 0.45, width: 1.2, cap: "round" });
    });
  }
  for (const a of [128, 232, 180]) {
    pen.at(fx, fy + h * 0.02, a, () => {
      const length = h * (a === 180 ? 0.26 : 0.28) * (0.95 + random() * 0.1);
      pen.path(petalPath(length, h * 0.1), { fill: "lilacDeep", stroke: "lilacDeep", width: 1.2, op: 0.92 });
      pen.ellipse(0, -length * 0.3, h * 0.03, length * 0.18, { fill: "white", op: 0.9 });
      pen.ellipse(0, -length * 0.26, h * 0.016, length * 0.1, { fill: "center" });
      for (const side of [-1, 1]) pen.path(`M0 ${f(-length * 0.45)} Q${f(side * h * 0.04)} ${f(-length * 0.7)} ${f(side * h * 0.02)} ${f(-length * 0.9)}`, { stroke: "#ffffff", sop: 0.45, width: 1.1 });
    });
  }
  pen.ellipse(fx, fy + h * 0.04, h * 0.03, h * 0.05, { fill: "leafDeep" });
}

/* ------------------------------ creatures ------------------------------ */

/** A dragonfly, facing up, in a 100 box: glassy veined wings, big eyes, a segmented tail. */
export function dragonfly(pen: Pen, body: Paint = "seaDeep", band: Paint = "sea"): void {
  for (const [cx, cy, rx, ry, a] of [
    [28, 37, 25, 7.5, -10],
    [72, 37, 25, 7.5, 10],
    [31, 49, 21, 6.5, 16],
    [69, 49, 21, 6.5, -16],
  ] as const) {
    pen.ellipse(cx, cy, rx, ry, { fill: "sky", op: 0.8, stroke: "blueDeep", sop: 0.55, width: 1.3 }, a);
    pen.with(multiply(translate(cx, cy), multiply([Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), -Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0, 0], translate(-cx, -cy))), () => {
      pen.path(`M${f(cx - rx * 0.85)} ${f(cy)} L${f(cx + rx * 0.85)} ${f(cy)}`, { stroke: "blueDeep", sop: 0.35, width: 1 });
      for (const t of [-0.5, -0.1, 0.3, 0.65]) {
        pen.path(`M${f(cx + rx * t)} ${f(cy - ry * 0.75)} L${f(cx + rx * t + 2)} ${f(cy + ry * 0.75)}`, { stroke: "blueDeep", sop: 0.22, width: 0.9 });
      }
      pen.path(`M${f(cx - rx * 0.55)} ${f(cy - ry * 0.35)} L${f(cx - rx * 0.1)} ${f(cy - ry * 0.45)}`, { stroke: "#ffffff", sop: 0.85, width: 1.8, cap: "round" });
    });
  }
  for (let i = 0; i < 9; i += 1) {
    const y = 49 + i * 5.2;
    const r = 3.6 - i * 0.18;
    pen.ellipse(50, y, r, 3.2, { fill: i % 2 ? band : body });
  }
  pen.path("M48.6 50 L48.6 86", { stroke: "#ffffff", sop: 0.35, width: 1.2, cap: "round" });
  pen.ellipse(50, 38, 5.6, 8.5, { fill: body });
  pen.path("M48 32 L48 42", { stroke: "#ffffff", sop: 0.45, width: 1.6, cap: "round" });
  pen.circle(45.5, 24, 5, { fill: "blue", stroke: body, width: 1.4 });
  pen.circle(54.5, 24, 5, { fill: "blue", stroke: body, width: 1.4 });
  pen.circle(44.2, 22.6, 1.6, { fill: "#ffffff" });
  pen.circle(53.2, 22.6, 1.6, { fill: "#ffffff" });
}

/** A duck afloat, `s` long, facing right; ripples where she meets the water. */
export function duck(pen: Pen, x: number, y: number, s: number, colors: { body: Paint; wing: Paint; beak: Paint }): void {
  pen.at(x, y, 0, () => {
    const body = smoothPath(
      [[-1, -0.36], [-0.78, 0.1], [-0.2, 0.36], [0.5, 0.32], [0.86, 0.02], [0.72, -0.3], [0.2, -0.32], [-0.5, -0.24]].map(([px, py]) => [px * s * 0.5, py * s * 0.5] as Point),
      true,
      1,
    );
    pen.path(body, { fill: colors.wing });
    inset(pen, 0, 0, 0.92, -s * 0.01, -s * 0.025, () => pen.path(body, { fill: colors.body }));
    pen.path(body, { stroke: "goldDeep", sop: 0.35, width: Math.max(1.2, s * 0.015), join: "round" });
    pen.path(
      `M${f(-s * 0.22)} ${f(-s * 0.02)} C${f(-s * 0.05)} ${f(-s * 0.08)} ${f(s * 0.18)} ${f(-s * 0.04)} ${f(s * 0.2)} ${f(s * 0.06)} C${f(s * 0.05)} ${f(s * 0.12)} ${f(-s * 0.14)} ${f(s * 0.08)} ${f(-s * 0.22)} ${f(-s * 0.02)}Z`,
      { fill: colors.wing, stroke: "goldDeep", sop: 0.3, width: 1 },
    );
    const hx = s * 0.3;
    const hy = -s * 0.24;
    const hr = s * 0.16;
    pen.path(`M${f(hx - hr * 0.8)} ${f(hy + hr * 0.4)} C${f(hx - hr * 0.6)} ${f(hy + hr * 1.4)} ${f(hx + hr * 0.9)} ${f(hy + hr * 1.6)} ${f(hx + hr * 0.9)} ${f(hy + hr * 0.3)}Z`, { fill: colors.body });
    pen.ellipse(hx + hr * 1.15, hy + hr * 0.15, hr * 0.5, hr * 0.26, { fill: colors.beak, stroke: "autumnDeep", sop: 0.35, width: 1 });
    pen.circle(hx, hy, hr, { fill: colors.body, stroke: "goldDeep", sop: 0.35, width: Math.max(1.2, s * 0.015) });
    pen.circle(hx + hr * 0.3, hy - hr * 0.2, hr * 0.17, { fill: "ink" });
    pen.circle(hx + hr * 0.25, hy - hr * 0.27, hr * 0.06, { fill: "#ffffff" });
    pen.ellipse(hx + hr * 0.1, hy + hr * 0.4, hr * 0.22, hr * 0.14, { fill: "petal", op: 0.65 });
    pen.path(`M${f(hx - hr * 0.6)} ${f(hy - hr * 0.55)} A${f(hr * 0.8)} ${f(hr * 0.8)} 0 0 1 ${f(hx - hr * 0.05)} ${f(hy - hr * 0.85)}`, { stroke: "#ffffff", sop: 0.7, width: Math.max(1.2, s * 0.02), cap: "round" });
  });
  pen.path(`M${f(x - s * 0.55)} ${f(y + s * 0.16)} q${f(s * 0.14)} ${f(-s * 0.06)} ${f(s * 0.28)} 0 t${f(s * 0.28)} 0 t${f(s * 0.28)} 0 t${f(s * 0.28)} 0`, {
    stroke: "seaDeep",
    sop: 0.6,
    width: Math.max(1.6, s * 0.03),
    cap: "round",
  });
}

/** A frog on a lily pad, in a 100 box. */
export function frog(pen: Pen): void {
  lilyPad(pen, 50, 86, 44, 300, "leafLight");
  pen.ellipse(22, 74, 13, 8, { fill: "leaf", stroke: "leafDeep", sop: 0.5, width: 1.4 }, -20);
  pen.ellipse(78, 74, 13, 8, { fill: "leaf", stroke: "leafDeep", sop: 0.5, width: 1.4 }, 20);
  const body = "M24 80 C18 60 28 40 50 40 C72 40 82 60 76 80 C68 86 32 86 24 80Z";
  pen.path(body, { fill: "leafDeep", op: 0.85 });
  inset(pen, 50, 62, 0.94, -1, -2, () => pen.path(body, { fill: "leaf" }));
  pen.ellipse(50, 70, 16, 12, { fill: "leafLight" });
  pen.path(body, { stroke: "leafDeep", sop: 0.55, width: 1.6, join: "round" });
  for (const x of [37, 63]) {
    pen.circle(x, 38, 11, { fill: "leaf", stroke: "leafDeep", sop: 0.55, width: 1.6 });
    pen.circle(x, 37, 7.5, { fill: "white" });
    pen.circle(x + 1, 38, 4.2, { fill: "ink" });
    pen.circle(x - 0.6, 36, 1.6, { fill: "#ffffff" });
  }
  pen.path("M40 55 Q50 62 60 55", { stroke: "leafDeep", width: 2, cap: "round" });
  pen.ellipse(32, 54, 5, 3, { fill: "petal", op: 0.7 });
  pen.ellipse(68, 54, 5, 3, { fill: "petal", op: 0.7 });
  for (const x of [38, 62]) {
    pen.ellipse(x, 82, 6, 4, { fill: "leaf", stroke: "leafDeep", sop: 0.5, width: 1.2 });
    for (const dx of [-4, 0, 4]) pen.circle(x + dx, 85.5, 1.8, { fill: "leafDeep", op: 0.7 });
  }
  pen.path("M30 48 C34 44 40 42 46 42", { stroke: "#ffffff", sop: 0.5, width: 2, cap: "round" });
}

/** A little sunfish leaping, droplets flying, rings on the water below, 120 × 100. */
export function fish(pen: Pen): void {
  ripples(pen, 46, 88, 34, 3);
  pen.at(62, 46, -28, () => {
    pen.path("M-30 0 L-44 -12 C-42 -4 -42 4 -44 12Z", { fill: "petal", stroke: "petalDeep", sop: 0.5, width: 1.4, join: "round" });
    pen.path("M-6 -15 C0 -26 12 -24 16 -14Z", { fill: "petal", stroke: "petalDeep", sop: 0.5, width: 1.2 });
    const body = "M-32 0 C-24 -18 6 -22 22 -12 C30 -6 32 0 30 4 C24 14 0 20 -18 12 C-26 8 -30 4 -32 0Z";
    pen.path(body, { fill: "seaDeep" });
    pen.path("M-26 4 C-14 14 10 16 28 4 C20 14 0 20 -18 12Z", { fill: "sun", op: 0.9 });
    for (const x of [-14, -4, 6]) pen.path(`M${x} -14 Q${x + 3} -4 ${x} 8`, { stroke: "sea", sop: 0.7, width: 2.4, cap: "round" });
    pen.path("M-20 -6 C-12 -14 4 -16 12 -14", { stroke: "#ffffff", sop: 0.55, width: 2, cap: "round" });
    pen.path(body, { stroke: "ink", sop: 0.3, width: 1.4 });
    pen.circle(19, -4, 4, { fill: "white" });
    pen.circle(20, -4, 2.2, { fill: "ink" });
    pen.path("M28 4 q-3 2 -6 1", { stroke: "ink", sop: 0.6, width: 1.4, cap: "round" });
    pen.path("M-4 6 C-2 12 4 14 8 12Z", { fill: "petal", op: 0.85 });
  });
  for (const [x, y, r] of [[24, 70, 3.4], [16, 60, 2.4], [92, 70, 3], [100, 60, 2]] as const) {
    pen.path(`M${x} ${f(y - r * 1.6)} C${f(x + r)} ${f(y - r * 0.4)} ${f(x + r)} ${f(y + r)} ${x} ${f(y + r)} C${f(x - r)} ${f(y + r)} ${f(x - r)} ${f(y - r * 0.4)} ${x} ${f(y - r * 1.6)}Z`, { fill: "sea" });
  }
}

/** A red-and-white bobber floating, 60 × 80. */
export function bobber(pen: Pen): void {
  ripples(pen, 30, 66, 28, 3);
  pen.path("M30 6 L30 24", { stroke: "ink", width: 2.4, cap: "round" });
  pen.path("M10 40 A20 20 0 0 1 50 40Z", { fill: "autumn" });
  pen.path("M10 40 A20 20 0 0 0 50 40Z", { fill: "white" });
  pen.path("M10 40 H50", { stroke: "ink", sop: 0.35, width: 2.6 });
  pen.circle(30, 40, 20, { stroke: "autumnDeep", sop: 0.6, width: 1.6 });
  pen.path("M17 30 A15 15 0 0 1 26 23", { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
  pen.path("M10 56 Q30 62 50 56", { stroke: "sea", width: 3, cap: "round" });
}

/* ------------------------------ things on the water ------------------------------ */

/** A red wooden canoe with a little painted heart, its paddle resting in it, 200 × 100. */
export function canoe(pen: Pen): void {
  pen.path("M152 62 L122 8", { stroke: "barkDeep", width: 4, cap: "round" });
  pen.ellipse(118, 6, 7, 15, { fill: "bark", stroke: "barkDeep", width: 1.6 }, -30);
  const hull = "M6 30 C10 34 14 40 22 42 C60 50 140 50 178 42 C186 40 190 34 194 30 C192 46 180 60 160 66 C130 74 70 74 40 66 C20 60 8 46 6 30Z";
  pen.path(hull, { fill: "autumnDeep" });
  inset(pen, 100, 52, 0.95, 0, -2, () => pen.path(hull, { fill: "autumn" }));
  pen.path("M22 42 C60 50 140 50 178 42", { stroke: "cream", width: 4, cap: "round" });
  pen.path("M24 47 C60 55 140 55 176 47", { stroke: "barkDeep", sop: 0.45, width: 1.6, cap: "round" });
  pen.path("M30 56 C70 62 130 62 170 56", { stroke: "#ffffff", sop: 0.35, width: 2.6, cap: "round" });
  pen.path("M170 50 C162 44 154 50 160 56 C162 58 166 60 168 61 C170 60 174 58 176 56 C182 50 176 44 170 50Z", { fill: "cream", op: 0.95 });
  pen.path(hull, { stroke: "autumnDeep", width: 1.8, join: "round" });
  for (const [x, w] of [[100, 150], [96, 110], [104, 70]] as const) {
    pen.path(`M${x - w / 2} ${82 + (150 - w) / 10} H${x + w / 2}`, { stroke: "seaDeep", sop: 0.35 + (150 - w) / 300, width: 2.4, cap: "round" });
  }
}

/** The lake from the shore: far pines, a little dock with a lantern, cattails, lily pads and the sun — 400 × 260. */
export function dockHero(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  pen.circle(312, 62, 44, { fill: "sun", op: 0.2 });
  pen.circle(312, 62, 28, { fill: "sun" });
  pen.path("M298 52 A16 16 0 0 1 312 42", { stroke: "#ffffff", sop: 0.6, width: 3, cap: "round" });
  pen.path("M0 122 C50 98 110 104 160 114 C220 94 300 98 400 112 V132 H0Z", { fill: "leafLight", op: 0.85 });
  for (let i = 0; i < 9; i += 1) {
    const x = 18 + i * 44 + random() * 16;
    const h = 22 + random() * 18;
    const base = 122 - (i > 3 && i < 7 ? 6 : 0);
    pen.path(`M${f(x)} ${f(base - h)} L${f(x + h * 0.32)} ${f(base)} L${f(x - h * 0.32)} ${f(base)}Z`, { fill: i % 2 ? "leaf" : "leafDeep", op: 0.85 });
  }
  pen.path("M-6 128 H406 V266 H-6Z", { fill: "sea", op: 0.55 });
  pen.path("M-6 200 H406 V266 H-6Z", { fill: "seaDeep", op: 0.18 });
  for (let i = 0; i < 6; i += 1) pen.path(`M312 ${136 + i * 9} h${-26 + i * 4} M312 ${136 + i * 9} h${26 - i * 4}`, { stroke: "sun", sop: 0.75 - i * 0.1, width: 3, cap: "round" });
  for (let i = 0; i < 12; i += 1) glint(pen, 30 + random() * 340, 150 + random() * 100, 12 + random() * 22);
  // The dock, running out from the right into the lake.
  for (const x of [176, 246, 316, 386]) {
    pen.path(`M${x - 5} 176 V226 H${x + 5} V176Z`, { fill: "barkDeep" });
    pen.path(`M${x - 8} 236 q4 -3 8 0 t8 0 M${x - 6} 246 q3 -2 6 0 t6 0`, { stroke: "barkDeep", sop: 0.4, width: 2, cap: "round" });
  }
  pen.path("M150 176 L406 156 L406 178 L156 192Z", { fill: "bark" });
  pen.path("M156 192 L406 178 L406 188 L158 202Z", { fill: "barkDeep" });
  for (let i = 1; i < 9; i += 1) {
    const x = 150 + i * 30;
    pen.path(`M${x} ${f(176 - i * 2.3)} L${x + 4} ${f(192 - i * 1.7)}`, { stroke: "barkDeep", sop: 0.45, width: 1.6 });
  }
  pen.path("M156 178 L404 158", { stroke: "#ffffff", sop: 0.3, width: 2 });
  pen.path("M164 184 V112", { stroke: "barkDeep", width: 4, cap: "round" });
  pen.path("M164 112 h12", { stroke: "barkDeep", width: 3, cap: "round" });
  pen.circle(176, 128, 18, { fill: "sun", op: 0.3 });
  pen.path("M170 118 h12 l2 18 h-16Z", { fill: "sun", stroke: "barkDeep", width: 2, join: "round" });
  pen.path("M168 116 h16 M168 138 h16", { stroke: "barkDeep", width: 2.6, cap: "round" });
  pen.path("M176 112 V116", { stroke: "barkDeep", width: 2 });
  lilyPad(pen, 96, 232, 26, 340);
  lilyPad(pen, 130, 248, 18, 200, "leafLight");
  waterLily(pen, 96, 226, 16, 4);
  for (let i = 0; i < 7; i += 1) blade(pen, 6 + i * 10, 214, 70 + random() * 50, (random() - 0.4) * 30, 3.5, i % 2 ? "leaf" : "leafDeep");
  cattail(pen, 22, 214, 118, -10);
  cattail(pen, 44, 214, 100, 12);
  cattail(pen, 64, 214, 84, 20);
  ripples(pen, 96, 236, 46, 2);
}

/* ------------------------------ arrangements ------------------------------ */

/** Cattails, reeds and an iris growing up from the foot of a page, 160 × 240. */
export function cattails(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 9; i += 1) {
    blade(pen, 24 + i * 13 + random() * 4, 238, 120 + random() * 90, (random() - 0.45) * 60, 4 + random() * 2, i % 3 === 0 ? "leafDeep" : i % 3 === 1 ? "leaf" : "leafLight");
  }
  cattail(pen, 56, 238, 210, -18);
  cattail(pen, 82, 238, 186, 10);
  cattail(pen, 108, 238, 150, 26);
  pen.path("M0 238 q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0", { stroke: "seaDeep", sop: 0.5, width: 2.4, cap: "round" });
}

/** A corner of the lake, 400 box: pads and a lily in the middle, reeds, cattails and irises fanning out. */
export function lakeCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  for (let a = 0; a < 360; a += 20) {
    const radians = ((a - 90) * Math.PI) / 180;
    pen.at(200 + Math.cos(radians) * 30, 200 + Math.sin(radians) * 30, a + (random() - 0.5) * 10, () => {
      blade(pen, -5, 0, 120 + random() * 70, (random() - 0.5) * 50, 8, a % 40 ? "leaf" : "leafLight");
      if (a % 60 === 0) blade(pen, 6, 0, 90 + random() * 40, 20, 7, "leafDeep");
    });
  }
  const fan = [150, 200, 250, 300, 350, 40];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 40;
    const y = 200 + Math.sin(radians) * 40;
    pen.at(x, y, a, () => {
      if (i % 2 === 0) {
        cattail(pen, -6, 0, 180 + random() * 30, -12);
        cattail(pen, 8, 0, 150 + random() * 30, 14);
      } else iris(pen, 0, 0, 150 + random() * 20, seed + i);
    });
  });
  lilyPad(pen, 196, 210, 80, 30);
  lilyPad(pen, 280, 168, 46, 250, "leafLight");
  lilyPad(pen, 130, 262, 40, 120, "leafLight");
  waterLily(pen, 196, 196, 50, seed + 3);
  if (!memorial) waterLily(pen, 284, 160, 28, seed + 4);
  ripples(pen, 210, 240, 120, 3);
  if (!memorial) {
    pen.at(110, 120, -40, () => dragonfly(pen), 0.7);
  }
}

/** Reeds, pads, irises and lilies round a circle of radius 252 in a 600 box, a gap at the lower right. */
export function lakeWreath(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const R = 252;
  const inGap = (a: number) => {
    const norm = ((a % 360) + 360) % 360;
    return norm > 22 && norm < 70;
  };
  const point = (a: number, r = R): Point => [300 + Math.cos((a * Math.PI) / 180) * r, 300 + Math.sin((a * Math.PI) / 180) * r];
  for (let a = 74; a < 74 + 360; a += 6) {
    if (inGap(a) || inGap(a + 4)) continue;
    const [x, y] = point(a, R + (random() - 0.5) * 8);
    const out = a + 90 + (Math.round(a / 6) % 2 ? 36 : -36) * (memorial ? 0.8 : 1);
    pen.at(x, y, out, () => blade(pen, 0, 0, 60 + random() * 30, (Math.round(a / 6) % 2 ? 1 : -1) * (6 + random() * 14), 7.5, random() < 0.5 ? "leaf" : "leafLight"));
  }
  for (const a of [150, 250, 330]) {
    const [x, y] = point(a);
    pen.at(x, y, a + 90 + 40, () => cattail(pen, 0, 0, 90, 6));
  }
  for (const [a, r] of [[195, 58], [290, 46], [110, 46], [6, 40], [250, 34], [150, 36], [338, 34]] as const) {
    if (inGap(a)) continue;
    const [x, y] = point(a);
    lilyPad(pen, x, y, r, a * 2, Math.round(a) % 2 ? "leafLight" : "leaf");
  }
  for (const [a, r] of [[200, 42], [118, 32], [2, 28], [292, 30], ...(memorial ? [[150, 26]] : [])] as const) {
    const [x, y] = point(a);
    waterLily(pen, x, y - r * 0.2, r, seed + a);
  }
  for (const a of [236, 160, 340]) {
    const [x, y] = point(a);
    pen.at(x, y, a + 90 + 60, () => iris(pen, 0, 0, 110, seed + a));
  }
  if (!memorial) {
    const [x, y] = point(272, R + 40);
    pen.at(x, y, 20, () => dragonfly(pen), 0.62);
  }
}

/** A long band of still water with lit strokes and reflections, 1200 × 200, for a page's foot. */
export function waterBand(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  pen.path("M-10 40 C200 30 420 52 640 40 S1000 30 1210 42 V210 H-10Z", { fill: "sea", op: 0.5 });
  pen.path("M-10 110 C220 100 480 120 700 108 S1040 100 1210 112 V210 H-10Z", { fill: "seaDeep", op: 0.2 });
  pen.path("M-10 40 C200 30 420 52 640 40 S1000 30 1210 42", { stroke: "seaDeep", sop: 0.45, width: 3, cap: "round" });
  for (let i = 0; i < 40; i += 1) {
    const x = random() * 1200;
    const y = 58 + random() * 130;
    glint(pen, x, y, 18 + random() * 60, random() < 0.6 ? "#ffffff" : "seaDeep", random() < 0.6 ? 0.85 : 0.4);
  }
  for (let i = 0; i < 4; i += 1) ripples(pen, 120 + i * 300 + random() * 80, 90 + random() * 70, 40 + random() * 20, 2, "seaDeep");
}

/** The sun low over the water, its reflection breaking into strokes, 200 × 140. */
export function sunOverWater(pen: Pen): void {
  for (let i = 0; i < 9; i += 1) {
    const a = Math.PI + (i + 0.5) * (Math.PI / 9);
    pen.path(`M${f(100 + Math.cos(a) * 52)} ${f(78 + Math.sin(a) * 52)} L${f(100 + Math.cos(a) * 70)} ${f(78 + Math.sin(a) * 70)}`, { stroke: "gold", width: 4, cap: "round" });
  }
  pen.path("M56 78 A44 44 0 0 1 144 78Z", { fill: "sun" });
  pen.path("M70 64 A32 32 0 0 1 92 44", { stroke: "#ffffff", sop: 0.6, width: 4, cap: "round" });
  pen.path("M10 80 H190", { stroke: "seaDeep", width: 3, cap: "round" });
  for (let i = 0; i < 6; i += 1) {
    const w = 80 - i * 12;
    pen.path(`M${f(100 - w / 2)} ${90 + i * 9} H${f(100 + w / 2)}`, { stroke: i % 2 ? "gold" : "sun", width: 4, cap: "round", dash: [w * 0.3, 6] });
  }
  pen.path("M16 96 h30 M150 104 h34 M24 116 h22", { stroke: "sea", width: 3, cap: "round" });
}

/* ------------------------------ paper things ------------------------------ */

/** A felt camp pennant, stitched round, its words set by the design, 230 × 110. */
export function pennant(pen: Pen): void {
  const d = "M30 8 L214 50 Q222 55 214 60 L30 102Z";
  pen.at(2, 3, 0, () => pen.path(d, { fill: "#28323c", op: 0.12 }));
  pen.path(d, { fill: "leaf" });
  pen.path("M40 20 L200 55 L40 90Z", { stroke: "cream", width: 2, dash: [6, 5], join: "round" });
  pen.path("M8 6 H34 V104 H8Z", { fill: "cream", stroke: "bark", width: 1.6 });
  for (const y of [22, 88]) {
    pen.circle(20, y, 4.2, { fill: "paper", stroke: "bark", width: 1.6 });
    pen.path(`M20 ${y} C10 ${y - 10} 2 ${y - 4} 0 ${y - 14}`, { stroke: "bark", width: 1.6, cap: "round" });
  }
  pen.path("M190 62 q4 -3 8 0 t8 0", { stroke: "cream", width: 2, cap: "round" });
}

/** A strip of sage washi tape printed with little ripples, ends torn, 240 × 60. */
export function rippleTape(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const edge = (x: number, from: number, to: number) => {
    const out: string[] = [];
    const step = from < to ? 5 : -5;
    for (let y = from; step > 0 ? y <= to : y >= to; y += step) out.push(`L${f(x + (random() - 0.5) * 6)} ${y}`);
    return out.join(" ");
  };
  pen.path(`M14 12 L226 12 ${edge(226, 12, 48)} L14 48 ${edge(14, 48, 12)}Z`, { fill: "leafLight", op: 0.9 });
  for (let i = 0; i < 9; i += 1) {
    const x = 26 + i * 23;
    const y = i % 2 ? 36 : 24;
    pen.path(`M${x - 7} ${y} q3.5 -4 7 0 t7 0`, { stroke: "#ffffff", sop: 0.9, width: 2, cap: "round" });
  }
  pen.path("M14 15 H226", { stroke: "#ffffff", sop: 0.4, width: 1.6 });
}

/** Smooth river pebbles, 140 × 70. */
export function pebbles(pen: Pen): void {
  const stones: [number, number, number, number, Paint, number][] = [
    [34, 44, 26, 16, "rock", 3],
    [76, 50, 20, 13, "sand", 5],
    [108, 40, 18, 12, "leafLight", 7],
    [62, 26, 14, 9, "sea", 9],
    [122, 58, 10, 7, "rock", 11],
  ];
  for (const [x, y, rx, ry, color, seed] of stones) {
    const d = blob(x, y, rx, ry, { seed, wobble: 0.06, n: 9 });
    pen.path(d, { fill: color });
    pen.path(blob(x + rx * 0.08, y + ry * 0.2, rx * 0.86, ry * 0.7, { seed: seed + 1, wobble: 0.05, n: 9 }), { fill: "ink", op: 0.08 });
    pen.path(`M${f(x - rx * 0.6)} ${f(y - ry * 0.2)} Q${f(x - rx * 0.3)} ${f(y - ry * 0.75)} ${f(x + rx * 0.15)} ${f(y - ry * 0.7)}`, { stroke: "#ffffff", sop: 0.6, width: 2.4, cap: "round" });
    pen.path(d, { stroke: "ink", sop: 0.18, width: 1.4 });
  }
}

/* ------------------------------ the library ------------------------------ */

export const LAKE = {
  lakeDragonfly: defineArt("lake-dragonfly", 100, 100, (pen) => pen.at(50, 50, -30, () => pen.at(-50, -50, 0, () => dragonfly(pen)))),
  lakeDragonflyLoop: defineArt("lake-dragonfly-loop", 200, 120, (pen) => {
    pen.path("M10 96 C40 60 80 110 100 80 C116 56 84 40 76 60 C70 76 110 84 140 60", { stroke: "seaDeep", sop: 0.5, width: 2, dash: [4, 6], cap: "round" });
    pen.at(160, 46, 55, () => pen.at(-50, -50, 0, () => dragonfly(pen, "lilacDeep", "lilac")), 0.8);
  }),
  lakeCattails: defineArt("lake-cattails", 160, 240, (pen) => cattails(pen, 3)),
  lakeIris: defineArt("lake-iris", 100, 180, (pen) => iris(pen, 50, 178, 140, 2)),
  lakeWaterLily: defineArt("lake-water-lily", 120, 100, (pen) => {
    lilyPad(pen, 58, 70, 52, 330);
    waterLily(pen, 60, 58, 34, 3);
  }),
  lakeLilyPads: defineArt("lake-lily-pads", 220, 140, (pen) => {
    ripples(pen, 110, 92, 100, 3);
    lilyPad(pen, 70, 84, 46, 20);
    lilyPad(pen, 150, 96, 34, 200, "leafLight");
    lilyPad(pen, 176, 58, 22, 120);
    pen.at(114, 60, 0, () => {
      pen.path("M0 30 C2 18 -2 8 0 0", { stroke: "leafDeep", width: 2.4, cap: "round" });
      pen.path(petalPath(22, 8), { fill: "petal", stroke: "petalDeep", sop: 0.5, width: 1.2 });
      pen.at(0, 0, -20, () => pen.path(petalPath(18, 6), { fill: "petalLight", stroke: "petalDeep", sop: 0.4, width: 1 }));
      pen.at(0, 0, 20, () => pen.path(petalPath(18, 6), { fill: "petalLight", stroke: "petalDeep", sop: 0.4, width: 1 }));
    });
  }),
  lakeCanoe: defineArt("lake-canoe", 200, 100, (pen) => canoe(pen)),
  lakeDucklings: defineArt("lake-ducklings", 240, 110, (pen) => {
    duck(pen, 184, 70, 104, { body: "white", wing: "edge", beak: "gold" });
    duck(pen, 108, 82, 56, { body: "sun", wing: "gold", beak: "autumn" });
    duck(pen, 62, 86, 48, { body: "sun", wing: "gold", beak: "autumn" });
    duck(pen, 22, 90, 42, { body: "sun", wing: "gold", beak: "autumn" });
  }),
  lakeFrog: defineArt("lake-frog", 100, 100, (pen) => frog(pen)),
  lakeFish: defineArt("lake-fish", 120, 100, (pen) => fish(pen)),
  lakeBobber: defineArt("lake-bobber", 60, 80, (pen) => bobber(pen)),
  lakePebbles: defineArt("lake-pebbles", 140, 70, (pen) => pebbles(pen)),
  lakeRipples: defineArt("lake-ripples", 140, 60, (pen) => {
    ripples(pen, 56, 34, 50, 3);
    ripples(pen, 112, 22, 22, 2);
  }),
  lakeSunOverWater: defineArt("lake-sun-over-water", 200, 140, (pen) => sunOverWater(pen)),
  lakeCorner: defineArt("lake-corner", 400, 400, (pen) => lakeCorner(pen, 5)),
  lakeCornerMemorial: defineArt("lake-corner-memorial", 400, 400, (pen) => lakeCorner(pen, 8, true)),
  lakeDockHero: defineArt("lake-dock-hero", 400, 260, (pen) => dockHero(pen, 4)),
  lakeWaterBand: defineArt("lake-water-band", 1200, 200, (pen) => waterBand(pen, 6)),
  lakePennant: defineArt("lake-pennant", 230, 110, (pen) => pennant(pen), { textBoxes: { name: { x: 44, y: 43, w: 122, h: 24 } } }),
  lakeTape: defineArt("lake-tape-ripples", 240, 60, (pen) => rippleTape(pen, 3)),
  lakeWreath: defineArt("lake-wreath", 600, 600, (pen) => lakeWreath(pen, 7)),
  lakeWreathMemorial: defineArt("lake-wreath-memorial", 600, 600, (pen) => lakeWreath(pen, 7, true)),
};

/** The pieces drawn to be stuck on with a white die-cut edge. */
export const LAKE_STICKERS: readonly (keyof typeof LAKE)[] = ["lakeDragonfly", "lakeWaterLily", "lakeCanoe", "lakeFrog", "lakeFish", "lakeBobber", "lakeDucklings"];
