import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { artRandom, multiply, num, scale, smoothPath, translate, type Point } from "@/lib/book/design/paths";

/**
 * Road Trip: a book of many places. A two-tone camper van with a suitcase on
 * its roof, a 70s sunset in stripes, a folded map, the dashed line of the
 * route with a heart pin at its end, a mile marker, a kraft luggage tag, a
 * postage stamp and a postcard, a suitcase covered in travel stickers, a
 * compass, a signpost — and the wildflowers along the verge: poppies,
 * cosmos and Queen Anne's lace.
 *
 * Original vector drawings for this book; no real makes, brands or
 * landmarks. Roles keep their meanings: `blueDeep` and `sea` are the teal of
 * the van and the rivers, `autumn` is rust, `gold` mustard, `cream` the
 * van's roof and the paper, `sand` kraft card and the map, `rock` the road.
 */

const f = num;

function inset(pen: Pen, x: number, y: number, s: number, dx: number, dy: number, body: () => void): void {
  pen.with(multiply(translate(x + dx, y + dy), multiply(scale(s), translate(-x, -y))), body);
}

/** A perforated edge round a w × h box at (x, y): half-round bites every `gap`. */
export function perforated(w: number, h: number, r: number, gap: number, x = 0, y = 0): string {
  const across = Math.floor(w / gap);
  const padX = (w - across * gap) / 2;
  const down = Math.floor(h / gap);
  const padY = (h - down * gap) / 2;
  let d = `M${f(x)} ${f(y)} L${f(x + padX)} ${f(y)}`;
  for (let i = 0; i < across; i += 1) {
    const cx = x + padX + i * gap + gap / 2;
    d += ` L${f(cx - r)} ${f(y)} A${r} ${r} 0 0 0 ${f(cx + r)} ${f(y)}`;
  }
  d += ` L${f(x + w)} ${f(y)}`;
  for (let i = 0; i < down; i += 1) {
    const cy = y + padY + i * gap + gap / 2;
    d += ` L${f(x + w)} ${f(cy - r)} A${r} ${r} 0 0 0 ${f(x + w)} ${f(cy + r)}`;
  }
  d += ` L${f(x + w)} ${f(y + h)}`;
  for (let i = across - 1; i >= 0; i -= 1) {
    const cx = x + padX + i * gap + gap / 2;
    d += ` L${f(cx + r)} ${f(y + h)} A${r} ${r} 0 0 0 ${f(cx - r)} ${f(y + h)}`;
  }
  d += ` L${f(x)} ${f(y + h)}`;
  for (let i = down - 1; i >= 0; i -= 1) {
    const cy = y + padY + i * gap + gap / 2;
    d += ` L${f(x)} ${f(cy + r)} A${r} ${r} 0 0 0 ${f(x)} ${f(cy - r)}`;
  }
  return `${d}Z`;
}

/* ------------------------------ the van ------------------------------ */

/** A two-tone camper van facing right, curtains in its windows and a suitcase on the roof, 170 × 120. */
export function camper(pen: Pen, colors: { body?: Paint; roof?: Paint; stripe?: Paint } = {}): void {
  const body = colors.body ?? "blueDeep";
  const roof = colors.roof ?? "cream";
  const stripe = colors.stripe ?? "gold";
  pen.ellipse(86, 110, 72, 5, { fill: "ink", op: 0.12 });
  // Luggage on the roof rack.
  pen.path("M40 6 H76 C79 6 80 8 80 10 V20 H36 V10 C36 8 37 6 40 6Z", { fill: "autumn", stroke: "autumnDeep", width: 1.4 });
  pen.path("M48 6 V20 M68 6 V20", { stroke: "barkDeep", sop: 0.6, width: 2.4 });
  pen.path("M52 6 Q58 1 64 6", { stroke: "barkDeep", width: 1.8, cap: "round" });
  pen.path("M86 9 H108 C112 9 114 13 114 15 C114 18 112 20 108 20 H86 C82 20 80 18 80 15 C80 12 82 9 86 9Z", { fill: "petalLight", stroke: "petalDeep", sop: 0.6, width: 1.3 });
  pen.path("M92 9 V20 M100 9 V20 M108 9 V20", { stroke: "petal", width: 2 });
  pen.path("M30 20 H120 M36 20 V24 M112 20 V24", { stroke: "barkDeep", width: 2.4, cap: "round" });
  const shell = "M14 92 L14 40 C14 28 22 22 34 22 L120 22 C136 22 146 28 152 40 L158 62 C160 68 160 74 160 80 L160 90 C160 94 157 96 152 96 L20 96 C16 96 14 94 14 92Z";
  // The two tones as shapes of their own rather than under a clip: a
  // sticker's die-cut edge follows every filled shape, clipped or not.
  pen.path(shell, { fill: roof });
  pen.path("M14 60 L157.45 60 L158 62 C160 68 160 74 160 80 L160 90 C160 94 157 96 152 96 L20 96 C16 96 14 94 14 92Z", { fill: body });
  pen.path("M14 60 H157.45 L159.05 66 H14Z", { fill: stripe });
  pen.path("M14 67.5 H159.4", { stroke: "autumn", width: 1.6 });
  pen.path("M24 30 C40 26 90 26 120 27", { stroke: "#ffffff", sop: 0.7, width: 2.6, cap: "round" });
  for (const x of [24, 56, 88]) {
    const w = 27;
    pen.path(`M${x + 4} 32 H${x + w - 4} C${x + w - 2} 32 ${x + w} 34 ${x + w} 36 V50 H${x} V36 C${x} 34 ${x + 2} 32 ${x + 4} 32Z`, { fill: "sky", stroke: "barkDeep", sop: 0.45, width: 1.4 });
    pen.path(`M${x} 36 Q${x + 4} 42 ${x + 7} 36 Q${x + 10} 42 ${x + 13.5} 36 M${x + w} 36 Q${x + w - 4} 42 ${x + w - 7} 36`, { stroke: "petal", width: 2.6, cap: "round" });
    pen.path(`M${x + 9} 46 L${x + 15} 38`, { stroke: "#ffffff", sop: 0.75, width: 2, cap: "round" });
  }
  pen.path("M124 32 H138 C144 32 147 36 149 42 L152 50 H124Z", { fill: "sky", stroke: "barkDeep", sop: 0.45, width: 1.4, join: "round" });
  pen.path("M134 46 L140 36", { stroke: "#ffffff", sop: 0.75, width: 2, cap: "round" });
  pen.path("M119 30 V90", { stroke: "barkDeep", sop: 0.3, width: 1.4 });
  pen.path("M110 72 H116", { stroke: "cream", width: 2.4, cap: "round" });
  for (const [x, y, r] of [[40, 80, 6], [54, 86, 4.5], [30, 88, 3.6]] as const) {
    for (let i = 0; i < 5; i += 1) {
      const a = (i * 72 * Math.PI) / 180;
      pen.circle(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, { fill: "white" });
    }
    pen.circle(x, y, r * 0.32, { fill: "gold" });
  }
  pen.circle(156, 72, 5, { fill: "sun", stroke: "cream", width: 1.6 });
  pen.path("M150 84 H166 C168 84 168 90 166 90 H150Z M8 86 H18 V92 H8 C6 92 6 86 8 86Z", { fill: "cream", stroke: "barkDeep", sop: 0.5, width: 1.2 });
  pen.path(shell, { stroke: "barkDeep", sop: 0.5, width: 1.6, join: "round" });
  for (const x of [42, 130]) {
    pen.path(`M${x - 18} 96 A18 18 0 0 1 ${x + 18} 96Z`, { fill: "ink", op: 0.25 });
    pen.circle(x, 98, 13, { fill: "barkDeep" });
    pen.circle(x, 98, 6.5, { fill: "cream" });
    pen.circle(x, 98, 2.4, { fill: "gold" });
    pen.path(`M${x - 8} 91 A10 10 0 0 1 ${x - 1} 88`, { stroke: "#ffffff", sop: 0.4, width: 1.8, cap: "round" });
  }
}

/* ------------------------------ the sunset ------------------------------ */

/** A 70s sunset in bands: a half-sun inside rust, coral and mustard arcs, 200 × 120. */
export function sunsetStripes(pen: Pen, colors: readonly Paint[] = ["autumn", "shell", "gold", "sun"], baseline = 110, cx = 100, r = 92): void {
  const n = colors.length;
  const band = r / (n + 0.6);
  colors.forEach((color, i) => {
    const outer = r - i * band;
    const inner = outer - band * 0.78;
    if (i === n - 1) pen.path(`M${f(cx - outer)} ${baseline} A${f(outer)} ${f(outer)} 0 0 1 ${f(cx + outer)} ${baseline}Z`, { fill: color });
    else pen.path(`M${f(cx - outer)} ${baseline} A${f(outer)} ${f(outer)} 0 0 1 ${f(cx + outer)} ${baseline} L${f(cx + inner)} ${baseline} A${f(inner)} ${f(inner)} 0 0 0 ${f(cx - inner)} ${baseline}Z`, { fill: color });
  });
  for (let k = 0; k < 3; k += 1) {
    const w = r * 2 - k * r * 0.5;
    pen.path(`M${f(cx - w / 2)} ${f(baseline + 4 + k * 5)} H${f(cx + w / 2)}`, { stroke: colors[k]!, width: 2.6, cap: "round" });
  }
}

/** The open road in an arched window: a striped sunset, hills, a winding road and the van, 320 × 240. */
export function roadHero(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const window = "M20 236 L20 120 A140 110 0 0 1 300 120 L300 236Z";
  pen.path(window, { fill: "sky" });
  pen.clip(window, () => {
    sunsetStripes(pen, ["autumn", "shell", "gold", "sun"], 128, 160, 112);
    pen.path("M10 132 C70 104 120 118 170 124 C220 108 270 106 310 120 V240 H10Z", { fill: "leafLight" });
    pen.path("M10 158 C60 140 130 150 180 160 C230 146 280 144 310 152 V240 H10Z", { fill: "leaf" });
    pen.path("M10 196 C80 184 160 192 310 186 V240 H10Z", { fill: "sand" });
    for (let i = 0; i < 7; i += 1) {
      const x = 30 + i * 42 + random() * 12;
      const y = 126 + random() * 8;
      pen.path(`M${f(x)} ${f(y - 16)} L${f(x + 6)} ${f(y)} L${f(x - 6)} ${f(y)}Z`, { fill: "leafDeep", op: 0.7 });
    }
    const road = "M150 130 C146 140 128 148 128 160 C128 176 196 180 196 200 C196 218 120 226 96 244 L210 244 C226 226 252 214 248 198 C244 178 168 172 166 160 C164 150 158 140 156 130Z";
    pen.path(road, { fill: "rock" });
    pen.path("M153 132 C150 144 146 150 146 160 C146 176 222 180 222 200 C222 222 170 230 152 244", { stroke: "cream", width: 2.4, dash: [6, 6], cap: "round" });
    pen.at(176, 172, 0, () => camper(pen), 0.42);
  });
  pen.path(window, { stroke: "autumn", width: 4, join: "round" });
  pen.path("M12 236 L12 120 A148 118 0 0 1 308 120 L308 236", { stroke: "autumn", sop: 0.5, width: 1.6, dash: [3, 6], cap: "round" });
}

/* ------------------------------ maps and routes ------------------------------ */

/** A folded paper map, its three panels creased, roads, a river, a park and a dashed route to a heart, 170 × 130. */
export function foldedMap(pen: Pen): void {
  const panels: [Point, Point, Point, Point][] = [
    [[10, 20], [60, 10], [60, 112], [10, 122]],
    [[60, 10], [110, 20], [110, 122], [60, 112]],
    [[110, 20], [160, 10], [160, 112], [110, 122]],
  ];
  const outline = "M10 20 L60 10 L110 20 L160 10 L160 112 L110 122 L60 112 L10 122Z";
  pen.at(2, 4, 0, () => pen.path(outline, { fill: "#28323c", op: 0.12 }));
  panels.forEach((p, i) => {
    pen.path(`M${p.map(([x, y]) => `${x} ${y}`).join(" L")}Z`, { fill: i === 1 ? "sand" : "cream" });
  });
  pen.clip(outline, () => {
    pen.path("M30 70 C50 60 70 76 90 66 C110 56 124 60 140 76 L150 100 L130 112 C110 90 90 96 70 104 C50 112 36 100 30 70Z", { fill: "leafLight", op: 0.7 });
    pen.path("M10 46 C40 54 60 38 90 46 C120 54 140 40 160 46", { stroke: "sea", width: 4.5, cap: "round" });
    pen.path("M20 122 L44 10 M10 88 C60 80 110 96 160 84 M96 10 L120 122", { stroke: "#ffffff", width: 3.2, cap: "round" });
    pen.path("M20 122 L44 10 M10 88 C60 80 110 96 160 84 M96 10 L120 122", { stroke: "rock", sop: 0.5, width: 1.2, cap: "round" });
    pen.path("M26 104 C40 90 52 96 64 80 C76 64 96 72 104 56 C112 42 128 40 138 34", { stroke: "autumn", width: 2.6, dash: [5, 5], cap: "round" });
  });
  pen.path("M60 10 L60 112 M110 20 L110 122", { stroke: "barkDeep", sop: 0.25, width: 1.4 });
  pen.path("M62 12 L108 21 L108 120 L62 110Z", { fill: "barkDeep", op: 0.06 });
  pen.path(outline, { stroke: "barkDeep", sop: 0.4, width: 1.4, join: "round" });
  pen.circle(26, 104, 4, { fill: "blueDeep", stroke: "cream", width: 1.4 });
  heartPin(pen, 138, 34, 0.24);
}

/** A map pin with a heart in its head, its point at (x, y), scaled by `k` from an 80 × 110 drawing. */
export function heartPin(pen: Pen, x: number, y: number, k = 1, color: Paint = "autumn"): void {
  pen.at(x - 40 * k, y - 104 * k, 0, () => {
    pen.ellipse(40, 104, 14, 4, { fill: "ink", op: 0.15 });
    const d = "M40 104 C26 82 8 64 8 40 A32 32 0 0 1 72 40 C72 64 54 82 40 104Z";
    pen.path(d, { fill: "autumnDeep" });
    inset(pen, 40, 44, 0.92, -1.5, -2, () => pen.path(d, { fill: color }));
    pen.path("M40 56 C28 48 24 40 28 34 C32 28 38 30 40 35 C42 30 48 28 52 34 C56 40 52 48 40 56Z", { fill: "cream" });
    pen.path("M18 30 A24 24 0 0 1 32 14", { stroke: "#ffffff", sop: 0.6, width: 4, cap: "round" });
  }, k);
}

/** The route: a dashed line wandering across with stops along it and a heart pin at its end, 600 × 150. */
export function route(pen: Pen): void {
  const d = "M10 120 C70 60 120 140 190 100 C250 66 230 30 300 40 C380 52 360 120 440 110 C500 102 520 60 556 50";
  pen.path(d, { stroke: "autumn", width: 4, dash: [10, 9], cap: "round" });
  for (const [x, y] of [[10, 120], [190, 100], [300, 40], [440, 110]] as const) {
    pen.circle(x, y, 7, { fill: "cream", stroke: "blueDeep", width: 3 });
  }
  heartPin(pen, 556, 52, 0.42);
}

/** A short curly arrow of dashes, 160 × 80. */
export function dashArrow(pen: Pen): void {
  pen.path("M8 64 C30 20 60 70 84 40 C100 20 120 22 140 30", { stroke: "autumn", width: 3, dash: [7, 6], cap: "round" });
  pen.path("M128 20 L146 32 L128 42", { stroke: "autumn", width: 3, cap: "round", join: "round" });
  pen.circle(8, 64, 4, { fill: "blueDeep" });
}

/** A compass rose: a cream ring with ticks, an eight-pointed star in rust, mustard and teal, 100 box. */
export function compass(pen: Pen): void {
  pen.circle(50, 50, 44, { fill: "cream", stroke: "barkDeep", sop: 0.5, width: 2 });
  pen.circle(50, 50, 36, { stroke: "barkDeep", sop: 0.3, width: 1.2 });
  for (let i = 0; i < 32; i += 1) {
    const a = (i * 360) / 32;
    const r0 = i % 4 === 0 ? 37 : 39.5;
    pen.with(multiply(translate(50, 50), multiply([Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), -Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0, 0], translate(-50, -50))), () =>
      pen.path(`M50 ${50 - r0} L50 ${50 - 43}`, { stroke: "barkDeep", sop: 0.5, width: 1.2 }),
    );
  }
  for (let i = 0; i < 8; i += 1) {
    const long = i % 2 === 0;
    const r = long ? 33 : 22;
    const w = long ? 7 : 5.5;
    const a = i * 45;
    pen.with(multiply(translate(50, 50), multiply([Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), -Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0, 0], translate(-50, -50))), () => {
      pen.path(`M50 ${50 - r} L${50 - w} 50 L50 50Z`, { fill: long ? (i === 0 ? "autumn" : "blueDeep") : "gold" });
      pen.path(`M50 ${50 - r} L${50 + w} 50 L50 50Z`, { fill: long ? (i === 0 ? "autumnDeep" : "seaDeep") : "goldDeep", op: long ? 0.75 : 1 });
    });
  }
  pen.circle(50, 50, 4.5, { fill: "cream", stroke: "barkDeep", sop: 0.6, width: 1.4 });
  pen.path("M45.5 12.5 V3.5 L54.5 12.5 V3.5", { stroke: "autumn", width: 2.2, cap: "round", join: "round" });
}

/* ------------------------------ paper things ------------------------------ */

/** A kraft luggage tag on a looped string, striped at its end, its words set by the design, 170 × 100. */
export function kraftTag(pen: Pen): void {
  const d = "M40 14 H156 C160 14 162 16 162 20 V80 C162 84 160 86 156 86 H40 L14 64 V36Z";
  pen.at(2, 3, 0, () => pen.path(d, { fill: "#28323c", op: 0.13 }));
  pen.path(d, { fill: "sand", stroke: "goldDeep", sop: 0.5, width: 1.4, join: "round" });
  pen.path("M128 14 H136 V86 H128Z", { fill: "autumn" });
  pen.path("M140 14 H145 V86 H140Z", { fill: "blueDeep" });
  pen.path("M149 14 H152 V86 H149Z", { fill: "gold" });
  pen.circle(32, 50, 9, { fill: "gold", stroke: "goldDeep", width: 1.4 });
  pen.circle(32, 50, 4.5, { fill: "paper", stroke: "goldDeep", width: 1 });
  pen.path("M32 50 C20 46 6 30 14 14 C22 0 40 10 30 22 C24 30 6 36 2 52", { stroke: "barkDeep", width: 2, cap: "round" });
  for (const y of [40, 56, 70]) pen.path(`M50 ${y} H118`, { stroke: "goldDeep", sop: 0.35, width: 1.2, dash: [2, 4], cap: "round" });
}

/** A perforated postage stamp: the road to the hills under a striped sun, 130 × 156. */
export function roadStamp(pen: Pen): void {
  const d = perforated(130, 156, 5, 13);
  pen.at(1.2, 2, 0, () => pen.path(d, { fill: "#28323c", op: 0.1 }));
  pen.path(d, { fill: "white", stroke: "edge", width: 1.2 });
  const window = "M13 13 H117 V117 H13Z";
  pen.clip(window, () => {
    pen.path(window, { fill: "sky" });
    sunsetStripes(pen, ["autumn", "shell", "gold", "sun"], 80, 65, 52);
    pen.path("M0 82 C30 70 60 78 90 70 C110 66 120 70 130 72 V130 H0Z", { fill: "leaf" });
    pen.path("M0 98 C40 92 80 100 130 94 V130 H0Z", { fill: "sand" });
    pen.path("M62 76 C58 86 46 94 44 120 L86 120 C80 98 70 88 66 76Z", { fill: "rock" });
    pen.path("M64 78 C62 90 62 100 64 118", { stroke: "cream", width: 1.6, dash: [4, 4] });
  });
  pen.path(window, { stroke: "barkDeep", sop: 0.5, width: 1.4 });
  pen.path("M13 128 H80 M13 136 H60", { stroke: "barkDeep", sop: 0.3, width: 2, cap: "round" });
  pen.path("M104 140 C96 135 94 131 96 128 C98 125.5 102 126.5 104 129 C106 126.5 110 125.5 112 128 C114 131 112 135 104 140Z", { fill: "autumn" });
}

/** The back of a postcard: a dividing line, address lines, a little stamp and a wavy cancel, 160 × 104. */
export function postcard(pen: Pen): void {
  pen.at(2, 3, 0, () => pen.path("M4 4 H156 V100 H4Z", { fill: "#28323c", op: 0.12 }));
  pen.path("M4 4 H156 V100 H4Z", { fill: "cream", stroke: "edge", width: 1.2 });
  pen.path("M84 18 V88", { stroke: "barkDeep", sop: 0.3, width: 1.2 });
  for (const y of [56, 70, 84]) pen.path(`M94 ${y} H146`, { stroke: "barkDeep", sop: 0.3, width: 1.2 });
  for (const y of [24, 36, 48, 60, 72]) pen.path(`M14 ${y} C30 ${y - 2} 50 ${y + 2} ${y % 24 ? 70 : 62} ${y}`, { stroke: "blueDeep", sop: 0.45, width: 1.6, cap: "round" });
  pen.path(perforated(26, 30, 2.2, 6, 120, 12), { fill: "petalLight", stroke: "petalDeep", sop: 0.4, width: 0.8 });
  pen.circle(133, 27, 6, { fill: "gold" });
  pen.path("M98 22 q5 -4 10 0 t10 0 t10 0 M98 30 q5 -4 10 0 t10 0 t10 0", { stroke: "autumn", sop: 0.7, width: 1.6, cap: "round" });
}

/** A mile marker: a teal rounded plate with a cream border on a post, blank for its number, 70 × 130. */
export function mileMarker(pen: Pen): void {
  pen.path("M30 70 H40 V128 H30Z", { fill: "bark", stroke: "barkDeep", sop: 0.5, width: 1.2 });
  const plate = "M10 20 C10 10 20 4 35 4 C50 4 60 10 60 20 V74 C60 78 58 80 54 80 H16 C12 80 10 78 10 74Z";
  pen.path(plate, { fill: "blueDeep" });
  inset(pen, 35, 42, 0.86, 0, 0, () => pen.path(plate, { stroke: "cream", width: 2.4 }));
  pen.path("M18 22 C20 14 28 10 36 10", { stroke: "#ffffff", sop: 0.45, width: 2.4, cap: "round" });
  for (const [x, c] of [[24, "gold"], [46, "petal"]] as const) {
    pen.path(`M${x} 128 C${x - 2} 116 ${x + 2} 110 ${x} 104`, { stroke: "leaf", width: 1.8, cap: "round" });
    pen.circle(x, 102, 4, { fill: c });
  }
  pen.path("M14 128 Q20 116 22 128 M48 128 Q54 114 58 128", { stroke: "leafLight", width: 2, cap: "round" });
}

/** A vintage suitcase covered in travel stickers, 140 × 120. */
export function suitcase(pen: Pen): void {
  pen.ellipse(70, 112, 60, 5, { fill: "ink", op: 0.12 });
  pen.path("M54 26 V16 C54 10 58 8 62 8 H78 C82 8 86 10 86 16 V26", { stroke: "barkDeep", width: 5, cap: "round" });
  const body = "M18 26 H122 C128 26 132 30 132 36 V100 C132 106 128 110 122 110 H18 C12 110 8 106 8 100 V36 C8 30 12 26 18 26Z";
  pen.path(body, { fill: "autumnDeep" });
  inset(pen, 70, 68, 0.95, -1.5, -2, () => pen.path(body, { fill: "autumn" }));
  pen.path("M10 46 H130", { stroke: "autumnDeep", sop: 0.6, width: 1.6 });
  for (const [x, y, a] of [[8, 26, 0], [132, 26, 90], [132, 110, 180], [8, 110, 270]] as const) {
    pen.at(x, y, a, () => pen.path("M0 0 H16 C16 6 12 10 6 10 H0Z M0 0 V16 C6 16 10 12 10 6 V0Z", { fill: "cream", stroke: "barkDeep", sop: 0.4, width: 1 }));
  }
  for (const x of [40, 100]) {
    pen.path(`M${x - 5} 26 H${x + 5} V110 H${x - 5}Z`, { fill: "barkDeep", op: 0.85 });
    pen.path(`M${x - 7} 72 H${x + 7} V80 H${x - 7}Z`, { fill: "gold", stroke: "goldDeep", width: 1.2 });
  }
  // Travel stickers: a mustard star round, a teal ticket, a pink heart oval, a little striped sun.
  pen.circle(68, 60, 13, { fill: "gold", stroke: "cream", width: 2 });
  pen.path("M68 50 L71 57 L78 57 L72 62 L74 69 L68 65 L62 69 L64 62 L58 57 L65 57Z", { fill: "cream" });
  pen.path("M18 84 H32 A3 3 0 0 0 32 90 A3 3 0 0 0 32 96 H18Z", { fill: "blueDeep", stroke: "cream", width: 1.6 });
  pen.ellipse(70, 92, 13, 9, { fill: "petal", stroke: "cream", width: 1.8 }, -8);
  pen.path("M70 96 C64 92 63 88 65.5 86 C67.5 84.5 69.5 85.5 70 87.5 C70.5 85.5 72.5 84.5 74.5 86 C77 88 76 92 70 96Z", { fill: "cream" });
  pen.path("M110 66 A12 12 0 0 1 134 66Z", { fill: "cream" });
  pen.at(0, 0, 0, () => sunsetStripes(pen, ["autumn", "gold", "sun"], 64, 122, 10));
  pen.path("M18 34 C40 31 80 31 104 32", { stroke: "#ffffff", sop: 0.45, width: 2.4, cap: "round" });
}

/** A signpost with three blank arrows pointing three ways, wildflowers at its foot, 130 × 170. */
export function signpost(pen: Pen): void {
  pen.path("M60 30 H70 V166 H60Z", { fill: "bark", stroke: "barkDeep", sop: 0.5, width: 1.2 });
  pen.circle(65, 28, 6, { fill: "gold", stroke: "goldDeep", width: 1.2 });
  for (const [y, dir, color, w, tilt] of [[44, 1, "blueDeep", 60, -4], [74, -1, "autumn", 56, 5], [104, 1, "gold", 46, 2]] as const) {
    pen.at(65, y, tilt, () => {
      const tip = dir * (w + 12);
      const d = dir > 0 ? `M-6 -10 H${w} L${tip} 0 L${w} 10 H-6Z` : `M6 -10 H${-w} L${tip} 0 L${-w} 10 H6Z`;
      pen.path(d, { fill: color, stroke: "barkDeep", sop: 0.4, width: 1.4, join: "round" });
      pen.path(dir > 0 ? `M2 -5 H${w - 6}` : `M-2 -5 H${-w + 6}`, { stroke: "#ffffff", sop: 0.4, width: 1.6, cap: "round" });
      pen.circle(dir * 4, 0, 1.6, { fill: "cream" });
    });
  }
  for (const [x, c] of [[44, "petal"], [84, "gold"], [96, "petalLight"]] as const) {
    pen.path(`M${x} 166 C${x - 2} 154 ${x + 2} 146 ${x} 138`, { stroke: "leaf", width: 1.8, cap: "round" });
    cosmos(pen, x, 136, 7, x, c === "gold" ? "gold" : c);
  }
  pen.path("M30 166 Q36 150 40 166 M76 166 Q82 148 90 166 M100 166 Q106 154 110 166", { stroke: "leafLight", width: 2.2, cap: "round" });
}

/* ------------------------------ the verge ------------------------------ */

/** A poppy seen from above: four broad satiny petals, an orange heart, a green eye with stamens. */
export function poppy(pen: Pen, cx: number, cy: number, R: number, turn = 0, color: Paint = "gold", heart: Paint = "autumn"): void {
  const petal = `M0 0 C${f(-R * 0.5)} ${f(-R * 0.1)} ${f(-R * 0.82)} ${f(-R * 0.62)} ${f(-R * 0.5)} ${f(-R * 0.92)} C${f(-R * 0.26)} ${f(-R * 1.08)} ${f(R * 0.26)} ${f(-R * 1.08)} ${f(R * 0.5)} ${f(-R * 0.92)} C${f(R * 0.82)} ${f(-R * 0.62)} ${f(R * 0.5)} ${f(-R * 0.1)} 0 0Z`;
  for (let i = 0; i < 4; i += 1) {
    pen.at(cx, cy, turn + i * 90 + (i % 2) * 6, () => {
      pen.path(petal, { fill: color, stroke: "goldDeep", sop: 0.45, width: Math.max(1, R * 0.03), join: "round" });
      pen.at(0, 0, 0, () => pen.path(petal, { fill: heart, op: 0.6 }), 0.45);
      for (const a of [-16, 16]) pen.at(0, 0, a, () => pen.path(`M0 ${f(-R * 0.3)} L0 ${f(-R * 0.8)}`, { stroke: "goldDeep", sop: 0.25, width: 1 }));
      pen.path(`M${f(-R * 0.36)} ${f(-R * 0.84)} Q0 ${f(-R * 1)} ${f(R * 0.3)} ${f(-R * 0.86)}`, { stroke: "#ffffff", sop: 0.55, width: Math.max(1.2, R * 0.05), cap: "round" });
    });
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i * 30 * Math.PI) / 180;
    pen.circle(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2, Math.max(1, R * 0.04), { fill: "goldDeep" });
  }
  pen.circle(cx, cy, R * 0.13, { fill: "leaf" });
}

/** A cosmos: eight notched petals round a mustard middle. */
export function cosmos(pen: Pen, cx: number, cy: number, R: number, turn = 0, color: Paint = "petal"): void {
  for (let i = 0; i < 8; i += 1) {
    pen.at(cx, cy, turn + i * 45, () =>
      pen.path(`M0 0 C${f(-R * 0.3)} ${f(-R * 0.3)} ${f(-R * 0.36)} ${f(-R * 0.86)} ${f(-R * 0.22)} ${f(-R)} L${f(-R * 0.08)} ${f(-R * 0.9)} L0 ${f(-R)} L${f(R * 0.08)} ${f(-R * 0.9)} L${f(R * 0.22)} ${f(-R)} C${f(R * 0.36)} ${f(-R * 0.86)} ${f(R * 0.3)} ${f(-R * 0.3)} 0 0Z`, {
        fill: color,
        stroke: "petalDeep",
        sop: 0.4,
        width: Math.max(0.8, R * 0.04),
        join: "round",
      }),
    );
  }
  pen.circle(cx, cy, R * 0.26, { fill: "gold", stroke: "goldDeep", sop: 0.6, width: Math.max(0.8, R * 0.05) });
}

/** Queen Anne's lace: a stem, its rays, and a lacy white dome of florets. */
export function lace(pen: Pen, x: number, y: number, h: number, lean = 0, seed = 1): void {
  const random = artRandom(seed);
  const tx = x + lean;
  const ty = y - h;
  pen.path(`M${f(x)} ${f(y)} C${f(x)} ${f(y - h * 0.5)} ${f(tx)} ${f(ty + h * 0.3)} ${f(tx)} ${f(ty + h * 0.12)}`, { stroke: "leafDeep", width: 2, cap: "round" });
  const r = h * 0.2;
  for (let i = 0; i < 9; i += 1) {
    const a = Math.PI + (i / 8) * Math.PI;
    const ex = tx + Math.cos(a) * r;
    const ey = ty + Math.sin(a) * r * 0.45;
    pen.path(`M${f(tx)} ${f(ty + h * 0.12)} L${f(ex)} ${f(ey)}`, { stroke: "leaf", width: 1, sop: 0.8 });
    for (let k = 0; k < 6; k += 1) {
      const b = random() * Math.PI * 2;
      pen.circle(ex + Math.cos(b) * r * 0.16, ey + Math.sin(b) * r * 0.12, Math.max(1.2, r * 0.07), { fill: "white", stroke: "edge", width: 0.6 });
    }
  }
  pen.circle(tx, ty - r * 0.15, Math.max(1.4, r * 0.08), { fill: "autumnDeep", op: 0.8 });
}

/** A poppy on its stem with feathery leaves and a nodding bud, in a 100 × 150 box. */
export function poppyStem(pen: Pen, color: Paint = "gold"): void {
  pen.path("M50 148 C46 120 54 90 50 52", { stroke: "leaf", width: 2.6, cap: "round" });
  pen.path("M50 120 C62 104 72 90 74 72", { stroke: "leaf", width: 2, cap: "round" });
  pen.path("M74 72 C80 68 82 62 78 56 C72 54 68 60 70 66Z", { fill: "leafLight", stroke: "leafDeep", sop: 0.5, width: 1.2 });
  pen.path("M74 60 C76 56 78 54 80 54", { stroke: color, width: 2.4, cap: "round" });
  for (const [y, side] of [[136, -1], [126, 1], [114, -1]] as const) {
    for (const k of [0, 1, 2]) {
      pen.path(`M50 ${y} q${side * (8 + k * 4)} ${-6 - k * 4} ${side * (14 + k * 6)} ${-4 - k * 8}`, { stroke: "leafLight", width: 2, cap: "round" });
    }
  }
  poppy(pen, 50, 44, 34, 10, color);
}

/** Wildflowers along the verge, growing up from the foot of a page, 320 × 220. */
export function verge(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  for (let i = 0; i < 26; i += 1) {
    const x = 10 + i * 12 + random() * 6;
    const h = 40 + random() * 70;
    const lean = (random() - 0.5) * 30;
    pen.path(`M${f(x)} 220 Q${f(x + lean * 0.3)} ${f(220 - h * 0.6)} ${f(x + lean)} ${f(220 - h)}`, { stroke: i % 3 ? "leafLight" : "leaf", width: 2.2, cap: "round" });
  }
  lace(pen, 40, 220, 170, -10, seed + 1);
  lace(pen, 252, 220, 150, 14, seed + 2);
  lace(pen, 150, 220, 110, -6, seed + 3);
  const stems: [number, number, number, "p" | "c"][] = memorial
    ? [[90, 130, -8, "c"], [200, 120, 10, "c"], [290, 96, 6, "c"]]
    : [[90, 136, -10, "p"], [124, 104, 6, "c"], [200, 126, 8, "p"], [176, 84, -4, "c"], [290, 96, 6, "c"], [62, 88, 4, "c"]];
  for (const [x, h, lean, kind] of stems) {
    pen.path(`M${x} 220 Q${f(x + lean * 0.3)} ${f(220 - h * 0.6)} ${f(x + lean)} ${f(220 - h)}`, { stroke: "leaf", width: 2.2, cap: "round" });
    if (kind === "p") poppy(pen, x + lean, 220 - h, 24, random() * 90, random() < 0.5 ? "gold" : "shell");
    else cosmos(pen, x + lean, 220 - h, 18, random() * 45, random() < 0.5 ? "petal" : memorial ? "white" : "petalLight");
  }
}

/* ------------------------------ backgrounds ------------------------------ */

/** Rolling hills with a road winding through them, for a page's foot, 1200 × 300. */
export function hillsBand(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  pen.path("M-10 120 C150 60 300 90 450 110 C620 70 800 60 950 100 C1050 120 1150 90 1210 80 V310 H-10Z", { fill: "leafLight", op: 0.8 });
  pen.path("M-10 170 C200 130 380 150 560 176 C720 140 900 130 1210 160 V310 H-10Z", { fill: "leaf", op: 0.75 });
  pen.path("M-10 230 C240 210 520 236 760 220 C960 206 1100 214 1210 222 V310 H-10Z", { fill: "sand" });
  pen.path("M520 126 C540 150 470 170 470 200 C470 236 640 250 600 310 L700 310 C730 250 560 230 560 200 C560 172 600 152 536 124Z", { fill: "rock", op: 0.9 });
  pen.path("M528 128 C552 152 515 172 515 200 C515 236 660 252 650 310", { stroke: "cream", width: 3, dash: [12, 10], cap: "round" });
  for (let i = 0; i < 16; i += 1) {
    const x = 40 + i * 74 + random() * 30;
    if (x > 440 && x < 640) continue;
    const y = 150 + random() * 40;
    const h = 22 + random() * 18;
    pen.path(`M${f(x)} ${f(y - h)} C${f(x + h * 0.5)} ${f(y - h * 0.6)} ${f(x + h * 0.45)} ${f(y)} ${f(x)} ${f(y)} C${f(x - h * 0.45)} ${f(y)} ${f(x - h * 0.5)} ${f(y - h * 0.6)} ${f(x)} ${f(y - h)}Z`, { fill: i % 2 ? "leafDeep" : "moss", op: 0.85 });
  }
  for (let i = 0; i < 40; i += 1) {
    const x = random() * 1200;
    const y = 240 + random() * 50;
    pen.circle(x, y, 3 + random() * 2.5, { fill: i % 3 === 0 ? "petal" : i % 3 === 1 ? "gold" : "white", op: 0.95 });
  }
}

/** A whole page of a faded, folded road map: crease lines, roads, a river, a park, 1200 box. */
export function mapSheet(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  for (let i = 0; i < 4; i += 1) {
    if (i % 2) pen.path(`M${i * 300} -10 H${i * 300 + 300} V1210 H${i * 300}Z`, { fill: "sand", op: 0.35 });
  }
  pen.path("M-10 400 H1210 M-10 800 H1210", { stroke: "sand", width: 3 });
  for (const x of [300, 600, 900]) pen.path(`M${x} -10 V1210`, { stroke: "sand", width: 3 });
  pen.path(smoothPath([[-20, 260], [200, 340], [420, 280], [640, 420], [860, 360], [1220, 470]], false, 1), { stroke: "sea", sop: 0.45, width: 12, cap: "round" });
  pen.path("M760 760 C860 700 1000 720 1040 820 C1080 920 960 980 860 940 C760 900 700 820 760 760Z", { fill: "leafLight", op: 0.2 });
  pen.path("M140 900 C200 860 300 880 320 940 C340 1000 260 1040 200 1020 C140 1000 100 940 140 900Z", { fill: "leafLight", op: 0.2 });
  for (let k = 0; k < 6; k += 1) {
    const pts: Point[] = [];
    const vertical = k % 2 === 0;
    for (let j = 0; j <= 5; j += 1) {
      const t = (j / 5) * 1240 - 20;
      const off = 120 + k * 180 + (random() - 0.5) * 120;
      pts.push(vertical ? [off, t] : [t, off]);
    }
    pen.path(smoothPath(pts, false, 1), { stroke: "rock", sop: 0.22, width: k < 2 ? 6 : 3.4, cap: "round" });
  }
  pen.path(smoothPath([[120, 1100], [320, 820], [520, 700], [700, 520], [920, 300], [1080, 140]], false, 1), {
    stroke: "autumn",
    sop: 0.3,
    width: 4.5,
    dash: [16, 14],
    cap: "round",
  });
}

/* ------------------------------ arrangements ------------------------------ */

/** The route round a circle of radius 252 in a 600 box: a dashed road, pins, stamps of wildflowers; a gap at the lower right. */
export function routeRing(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  const R = 252;
  const inGap = (a: number) => {
    const norm = ((a % 360) + 360) % 360;
    return norm > 22 && norm < 70;
  };
  const point = (a: number, r = R): Point => [300 + Math.cos((a * Math.PI) / 180) * r, 300 + Math.sin((a * Math.PI) / 180) * r];
  pen.path(`M${point(72).map(f).join(" ")} A${R} ${R} 0 1 1 ${point(20).map(f).join(" ")}`, { stroke: "autumn", width: 4.5, dash: [12, 10], cap: "round" });
  for (let a = 76; a < 76 + 340; a += 8) {
    if (inGap(a) || inGap(a + 6)) continue;
    const [x, y] = point(a, R + 2);
    const out = a + 90 + (Math.round(a / 8) % 2 ? 55 : -55);
    pen.at(x, y, out, () => {
      for (let k = 0; k < 4; k += 1) {
        const h = 30 + random() * 22;
        const tip: Point = [(k - 1.5) * 10, -h];
        pen.path(`M0 0 Q${f(tip[0] * 0.4)} ${f(-h * 0.6)} ${f(tip[0])} ${f(tip[1])}`, { stroke: k % 2 ? "leaf" : "leafLight", width: 2.4, cap: "round" });
        if (k === 1 || k === 2) pen.at(tip[0], tip[1], (k - 1.5) * 30, () => pen.path("M0 0 C-5 -6 -4 -14 0 -18 C4 -14 5 -6 0 0Z", { fill: k === 1 ? "leaf" : "leafLight" }));
      }
    });
  }
  const flowers: [number, "p" | "c" | "l", number][] = memorial
    ? [[200, "c", 34], [240, "l", 0], [280, "c", 28], [320, "c", 26], [150, "l", 0], [120, "c", 30], [6, "c", 26], [176, "c", 22], [262, "c", 20], [96, "c", 22]]
    : [[200, "p", 40], [222, "c", 26], [262, "p", 32], [284, "c", 22], [306, "c", 26], [336, "p", 28], [150, "c", 30], [124, "p", 34], [102, "c", 22], [8, "c", 26], [176, "l", 0], [244, "l", 0], [350, "l", 0], [86, "p", 22]];
  for (const [a, kind, size] of flowers) {
    if (inGap(a)) continue;
    const [x, y] = point(a);
    if (kind === "p") poppy(pen, x, y, size, a, Math.round(a) % 2 ? "gold" : "shell");
    else if (kind === "c") cosmos(pen, x, y, size, a, Math.round(a) % 3 ? "petal" : "petalLight");
    else pen.at(x, y, a + 90 + 45, () => lace(pen, 0, 0, 80, 0, seed + a));
  }
  if (!memorial) {
    for (const a of [96, 214, 300]) {
      const [x, y] = point(a);
      heartPin(pen, x, y - 2, 0.36, a === 214 ? "blueDeep" : "autumn");
    }
  }
}

/** A road-trip corner, 400 box: the verge's flowers fanning round a stamp, a map and a pin. */
export function roadCorner(pen: Pen, seed = 1, memorial = false): void {
  const random = artRandom(seed);
  for (let a = 0; a < 360; a += 30) {
    const radians = ((a - 90) * Math.PI) / 180;
    pen.at(200 + Math.cos(radians) * 60, 200 + Math.sin(radians) * 60, a + 15, () => {
      for (let k = 0; k < 5; k += 1) {
        const h = 60 + random() * 50;
        pen.path(`M0 0 Q${f((k - 2) * 8)} ${f(-h * 0.6)} ${f((k - 2) * 16)} ${f(-h)}`, { stroke: k % 2 ? "leaf" : "leafLight", width: 2.6, cap: "round" });
      }
    });
  }
  for (let a = 0; a < 360; a += 26) {
    const radians = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(radians) * 50;
    const y = 200 + Math.sin(radians) * 50;
    pen.at(x, y, a, () => {
      const h = 90 + random() * 50;
      pen.path(`M0 0 Q${f((random() - 0.5) * 30)} ${f(-h * 0.6)} 0 ${f(-h)}`, { stroke: "leaf", width: 2.4, cap: "round" });
      const kind = Math.round(a / 26) % 3;
      if (kind === 0) lace(pen, 0, 0, h, 0, seed + a);
      else if (kind === 1 && !memorial) poppy(pen, 0, -h, 30, random() * 90, random() < 0.5 ? "gold" : "shell");
      else cosmos(pen, 0, -h, 24, random() * 45, random() < 0.5 ? "petal" : "petalLight");
      for (let k = 0; k < 3; k += 1) pen.path(`M0 ${f(-h * (0.3 + k * 0.15))} q${(k % 2 ? 1 : -1) * 14} -8 ${(k % 2 ? 1 : -1) * 22} -20`, { stroke: "leafLight", width: 2, cap: "round" });
    });
  }
  pen.at(118, 112, -8, () => roadStamp(pen), 0.95);
  pen.at(170, 200, 10, () => foldedMap(pen), 0.85);
  if (!memorial) heartPin(pen, 296, 214, 0.55);
}

/* ------------------------------ tape ------------------------------ */

/** Washi tape in 70s stripes — rust, mustard and teal on cream — its ends torn, 240 × 60. */
export function stripeTape(pen: Pen, seed = 1): void {
  const random = artRandom(seed);
  const edge = (x: number, from: number, to: number) => {
    const out: string[] = [];
    const step = from < to ? 5 : -5;
    for (let y = from; step > 0 ? y <= to : y >= to; y += step) out.push(`L${f(x + (random() - 0.5) * 6)} ${y}`);
    return out.join(" ");
  };
  const d = `M14 11 L226 11 ${edge(226, 11, 49)} L14 49 ${edge(14, 49, 11)}Z`;
  pen.path(d, { fill: "sand", op: 0.95 });
  pen.clip(d, () => {
    pen.path("M10 21 H230 V25 H10Z", { fill: "autumn", op: 0.85 });
    pen.path("M10 28 H230 V32 H10Z", { fill: "gold", op: 0.85 });
    pen.path("M10 35 H230 V39 H10Z", { fill: "blueDeep", op: 0.85 });
  });
  pen.path("M14 14 H226", { stroke: "#ffffff", sop: 0.45, width: 1.6 });
  pen.path(d, { stroke: "goldDeep", sop: 0.25, width: 1 });
}

/* ------------------------------ the library ------------------------------ */

export const ROADTRIP = {
  roadCamper: defineArt("road-camper", 170, 120, (pen) => camper(pen)),
  roadCamperPeach: defineArt("road-camper-peach", 170, 120, (pen) => camper(pen, { body: "shell", stripe: "blueDeep" })),
  roadSunset: defineArt("road-sunset-stripes", 200, 130, (pen) => sunsetStripes(pen)),
  roadRoadHero: defineArt("road-hero", 320, 240, (pen) => roadHero(pen, 3)),
  roadMap: defineArt("road-folded-map", 170, 130, (pen) => foldedMap(pen)),
  roadHeartPin: defineArt("road-heart-pin", 80, 110, (pen) => heartPin(pen, 40, 104, 1)),
  roadRoute: defineArt("road-route", 600, 150, (pen) => route(pen)),
  roadDashArrow: defineArt("road-dash-arrow", 160, 80, (pen) => dashArrow(pen)),
  roadCompass: defineArt("road-compass", 100, 100, (pen) => compass(pen)),
  roadKraftTag: defineArt("road-kraft-tag", 170, 100, (pen) => kraftTag(pen), { textBoxes: { label: { x: 44, y: 24, w: 80, h: 56 } } }),
  roadStamp: defineArt("road-stamp", 130, 156, (pen) => roadStamp(pen)),
  roadPostcard: defineArt("road-postcard", 160, 104, (pen) => postcard(pen)),
  roadMileMarker: defineArt("road-mile-marker", 70, 130, (pen) => mileMarker(pen), { textBoxes: { plate: { x: 15, y: 14, w: 40, h: 58 } } }),
  roadSuitcase: defineArt("road-suitcase", 140, 120, (pen) => suitcase(pen)),
  roadSignpost: defineArt("road-signpost", 130, 170, (pen) => signpost(pen)),
  roadPoppy: defineArt("road-poppy", 100, 150, (pen) => poppyStem(pen)),
  roadVerge: defineArt("road-verge", 320, 220, (pen) => verge(pen, 4)),
  roadVergeMemorial: defineArt("road-verge-memorial", 320, 220, (pen) => verge(pen, 4, true)),
  roadCorner: defineArt("road-corner", 400, 400, (pen) => roadCorner(pen, 2)),
  roadHills: defineArt("road-hills", 1200, 300, (pen) => hillsBand(pen, 5)),
  roadMapSheet: defineArt("road-map-sheet", 1200, 1200, (pen) => mapSheet(pen, 3)),
  roadTape: defineArt("road-tape-stripes", 240, 60, (pen) => stripeTape(pen, 4)),
  roadRing: defineArt("road-ring", 600, 600, (pen) => routeRing(pen, 6)),
  roadRingMemorial: defineArt("road-ring-memorial", 600, 600, (pen) => routeRing(pen, 6, true)),
};

/** The pieces drawn to be stuck on with a white die-cut edge. */
export const ROADTRIP_STICKERS: readonly (keyof typeof ROADTRIP)[] = ["roadCamper", "roadCamperPeach", "roadSunset", "roadHeartPin", "roadCompass", "roadSuitcase", "roadMap"];
