import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { leafPath } from "@/lib/book/design/ornaments/garden";
import { artRandom, blob, num, rotate, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Wildflower Meadow: the flowers of a field in June rather than a garden's
 * — crinkled poppies, fringed cornflowers, glossy buttercups, chamomile,
 * clover, a dandelion clock and seeding grasses — with a bee, a little blue
 * butterfly and a ladybird. Sunny and airy where Garden Party is lush.
 *
 * Original vector drawings for this book. Colour roles: `petal` is the
 * poppy, `blue` the cornflower, `center` the buttercup, `lilac` the clover,
 * `sand` and `gold` the ripe grass.
 */

const f = num;

/* ------------------------------ parts ------------------------------ */

/** A thin, curving stem from (x, y) to (x + dx, y - h). */
function stem(pen: Pen, x: number, y: number, h: number, dx: number, width = 2.4, color: Paint = "leafDeep"): void {
  pen.path(`M${f(x)} ${f(y)} C${f(x + dx * 0.1)} ${f(y - h * 0.4)} ${f(x + dx * 0.6)} ${f(y - h * 0.75)} ${f(x + dx)} ${f(y - h)}`, {
    stroke: color,
    width,
    cap: "round",
    sop: 0.85,
  });
}

/** A poppy seen from above: four broad, crinkled petals round a dark seed head. */
export function poppy(pen: Pen, cx: number, cy: number, R: number, seed = 1, tilt = 0): void {
  const random = artRandom(seed);
  pen.at(cx, cy, tilt, () => {
    for (let i = 0; i < 4; i += 1) {
      const a = i * 90 + 45 + (random() - 0.5) * 18;
      const radians = (a * Math.PI) / 180;
      const d = blob(Math.cos(radians) * R * 0.46, Math.sin(radians) * R * 0.46, R * 0.62, R * 0.55, { seed: seed * 7 + i, wobble: 0.13, rotation: a, n: 13 });
      pen.wash(d, i % 2 ? "petal" : "petalLight", { op: 0.88, edge: 0.55, edgeWidth: 1.8 });
      // The crinkle: two faint creases on each petal.
      for (const k of [-0.35, 0.3]) {
        const b = radians + k;
        pen.path(`M${f(Math.cos(radians) * R * 0.18)} ${f(Math.sin(radians) * R * 0.18)} Q${f(Math.cos(b) * R * 0.55)} ${f(Math.sin(b) * R * 0.55)} ${f(Math.cos(b) * R * 0.85)} ${f(Math.sin(b) * R * 0.85)}`, {
          stroke: "petalDeep",
          sop: 0.35,
          width: 1.4,
          cap: "round",
        });
      }
    }
    // The dark blotch at the base of the petals, then the seed head.
    pen.circle(0, 0, R * 0.3, { fill: "ink", op: 0.55 });
    pen.circle(0, 0, R * 0.17, { fill: "leafLight" });
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      pen.path(`M0 0 L${f(Math.cos(a) * R * 0.16)} ${f(Math.sin(a) * R * 0.16)}`, { stroke: "leafDeep", width: 1.2, sop: 0.7 });
    }
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      pen.path(`M${f(Math.cos(a) * R * 0.19)} ${f(Math.sin(a) * R * 0.19)} L${f(Math.cos(a) * R * 0.3)} ${f(Math.sin(a) * R * 0.3)}`, { stroke: "ink", sop: 0.6, width: 1.1, cap: "round" });
      pen.circle(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, R * 0.022 + 0.5, { fill: "ink", op: 0.75 });
    }
    pen.path(blob(-R * 0.25, -R * 0.3, R * 0.16, R * 0.07, { seed, rotation: -35 }), { fill: "#ffffff", op: 0.3 });
  });
}

/** A poppy bud, nodding on its hairy stem: the shape every poppy field is full of. */
function poppyBud(pen: Pen, x: number, y: number, R: number, angle: number, seed = 3): void {
  pen.at(x, y, angle, () => {
    pen.path(`M0 0 C${f(R * 0.2)} ${f(-R * 1.4)} ${f(R * 1.2)} ${f(-R * 2)} ${f(R * 1.3)} ${f(-R * 1.1)}`, { stroke: "leafDeep", width: 2.2, cap: "round", sop: 0.85 });
    pen.at(R * 1.3, -R * 0.75, 15, () => {
      pen.wash(blob(0, 0, R * 0.42, R * 0.6, { seed, wobble: 0.08 }), "leaf", { op: 0.9, edge: 0.5, edgeWidth: 1.6 });
      pen.path(`M${f(-R * 0.1)} ${f(R * 0.5)} Q${f(R * 0.25)} 0 ${f(R * 0.05)} ${f(-R * 0.5)}`, { stroke: "leafDeep", sop: 0.4, width: 1.2 });
      pen.path(`M${f(-R * 0.15)} ${f(-R * 0.45)} C${f(-R * 0.4)} ${f(-R * 0.1)} ${f(-R * 0.2)} ${f(R * 0.3)} ${f(-R * 0.05)} ${f(R * 0.55)}`, { stroke: "petal", sop: 0.75, width: 2, cap: "round" });
    });
  });
}

/** A cornflower: a ring of fringed, trumpet florets round a dark heart. */
export function cornflower(pen: Pen, cx: number, cy: number, R: number, seed = 1, tilt = 0, squash = 1): void {
  const random = artRandom(seed);
  pen.at(
    cx,
    cy,
    tilt,
    () => {
      const n = 9;
      for (let i = 0; i < n; i += 1) {
        const a = (i * 360) / n + (random() - 0.5) * 12;
        pen.with(rotate(a), () => {
          const l = R * (0.92 + random() * 0.14);
          const w = R * 0.26;
          // A floret: narrow at the heart, flaring to a five-toothed edge.
          const d = `M0 ${f(-R * 0.2)} L${f(-w * 0.35)} ${f(-l * 0.55)} L${f(-w)} ${f(-l * 0.9)} L${f(-w * 0.6)} ${f(-l)} L${f(-w * 0.25)} ${f(-l * 0.88)} L0 ${f(-l * 1.02)} L${f(w * 0.25)} ${f(-l * 0.88)} L${f(w * 0.6)} ${f(-l)} L${f(w)} ${f(-l * 0.9)} L${f(w * 0.35)} ${f(-l * 0.55)} Z`;
          pen.path(d, { fill: i % 2 ? "blue" : "blueDeep", op: 0.9, stroke: "blueDeep", sop: 0.55, width: 1.2, join: "round" });
        });
      }
      for (let i = 0; i < 7; i += 1) {
        const a = random() * Math.PI * 2;
        const d = random() * R * 0.2;
        pen.circle(Math.cos(a) * d, Math.sin(a) * d, R * 0.09, { fill: "lilacDeep", op: 0.85 });
      }
      pen.circle(0, 0, R * 0.16, { fill: "blueDeep" });
    },
    1,
    squash,
  );
}

/** A buttercup: five round, glossy petals cupped round a green eye. */
export function buttercup(pen: Pen, cx: number, cy: number, R: number, seed = 1, tilt = 0): void {
  const random = artRandom(seed);
  pen.at(cx, cy, tilt, () => {
    for (let i = 0; i < 5; i += 1) {
      const a = i * 72 + random() * 8;
      const radians = ((a - 90) * Math.PI) / 180;
      const px = Math.cos(radians) * R * 0.5;
      const py = Math.sin(radians) * R * 0.5;
      pen.path(blob(px, py, R * 0.5, R * 0.46, { seed: seed + i, wobble: 0.06, rotation: a, n: 9 }), { fill: "center", stroke: "centerDeep", sop: 0.65, width: 1.4 });
      pen.path(blob(px * 0.8, py * 0.8 - R * 0.06, R * 0.16, R * 0.08, { seed: seed + i + 9, rotation: a }), { fill: "#ffffff", op: 0.55 });
    }
    pen.circle(0, 0, R * 0.2, { fill: "leafLight" });
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      pen.circle(Math.cos(a) * R * 0.22, Math.sin(a) * R * 0.22, R * 0.04 + 0.5, { fill: "centerDeep" });
    }
  });
}

/** Chamomile: a small flat daisy, many thin petals round a high yellow dome. */
export function chamomile(pen: Pen, cx: number, cy: number, R: number, seed = 1, tilt = 0): void {
  const random = artRandom(seed);
  pen.at(cx, cy, tilt, () => {
    const n = 18;
    for (let i = 0; i < n; i += 1) {
      const a = (i * 360) / n + (random() - 0.5) * 8;
      pen.with(rotate(a), () =>
        pen.path(`M0 ${f(-R * 0.22)} C${f(-R * 0.1)} ${f(-R * 0.5)} ${f(-R * 0.08)} ${f(-R * 0.9)} 0 ${f(-R)} C${f(R * 0.08)} ${f(-R * 0.9)} ${f(R * 0.1)} ${f(-R * 0.5)} 0 ${f(-R * 0.22)}Z`, {
          fill: "white",
          stroke: "edge",
          width: 1.1,
        }),
      );
    }
    pen.circle(0, 0, R * 0.3, { fill: "center" });
    pen.circle(R * 0.06, R * 0.07, R * 0.22, { fill: "centerDeep", op: 0.35 });
  });
}

/** A clover head and its three round leaves, 100 × 140. */
function clover(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  stem(pen, 50, 138, 92, -4, 2.4);
  pen.at(46, 108, 0, () => {
    for (let i = 0; i < 3; i += 1) {
      pen.at(0, 0, i * 120 + 20, () => pen.path("M0 0 C-12 -6 -14 -22 -4 -24 C0 -25 1 -21 0 -18 C1 -21 4 -25 8 -24 C16 -22 12 -6 0 0Z", { fill: i ? "leaf" : "leafLight", stroke: "leafDeep", sop: 0.5, width: 1.2 }));
    }
  });
  for (let i = 0; i < 26; i += 1) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * 15;
    pen.ellipse(47 + Math.cos(a) * d, 36 + Math.sin(a) * d * 1.15, 4, 6.5, { fill: i % 3 ? "lilac" : "lilacDeep", op: 0.85 }, (a * 180) / Math.PI + 90);
  }
}

/** Ripe grass: a long stem and a nodding, seeded head. */
function grassHead(pen: Pen, x: number, y: number, h: number, lean: number, seed = 1, color: Paint = "gold"): void {
  const random = artRandom(seed);
  stem(pen, x, y, h, lean, 1.8, "leaf");
  const tipX = x + lean;
  const tipY = y - h;
  for (let i = 0; i < 9; i += 1) {
    const t = i / 9;
    const px = x + lean * (0.75 + t * 0.25);
    const py = y - h * (0.75 + t * 0.25);
    const side = i % 2 ? 1 : -1;
    pen.ellipse(px + side * 3.5, py, 2.2, 5.5, { fill: color, op: 0.85 }, side * 30 + lean * 0.3 + (random() - 0.5) * 10);
  }
  pen.ellipse(tipX, tipY - 2, 2, 5, { fill: color, op: 0.85 });
}

/** A tuft of meadow grass, blades fanning from (x, y). */
function grassTuft(pen: Pen, x: number, y: number, h: number, seed = 1, blades = 7): void {
  const random = artRandom(seed);
  for (let i = 0; i < blades; i += 1) {
    const lean = (i - (blades - 1) / 2) * h * 0.12 + (random() - 0.5) * h * 0.1;
    const l = h * (0.6 + random() * 0.4);
    const w = 3 + random() * 2;
    pen.path(`M${f(x - w)} ${f(y)} C${f(x - w * 0.6)} ${f(y - l * 0.5)} ${f(x + lean * 0.6)} ${f(y - l * 0.85)} ${f(x + lean)} ${f(y - l)} C${f(x + lean * 0.5)} ${f(y - l * 0.8)} ${f(x + w * 0.5)} ${f(y - l * 0.45)} ${f(x + w)} ${f(y)}Z`, {
      fill: i % 3 === 0 ? "leafDeep" : i % 2 ? "leaf" : "leafLight",
      op: 0.85,
    });
  }
}

/** A dandelion clock: a ring of seeds on fine spokes, two blowing away. */
function dandelion(pen: Pen, x: number, y: number, R: number, seed = 1): void {
  const random = artRandom(seed);
  stem(pen, x, y + R * 3.4, R * 3.4, 4, 2, "leaf");
  pen.circle(x, y, R * 0.16, { fill: "sand" });
  for (let i = 0; i < 30; i += 1) {
    const a = (i / 30) * Math.PI * 2 + random() * 0.1;
    const r = R * (0.85 + random() * 0.15);
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * r;
    pen.path(`M${f(x + Math.cos(a) * R * 0.15)} ${f(y + Math.sin(a) * R * 0.15)} L${f(ex)} ${f(ey)}`, { stroke: "rock", sop: 0.45, width: 0.9 });
    pen.circle(ex, ey, 1.6, { fill: "rock", op: 0.5 });
  }
  for (const [dx, dy] of [
    [R * 1.6, -R * 0.9],
    [R * 2.3, -R * 1.5],
  ] as const) {
    pen.path(`M${f(x + dx)} ${f(y + dy)} l-4 6 M${f(x + dx)} ${f(y + dy)} l-6 -2 M${f(x + dx)} ${f(y + dy)} l1 -6`, { stroke: "rock", sop: 0.5, width: 0.9, cap: "round" });
  }
}

/** A long leaf on its own, for the sprays. */
function blade(pen: Pen, x: number, y: number, length: number, angle: number, color: Paint, seed: number, width = 0.16): void {
  pen.at(x, y, angle, () => pen.wash(leafPath(length, length * width, seed, 0.25), color, { op: 0.8, edge: 0.4, edgeWidth: 1.4 }));
}

/* ------------------------------ creatures ------------------------------ */

/** A round bumblebee in flight, 100 × 80, with a dotted trail behind her. */
function bee(pen: Pen, trail = true): void {
  if (trail) pen.path("M4 66 C18 74 30 62 26 54 C22 46 12 54 20 60 C28 66 40 60 46 50", { stroke: "ink", sop: 0.45, width: 1.6, cap: "round", dash: [1, 5] });
  pen.ellipse(60, 30, 13, 9, { fill: "#ffffff", op: 0.7, stroke: "blueDeep", sop: 0.4, width: 1.2 }, -30);
  pen.ellipse(74, 28, 12, 8, { fill: "#ffffff", op: 0.6, stroke: "blueDeep", sop: 0.4, width: 1.2 }, 25);
  pen.ellipse(66, 48, 18, 14, { fill: "center", stroke: "ink", sop: 0.7, width: 1.6 });
  pen.clip("M48 48 A18 14 0 1 0 84 48 A18 14 0 1 0 48 48Z", () => {
    pen.path("M58 30 Q54 48 58 64 L64 64 Q60 48 64 30Z", { fill: "ink", op: 0.85 });
    pen.path("M70 30 Q66 48 70 64 L76 64 Q72 48 76 30Z", { fill: "ink", op: 0.85 });
  });
  pen.circle(84, 46, 7, { fill: "ink", op: 0.9 });
  pen.circle(86, 44, 1.5, { fill: "#ffffff" });
  pen.path("M88 40 Q92 32 96 32 M86 40 Q88 32 92 30", { stroke: "ink", width: 1.3, cap: "round", sop: 0.8 });
}

/** A little blue butterfly, wings open, 100 × 90. */
function blueButterfly(pen: Pen): void {
  const wing = (side: 1 | -1) => {
    pen.with([side, 0, 0, 1, 50, 0], () => {
      pen.wash("M2 42 C10 14 30 4 44 10 C50 16 46 34 30 44 C22 48 10 48 2 42Z", "blue", { op: 0.85, edge: 0.6, edgeWidth: 1.6 });
      pen.wash("M3 48 C14 50 28 52 30 62 C30 76 18 84 10 78 C4 72 2 58 3 48Z", "blueDeep", { op: 0.7, edge: 0.5, edgeWidth: 1.4 });
      for (const [x, y] of [[40, 14], [44, 24], [38, 36], [26, 74], [16, 80]] as const) pen.circle(x, y, 1.8, { fill: "#ffffff", op: 0.85 });
      pen.circle(18, 30, 3.5, { fill: "ink", op: 0.35 });
    });
  };
  wing(1);
  wing(-1);
  pen.path("M50 22 Q51 46 50 70", { stroke: "ink", width: 3, cap: "round", sop: 0.8 });
  pen.path("M50 22 Q46 10 40 6 M50 22 Q54 10 60 6", { stroke: "ink", width: 1.4, cap: "round", sop: 0.75 });
}

/** A ladybird, seen from above, 60 box. */
function ladybird(pen: Pen): void {
  for (const [x1, y1, x2, y2] of [[14, 28, 4, 24], [12, 40, 2, 42], [14, 50, 6, 58], [46, 28, 56, 24], [48, 40, 58, 42], [46, 50, 54, 58]] as const) {
    pen.path(`M${x1} ${y1} L${x2} ${y2}`, { stroke: "ink", width: 2, cap: "round", sop: 0.8 });
  }
  pen.ellipse(30, 17, 9, 6, { fill: "ink" });
  pen.path("M30 18 C14 18 8 30 10 40 C12 52 22 56 30 56 C38 56 48 52 50 40 C52 30 46 18 30 18Z", { fill: "petal", stroke: "petalDeep", width: 1.6 });
  pen.path("M30 19 L30 56", { stroke: "ink", width: 1.6, sop: 0.8 });
  for (const [x, y, r] of [[20, 30, 4], [40, 30, 4], [18, 44, 3.4], [42, 44, 3.4], [30, 50, 0]] as const) if (r) pen.circle(x, y, r, { fill: "ink", op: 0.85 });
  pen.ellipse(22, 25, 4, 2, { fill: "#ffffff", op: 0.6 }, -30);
}

/* ------------------------------ arrangements ------------------------------ */

/** A loose, airy corner spray in a 400 box: grasses fanning wide, poppies and cornflowers among them. */
function meadowSpray(pen: Pen, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  const fan = [150, 175, 200, 222, 245, 268, 290, 312, 335, 0, 25, 60];
  fan.forEach((a, i) => {
    const radians = ((a - 90) * Math.PI) / 180;
    const length = 150 + random() * 60;
    const x = 200 + Math.cos(radians) * 30;
    const y = 200 + Math.sin(radians) * 30;
    if (i % 3 === 0) {
      pen.at(x, y, a, () => grassHead(pen, 0, 0, length, (random() - 0.5) * 30, seed + i, i % 2 ? "gold" : "sand"));
    } else if (i % 3 === 1) {
      blade(pen, x, y, length * 0.75, a, i % 2 ? "leafLight" : "leaf", seed + i);
    } else {
      pen.at(x, y, a, () => {
        stem(pen, 0, 0, length * 0.8, 6, 2);
        if (gentle) chamomile(pen, 6, -length * 0.8, 16, seed + i);
        else cornflower(pen, 6, -length * 0.8, 17, seed + i, -a);
      });
    }
  });
  if (gentle) {
    chamomile(pen, 205, 196, 46, seed + 3, 8);
    cornflower(pen, 286, 150, 30, seed + 4, 20);
    chamomile(pen, 132, 250, 32, seed + 5);
    cornflower(pen, 250, 270, 22, seed + 6);
    chamomile(pen, 120, 160, 20, seed + 7);
    return;
  }
  poppy(pen, 208, 196, 62, seed + 3, 10);
  poppy(pen, 292, 136, 38, seed + 4, -25);
  poppyBud(pen, 118, 214, 16, -60, seed + 5);
  cornflower(pen, 130, 262, 30, seed + 6, 30);
  chamomile(pen, 262, 278, 28, seed + 7);
  buttercup(pen, 300, 230, 20, seed + 8, 10);
  buttercup(pen, 150, 140, 16, seed + 9);
  chamomile(pen, 108, 168, 18, seed + 10);
}

/** A strip of meadow growing up from the foot of the page, 420 × 300. */
function meadowFoot(pen: Pen, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  for (let i = 0; i < 9; i += 1) grassTuft(pen, 20 + i * 48 + random() * 10, 300, 70 + random() * 50, seed + i, 6);
  for (let i = 0; i < 5; i += 1) grassHead(pen, 40 + i * 80 + random() * 20, 300, 200 + random() * 70, (random() - 0.5) * 50, seed + 20 + i, i % 2 ? "sand" : "gold");
  const flowers: [number, number, number, "p" | "c" | "b" | "m"][] = gentle
    ? [[110, 140, 26, "m"], [210, 110, 24, "c"], [300, 150, 28, "m"], [360, 120, 18, "c"], [60, 190, 18, "m"]]
    : [[110, 120, 34, "p"], [210, 92, 22, "c"], [300, 140, 30, "p"], [362, 110, 18, "c"], [60, 176, 16, "b"], [250, 190, 16, "b"], [168, 170, 20, "m"]];
  for (const [x, y, r, kind] of flowers) {
    stem(pen, x + 6, 300, 300 - y, -6, 2.2);
    if (kind === "p") poppy(pen, x, y, r, seed + x);
    if (kind === "c") cornflower(pen, x, y, r, seed + x);
    if (kind === "b") buttercup(pen, x, y, r, seed + x);
    if (kind === "m") chamomile(pen, x, y, r, seed + x);
  }
  if (!gentle) poppyBud(pen, 330, 300, 22, -10, seed + 30);
}

/** A ring of grasses and field flowers round a circle of radius R, its gap at the foot. */
function meadowWreath(pen: Pen, cx: number, cy: number, R: number, seed = 1, gentle = false): void {
  const random = artRandom(seed);
  const steps = 64;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * 360 + 90;
    const norm = ((a % 360) + 360) % 360;
    if (norm > 64 && norm < 116) continue;
    const radians = (a * Math.PI) / 180;
    const x = cx + Math.cos(radians) * R;
    const y = cy + Math.sin(radians) * R;
    if (i % 5 === 0) pen.at(x, y, a + 115, () => grassHead(pen, 0, 0, 62 + random() * 16, 6, seed + i, i % 10 ? "gold" : "sand"));
    else blade(pen, x, y, 44 + random() * 18, a + 135 + (i % 2 ? 34 : -12), i % 3 ? "leafLight" : "leaf", seed + i, 0.3);
    if (i % 3 === 1) blade(pen, x, y, 30 + random() * 10, a - 40 - random() * 20, "leaf", seed + i + 99, 0.32);
  }
  const flowers: [number, "p" | "c" | "b" | "m", number][] = gentle
    ? [[200, "m", 34], [228, "c", 20], [252, "m", 22], [276, "c", 18], [300, "m", 28], [326, "c", 16], [350, "m", 26], [18, "c", 15], [150, "m", 26], [174, "c", 22], [128, "m", 16], [44, "c", 14]]
    : [[200, "p", 46], [228, "c", 22], [250, "b", 16], [272, "p", 30], [296, "m", 24], [320, "c", 18], [344, "p", 36], [14, "c", 17], [36, "b", 14], [150, "m", 28], [174, "p", 40], [128, "b", 15], [104, "c", 13]];
  for (const [a, kind, size] of flowers) {
    const radians = (a * Math.PI) / 180;
    const x = cx + Math.cos(radians) * R;
    const y = cy + Math.sin(radians) * R;
    if (kind === "p") poppy(pen, x, y, size, seed + a, a);
    if (kind === "c") cornflower(pen, x, y, size, seed + a, a);
    if (kind === "b") buttercup(pen, x, y, size, seed + a, a);
    if (kind === "m") chamomile(pen, x, y, size, seed + a, a);
  }
}

/** Petals and seeds blown across a page, 600 box: the meadow's confetti. */
function petalDrift(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const colors: Paint[] = ["petal", "petalLight", "center", "blue", "white", "leafLight"];
  for (let i = 0; i < 64; i += 1) {
    const x = 12 + random() * 576;
    const y = 12 + random() * 576;
    const color = colors[i % colors.length]!;
    const r = 6 + random() * 7;
    if (i % 5 === 4) {
      pen.ellipse(x, y, 1.6, 4, { fill: "sand", op: 0.8 }, random() * 180);
      continue;
    }
    pen.path(blob(x, y, r, r * 0.6, { seed: seed + i, wobble: 0.2, rotation: random() * 180, n: 7 }), {
      fill: color,
      op: color === "white" ? 0.95 : 0.55,
      ...(color === "white" ? { stroke: "edge", sop: 0.7, width: 1 } : {}),
    });
  }
}

/* ------------------------------ the library ------------------------------ */

export const MEADOW = {
  meadowPoppy: defineArt("meadow-poppy", 100, 100, (pen) => poppy(pen, 50, 50, 42, 4, 10)),
  meadowPoppySprig: defineArt("meadow-poppy-sprig", 100, 170, (pen) => {
    stem(pen, 46, 168, 120, 10, 2.6);
    blade(pen, 48, 150, 50, -40, "leaf", 3);
    poppyBud(pen, 48, 168, 16, -8, 5);
    poppy(pen, 56, 46, 36, 6, -10);
  }),
  meadowCornflower: defineArt("meadow-cornflower", 90, 170, (pen) => {
    stem(pen, 44, 168, 128, 4, 2.4);
    blade(pen, 45, 130, 46, 35, "leafLight", 7);
    blade(pen, 46, 112, 40, -30, "leaf", 8);
    cornflower(pen, 48, 40, 30, 9, 10);
  }),
  meadowButtercups: defineArt("meadow-buttercups", 110, 130, (pen) => {
    stem(pen, 54, 128, 84, -18, 2.2);
    stem(pen, 56, 128, 70, 22, 2.2);
    stem(pen, 55, 128, 100, 4, 2.2);
    blade(pen, 55, 124, 40, -55, "leaf", 2);
    blade(pen, 55, 124, 38, 50, "leafLight", 3);
    buttercup(pen, 36, 44, 18, 2, 10);
    buttercup(pen, 78, 58, 15, 3, -15);
    buttercup(pen, 59, 28, 13, 4, 30);
  }),
  meadowChamomile: defineArt("meadow-chamomile", 100, 100, (pen) => {
    chamomile(pen, 42, 46, 30, 2);
    chamomile(pen, 74, 66, 20, 3, 20);
    chamomile(pen, 72, 26, 14, 4, 40);
  }),
  meadowClover: defineArt("meadow-clover", 100, 140, (pen) => clover(pen, 3)),
  meadowDandelion: defineArt("meadow-dandelion", 120, 170, (pen) => dandelion(pen, 50, 46, 30, 5)),
  meadowBee: defineArt("meadow-bee", 100, 80, (pen) => bee(pen)),
  meadowBeeAlone: defineArt("meadow-bee-alone", 100, 80, (pen) => bee(pen, false)),
  meadowButterfly: defineArt("meadow-butterfly", 100, 90, (pen) => blueButterfly(pen)),
  meadowLadybird: defineArt("meadow-ladybird", 60, 60, (pen) => ladybird(pen)),
  meadowGrass: defineArt("meadow-grass", 160, 200, (pen) => {
    grassTuft(pen, 80, 200, 120, 4, 9);
    grassHead(pen, 60, 200, 180, -30, 6, "gold");
    grassHead(pen, 92, 200, 190, 24, 7, "sand");
    grassHead(pen, 78, 200, 160, 4, 8, "gold");
  }),
  meadowSpray: defineArt("meadow-spray", 400, 400, (pen) => meadowSpray(pen, 3)),
  meadowSprayB: defineArt("meadow-spray-b", 400, 400, (pen) => meadowSpray(pen, 17)),
  meadowSprayGentle: defineArt("meadow-spray-gentle", 400, 400, (pen) => meadowSpray(pen, 9, true)),
  meadowFoot: defineArt("meadow-foot", 420, 300, (pen) => meadowFoot(pen, 3)),
  meadowFootGentle: defineArt("meadow-foot-gentle", 420, 300, (pen) => meadowFoot(pen, 5, true)),
  meadowWreath: defineArt("meadow-wreath", 600, 600, (pen) => meadowWreath(pen, 300, 300, 252, 5)),
  meadowWreathGentle: defineArt("meadow-wreath-gentle", 600, 600, (pen) => meadowWreath(pen, 300, 300, 252, 5, true)),
  meadowPetals: defineArt("meadow-petals", 600, 600, (pen) => petalDrift(pen, 3)),
  meadowPetalsB: defineArt("meadow-petals-b", 600, 600, (pen) => petalDrift(pen, 11)),
  /** Sunlight on the page: a soft buttery wash, 200 × 160. */
  meadowSunWash: defineArt("meadow-sun-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "center", 13, 0.32)),
  meadowLeafWash: defineArt("meadow-leaf-wash", 200, 160, (pen) => pen.washBlob(100, 80, 92, 70, "leafLight", 15, 0.35)),
  /** A bee's looping flight, dotted, 300 × 120 — a doodle across a page. */
  meadowFlight: defineArt("meadow-flight", 300, 120, (pen) => {
    pen.path(smoothPath([[4, 90], [60, 70], [96, 30], [76, 14], [60, 36], [100, 66], [170, 72], [220, 40], [250, 24], [290, 30]] as Point[], false, 1), {
      stroke: "ink",
      sop: 0.4,
      width: 2,
      cap: "round",
      dash: [1, 7],
    });
  }),
};
