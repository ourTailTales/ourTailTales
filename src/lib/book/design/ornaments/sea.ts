import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, num, rotate, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Seaside Summer's shore: scallop and auger shells, a starfish, a sand
 * dollar, sea grass, scalloped waves, a sailboat, gulls and a sun — and the
 * paper things a holiday collects: a perforated stamp, the rings of a
 * postmark. Original drawings for this book, ported from the theme mockups.
 */

const f = num;

/** A scallop shell, fan opening upward, in a 100 box. */
export function scallop(pen: Pen, light: Paint = "shellLight", color: Paint = "shell", deep: Paint = "shellDeep"): void {
  const ribs = 9;
  const edge: Point[] = [];
  for (let i = 0; i <= ribs * 2; i += 1) {
    const a = Math.PI * (1.08 + (i / (ribs * 2)) * 0.84);
    const r = i % 2 ? 40 : 44;
    edge.push([50 + Math.cos(a) * r * 1.05, 78 + Math.sin(a) * r * 1.2]);
  }
  const top = smoothPath(edge, false, 1);
  const outline = `${top} L58 80 L64 86 L64 94 L36 94 L36 86 L42 80 Z`;
  pen.path(outline, { fill: light });
  // The flat stand-in for the mockup's gradient: the lower half deepens.
  pen.clip(outline, () => pen.path("M0 52 H100 V100 H0Z", { fill: color, op: 0.75 }));
  pen.path(outline, { stroke: deep, width: 2.2, join: "round" });
  for (let i = 1; i < ribs * 2; i += 2) {
    const [x, y] = edge[i]!;
    pen.path(`M50 80 Q${f((x + 50) / 2 + (x - 50) * 0.05)} ${f((y + 80) / 2)} ${f(x)} ${f(y + 2)}`, { stroke: deep, sop: 0.55, width: 2 });
  }
  pen.path("M38 88 L62 88", { stroke: deep, sop: 0.5, width: 2 });
}

/** A spiral auger shell, tip up and to the right, in a 100 box. */
export function auger(pen: Pen): void {
  pen.with(rotate(32, 50, 50), () => {
    pen.path("M50 4 C54 30 66 64 68 84 C68 94 58 98 50 98 C42 98 32 94 32 84 C34 64 46 30 50 4Z", {
      fill: "cream",
      stroke: "shellDeep",
      width: 2.2,
      join: "round",
    });
    const n = 7;
    for (let i = 1; i < n; i += 1) {
      const y = 12 + (i / n) * 80;
      const w = 3 + (i / n) * 16;
      pen.path(`M${f(50 - w)} ${f(y - 2)} Q50 ${f(y + 8)} ${f(50 + w)} ${f(y + 3)}`, { stroke: "shellDeep", width: 2, cap: "round" });
      pen.path(`M${f(50 - w * 0.7)} ${f(y + 3)} Q50 ${f(y + 10)} ${f(50 + w * 0.7)} ${f(y + 7)}`, {
        stroke: "shell",
        sop: 0.5,
        width: 2.6,
        cap: "round",
      });
    }
    pen.path("M42 86 C44 94 56 94 58 86", { fill: "shellLight", stroke: "shellDeep", width: 2 });
  });
}

/** A starfish with soft, rounded arms, in a 100 box. */
export function starfish(pen: Pen, color: Paint = "shell", seed = 2): void {
  const random = artRandom(seed);
  const points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + (random() - 0.5) * 0.12;
    const r = i % 2 ? 17 + random() * 2 : 44 + random() * 4;
    points.push([50 + Math.cos(a) * r, 53 + Math.sin(a) * r]);
  }
  pen.path(smoothPath(points, true, 0.55), { fill: color, stroke: "shellDeep", width: 2.4, join: "round" });
  for (let k = 0; k < 5; k += 1) {
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
    for (let j = 1; j <= 4; j += 1) {
      const d = 8 + j * 7.5;
      pen.circle(50 + Math.cos(a) * d, 53 + Math.sin(a) * d, 2.6 - j * 0.3, { fill: "#ffffff", op: 0.7 });
    }
  }
}

/** A sand dollar, in a 100 box. */
export function sandDollar(pen: Pen): void {
  pen.circle(50, 50, 42, { fill: "sand", stroke: "rock", width: 2.2 });
  for (let k = 0; k < 5; k += 1) {
    // Each petal turns about the dollar's centre, not its own.
    pen.with(rotate(k * 72, 50, 50), () => pen.ellipse(50, 34, 5, 14, { stroke: "rock", width: 2.2 }));
  }
  pen.circle(50, 50, 3, { fill: "rock" });
}

/** Tufts of dune grass, rooted along the bottom of a W × H box. */
export function seaGrass(pen: Pen, W: number, H: number, seed = 1, colors: Paint[] = ["leafLight", "leafDeep", "seaDeep"]): void {
  const random = artRandom(seed);
  const n = Math.round(W / 15);
  for (let i = 0; i < n; i += 1) {
    const x = (i / n) * W + random() * 8;
    const h = H * (0.45 + random() * 0.55);
    const lean = (random() - 0.45) * h * 0.9;
    const w = 3.5 + random() * 3.5;
    const tipX = x + lean;
    const tipY = H - h;
    const d = `M${f(x - w)} ${H} C${f(x - w)} ${f(H - h * 0.5)} ${f(x + lean * 0.35)} ${f(H - h * 0.85)} ${f(tipX)} ${f(tipY)} C${f(x + lean * 0.35 + w * 1.4)} ${f(H - h * 0.8)} ${f(x + w)} ${f(H - h * 0.45)} ${f(x + w)} ${H}Z`;
    pen.path(d, { fill: colors[i % colors.length]!, op: 0.7 + random() * 0.3 });
  }
}

/** Rows of little scalloped waves across a W × H box. */
export function waves(pen: Pen, W: number, H: number, options: { rows?: number; amp?: number } = {}): void {
  const { rows = 3, amp = 12 } = options;
  const step = 44;
  for (let k = 0; k < rows; k += 1) {
    const y = (H / (rows + 0.2)) * (k + 0.8);
    const offset = (k % 2) * (step / 2);
    let d = `M${-step + offset} ${f(y)}`;
    for (let x = -step + offset; x < W + step; x += step) d += ` q${step / 4} ${-amp} ${step / 2} 0 t${step / 2} 0`;
    pen.path(`${d} L${W + step} ${H + 40} L${-step} ${H + 40}Z`, { fill: "sea", op: 0.35 + k * 0.15 });
    pen.path(d, { stroke: "seaDeep", width: 3, cap: "round", sop: 0.55 + k * 0.15 });
  }
}

/** A sea stack and its needles, the sea and a sun, in a 200 × 140 box. */
export function seaStack(pen: Pen, options: { sky?: boolean } = {}): void {
  if (options.sky !== false) pen.path("M0 0 H200 V140 H0Z", { fill: "sky" });
  pen.circle(150, 44, 20, { fill: "sun" });
  pen.path("M30 106 C34 70 52 40 76 36 C98 33 112 58 118 84 L124 106Z", { fill: "rock" });
  pen.path("M58 52 C66 44 76 42 84 46", { stroke: "#ffffff", sop: 0.6, width: 3, cap: "round" });
  pen.path("M128 106 C130 92 134 80 140 78 C146 80 148 94 150 106Z", { fill: "rock" });
  pen.path("M156 106 C158 98 160 92 164 92 C168 94 168 100 170 106Z", { fill: "rock" });
  pen.path("M40 38 q6 -6 12 0 q6 -6 12 0", { stroke: "ink", width: 2.6, cap: "round" });
  pen.path("M0 104 q12 -8 25 0 t25 0 t25 0 t25 0 t25 0 t25 0 t25 0 t25 0 V140 H0Z", { fill: "sea" });
  pen.path("M0 118 q12 -8 25 0 t25 0 t25 0 t25 0 t25 0 t25 0 t25 0 t25 0 V140 H0Z", { fill: "seaDeep", op: 0.6 });
  pen.path("M0 130 H200 V140 H0Z", { fill: "sand" });
}

/** A little sailboat, in a 100 box. */
export function sailboat(pen: Pen): void {
  pen.path("M50 12 L50 70 L84 70 Z", { fill: "cream", stroke: "ink", width: 2.6, join: "round" });
  pen.path("M46 22 L46 70 L20 70Z", { fill: "shell", stroke: "ink", width: 2.6, join: "round" });
  pen.path("M14 76 L88 76 L78 88 L24 88Z", { fill: "seaDeep" });
  pen.path("M4 94 q10 -6 20 0 t20 0 t20 0 t20 0 t20 0", { stroke: "sea", width: 3, cap: "round" });
}

export function gulls(pen: Pen): void {
  pen.path("M10 40 q10 -12 20 0 q10 -12 20 0", { stroke: "ink", width: 3, cap: "round", sop: 0.8 });
  pen.path("M54 22 q7 -9 14 0 q7 -9 14 0", { stroke: "ink", width: 2.6, cap: "round", sop: 0.8 });
}

export function sun(pen: Pen): void {
  pen.circle(50, 50, 22, { fill: "sun" });
  for (let i = 0; i < 12; i += 1) {
    const a = (i * 30 * Math.PI) / 180;
    const r = i % 2 ? 38 : 44;
    pen.path(`M${f(50 + Math.cos(a) * 30)} ${f(50 + Math.sin(a) * 30)} L${f(50 + Math.cos(a) * r)} ${f(50 + Math.sin(a) * r)}`, {
      stroke: "shell",
      width: 3.4,
      cap: "round",
    });
  }
}

/**
 * A perforated postage stamp with a sea stack in its window, W × H. The
 * paper is white; the label under the picture is set as words by the design.
 */
export function stamp(pen: Pen, W: number, H: number, art: (pen: Pen) => void, label: boolean): void {
  const r = 6;
  const gap = 14;
  const across = Math.floor(W / gap);
  const padX = (W - across * gap) / 2;
  const down = Math.floor(H / gap);
  const padY = (H - down * gap) / 2;
  let d = `M0 0 L${f(padX)} 0`;
  for (let i = 0; i < across; i += 1) {
    const x = padX + i * gap + gap / 2;
    d += ` L${f(x - r)} 0 A${r} ${r} 0 0 0 ${f(x + r)} 0`;
  }
  d += ` L${W} 0`;
  for (let i = 0; i < down; i += 1) {
    const y = padY + i * gap + gap / 2;
    d += ` L${W} ${f(y - r)} A${r} ${r} 0 0 0 ${W} ${f(y + r)}`;
  }
  d += ` L${W} ${H}`;
  for (let i = across - 1; i >= 0; i -= 1) {
    const x = padX + i * gap + gap / 2;
    d += ` L${f(x + r)} ${H} A${r} ${r} 0 0 0 ${f(x - r)} ${H}`;
  }
  d += ` L0 ${H}`;
  for (let i = down - 1; i >= 0; i -= 1) {
    const y = padY + i * gap + gap / 2;
    d += ` L0 ${f(y + r)} A${r} ${r} 0 0 0 0 ${f(y - r)}`;
  }
  d += "Z";
  pen.at(2, 3, 0, () => pen.path(d, { fill: "#28323c", op: 0.14 }));
  pen.path(d, { fill: "#fffaf3" });
  const m = 14;
  const iw = W - m * 2;
  const ih = H - m * 2 - (label ? 26 : 0);
  const window = `M${m} ${m} H${m + iw} V${m + ih} H${m}Z`;
  pen.clip(window, () => {
    // The 200 × 140 picture, scaled to cover the window.
    const k = Math.max(iw / 200, ih / 140);
    pen.at(m + (iw - 200 * k) / 2, m + (ih - 140 * k) / 2, 0, () => art(pen), k);
  });
  pen.path(window, { stroke: "ink", width: 2 });
}

/** A postmark's two rings and its wavy cancel lines, in a 300 × 200 box (the words are an arc of text). */
export function postmarkRings(pen: Pen, lines = true): void {
  pen.circle(100, 100, 82, { stroke: "ink", width: 4, sop: 0.85 });
  pen.circle(100, 100, 42, { stroke: "ink", width: 2.6, sop: 0.85 });
  if (!lines) return;
  for (let k = 0; k < 4; k += 1) {
    const y = 64 + k * 22;
    pen.path(`M194 ${y} q14 -10 28 0 t28 0 t28 0 t28 0`, { stroke: "ink", width: 3.4, cap: "round", sop: 0.85 });
  }
}

/** A shore: three rows of waves and a curved, sandy beach below them, 1200 × 340. */
export function shore(pen: Pen): void {
  waves(pen, 1200, 150, { rows: 3 });
  pen.path("M0 120 C200 95 420 150 650 118 S1000 95 1200 125 V340 H0Z", { fill: "sand" });
  pen.path("M0 120 C200 95 420 150 650 118 S1000 95 1200 125", {
    stroke: "#ffffff",
    width: 5,
    cap: "round",
    dash: [40, 14],
    sop: 0.8,
  });
}

export const SEA = {
  seaWash: defineArt("sea-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "sea", 31, 0.4)),
  sandWash: defineArt("sand-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "sand", 33, 0.8)),
  scallop: defineArt("scallop", 100, 100, (pen) => scallop(pen)),
  auger: defineArt("auger", 100, 100, (pen) => auger(pen)),
  starfish: defineArt("starfish", 100, 100, (pen) => starfish(pen)),
  sandDollar: defineArt("sand-dollar", 100, 100, (pen) => sandDollar(pen)),
  seaGrass: defineArt("sea-grass", 260, 200, (pen) => seaGrass(pen, 260, 200, 4)),
  seaGrassSmall: defineArt("sea-grass-small", 160, 150, (pen) => seaGrass(pen, 160, 150, 9)),
  waveBand: defineArt("wave-band", 1200, 150, (pen) => waves(pen, 1200, 150, { rows: 3 })),
  shore: defineArt("shore", 1200, 340, (pen) => shore(pen)),
  sailboat: defineArt("sailboat", 100, 100, (pen) => sailboat(pen)),
  gulls: defineArt("gulls", 100, 50, (pen) => gulls(pen)),
  sun: defineArt("sun", 100, 100, (pen) => sun(pen)),
  stamp: defineArt("stamp", 150, 175, (pen) => stamp(pen, 150, 175, (inner) => seaStack(inner), false)),
  stampLabelled: defineArt("stamp-labelled", 190, 220, (pen) => stamp(pen, 190, 220, (inner) => seaStack(inner), true)),
  postmark: defineArt("postmark", 300, 200, (pen) => postmarkRings(pen, true)),
  postmarkRing: defineArt("postmark-ring", 200, 200, (pen) => postmarkRings(pen, false)),
  /** A cluster of shells for a corner: scallop, starfish and auger. */
  shells: defineArt("shells", 200, 160, (pen) => {
    pen.at(10, 40, -15, () => scallop(pen), 0.9);
    pen.at(96, 70, 18, () => starfish(pen), 0.75);
    pen.at(120, 0, 30, () => auger(pen), 0.6);
  }),
};
