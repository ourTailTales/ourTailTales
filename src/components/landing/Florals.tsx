import { VIEWBOX, type OrnName } from "@/components/landing/Orn";

/**
 * Hand-drawn florals for the site: peonies, daisies, forget-me-nots, sprigs,
 * lavender, a satin bow, a butterfly, a polka-dot heart sticker, and a shell,
 * starfish and maple leaf for the seaside and woodland book themes.
 *
 * They are ported from the book-theme mockups' drawing code, so the website
 * and the printed pages share one hand. Every shape is a vector path, drawn
 * from a seeded random generator: the same seed always draws the same flower,
 * so the server and every visit render identical markup.
 *
 * WHY A SPRITE. A single peony is a few dozen translucent petals, and a
 * bouquet holds several peonies. Drawn inline wherever a flower appears, the
 * landing page carried a few hundred kilobytes of path data. Instead each
 * ornament is drawn once, as a `<symbol>` in one hidden `<FloralSprite />`, and
 * placed with `<Orn name="…" />` (in `Orn.tsx`), which is a `<use>` of a
 * few bytes. Bouquets
 * are themselves `<use>`s of the single flowers.
 *
 * Render `<FloralSprite />` once per page, anywhere in the body, before or
 * after the `<Orn />`s that use it. A page that renders two sprites would hold
 * duplicate ids. It would still draw, but it is wasted bytes.
 */

/* --------------------------------- drawing -------------------------------- */

const G = {
  blush: "#F4C7C3",
  rose: "#E8A0A4",
  peony: "#D77A8A",
  deep: "#B85C70",
  sage: "#A8BF9A",
  leaf: "#7E9F78",
  leafDeep: "#5C7D58",
  butter: "#F2D27E",
  lilac: "#B9A3DA",
  lilacDeep: "#8C76BE",
  blue: "#9CB9E3",
  blueDeep: "#6F93CB",
  coral: "#E0806C",
  coralDeep: "#B9553F",
  peach: "#F4C9A8",
  terracotta: "#C66A43",
  rust: "#9A4027",
} as const;

type Pt = [number, number];

/** A small xorshift generator. Seeded, so a flower is the same on every render. */
function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * Whole units. These shapes are drawn in boxes of about a hundred units and
 * shown at about a hundred pixels, so a half-unit wobble is invisible, and it
 * halves the size of the path data.
 */
const f = (n: number): string => Math.round(n).toString();

/** Catmull-Rom through the points, as cubic Béziers: a hand-drawn wobble baked into plain path data. */
function smoothPath(pts: Pt[], closed = true, tension = 1): string {
  const n = pts.length;
  const P = (i: number): Pt =>
    closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + (closed ? "Z" : "");
}

/** A noisy ellipse: the basic watercolour petal. */
function blob(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  { n = 9, wob = 0.12, rot = 0, seed = 1 } = {},
): string {
  const r = rng(seed);
  const a0 = r() * Math.PI * 2;
  const cr = Math.cos((rot * Math.PI) / 180);
  const sr = Math.sin((rot * Math.PI) / 180);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * 2 * wob;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
  }
  return smoothPath(pts, true);
}

/**
 * A translucent fill with a faint darker "pooled" edge, like watercolour
 * drying. One element carries both, rather than a fill path and an outline
 * path with the same data, which doubled every petal.
 */
function wash(
  d: string,
  color: string,
  { op = 0.55, edge = 0.35, edgeW = 2, edgeColor = color } = {},
): string {
  return edge
    ? `<path d="${d}" fill="${color}" fill-opacity="${op}" stroke="${edgeColor}" stroke-opacity="${edge}" stroke-width="${edgeW}" stroke-linejoin="round"/>`
    : `<path d="${d}" fill="${color}" fill-opacity="${op}"/>`;
}

/** A leaf pointing up from (0,0). */
function leafPath(len: number, wid: number, seed = 1, bend = 0.15): string {
  const r = rng(seed);
  const b = bend * len;
  return smoothPath(
    [
      [0, 0],
      [-wid * 0.55, -len * 0.25],
      [-wid * (0.5 + r() * 0.1) + b * 0.3, -len * 0.6],
      [b, -len],
      [wid * (0.45 + r() * 0.1) + b * 0.4, -len * 0.62],
      [wid * 0.5, -len * 0.25],
    ],
    true,
    0.9,
  );
}

/** A peony: rings of ruffled translucent petals around a pooled centre. Drawn in a 100 box. */
function peony(seed: number, pal: { light: string; mid: string; deep: string }): string {
  const r = rng(seed);
  const cx = 50;
  const cy = 50;
  const R = 44;
  let s = wash(blob(cx, cy, R * 1.05, R * 0.98, { seed: seed + 1, wob: 0.1 }), pal.light, { op: 0.35, edge: 0 });
  const ring = (k: number, dist: number, rx: number, ry: number, color: string, op: number, sd: number, outline: boolean) => {
    let o = "";
    const off = r() * 360;
    for (let i = 0; i < k; i++) {
      const a = off + (i * 360) / k + (r() - 0.5) * 16;
      const rad = (a * Math.PI) / 180;
      const d = blob(cx + Math.cos(rad) * dist, cy + Math.sin(rad) * dist * 0.92, rx * (0.9 + r() * 0.2), ry * (0.9 + r() * 0.2), {
        seed: sd + i * 3,
        wob: 0.16,
        rot: a + 90,
        n: 8,
      });
      o += outline
        ? wash(d, color, { op, edge: 0.28, edgeW: 1.4, edgeColor: pal.deep })
        : wash(d, color, { op, edge: 0.4, edgeW: 1.6 });
    }
    return o;
  };
  s += ring(8, R * 0.58, R * 0.44, R * 0.36, pal.light, 0.85, seed * 10, false);
  s += ring(7, R * 0.42, R * 0.36, R * 0.3, pal.mid, 0.55, seed * 20, true);
  s += ring(6, R * 0.24, R * 0.3, R * 0.24, pal.mid, 0.6, seed * 30, true);
  s += ring(4, R * 0.1, R * 0.2, R * 0.16, pal.deep, 0.55, seed * 40, true);
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * R * 0.16;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    s += `<path d="M${f(x - R * 0.12)} ${f(y)} Q${f(x)} ${f(y + R * 0.1)} ${f(x + R * 0.12)} ${f(y - R * 0.02)}" fill="none" stroke="${pal.deep}" stroke-width="2" stroke-opacity=".55" stroke-linecap="round"/>`;
  }
  for (let i = 0; i < 3; i++) {
    const a = r() * Math.PI * 2;
    const d = R * (0.35 + r() * 0.3);
    s += `<path d="${blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * 0.1, R * 0.05, { seed: seed + 50 + i, rot: (a * 180) / Math.PI + 90, n: 6 })}" fill="#fff" fill-opacity=".35"/>`;
  }
  return s;
}

/** A daisy: white petals with a faint warm edge and a buttery centre. 100 box. */
function daisy(seed: number, petals = 14): string {
  const r = rng(seed);
  const R = 44;
  let s = `<g transform="translate(50 50)">`;
  for (let i = 0; i < petals; i++) {
    const a = (i * 360) / petals + (r() - 0.5) * 10;
    const len = R * (0.82 + r() * 0.2);
    const w = R * 0.17;
    const d = `M0 ${f(-R * 0.15)} C${f(-w)} ${f(-len * 0.35)} ${f(-w * 0.9)} ${f(-len * 0.9)} 0 ${f(-len)} C${f(w * 0.9)} ${f(-len * 0.9)} ${f(w)} ${f(-len * 0.35)} 0 ${f(-R * 0.15)}Z`;
    s += `<path d="${d}" transform="rotate(${f(a)})" fill="#fffefa" stroke="#d9b9b0" stroke-width="1.4" stroke-opacity=".9"/>`;
  }
  s += `<circle r="${f(R * 0.27)}" fill="${G.butter}"/><circle r="${f(R * 0.22)}" fill="#d9a441" fill-opacity=".3" transform="translate(2 2)"/>`;
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * R * 0.18;
    s += `<circle cx="${f(Math.cos(a) * d)}" cy="${f(Math.sin(a) * d)}" r="1.6" fill="#b07d2a" fill-opacity=".6"/>`;
  }
  return s + `</g>`;
}

/** Forget-me-not: five round blue petals and a butter eye. 40 box. */
function forgetMeNot(seed: number, color: string = G.blue, edge: string = G.blueDeep): string {
  const r = rng(seed);
  const R = 18;
  let s = "";
  for (let i = 0; i < 5; i++) {
    const a = ((i * 72 + r() * 10) * Math.PI) / 180;
    s += `<path d="${blob(20 + Math.cos(a) * R * 0.52, 20 + Math.sin(a) * R * 0.52, R * 0.5, R * 0.48, { seed: seed + i, wob: 0.08, n: 7 })}" fill="${color}" fill-opacity=".9" stroke="${edge}" stroke-opacity=".5" stroke-width="1.2"/>`;
  }
  return s + `<circle cx="20" cy="20" r="${f(R * 0.28)}" fill="${G.butter}"/><circle cx="20" cy="20" r="${f(R * 0.12)}" fill="#c98f2c"/>`;
}

/** Lavender spike, base at the bottom centre of a 40 × 160 box. */
function lavender(seed: number): string {
  const r = rng(seed);
  const len = 150;
  let s = `<g transform="translate(20 158)"><path d="M0 0 Q${f(len * 0.08)} ${f(-len * 0.5)} 0 ${f(-len)}" stroke="${G.leaf}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = 0.45 + (i / n) * 0.55;
    const yy = -len * t;
    const sz = 9 * (1 - t * 0.5);
    for (const side of [-1, 1]) {
      s += `<ellipse cx="${f(side * sz * 0.7 + len * 0.02)}" cy="${f(yy)}" rx="${f(sz * 0.65)}" ry="${f(sz)}" transform="rotate(${side * 25} ${f(side * sz * 0.7)} ${f(yy)})" fill="${i % 2 ? G.lilac : G.lilacDeep}" fill-opacity="${(0.6 + r() * 0.3).toFixed(2)}"/>`;
    }
  }
  return s + `</g>`;
}

/** A curved stem of little alternating leaves, base at the bottom of a 70 × 180 box. */
function sprig(seed: number, color: string = G.sage): string {
  const r = rng(seed);
  const len = 170;
  let s = `<g transform="translate(30 178)"><path d="M0 0 Q${f(len * 0.15)} ${f(-len * 0.5)} ${f(len * 0.05)} ${f(-len)}" stroke="${G.leafDeep}" stroke-opacity=".7" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  const n = 7;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 0.6);
    const yy = -len * t;
    const xx = len * 0.15 * Math.sin(t * Math.PI) * 0.9;
    const side = i % 2 ? 1 : -1;
    const sz = len * 0.2 * (1 - t * 0.45);
    s += `<g transform="translate(${f(xx)} ${f(yy)}) rotate(${f(side * (48 + r() * 15))})">${wash(leafPath(sz, sz * 0.55, seed + i, 0.1), i % 3 ? color : G.leaf, { op: 0.8, edge: 0.4, edgeW: 1.4 })}</g>`;
  }
  return s + `</g>`;
}

/** Blush berries on a stem, base at the bottom of a 50 × 160 box. */
function berries(seed: number): string {
  const r = rng(seed);
  const len = 150;
  let s = `<g transform="translate(25 158)"><path d="M0 0 Q${f(len * 0.1)} ${f(-len * 0.6)} 0 ${f(-len)}" stroke="#8a6a5e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < 6; i++) {
    const t = 0.35 + i * 0.12;
    const yy = -len * t;
    const xx = (i % 2 ? 1 : -1) * (10 + r() * 6);
    s += `<path d="M0 ${f(yy + 6)} Q${f(xx * 0.5)} ${f(yy)} ${f(xx)} ${f(yy - 4)}" stroke="#8a6a5e" stroke-width="1.6" fill="none"/><circle cx="${f(xx)}" cy="${f(yy - 4)}" r="6" fill="${G.peony}" fill-opacity=".85"/><circle cx="${f(xx - 2)}" cy="${f(yy - 6)}" r="1.8" fill="#fff" fill-opacity=".7"/>`;
  }
  return s + `</g>`;
}

function butterfly(): string {
  const seed = 4;
  return (
    wash(blob(30, 36, 24, 20, { seed, rot: -30 }), G.rose, { op: 0.75 }) +
    wash(blob(70, 36, 24, 20, { seed: seed + 1, rot: 30 }), G.rose, { op: 0.75 }) +
    wash(blob(36, 64, 15, 13, { seed: seed + 2, rot: 30 }), G.blush, { op: 0.85 }) +
    wash(blob(64, 64, 15, 13, { seed: seed + 3, rot: -30 }), G.blush, { op: 0.85 }) +
    `<circle cx="24" cy="30" r="4" fill="#fff" fill-opacity=".7"/><circle cx="76" cy="30" r="4" fill="#fff" fill-opacity=".7"/>` +
    `<path d="M50 30 Q51 50 50 74" stroke="#6b4a4f" stroke-width="3" stroke-linecap="round" fill="none"/>` +
    `<path d="M50 30 Q44 14 36 10 M50 30 Q56 14 64 10" stroke="#6b4a4f" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
    `<circle cx="36" cy="10" r="2.4" fill="#6b4a4f"/><circle cx="64" cy="10" r="2.4" fill="#6b4a4f"/>`
  );
}

/** A satin bow in a 200 × 140 box. */
function bow(c: string = G.rose, deep: string = G.deep): string {
  return (
    `<g stroke-linejoin="round">` +
    `<path d="M100 62 C70 20 18 14 14 46 C10 76 62 86 100 70Z" fill="${c}"/>` +
    `<path d="M100 62 C130 20 182 14 186 46 C190 76 138 86 100 70Z" fill="${c}"/>` +
    `<path d="M100 64 C76 36 38 34 32 50 C46 52 74 58 100 68Z" fill="${deep}" fill-opacity=".35"/>` +
    `<path d="M100 64 C124 36 162 34 168 50 C154 52 126 58 100 68Z" fill="${deep}" fill-opacity=".35"/>` +
    `<path d="M92 70 C80 96 66 118 52 134 L70 128 L76 140 C90 118 100 96 102 74Z" fill="${c}"/>` +
    `<path d="M108 70 C118 96 132 116 150 130 L132 126 L128 138 C112 118 102 96 100 74Z" fill="${c}"/>` +
    `<ellipse cx="100" cy="66" rx="14" ry="13" fill="${deep}" fill-opacity=".85"/>` +
    `<path d="M36 40 C50 30 70 36 84 50" stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `<path d="M164 40 C150 30 130 36 116 50" stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/></g>`
  );
}

/** The pet's "bandana red" polka-dot heart, as a die-cut sticker. 100 box. */
function heartSticker(): string {
  const heart = "M50 88 C18 65 6 46 17 29 C27 14 44 19 50 34 C56 19 73 14 83 29 C94 46 82 65 50 88Z";
  const dots: Pt[] = [[30, 34], [46, 46], [62, 36], [74, 46], [38, 58], [56, 60], [50, 76], [28, 46], [66, 58]];
  return (
    `<path d="${heart}" fill="#fff" stroke="#fff" stroke-width="14" stroke-linejoin="round" style="filter:drop-shadow(0 1.5px 1.5px rgba(70,50,40,.25))"/>` +
    `<path d="${heart}" fill="#C8423B"/>` +
    dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff"/>`).join("") +
    `<path d="M26 30 C30 25 36 24 40 27" stroke="#fff" stroke-opacity=".6" stroke-width="3.4" fill="none" stroke-linecap="round"/>`
  );
}

/** A four-point sparkle, in butter. 100 box. */
function sparkle(color: string = G.butter): string {
  return `<path d="M50 6 C53 38 62 47 94 50 C62 53 53 62 50 94 C47 62 38 53 6 50 C38 47 47 38 50 6Z" fill="${color}"/>`;
}

/** A scallop shell (seaside), 100 box. */
function scallop(): string {
  const ribs = 9;
  const edge: Pt[] = [];
  for (let i = 0; i <= ribs * 2; i++) {
    const a = Math.PI * (1.08 + (i / (ribs * 2)) * 0.84);
    const rr = i % 2 ? 40 : 44;
    edge.push([50 + Math.cos(a) * rr * 1.05, 78 + Math.sin(a) * rr * 1.2]);
  }
  const outline = `${smoothPath(edge, false, 1)} L58 80 L64 86 L64 94 L36 94 L36 86 L42 80 Z`;
  let s = `<defs><linearGradient id="o-scallop-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${G.peach}"/><stop offset="1" stop-color="${G.coral}"/></linearGradient></defs>`;
  s += `<path d="${outline}" fill="url(#o-scallop-g)" stroke="${G.coralDeep}" stroke-width="2.2" stroke-linejoin="round"/>`;
  for (let i = 1; i < ribs * 2; i += 2) {
    const [x, y] = edge[i];
    s += `<path d="M50 80 Q${f((x + 50) / 2 + (x - 50) * 0.05)} ${f((y + 80) / 2)} ${f(x)} ${f(y + 2)}" stroke="${G.coralDeep}" stroke-opacity=".55" stroke-width="2" fill="none"/>`;
  }
  return s;
}

/** A starfish (seaside), 100 box. */
function starfish(): string {
  const r = rng(2);
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + (r() - 0.5) * 0.12;
    const rad = i % 2 ? 17 + r() * 2 : 44 + r() * 4;
    pts.push([50 + Math.cos(a) * rad, 53 + Math.sin(a) * rad]);
  }
  let s = `<path d="${smoothPath(pts, true, 0.55)}" fill="${G.coral}" stroke="${G.coralDeep}" stroke-width="2.4" stroke-linejoin="round"/>`;
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
    for (let j = 1; j <= 3; j++) {
      const d = 10 + j * 8;
      s += `<circle cx="${f(50 + Math.cos(a) * d)}" cy="${f(53 + Math.sin(a) * d)}" r="${(2.6 - j * 0.35).toFixed(1)}" fill="#fff" fill-opacity=".7"/>`;
    }
  }
  return s;
}

/** A maple leaf (woodland), 100 box. */
function maple(): string {
  const pts: Pt[] = [];
  const N = 60;
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const lobe = Math.pow(Math.abs(Math.cos(2.5 * (a + Math.PI / 2))), 0.75);
    let rad = 18 + 26 * lobe;
    const tooth = i % 3 === 0 ? 3.5 : 0;
    const bottomCut = Math.max(0, Math.cos(a - Math.PI / 2));
    rad = rad * (1 - 0.55 * Math.pow(bottomCut, 6)) + tooth;
    pts.push([50 + Math.cos(a) * rad, 50 + Math.sin(a) * rad * 0.95]);
  }
  let s = `<path d="${smoothPath(pts, true, 0.6)}" fill="${G.terracotta}" stroke="${G.rust}" stroke-width="1.8" stroke-linejoin="round"/>`;
  for (const a of [-90, -18, -162, 40, 140]) {
    const rad = (a * Math.PI) / 180;
    s += `<path d="M50 56 L${f(50 + Math.cos(rad) * 34)} ${f(52 + Math.sin(rad) * 34)}" stroke="${G.rust}" stroke-opacity=".65" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  return s + `<path d="M50 56 Q51 74 47 92" stroke="${G.rust}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
}

/* --------------------------- composites, via <use> -------------------------- */

/** Places one symbol, centred at (x, y), `size` wide, rotated. */
function place(name: OrnName, x: number, y: number, size: number, rot = 0, flip = false): string {
  const [, , vw, vh] = VIEWBOX[name].split(" ").map(Number);
  const w = size;
  const h = (size * vh) / vw;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})${flip ? " scale(-1 1)" : ""}"><use href="#o-${name}" x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}"/></g>`;
}

/** Places a stem symbol (base at its bottom centre) at (x, y), `len` tall. */
function stem(name: "sprig" | "lavender" | "berries" | "leaf" | "leaf-green", x: number, y: number, len: number, rot: number): string {
  const [, , vw, vh] = VIEWBOX[name].split(" ").map(Number);
  const w = (len * vw) / vh;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"><use href="#o-${name}" x="${f(-w / 2)}" y="${f(-len)}" width="${f(w)}" height="${f(len)}"/></g>`;
}

/** A corner bouquet, flowers clustered around the middle of a 400 box. */
function posy(variant: 0 | 1): string {
  const r = rng(variant ? 11 : 5);
  const fan = variant ? [200, 235, 265, 300, 330, 360, 25] : [150, 190, 220, 250, 280, 310, 340, 30, 70];
  let s = "";
  fan.forEach((a, i) => {
    const rad = ((a - 90) * Math.PI) / 180;
    const x = 200 + Math.cos(rad) * 40;
    const y = 200 + Math.sin(rad) * 40;
    if (i % 3 === 0) s += stem("sprig", x, y, 170 + r() * 50, a);
    else if (i % 3 === 1) s += stem(i % 2 ? "leaf" : "leaf-green", x, y, 110 + r() * 40, a);
    else s += stem("lavender", x, y, 160 + r() * 40, a);
  });
  s += stem("berries", 170, 230, 150, -150);
  s += place("peony", 205, 195, 190, 0);
  s += place("peony-pale", 300, 140, 110, 30);
  s += place("daisy", 118, 250, 96, 15);
  s += place("daisy", 290, 265, 76, -20);
  s += place("forget-me-not", 255, 300, 34) + place("forget-me-not", 282, 322, 26, 20) + place("forget-me-not", 150, 330, 28, 40);
  s += place("forget-me-not", 110, 175, 28, 10);
  return s;
}

/** A trailing garland along an 800 × 120 strip, for section edges. */
function garland(): string {
  const W = 800;
  const r = rng(7);
  let s = `<path d="M0 60 C${W * 0.25} 30 ${W * 0.5} 90 ${W * 0.75} 50 S${W} 70 ${W} 60" stroke="${G.leafDeep}" stroke-opacity=".55" stroke-width="2.2" fill="none"/>`;
  const steps = 17;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * W;
    const y = 60 + Math.sin((i / steps) * Math.PI * 2.2) * 16;
    const k = i % 6;
    if (k === 0) s += place("daisy", x, y, 40, i * 20);
    else if (k === 3) s += place("peony", x, y, 56, i * 30);
    else if (k === 1 || k === 4) s += stem(i % 2 ? "leaf" : "leaf-green", x, y, 40, (i % 2 ? 1 : -1) * (60 + r() * 30));
    else s += place("forget-me-not", x, y + 8, 20, i * 15);
  }
  return s;
}

/* ---------------------------------- sprite --------------------------------- */



const SYMBOLS: Record<OrnName, () => string> = {
  peony: () => peony(3, { light: G.blush, mid: G.rose, deep: G.peony }),
  "peony-pale": () => peony(7, { light: "#F7D9D2", mid: G.blush, deep: G.rose }),
  "peony-lilac": () => peony(9, { light: "#E7DDF4", mid: G.lilac, deep: G.lilacDeep }),
  daisy: () => daisy(21),
  "forget-me-not": () => forgetMeNot(31),
  "forget-me-not-lilac": () => forgetMeNot(35, G.lilac, G.lilacDeep),
  leaf: () => `<g transform="translate(16 99)">${wash(leafPath(92, 34, 4), G.sage, { op: 0.82, edge: 0.45, edgeW: 1.6 })}<path d="M0 0 Q6 -46 14 -85" stroke="${G.leafDeep}" stroke-opacity=".45" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`,
  "leaf-green": () => `<g transform="translate(16 99)">${wash(leafPath(92, 34, 8), G.leaf, { op: 0.78, edge: 0.45, edgeW: 1.6 })}<path d="M0 0 Q6 -46 14 -85" stroke="${G.leafDeep}" stroke-opacity=".45" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`,
  sprig: () => sprig(12),
  lavender: () => lavender(14),
  berries: () => berries(16),
  butterfly,
  bow: () => bow(),
  heart: heartSticker,
  sparkle: () => sparkle(),
  "sparkle-rose": () => sparkle(G.peony),
  scallop,
  starfish,
  maple,
  posy: () => posy(0),
  "posy-wide": () => posy(1),
  garland,
};

/** Drawn once per server process. */
let spriteMarkup: string | null = null;
function sprite(): string {
  if (spriteMarkup === null) {
    spriteMarkup = (Object.keys(SYMBOLS) as OrnName[])
      .map(
        (name) =>
          `<symbol id="o-${name}" viewBox="${VIEWBOX[name]}" overflow="visible">${SYMBOLS[name]()}</symbol>`,
      )
      .join("");
  }
  return spriteMarkup;
}

/**
 * The hidden sheet every `<Orn />` on the page draws from. Zero-sized rather
 * than `display: none`, because some browsers will not paint a gradient (the
 * scallop's) defined inside an undisplayed SVG.
 */
export function FloralSprite() {
  return (
    <svg
      aria-hidden
      focusable="false"
      width="0"
      height="0"
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
      // Static markup this module draws itself from constants. No user input
      // ever reaches it.
      dangerouslySetInnerHTML={{ __html: sprite() }}
    />
  );
}
