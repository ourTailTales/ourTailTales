import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, multiply, num, scale, smoothPath, translate, type Point } from "@/lib/book/design/paths";

/**
 * Sweet Treats: for the playful, zoomy, party-every-day pets. A cupcake
 * with a cherry, a dog-bone cookie and a paw cookie, a glazed donut, a
 * swirl lollipop, an ice-cream cone, macarons, a present, a party hat,
 * balloons and a balloon dog, bunting, curly streamers, sprinkles and
 * confetti, a paper doily to write on, a frosting drip for the top of a page
 * and a birthday cake with candles.
 *
 * Original vector drawings for this book. Roles keep their meanings:
 * `petal` is bubblegum pink, `leaf` mint, `center` and `gold` lemon, `lilac`
 * lilac, `sand` and `bark` baked cookie and cone, `berry` a cherry,
 * `white` frosting and paper lace.
 */

const f = num;

function inset(pen: Pen, x: number, y: number, s: number, dx: number, dy: number, body: () => void): void {
  pen.with(multiply(translate(x + dx, y + dy), multiply(scale(s), translate(-x, -y))), body);
}

/** A circle traced against `ellipsePath`'s direction, to cut a hole in a shape. */
function hole(cx: number, cy: number, r: number): string {
  return `M${f(cx + r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)}Z`;
}

function disc(cx: number, cy: number, r: number): string {
  return `M${f(cx + r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)}Z`;
}

/** A polygon cut to a convex outline (Sutherland–Hodgman): stripes cut to a party hat. */
export function clipToConvex(polygon: readonly Point[], convex: readonly Point[]): Point[] {
  let out: Point[] = [...polygon];
  const sign = Math.sign(
    convex.reduce((sum, [x, y], i) => {
      const [nx, ny] = convex[(i + 1) % convex.length]!;
      return sum + (x * ny - nx * y);
    }, 0),
  );
  for (let i = 0; i < convex.length && out.length > 0; i += 1) {
    const a = convex[i]!;
    const b = convex[(i + 1) % convex.length]!;
    const inside = (p: Point) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const cut = (p: Point, q: Point): Point => {
      const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      const d2 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      const t = d1 / (d1 - d2);
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j += 1) {
      const p = input[j]!;
      const q = input[(j + 1) % input.length]!;
      if (inside(q)) {
        if (!inside(p)) out.push(cut(p, q));
        out.push(q);
      } else if (inside(p)) out.push(cut(p, q));
    }
  }
  return out;
}

function polygonPath(points: readonly Point[]): string {
  return points.length < 3 ? "" : `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L")}Z`;
}

const SPRINKLE_COLORS: readonly Paint[] = ["petal", "leaf", "center", "lilac", "blue", "autumn", "white"];

/** One sprinkle: a short rounded rod. */
export function sprinkle(pen: Pen, x: number, y: number, length: number, angle: number, color: Paint): void {
  const a = (angle * Math.PI) / 180;
  const dx = (Math.cos(a) * length) / 2;
  const dy = (Math.sin(a) * length) / 2;
  pen.path(`M${f(x - dx)} ${f(y - dy)} L${f(x + dx)} ${f(y + dy)}`, { stroke: color, width: length * 0.42, cap: "round" });
}

/** Sprinkles scattered over a circle of radius r at (cx, cy), avoiding the middle `clear` radius. */
function sprinkleOver(pen: Pen, cx: number, cy: number, r: number, count: number, seed: number, size: number, clear = 0, squash = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < count; i += 1) {
    const a = random() * Math.PI * 2;
    const d = clear + Math.sqrt(random()) * (r - clear);
    sprinkle(pen, cx + Math.cos(a) * d, cy + Math.sin(a) * d * squash, size * (0.8 + random() * 0.4), random() * 180, SPRINKLE_COLORS[i % SPRINKLE_COLORS.length]!);
  }
}

/** Frosting that runs down: a band from `top` to `y` between x0 and x1, with rounded drips below. */
export function dripPath(x0: number, x1: number, top: number, y: number, depth: number, seed = 1): string {
  const random = artRandom(seed);
  let d = `M${f(x0)} ${f(top)} L${f(x1)} ${f(top)} L${f(x1)} ${f(y)}`;
  let x = x1;
  while (x > x0) {
    const gap = Math.min(x - x0, depth * (0.3 + random() * 0.5));
    x -= gap;
    d += ` Q${f(x + gap / 2)} ${f(y + depth * 0.08)} ${f(x)} ${f(y)}`;
    const w = Math.min(x - x0, depth * (0.35 + random() * 0.25));
    if (w <= 1) break;
    const r = w / 2;
    const length = depth * (0.2 + random() * 0.8);
    d += ` L${f(x)} ${f(y + length)} A${f(r)} ${f(r)} 0 0 1 ${f(x - w)} ${f(y + length)} L${f(x - w)} ${f(y)}`;
    x -= w;
  }
  return `${d} L${f(x0)} ${f(y)}Z`;
}

/** A piped frosting rosette: a rounded eight-pointed star with a swirl in it. */
export function rosette(pen: Pen, cx: number, cy: number, r: number, color: Paint = "white", deep: Paint = "petalLight", turn = 0): void {
  const points: Point[] = [];
  for (let i = 0; i < 16; i += 1) {
    const a = ((turn + i * 22.5) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.72 : r;
    points.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const d = smoothPath(points, true, 0.8);
  pen.path(d, { fill: deep });
  inset(pen, cx, cy, 0.9, -r * 0.03, -r * 0.06, () => pen.path(d, { fill: color }));
  pen.path(`M${f(cx - r * 0.45)} ${f(cy + r * 0.1)} C${f(cx - r * 0.4)} ${f(cy - r * 0.45)} ${f(cx + r * 0.45)} ${f(cy - r * 0.45)} ${f(cx + r * 0.35)} ${f(cy + r * 0.05)} C${f(cx + r * 0.25)} ${f(cy + r * 0.35)} ${f(cx - r * 0.15)} ${f(cy + r * 0.3)} ${f(cx - r * 0.1)} ${f(cy)}`, {
    stroke: deep,
    width: Math.max(1, r * 0.12),
    cap: "round",
  });
  pen.circle(cx - r * 0.35, cy - r * 0.4, Math.max(0.8, r * 0.1), { fill: "#ffffff", op: 0.9 });
}

/** A glossy cherry with its stem. */
export function cherry(pen: Pen, x: number, y: number, r: number, lean = 20): void {
  pen.path(`M${f(x)} ${f(y - r * 0.6)} Q${f(x + lean * 0.2)} ${f(y - r * 2)} ${f(x + lean * 0.6)} ${f(y - r * 2.6)}`, { stroke: "stem", width: Math.max(1.4, r * 0.18), cap: "round" });
  pen.circle(x, y, r, { fill: "berry" });
  pen.path(`M${f(x + r * 0.7)} ${f(y + r * 0.3)} A${f(r * 0.8)} ${f(r * 0.8)} 0 0 1 ${f(x - r * 0.2)} ${f(y + r * 0.8)}`, { stroke: "ink", sop: 0.15, width: r * 0.3, cap: "round" });
  pen.ellipse(x - r * 0.35, y - r * 0.35, r * 0.24, r * 0.16, { fill: "#ffffff", op: 0.8 }, -35);
}

/* ------------------------------ bakes ------------------------------ */

/** A cupcake: a pleated wrapper, a swirl of frosting in three tiers, sprinkles and a cherry, 100 × 130. */
export function cupcake(pen: Pen, frosting: Paint = "petalLight", deep: Paint = "petal", wrapper: Paint = "leaf"): void {
  const cup = "M18 78 L82 78 L74 124 C74 126 72 128 70 128 L30 128 C28 128 26 126 26 124Z";
  pen.path(cup, { fill: wrapper });
  for (let i = 0; i < 8; i += 1) {
    const top = 22 + i * 8;
    const bottom = 31 + i * 5.5;
    pen.path(`M${f(top)} 78 L${f(bottom)} 127`, { stroke: "#ffffff", sop: 0.6, width: 2.4, cap: "round" });
  }
  pen.path("M24 78 L70 78 L66 104 C50 100 36 104 28 108Z", { fill: "#ffffff", op: 0.15 });
  pen.path(cup, { stroke: "leafDeep", sop: 0.5, width: 1.6, join: "round" });
  const tiers: [number, number, number][] = [[50, 74, 38], [50, 58, 30], [50, 42, 20]];
  for (const [cx, cy, w] of tiers) {
    const d = `M${f(cx - w)} ${f(cy + 6)} C${f(cx - w - 6)} ${f(cy - 2)} ${f(cx - w * 0.6)} ${f(cy - 12)} ${f(cx)} ${f(cy - 11)} C${f(cx + w * 0.6)} ${f(cy - 12)} ${f(cx + w + 6)} ${f(cy - 2)} ${f(cx + w)} ${f(cy + 6)} C${f(cx + w * 0.4)} ${f(cy + 11)} ${f(cx - w * 0.4)} ${f(cy + 11)} ${f(cx - w)} ${f(cy + 6)}Z`;
    pen.path(d, { fill: deep });
    inset(pen, cx, cy, 0.94, -1, -2, () => pen.path(d, { fill: frosting }));
    pen.path(`M${f(cx - w * 0.75)} ${f(cy - 2)} Q${f(cx - w * 0.4)} ${f(cy - 9)} ${f(cx - w * 0.05)} ${f(cy - 8)}`, { stroke: "#ffffff", sop: 0.7, width: 2.4, cap: "round" });
  }
  pen.path("M50 31 C46 22 54 20 52 14 C58 18 58 26 50 31Z", { fill: frosting, stroke: deep, width: 1.4, join: "round" });
  const random = artRandom(4);
  for (let i = 0; i < 16; i += 1) {
    const t = random();
    const tier = tiers[i % 3]!;
    const x = tier[0] + (t - 0.5) * tier[2] * 1.6;
    const y = tier[1] - 2 + (random() - 0.5) * 6;
    sprinkle(pen, x, y, 5, random() * 180, SPRINKLE_COLORS[(i + 1) % SPRINKLE_COLORS.length]!);
  }
  cherry(pen, 54, 12, 7, 16);
}

/** A dog-bone cookie in pink icing with sprinkles, 140 × 80. */
export function boneCookie(pen: Pen, icing: Paint = "petal"): void {
  const bone = "M34 26 C30 10 10 10 10 26 C10 34 16 38 22 40 C16 42 10 46 10 54 C10 70 30 70 34 54 L106 54 C110 70 130 70 130 54 C130 46 124 42 118 40 C124 38 130 34 130 26 C130 10 110 10 106 26Z";
  pen.path(bone, { fill: "bark" });
  inset(pen, 70, 40, 0.95, -1, -1.5, () => pen.path(bone, { fill: "sand" }));
  pen.path(bone, { stroke: "barkDeep", sop: 0.35, width: 1.6, join: "round" });
  inset(pen, 70, 40, 0.8, 0, 0, () => {
    pen.path(bone, { fill: icing });
    pen.path(bone, { stroke: "#ffffff", sop: 0.55, width: 2.2, dash: [1, 4.5], cap: "round" });
  });
  pen.path("M30 26 C34 22 40 24 42 30", { stroke: "#ffffff", sop: 0.65, width: 2.6, cap: "round" });
  const random = artRandom(7);
  for (let i = 0; i < 16; i += 1) {
    const x = 32 + random() * 76;
    const y = 30 + random() * 20;
    sprinkle(pen, x, y, 5, random() * 180, (["leaf", "center", "lilac", "white", "blue"] as const)[i % 5]);
  }
}

/** A round cookie iced with a pink paw, 100 box. */
export function pawCookie(pen: Pen): void {
  const edge: Point[] = [];
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const r = 44 + (i % 2 ? 1.5 : -1);
    edge.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
  }
  const d = smoothPath(edge, true, 1);
  pen.path(d, { fill: "bark" });
  inset(pen, 50, 50, 0.95, -1, -1.5, () => pen.path(d, { fill: "sand" }));
  pen.path(d, { stroke: "barkDeep", sop: 0.35, width: 1.6 });
  for (const [x, y] of [[22, 30], [80, 34], [76, 74], [24, 72], [50, 86], [34, 18]] as const) pen.circle(x, y, 1.8, { fill: "bark", op: 0.8 });
  pen.ellipse(50, 60, 17, 14, { fill: "petal" });
  for (const [x, y, a] of [[28, 42, -20], [41, 30, -6], [59, 30, 6], [72, 42, 20]] as const) pen.ellipse(x, y, 7.5, 9.5, { fill: "petal" }, a);
  pen.path("M42 56 C44 52 48 51 52 52", { stroke: "#ffffff", sop: 0.7, width: 2.4, cap: "round" });
  for (const [x, y] of [[26, 38], [39, 26], [57, 26], [70, 38]] as const) pen.circle(x, y, 2, { fill: "#ffffff", op: 0.7 });
}

/** A glazed ring donut with drippy pink icing and sprinkles, 100 box. */
export function donut(pen: Pen): void {
  pen.path(`${disc(50, 52, 44)} ${hole(50, 52, 14)}`, { fill: "bark" });
  pen.path(`${disc(50, 50, 42)} ${hole(50, 50, 15)}`, { fill: "sand" });
  const glaze: Point[] = [];
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const r = 35 + Math.sin(i * 1.7) * 2.5 + (i % 5 === 0 ? 4 : 0);
    glaze.push([50 + Math.cos(a) * r, 49 + Math.sin(a) * r]);
  }
  pen.path(`${smoothPath(glaze, true, 1)} ${hole(50, 49, 17)}`, { fill: "petal" });
  pen.path("M24 30 C30 22 40 18 50 18", { stroke: "#ffffff", sop: 0.6, width: 3.4, cap: "round" });
  pen.circle(50, 49, 17, { stroke: "petalDeep", sop: 0.4, width: 1.6 });
  sprinkleOver(pen, 50, 49, 30, 22, 9, 5.5, 21);
}

/** A swirl lollipop on its stick with a mint bow, 90 × 150. */
export function lollipop(pen: Pen): void {
  pen.path("M45 74 L45 146", { stroke: "white", width: 5, cap: "round" });
  pen.path("M45 74 L45 146", { stroke: "edge", width: 1.2, cap: "round" });
  pen.circle(45, 44, 36, { fill: "petal" });
  const spiral: Point[] = [];
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 60;
    const a = t * Math.PI * 5.2;
    const r = 2 + t * 31;
    spiral.push([45 + Math.cos(a) * r, 44 + Math.sin(a) * r]);
  }
  pen.path(smoothPath(spiral, false, 1), { stroke: "white", width: 6.5, cap: "round" });
  pen.circle(45, 44, 36, { stroke: "petalDeep", sop: 0.5, width: 1.8 });
  pen.path("M22 26 A30 30 0 0 1 40 12", { stroke: "#ffffff", sop: 0.75, width: 4, cap: "round" });
  pen.path("M45 86 C34 76 22 80 26 90 C29 96 40 92 45 86 C50 92 61 96 64 90 C68 80 56 76 45 86Z", { fill: "leaf", stroke: "leafDeep", sop: 0.5, width: 1.2 });
  pen.path("M43 88 L36 106 M47 88 L54 104", { stroke: "leaf", width: 3, cap: "round" });
  pen.circle(45, 87, 3.4, { fill: "leafDeep" });
}

/** A waffle cone with a mint and a pink scoop, sprinkles and a cherry, 90 × 150. */
export function iceCream(pen: Pen): void {
  const cone = "M18 70 L72 70 L46 146 C45.5 147.5 44.5 147.5 44 146Z";
  pen.path(cone, { fill: "bark" });
  pen.clip(cone, () => {
    for (let k = 0; k < 7; k += 1) {
      pen.path(`M${18 + k * 9} 70 L${f(Math.min(72, 18 + k * 9 + 26))} ${f(Math.min(146, 70 + 76 * (26 / 54)))}`, { stroke: "barkDeep", sop: 0.35, width: 1.4 });
      pen.path(`M${72 - k * 9} 70 L${f(Math.max(18, 72 - k * 9 - 26))} ${f(Math.min(146, 70 + 76 * (26 / 54)))}`, { stroke: "barkDeep", sop: 0.35, width: 1.4 });
    }
  });
  pen.path(cone, { stroke: "barkDeep", sop: 0.5, width: 1.4, join: "round" });
  const scoop = (cy: number, r: number, color: Paint, deep: Paint, seed: number) => {
    const d = dripPath(45 - r * 1.05, 45 + r * 1.05, cy, cy + r * 0.25, r * 0.45, seed);
    const dome = `M${f(45 - r * 1.05)} ${f(cy + r * 0.26)} C${f(45 - r * 1.1)} ${f(cy - r * 0.9)} ${f(45 + r * 1.1)} ${f(cy - r * 0.9)} ${f(45 + r * 1.05)} ${f(cy + r * 0.26)}Z`;
    pen.path(dome, { fill: deep });
    pen.path(d, { fill: deep });
    inset(pen, 45, cy, 0.93, -1, -2, () => {
      pen.path(dome, { fill: color });
      pen.path(d, { fill: color });
    });
    pen.path(`M${f(45 - r * 0.7)} ${f(cy - r * 0.2)} Q${f(45 - r * 0.5)} ${f(cy - r * 0.62)} ${f(45 - r * 0.05)} ${f(cy - r * 0.66)}`, { stroke: "#ffffff", sop: 0.7, width: 3, cap: "round" });
  };
  scoop(60, 27, "leafLight", "leaf", 3);
  scoop(34, 23, "petalLight", "petal", 5);
  const random = artRandom(2);
  for (let i = 0; i < 10; i += 1) sprinkle(pen, 30 + random() * 30, 22 + random() * 18, 4.5, random() * 180, (["center", "lilac", "leaf", "blue", "autumn"] as const)[i % 5]);
  cherry(pen, 48, 12, 6.5, 14);
}

/** Three macarons stacked — pink, mint and lemon — with ruffled feet and cream between, 130 × 110. */
export function macarons(pen: Pen): void {
  const one = (cx: number, cy: number, w: number, color: Paint, deep: Paint, tilt: number) => {
    pen.at(cx, cy, tilt, () => {
      const shell = (y: number, up: boolean) => {
        const d = up
          ? `M${-w} ${y} C${-w} ${y - 16} ${w} ${y - 16} ${w} ${y}Z`
          : `M${-w} ${y} C${-w} ${y + 13} ${w} ${y + 13} ${w} ${y}Z`;
        pen.path(d, { fill: deep });
        inset(pen, 0, y, 0.95, 0, up ? -1 : -1, () => pen.path(d, { fill: color }));
      };
      shell(4, false);
      let feet = `M${-w + 1} 4`;
      for (let x = -w + 1; x < w - 5; x += 4) feet += ` q2 3 4 0`;
      pen.path(feet, { stroke: deep, width: 2.4, cap: "round" });
      pen.path(`M${-w + 2} -1 H${w - 2} V3 H${-w + 2}Z`, { fill: "cream" });
      pen.path(`M${-w + 2} -1 q3 3 6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0`, { stroke: "cream", width: 2.6, cap: "round" });
      shell(-2, true);
      let feetTop = `M${-w + 1} -2`;
      for (let x = -w + 1; x < w - 5; x += 4) feetTop += ` q2 3 4 0`;
      pen.path(feetTop, { stroke: deep, width: 2.2, cap: "round" });
      pen.path(`M${f(-w * 0.6)} -9 Q${f(-w * 0.2)} -14 ${f(w * 0.2)} -13`, { stroke: "#ffffff", sop: 0.65, width: 2.6, cap: "round" });
    });
  };
  one(62, 90, 34, "center", "gold", -3);
  one(66, 62, 32, "leafLight", "leaf", 4);
  one(60, 35, 30, "petalLight", "petal", -6);
  pen.ellipse(66, 104, 46, 4, { fill: "ink", op: 0.08 });
}

/* ------------------------------ party things ------------------------------ */

/** A balloon, its knot at (x, y). */
export function balloon(pen: Pen, x: number, y: number, r: number, color: Paint, deep: Paint, tilt = 0): void {
  pen.at(x, y, tilt, () => {
    const d = smoothPath(
      [[0, 0], [-r * 0.55, -r * 0.35], [-r * 0.92, -r * 1.15], [-r * 0.7, -r * 1.85], [0, -r * 2.15], [r * 0.7, -r * 1.85], [r * 0.92, -r * 1.15], [r * 0.55, -r * 0.35]],
      true,
      1,
    );
    pen.path(d, { fill: deep });
    inset(pen, 0, -r * 1.1, 0.93, -r * 0.03, -r * 0.05, () => pen.path(d, { fill: color }));
    pen.path(`M${f(-r * 0.5)} ${f(-r * 1.5)} Q${f(-r * 0.42)} ${f(-r * 1.86)} ${f(-r * 0.12)} ${f(-r * 1.94)}`, { stroke: "#ffffff", sop: 0.8, width: r * 0.14, cap: "round" });
    pen.circle(-r * 0.56, -r * 1.2, r * 0.06, { fill: "#ffffff", op: 0.8 });
    pen.path(`M${f(-r * 0.14)} ${f(r * 0.16)} L0 ${f(-r * 0.04)} L${f(r * 0.14)} ${f(r * 0.16)}Z`, { fill: deep });
  });
}

/** Three balloons on curly strings, tied with a bow, 120 × 190. */
export function balloons(pen: Pen): void {
  const knots: [number, number][] = [[36, 96], [64, 82], [86, 104]];
  const tie: Point = [60, 150];
  knots.forEach(([x, y], i) => {
    pen.path(`M${x} ${y + 3} C${x + (i - 1) * 6 + 8} ${y + 20} ${x - 8} ${y + 34} ${f((x + tie[0]) / 2)} ${f((y + tie[1]) / 2)} S${tie[0]} ${tie[1] - 12} ${tie[0]} ${tie[1]}`, {
      stroke: "ink",
      sop: 0.45,
      width: 1.4,
      cap: "round",
    });
  });
  balloon(pen, 64, 82, 30, "leafLight", "leaf", 4);
  balloon(pen, 36, 96, 27, "petal", "petalDeep", -12);
  balloon(pen, 86, 104, 25, "center", "gold", 14);
  pen.path("M60 150 C52 142 44 146 48 152 C51 156 56 154 60 150 C64 154 69 156 72 152 C76 146 68 142 60 150Z", { fill: "lilac", stroke: "lilacDeep", sop: 0.5, width: 1.2 });
  pen.path("M58 152 C56 164 50 172 46 184 M62 152 C66 166 72 172 70 186", { stroke: "lilac", width: 2.6, cap: "round" });
  pen.circle(60, 151, 3, { fill: "lilacDeep" });
}

/** One twisted bubble of a balloon animal: a shiny ellipse turned `angle` degrees. */
function twist(pen: Pen, color: Paint, deep: Paint): (cx: number, cy: number, rx: number, ry: number, angle: number) => void {
  return (cx, cy, rx, ry, angle) => {
    pen.ellipse(cx, cy, rx, ry, { fill: deep }, angle);
    pen.with(multiply(translate(cx, cy), multiply([Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180), -Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180), 0, 0], translate(-cx, -cy))), () => {
      pen.ellipse(cx - rx * 0.03, cy - ry * 0.08, rx * 0.93, ry * 0.86, { fill: color });
      pen.path(`M${f(cx - rx * 0.6)} ${f(cy - ry * 0.45)} Q${f(cx)} ${f(cy - ry * 0.75)} ${f(cx + rx * 0.5)} ${f(cy - ry * 0.5)}`, { stroke: "#ffffff", sop: 0.75, width: Math.max(2, ry * 0.22), cap: "round" });
    });
  };
}

/** A balloon dog, twisted from one long balloon, 150 × 120. */
export function balloonDog(pen: Pen, color: Paint = "lilac", deep: Paint = "lilacDeep"): void {
  const seg = twist(pen, color, deep);
  pen.ellipse(78, 114, 56, 4.5, { fill: "ink", op: 0.1 });
  seg(50, 88, 7, 18, 8);
  seg(98, 88, 7, 18, -8);
  seg(36, 48, 6, 15, -30);
  seg(74, 64, 32, 12, 0);
  seg(58, 88, 7, 18, -6);
  seg(106, 88, 7, 18, 6);
  seg(106, 46, 9, 17, 20);
  seg(118, 18, 6.5, 14, -12);
  seg(108, 20, 6.5, 14, -36);
  seg(128, 34, 16, 9, 18);
  for (const [x, y] of [[43, 60], [103, 60], [112, 31]] as const) pen.circle(x, y, 3, { fill: deep });
  pen.circle(144, 39, 3, { fill: deep });
  pen.circle(30, 35, 2.4, { fill: deep });
}

/**
 * A balloon cat sitting up, twisted from one long balloon: folded haunch,
 * two front legs, a round head with pointed ears, and its tail curled up
 * behind. 150 × 120, the balloon dog's box.
 */
export function balloonCat(pen: Pen, color: Paint = "lilac", deep: Paint = "lilacDeep"): void {
  const seg = twist(pen, color, deep);
  pen.ellipse(76, 114, 54, 4.5, { fill: "ink", op: 0.1 });
  // The tail, curling up behind and over at the tip: drawn first so the
  // body sits in front.
  seg(30, 76, 6, 16, -14);
  seg(26, 50, 5.5, 13, 18);
  seg(36, 32, 5, 9, 62);
  // The folded haunch on the ground, then the body rising to the chest.
  seg(50, 96, 20, 11, -4);
  seg(70, 78, 13, 24, 24);
  // Front legs.
  seg(88, 93, 6.5, 16, -4);
  seg(99, 93, 6.5, 16, 6);
  // A round head with short ears set wide — long upright ones read as a rabbit.
  seg(86, 30, 6, 8, -38);
  seg(114, 30, 6, 8, 38);
  seg(100, 46, 19, 16, 0);
  // Whiskers, which say "cat" more than anything else a balloon can.
  pen.path("M84 47 L68 43 M84 51 L67 52 M116 47 L132 43 M116 51 L133 52", { stroke: "ink", sop: 0.45, width: 1.4, cap: "round" });
  for (const [x, y] of [[34, 92], [84, 60], [94, 76], [31, 64]] as const) pen.circle(x, y, 3, { fill: deep });
  pen.circle(42, 26, 2.4, { fill: deep });
}

/** A fish-shaped cookie in pink icing with sprinkles, an eye and a few scales, 140 × 80: the cat's bone cookie. */
export function fishCookie(pen: Pen, icing: Paint = "petal"): void {
  const fish = "M12 40 C12 22 38 12 64 13 C86 14 98 26 104 33 L124 15 C130 11 136 15 133 21 L123 40 L133 59 C136 65 130 69 124 65 L104 47 C98 54 86 66 64 67 C38 68 12 58 12 40Z";
  pen.path(fish, { fill: "bark" });
  inset(pen, 70, 40, 0.95, -1, -1.5, () => pen.path(fish, { fill: "sand" }));
  pen.path(fish, { stroke: "barkDeep", sop: 0.35, width: 1.6, join: "round" });
  inset(pen, 70, 40, 0.8, 0, 0, () => {
    pen.path(fish, { fill: icing });
    pen.path(fish, { stroke: "#ffffff", sop: 0.55, width: 2.2, dash: [1, 4.5], cap: "round" });
    // The gill and three rows of scales, piped in white.
    pen.path("M40 24 C46 32 46 48 40 56", { stroke: "#ffffff", sop: 0.7, width: 2.2, cap: "round" });
    for (const x of [58, 72, 86]) {
      for (const y of [30, 40, 50]) pen.path(`M${x} ${y - 4} C${x + 5} ${y - 3} ${x + 5} ${y + 3} ${x} ${y + 4}`, { stroke: "#ffffff", sop: 0.45, width: 1.6, cap: "round" });
    }
    pen.circle(28, 36, 4.2, { fill: "#ffffff" });
    pen.circle(29, 36.5, 2.2, { fill: "ink" });
  });
  pen.path("M26 24 C32 20 40 20 46 22", { stroke: "#ffffff", sop: 0.65, width: 2.6, cap: "round" });
  const random = artRandom(11);
  for (let i = 0; i < 9; i += 1) {
    const x = 52 + random() * 44;
    const y = 26 + random() * 28;
    sprinkle(pen, x, y, 5, random() * 180, (["leaf", "center", "lilac", "white", "blue"] as const)[i % 5]);
  }
}

/** A party hat in stripes with a fluffy pom-pom and a ruffled brim, 100 × 130. */
export function partyHat(pen: Pen): void {
  pen.path("M16 112 C10 120 18 128 30 126 M84 112 C90 120 82 128 70 126", { stroke: "ink", sop: 0.35, width: 1.2, cap: "round" });
  const cone = "M50 18 L84 108 C70 116 30 116 16 108Z";
  const triangle: Point[] = [[50, 18], [84, 108], [16, 108]];
  pen.path(cone, { fill: "petalLight" });
  for (let k = 0; k < 6; k += 1) {
    const y = 32 + k * 16;
    const band = clipToConvex([[16, y + 12], [84, y - 6], [84, y + 2], [16, y + 20]], triangle);
    pen.path(polygonPath(band), { fill: k % 2 ? "leaf" : "petal", op: 0.95 });
  }
  for (const [x, y] of [[44, 44], [56, 58], [38, 70], [62, 84], [32, 96], [50, 100]] as const) pen.circle(x, y, 1.8, { fill: "#ffffff", op: 0.9 });
  pen.path("M44 34 L30 98", { stroke: "#ffffff", sop: 0.45, width: 3.6, cap: "round" });
  pen.path(cone, { stroke: "petalDeep", sop: 0.5, width: 1.6, join: "round" });
  let ruffle = "M14 108";
  for (let i = 0; i < 9; i += 1) {
    const x0 = 14 + (i * 72) / 9;
    const x1 = 14 + ((i + 1) * 72) / 9;
    ruffle += ` Q${f((x0 + x1) / 2)} ${i % 2 ? 120 : 118} ${f(x1)} 108`;
  }
  pen.path(`${ruffle} C70 100 30 100 14 108Z`, { fill: "center", stroke: "goldDeep", sop: 0.5, width: 1.2 });
  const random = artRandom(3);
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    pen.circle(50 + Math.cos(a) * 7, 14 + Math.sin(a) * 7, 6 + random() * 1.5, { fill: "center" });
  }
  pen.circle(50, 14, 7, { fill: "center" });
  pen.circle(46, 10, 2.4, { fill: "#ffffff", op: 0.8 });
}

/** A present: a lilac box with dots, a pink ribbon and a big bow, 110 × 110. */
export function gift(pen: Pen): void {
  pen.path("M16 46 H94 V100 C94 103 92 105 89 105 H21 C18 105 16 103 16 100Z", { fill: "lilac", stroke: "lilacDeep", sop: 0.5, width: 1.4 });
  for (const [x, y] of [[26, 58], [38, 74], [26, 90], [72, 58], [84, 74], [72, 90]] as const) pen.circle(x, y, 2.6, { fill: "#ffffff", op: 0.85 });
  pen.path("M12 34 H98 V48 H12Z", { fill: "lilacDeep", op: 0.9 });
  pen.path("M48 34 H62 V105 H48Z", { fill: "petal" });
  pen.path("M12 34 H98 V48 H12Z", { stroke: "lilacDeep", width: 1.4 });
  pen.path("M55 34 C42 14 22 18 28 30 C32 38 46 36 55 34 C64 36 78 38 82 30 C88 18 68 14 55 34Z", { fill: "petal", stroke: "petalDeep", sop: 0.6, width: 1.4 });
  pen.path("M55 34 C46 26 36 24 34 28 M55 34 C64 26 74 24 76 28", { stroke: "petalDeep", sop: 0.45, width: 1.4, cap: "round" });
  pen.circle(55, 34, 5, { fill: "petalDeep" });
  pen.path("M22 54 C24 66 24 80 22 94", { stroke: "#ffffff", sop: 0.4, width: 3, cap: "round" });
}

/** Bunting: a sagging string of triangle flags, dotted and striped, 600 × 130. */
export function bunting(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const at = (t: number): Point => [t * 600, 14 + Math.sin(t * Math.PI) * 40];
  pen.path("M0 14 Q300 94 600 14", { stroke: "ink", sop: 0.45, width: 1.8 });
  const n = 11;
  const colors: [Paint, Paint][] = [["petal", "petalDeep"], ["leafLight", "leaf"], ["center", "gold"], ["lilac", "lilacDeep"], ["blue", "blueDeep"]];
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = at((i + 0.1) / n);
    const [x1, y1] = at((i + 0.9) / n);
    const mx = (x0 + x1) / 2;
    const tip: Point = [mx + (random() - 0.5) * 4, (y0 + y1) / 2 + 48];
    const d = `M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)} L${f(tip[0])} ${f(tip[1])}Z`;
    const [color, deep] = colors[i % colors.length]!;
    pen.path(d, { fill: color, stroke: deep, sop: 0.5, width: 1.4, join: "round" });
    if (i % 2 === 0) {
      for (const [u, v] of [[0.3, 0.2], [0.7, 0.2], [0.5, 0.5], [0.45, 0.78]] as const) {
        const px = x0 + (x1 - x0) * u + (tip[0] - (x0 + x1) / 2) * v;
        const py = y0 + (y1 - y0) * u + (tip[1] - (y0 + y1) / 2) * v;
        pen.circle(px, py, 2.6 - v * 1.2, { fill: "#ffffff", op: 0.9 });
      }
    } else {
      pen.path(`M${f(x0 + (x1 - x0) * 0.15)} ${f(y0 + 12)} L${f(x1 - (x1 - x0) * 0.15)} ${f(y1 + 12)} M${f(x0 + (x1 - x0) * 0.3)} ${f(y0 + 24)} L${f(x1 - (x1 - x0) * 0.3)} ${f(y1 + 24)}`, { stroke: "#ffffff", sop: 0.85, width: 3, cap: "round" });
    }
    pen.circle(x0, y0, 2.4, { fill: "ink", op: 0.45 });
  }
}

/** Curly party streamers, 200 × 160. */
export function streamers(pen: Pen): void {
  const curl = (x: number, y: number, color: Paint, turns: number, s: number) => {
    const points: Point[] = [];
    for (let i = 0; i <= turns * 12; i += 1) {
      const t = i / 12;
      points.push([x + t * s * 1.2 + Math.cos(t * Math.PI * 2) * s * 0.6, y + t * s * 0.5 + Math.sin(t * Math.PI * 2) * s * 0.6]);
    }
    const d = smoothPath(points, false, 1);
    pen.path(d, { stroke: color, width: 5, cap: "round" });
    pen.path(d, { stroke: "#ffffff", sop: 0.4, width: 1.4, cap: "round" });
  };
  curl(12, 24, "petal", 4, 22);
  curl(20, 72, "leaf", 3.5, 26);
  curl(40, 116, "center", 3, 24);
}

/** Confetti: dots, triangles, squiggles and little stars, 160 × 120. */
export function confetti(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const colors: readonly Paint[] = ["petal", "leaf", "center", "lilac", "blue", "autumn"];
  for (let i = 0; i < 22; i += 1) {
    const x = 10 + random() * 140;
    const y = 10 + random() * 100;
    const color = colors[i % colors.length]!;
    const kind = i % 4;
    if (kind === 0) pen.circle(x, y, 3 + random() * 2.5, { fill: color });
    else if (kind === 1) pen.at(x, y, random() * 360, () => pen.path("M0 -5 L5 4 L-5 4Z", { fill: color, stroke: color, width: 1.6, join: "round" }));
    else if (kind === 2) pen.at(x, y, random() * 180, () => pen.path("M-9 0 q2.25 -4 4.5 0 t4.5 0 t4.5 0 t4.5 0", { stroke: color, width: 2.4, cap: "round" }));
    else pen.at(x, y, random() * 360, () => pen.path("M-4 -2 H4 V2 H-4Z", { fill: color }));
  }
}

/** A scatter of sprinkles, 140 × 100. */
export function sprinkles(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 26; i += 1) {
    sprinkle(pen, 10 + random() * 120, 10 + random() * 80, 7 + random() * 3, random() * 180, SPRINKLE_COLORS[i % (SPRINKLE_COLORS.length - 1)]!);
  }
  for (let i = 0; i < 6; i += 1) pen.circle(10 + random() * 120, 10 + random() * 80, 2.2, { fill: "petalDeep" });
}

/* ------------------------------ the cake ------------------------------ */

/** A two-tier birthday cake on a stand, dripping frosting, rosettes, pearls and three lit candles, 300 × 280. */
export function cakeHero(pen: Pen, memorial = false): void {
  const random = artRandom(4);
  pen.circle(150, 60, 70, { fill: "sun", op: 0.16 });
  pen.path("M120 262 H180 L172 244 H128Z", { fill: "white", stroke: "edge", width: 1.6, join: "round" });
  pen.ellipse(150, 244, 128, 12, { fill: "white", stroke: "edge", width: 1.6 });
  pen.path("M40 150 H260 V228 C260 236 254 240 246 240 H54 C46 240 40 236 40 228Z", { fill: "petalLight" });
  pen.path("M40 196 H260 V206 H40Z", { fill: "petal", op: 0.6 });
  pen.path(dripPath(38, 262, 144, 164, 30, 3), { fill: "white" });
  pen.path("M48 170 V226", { stroke: "#ffffff", sop: 0.5, width: 4, cap: "round" });
  for (let x = 48; x <= 252; x += 12) pen.circle(x, 236, 4.2, { fill: "white", stroke: "edge", width: 1 });
  for (let i = 0; i < 18; i += 1) sprinkle(pen, 56 + random() * 188, 214 + random() * 14, 6, random() * 180, SPRINKLE_COLORS[i % 6]!);
  pen.path("M86 92 H214 V146 H86Z", { fill: "leafLight" });
  pen.path(dripPath(84, 216, 88, 104, 22, 9), { fill: "petal" });
  pen.path("M94 110 V140", { stroke: "#ffffff", sop: 0.5, width: 3.4, cap: "round" });
  for (let x = 96; x <= 204; x += 18) rosette(pen, x, 148, 9, "white", "petalLight", x);
  const candles: [number, Paint][] = memorial ? [[150, "lilac"]] : [[118, "lilac"], [150, "center"], [182, "leaf"]];
  for (const [x, color] of candles) {
    pen.path(`M${x - 5} 88 V52 H${x + 5} V88Z`, { fill: color, stroke: "ink", sop: 0.2, width: 1 });
    for (const y of [58, 68, 78]) pen.path(`M${x - 5} ${y + 4} L${x + 5} ${y - 2}`, { stroke: "#ffffff", sop: 0.85, width: 2.4 });
    pen.path(`M${x} 52 V46`, { stroke: "ink", sop: 0.6, width: 1.4 });
    pen.circle(x, 36, 12, { fill: "sun", op: 0.35 });
    pen.path(`M${x} 26 C${x + 7} 34 ${x + 6} 44 ${x} 46 C${x - 6} 44 ${x - 7} 34 ${x} 26Z`, { fill: "center" });
    pen.path(`M${x} 33 C${x + 3} 37 ${x + 3} 43 ${x} 44 C${x - 3} 43 ${x - 3} 37 ${x} 33Z`, { fill: "autumn" });
  }
  if (!memorial) {
    cherry(pen, 102, 84, 7, -14);
    cherry(pen, 200, 84, 7, 16);
  }
  for (const [x, y, r] of [[34, 70, 10], [272, 96, 8], [60, 30, 7], [250, 40, 9]] as const) {
    pen.path(`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`, {
      fill: memorial ? "lilac" : "center",
    });
  }
}

/* ------------------------------ paper things ------------------------------ */

/** A paper lace doily: a scalloped edge, a ring of punched holes and petal cut-outs round a plain middle to write on, 200 box. */
export function doily(pen: Pen): void {
  const edge: Point[] = [];
  const n = 32;
  for (let i = 0; i < n * 4; i += 1) {
    const a = (i / (n * 4)) * Math.PI * 2;
    const r = 96 - Math.abs(Math.sin((a * n) / 2)) * -0 - (1 - Math.abs(Math.sin((a * n) / 2))) * 7;
    edge.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r]);
  }
  let holes = "";
  for (let i = 0; i < n; i += 1) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    holes += ` ${hole(100 + Math.cos(a) * 82, 100 + Math.sin(a) * 82, 3.2)}`;
  }
  const petals = 16;
  for (let i = 0; i < petals; i += 1) {
    const a = (i / petals) * Math.PI * 2;
    const cx = 100 + Math.cos(a) * 68;
    const cy = 100 + Math.sin(a) * 68;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const p = (u: number, v: number): string => `${f(cx + ca * u - sa * v)} ${f(cy + sa * u + ca * v)}`;
    // A teardrop, traced against the outline's direction so it punches through.
    holes += ` M${p(-6, 0)} C${p(-6, -4)} ${p(4, -4.5)} ${p(7, 0)} C${p(4, 4.5)} ${p(-6, 4)} ${p(-6, 0)}Z`;
  }
  const d = `${smoothPath(edge, true, 1)}${holes}`;
  pen.at(1.5, 2.5, 0, () => pen.path(d, { fill: "#28323c", op: 0.1 }));
  pen.path(d, { fill: "white" });
  // A blush of pink in the middle, so the lace reads against cream paper.
  pen.circle(100, 100, 58, { fill: "petalLight", op: 0.55 });
  pen.circle(100, 100, 58, { stroke: "petal", sop: 0.6, width: 1.4, dash: [3, 4], cap: "round" });
  pen.circle(100, 100, 88, { stroke: "edge", sop: 0.7, width: 1 });
}

/** A strip of mint washi tape printed with sprinkles, ends torn, 240 × 60. */
export function sprinkleTape(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const edge = (x: number, from: number, to: number) => {
    const out: string[] = [];
    const step = from < to ? 5 : -5;
    for (let y = from; step > 0 ? y <= to : y >= to; y += step) out.push(`L${f(x + (random() - 0.5) * 6)} ${y}`);
    return out.join(" ");
  };
  pen.path(`M14 11 L226 11 ${edge(226, 11, 49)} L14 49 ${edge(14, 49, 11)}Z`, { fill: "leafLight", op: 0.95 });
  for (let i = 0; i < 24; i += 1) {
    sprinkle(pen, 22 + i * 8.6 + random() * 3, 18 + random() * 24, 5.5, random() * 180, (["petal", "center", "lilac", "white", "blue"] as const)[i % 5]);
  }
}

/** Frosting dripping from the top of a page, sprinkled, 1200 × 170. */
export function dripBand(pen: Pen, seed = 1): void {
  pen.path(dripPath(-10, 1210, -10, 60, 90, seed), { fill: "petal" });
  pen.path(dripPath(-10, 1210, -10, 46, 70, seed + 3), { fill: "petalLight" });
  pen.path("M-10 30 C300 22 900 22 1210 30", { stroke: "#ffffff", sop: 0.55, width: 5, cap: "round" });
  const random = artRandom(seed + 9);
  for (let i = 0; i < 70; i += 1) sprinkle(pen, random() * 1200, 6 + random() * 34, 9, random() * 180, (["leaf", "center", "lilac", "white", "blue", "autumn"] as const)[i % 6]);
}

/* ------------------------------ arrangements ------------------------------ */

/** A party in a corner, 400 box: a cupcake, balloons, a lollipop, macarons, streamers and confetti round the middle. */
export function treatsCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const colors: readonly Paint[] = ["petal", "leaf", "center", "lilac", "blue"];
  for (let i = 0; i < 40; i += 1) {
    const a = random() * Math.PI * 2;
    const d = 120 + random() * 70;
    const x = 200 + Math.cos(a) * d;
    const y = 200 + Math.sin(a) * d;
    if (i % 3 === 0) pen.circle(x, y, 3.5 + random() * 3, { fill: colors[i % colors.length]! });
    else sprinkle(pen, x, y, 9, random() * 180, colors[i % colors.length]!);
  }
  if (!memorial) pen.at(186, 30, 10, () => balloons(pen), 1.15);
  pen.at(70, 140, -24, () => lollipop(pen), 1.05);
  pen.at(250, 214, 8, () => macarons(pen), 1);
  pen.at(76, 230, -12, () => gift(pen), memorial ? 1.1 : 0.95);
  pen.at(124, 108, 0, () => cupcake(pen), 1.6);
  if (memorial) {
    rosette(pen, 300, 140, 26, "white", "petalLight");
    rosette(pen, 120, 330, 22, "white", "leafLight");
  }
}

/** Piped rosettes, pearls, sprinkles and cherries round a circle of radius 252 in a 600 box, a gap at the lower right. */
export function treatsWreath(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const R = 252;
  const inGap = (a: number) => {
    const norm = ((a % 360) + 360) % 360;
    return norm > 22 && norm < 70;
  };
  const point = (a: number, r = R): Point => [300 + Math.cos((a * Math.PI) / 180) * r, 300 + Math.sin((a * Math.PI) / 180) * r];
  const frostings: [Paint, Paint][] = memorial ? [["white", "edge"], ["petalLight", "petal"], ["white", "leafLight"]] : [["white", "petalLight"], ["petalLight", "petal"], ["leafLight", "leaf"], ["white", "lilac"]];
  let k = 0;
  for (let a = 74; a < 74 + 360; a += 9) {
    if (inGap(a) || inGap(a + 4)) continue;
    const [x, y] = point(a, R + (k % 2 ? 6 : -6));
    const [c, d] = frostings[k % frostings.length]!;
    rosette(pen, x, y, 26 + (k % 3) * 3, c, d, a);
    k += 1;
  }
  for (let a = 78; a < 78 + 360; a += 9) {
    if (inGap(a)) continue;
    const [px, py] = point(a, R + 30);
    const [qx, qy] = point(a + 2, R - 30);
    pen.circle(px, py, 5, { fill: "white", stroke: "edge", width: 1 });
    pen.circle(qx, qy, 4, { fill: "white", stroke: "edge", width: 1 });
  }
  if (!memorial) {
    for (let i = 0; i < 70; i += 1) {
      const a = 74 + random() * 340;
      if (inGap(a)) continue;
      const side = random() < 0.5 ? -1 : 1;
      const [x, y] = point(a, R + side * (44 + random() * 18));
      sprinkle(pen, x, y, 9, random() * 180, SPRINKLE_COLORS[i % (SPRINKLE_COLORS.length - 1)]!);
    }
    for (const a of [100, 160, 210, 270, 330, 10]) {
      if (inGap(a)) continue;
      const [x, y] = point(a, R - 6);
      cherry(pen, x, y - 6, 9, a % 20 ? 18 : -18);
    }
  } else {
    for (const a of [130, 230, 330]) {
      const [x, y] = point(a, R + 30);
      pen.path(`M${x} ${y - 9} Q${x + 1.6} ${y - 1.6} ${x + 9} ${y} Q${x + 1.6} ${y + 1.6} ${x} ${y + 9} Q${x - 1.6} ${y + 1.6} ${x - 9} ${y} Q${x - 1.6} ${y - 1.6} ${x} ${y - 9}Z`, { fill: "center" });
    }
  }
}

/* ------------------------------ the library ------------------------------ */

export const TREATS = {
  treatsCupcake: defineArt("treats-cupcake", 100, 130, (pen) => cupcake(pen)),
  treatsCupcakeMint: defineArt("treats-cupcake-mint", 100, 130, (pen) => cupcake(pen, "leafLight", "leaf", "petal")),
  treatsBoneCookie: defineArt("treats-bone-cookie", 140, 80, (pen) => boneCookie(pen)),
  treatsFishCookie: defineArt("treats-fish-cookie", 140, 80, (pen) => fishCookie(pen)),
  treatsPawCookie: defineArt("treats-paw-cookie", 100, 100, (pen) => pawCookie(pen)),
  treatsDonut: defineArt("treats-donut", 100, 100, (pen) => donut(pen)),
  treatsLollipop: defineArt("treats-lollipop", 90, 150, (pen) => lollipop(pen)),
  treatsIceCream: defineArt("treats-ice-cream", 90, 150, (pen) => iceCream(pen)),
  treatsMacarons: defineArt("treats-macarons", 130, 110, (pen) => macarons(pen)),
  treatsBalloons: defineArt("treats-balloons", 120, 190, (pen) => balloons(pen)),
  treatsBalloonDog: defineArt("treats-balloon-dog", 150, 120, (pen) => balloonDog(pen)),
  treatsBalloonCat: defineArt("treats-balloon-cat", 150, 120, (pen) => balloonCat(pen)),
  treatsPartyHat: defineArt("treats-party-hat", 100, 130, (pen) => partyHat(pen)),
  treatsGift: defineArt("treats-gift", 110, 110, (pen) => gift(pen)),
  treatsSprinkles: defineArt("treats-sprinkles", 140, 100, (pen) => sprinkles(pen, 5)),
  treatsConfetti: defineArt("treats-confetti", 160, 120, (pen) => confetti(pen, 3)),
  treatsStreamers: defineArt("treats-streamers", 200, 160, (pen) => streamers(pen)),
  treatsCakeHero: defineArt("treats-cake-hero", 300, 280, (pen) => cakeHero(pen)),
  treatsCakeMemorial: defineArt("treats-cake-memorial", 300, 280, (pen) => cakeHero(pen, true)),
  treatsBunting: defineArt("treats-bunting", 600, 130, (pen) => bunting(pen, 2)),
  treatsDripBand: defineArt("treats-drip-band", 1200, 170, (pen) => dripBand(pen, 4)),
  treatsDoily: defineArt("treats-doily", 200, 200, (pen) => doily(pen), { textBoxes: { label: { x: 56, y: 62, w: 88, h: 76 } } }),
  treatsTape: defineArt("treats-tape-sprinkles", 240, 60, (pen) => sprinkleTape(pen, 6)),
  treatsCorner: defineArt("treats-corner", 400, 400, (pen) => treatsCorner(pen, 3)),
  treatsCornerMemorial: defineArt("treats-corner-memorial", 400, 400, (pen) => treatsCorner(pen, 3, true)),
  treatsWreath: defineArt("treats-wreath", 600, 600, (pen) => treatsWreath(pen, 5)),
  treatsWreathMemorial: defineArt("treats-wreath-memorial", 600, 600, (pen) => treatsWreath(pen, 5, true)),
};

/** The pieces drawn to be stuck on with a white die-cut edge. */
export const TREATS_STICKERS: readonly (keyof typeof TREATS)[] = [
  "treatsCupcake", "treatsBoneCookie", "treatsPawCookie", "treatsDonut", "treatsLollipop", "treatsIceCream", "treatsMacarons", "treatsBalloonDog", "treatsPartyHat", "treatsGift", "treatsFishCookie", "treatsBalloonCat",
];
