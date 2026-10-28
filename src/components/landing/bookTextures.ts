/**
 * Biscuit's book drawn flat, for the landing book's 3D model (`bookScene`):
 * every face of every page and board as a canvas, and the keepsakes that fly
 * into it. The sample pages are the same pictures `peekPages` shows; the
 * pages that are laid out in HTML there (the title page, the endpapers, the
 * last page, the back cover) are drawn again here, to match.
 *
 * Only runs in the browser, in the lazily loaded chunk.
 */

import { BOARD_SIZE, DIM } from "@/components/landing/bookModel";

export const COLORS = {
  rose: "#b83f62",
  roseDeep: "#9c3352",
  blush: "#f4c7c3",
  blushWash: "#fbeae6",
  sage: "#b4c8a6",
  butter: "#f2d27e",
  lilac: "#b9a3da",
  card: "#fffdf9",
  ink: "#3b2a31",
  inkSoft: "#6a4c57",
  inkFaint: "#785a64",
  paper: "#fdf9f4",
  endpaper: "#fbeee9",
} as const;

export type FlyerLook =
  | { kind: "photo"; src: string; tape: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "tape"; color: string; pattern: "gingham" | "dots" | "stripes" }
  | { kind: "sticker"; orn: string; size: number }
  | { kind: "tag"; text: string };

/** What can be drawn: the faces of the book. */
export type FaceName =
  | "cover-plain"
  | "cover-printed"
  | "front-inside"
  | "back-inside"
  | "back-outside"
  | "peek-title"
  | "peek-opener"
  | "peek-photos"
  | "peek-mornings"
  | "peek-favorites"
  | "peek-yours";

const PICTURES: Partial<Record<FaceName, string>> = {
  "peek-opener": "/marketing/book/garden-opener.webp",
  "peek-photos": "/marketing/book/garden-photos.webp",
  "peek-mornings": "/marketing/book/garden-mornings.webp",
  "peek-favorites": "/marketing/book/garden-favorites.webp",
};
const COVER_ART = "/marketing/book/garden-cover.webp";

/** Which side of a page its gutter is on, as it is seen: a right-hand page's on its left. */
const GUTTER: Partial<Record<FaceName, "left" | "right">> = {
  "peek-title": "left",
  "peek-photos": "left",
  "peek-favorites": "left",
  "peek-opener": "right",
  "peek-mornings": "right",
  "peek-yours": "right",
};

const images = new Map<string, Promise<HTMLImageElement>>();
function image(src: string): Promise<HTMLImageElement> {
  let found = images.get(src);
  if (!found) {
    found = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`could not load ${src}`));
      img.src = src;
    });
    images.set(src, found);
  }
  return found;
}

/** One of the page's floral ornaments (`Orn`), drawn from the sprite already on the page, as a picture. */
const ornaments = new Map<string, Promise<HTMLImageElement | null>>();
export function ornament(name: string): Promise<HTMLImageElement | null> {
  let found = ornaments.get(name);
  if (!found) {
    found = (async () => {
      const symbol = document.getElementById(`o-${name}`);
      const sprite = symbol?.closest("svg");
      const box = symbol?.getAttribute("viewBox");
      if (!symbol || !sprite || !box) return null;
      const [, , w, h] = box.split(/\s+/).map(Number);
      const scale = 512 / Math.max(w || 100, h || 100);
      const markup = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box}" width="${Math.round((w || 100) * scale)}" height="${Math.round((h || 100) * scale)}" overflow="visible"><defs>${sprite.innerHTML}</defs><use href="#o-${name}" xlink:href="#o-${name}"/></svg>`;
      const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
      try {
        return await image(url);
      } catch {
        return null;
      }
    })();
    ornaments.set(name, found);
  }
  return found;
}

/** The fonts the page uses for handwriting and headings, as the canvas names them. */
let fontsReady: Promise<{ hand: string; display: string }> | null = null;
function fonts(): Promise<{ hand: string; display: string }> {
  if (!fontsReady) {
    fontsReady = (async () => {
      const probe = (className: string): string => {
        const span = document.createElement("span");
        span.className = className;
        span.style.position = "absolute";
        span.style.visibility = "hidden";
        document.body.appendChild(span);
        const family = getComputedStyle(span).fontFamily;
        span.remove();
        return family;
      };
      const hand = probe("ott-hand");
      const display = probe("font-display");
      try {
        await Promise.all([document.fonts.load(`48px ${hand}`, "Biscuit"), document.fonts.load(`bold 48px ${display}`, "Biscuit")]);
      } catch {
        // Drawn in the fallback face.
      }
      return { hand, display };
    })();
  }
  return fontsReady;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  return [c, c.getContext("2d")!];
}

/** Rose book cloth: the colour, a soft light from the upper left, and the weave. */
function cloth(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = COLORS.rose;
  ctx.fillRect(x, y, w, h);
  const light = ctx.createRadialGradient(x + w * 0.3, y + h * 0.18, 0, x + w * 0.3, y + h * 0.18, Math.max(w, h) * 0.7);
  light.addColorStop(0, "rgb(255 255 255 / 0.14)");
  light.addColorStop(1, "rgb(255 255 255 / 0)");
  ctx.fillStyle = light;
  ctx.fillRect(x, y, w, h);
  // The weave: fine diagonal threads.
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = "rgb(255 255 255 / 0.045)";
  ctx.lineWidth = Math.max(1, w / 400);
  const step = Math.max(3, w / 180);
  for (let d = -h; d < w + h; d += step) {
    ctx.beginPath();
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d + h, y + h);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgb(60 0 20 / 0.035)";
  for (let d = -h + step / 2; d < w + h; d += step) {
    ctx.beginPath();
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** The hinge groove at a board's binding edge, and its sheen (`BoardFinish`). */
function boardFinish(ctx: CanvasRenderingContext2D, w: number, h: number, spine: "left" | "right"): void {
  const width = w * 0.09;
  const g = spine === "left" ? ctx.createLinearGradient(0, 0, width, 0) : ctx.createLinearGradient(w, 0, w - width, 0);
  const stops: [number, string][] = [
    [0, "rgb(0 0 0 / 0.3)"],
    [0.08, "rgb(0 0 0 / 0.12)"],
    [0.17, "rgb(255 255 255 / 0.16)"],
    [0.3, "rgb(255 255 255 / 0)"],
    [0.48, "rgb(0 0 0 / 0)"],
    [0.56, "rgb(40 10 25 / 0.2)"],
    [0.62, "rgb(40 10 25 / 0.07)"],
    [0.67, "rgb(255 255 255 / 0.24)"],
    [0.78, "rgb(255 255 255 / 0)"],
  ];
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(spine === "left" ? 0 : w - width, 0, width, h);
  const sheen = ctx.createLinearGradient(0, 0, w, h * 0.55);
  sheen.addColorStop(0, "rgb(255 255 255 / 0.2)");
  sheen.addColorStop(0.38, "rgb(255 255 255 / 0)");
  sheen.addColorStop(0.7, "rgb(255 255 255 / 0)");
  sheen.addColorStop(1, "rgb(255 255 255 / 0.1)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

function gingham(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cell: number): void {
  ctx.save();
  ctx.fillStyle = COLORS.endpaper;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "rgb(232 160 168 / 0.22)";
  for (let cx = x; cx < x + w; cx += cell * 2) ctx.fillRect(cx, y, cell, h);
  for (let cy = y; cy < y + h; cy += cell * 2) ctx.fillRect(x, cy, w, cell);
  ctx.restore();
}

/** The paper curving into the binding: a soft shadow along the gutter edge. */
function gutterShade(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, side: "left" | "right"): void {
  const width = w * 0.16;
  const g = side === "left" ? ctx.createLinearGradient(x, 0, x + width, 0) : ctx.createLinearGradient(x + w, 0, x + w - width, 0);
  g.addColorStop(0, "rgb(60 30 40 / 0.28)");
  g.addColorStop(0.3, "rgb(60 30 40 / 0.09)");
  g.addColorStop(1, "rgb(60 30 40 / 0)");
  ctx.fillStyle = g;
  ctx.fillRect(side === "left" ? x : x + w - width, y, width, h);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A little paw, for the back cover and the empty page. */
function paw(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string, angle = -0.2): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, size * 0.18, size * 0.3, size * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y, r] of [
    [-0.34, -0.12, 0.11],
    [-0.13, -0.33, 0.115],
    [0.13, -0.33, 0.115],
    [0.34, -0.12, 0.11],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x * size, y * size, r * size, r * size * 1.25, x * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

async function drawOrn(ctx: CanvasRenderingContext2D, name: string, cx: number, cy: number, width: number, angle = 0, alpha = 1): Promise<void> {
  const img = await ornament(name);
  if (!img) return;
  const h = (width * img.height) / img.width;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.drawImage(img, -width / 2, -h / 2, width, h);
  ctx.restore();
}

/**
 * A face of the book, as a canvas `size` pixels to a page. A board's faces
 * are the board's size (the page grown by its squares), the rest a page's.
 * Every face is drawn as it is seen, so a board's outside seen from behind
 * has its spine on the right.
 */
export async function drawFace(name: FaceName, size: number): Promise<HTMLCanvasElement> {
  const { hand, display } = await fonts();
  const board = name.startsWith("cover") || name.startsWith("front") || name.startsWith("back");
  const w = board ? size * BOARD_SIZE.width : size;
  const h = board ? size * BOARD_SIZE.height : size;
  const [c, ctx] = canvas(w, h);
  const sq = size * DIM.square;
  const px = size / 100;

  switch (name) {
    case "cover-plain":
    case "cover-printed": {
      cloth(ctx, 0, 0, w, h);
      if (name === "cover-printed") {
        // Square, as tall as the board, out to its free edge (`BoardArt`).
        const art = await image(COVER_ART);
        ctx.drawImage(art, w - h, 0, h, h);
      }
      boardFinish(ctx, w, h, "left");
      break;
    }
    case "back-outside": {
      cloth(ctx, 0, 0, w, h);
      paw(ctx, w * 0.5 - sq / 2, h * 0.36, size * 0.17, "rgb(255 255 255 / 0.9)");
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold ${Math.round(7.6 * px)}px ${display}`;
      ctx.fillText("ourTailTales", w * 0.5 - sq / 2, h * 0.55);
      ctx.globalAlpha = 0.9;
      ctx.font = `${Math.round(7 * px)}px ${hand}`;
      ctx.fillText("Their life, in chapters.", w * 0.5 - sq / 2, h * 0.64);
      ctx.globalAlpha = 1;
      boardFinish(ctx, w, h, "right");
      break;
    }
    case "front-inside": {
      // Seen lying on the left: the fore-edge on the left, the binding on the right.
      cloth(ctx, 0, 0, w, h);
      gingham(ctx, sq, sq, size, size, size * 0.032);
      gutterShade(ctx, sq, sq, size, size, "right");
      // The bookplate.
      const cx = sq + size / 2;
      const cy = sq + size / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((-3 * Math.PI) / 180);
      const pw = size * 0.58;
      const ph = size * 0.42;
      ctx.shadowColor = "rgb(59 42 49 / 0.25)";
      ctx.shadowBlur = size * 0.03;
      ctx.shadowOffsetY = size * 0.012;
      roundRect(ctx, -pw / 2, -ph / 2, pw, ph, size * 0.012);
      ctx.fillStyle = COLORS.card;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.setLineDash([size * 0.012, size * 0.008]);
      ctx.lineWidth = size * 0.004;
      ctx.strokeStyle = COLORS.blush;
      roundRect(ctx, -pw / 2 + size * 0.012, -ph / 2 + size * 0.012, pw - size * 0.024, ph - size * 0.024, size * 0.01);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      await drawOrn(ctx, "heart", cx, cy - size * 0.1, size * 0.12, -0.05);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((-3 * Math.PI) / 180);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.ink;
      ctx.font = `bold ${Math.round(3.9 * px)}px ${display}`;
      ctx.fillText("This book belongs to", 0, size * 0.035);
      ctx.fillStyle = COLORS.rose;
      ctx.font = `${Math.round(9 * px)}px ${hand}`;
      ctx.fillText("Biscuit", 0, size * 0.12);
      ctx.restore();
      break;
    }
    case "back-inside": {
      // Lying on the right: the binding on the left.
      cloth(ctx, 0, 0, w, h);
      gingham(ctx, 0, sq, size, size, size * 0.032);
      gutterShade(ctx, 0, sq, size, size, "left");
      break;
    }
    case "peek-title": {
      ctx.fillStyle = COLORS.paper;
      ctx.fillRect(0, 0, w, h);
      await drawOrn(ctx, "sprig", size * 0.14, size * 0.17, size * 0.11, (-28 * Math.PI) / 180, 0.8);
      await drawOrn(ctx, "forget-me-not", size * 0.86, size * 0.86, size * 0.09, 0, 0.8);
      await drawOrn(ctx, "heart", size * 0.5, size * 0.33, size * 0.13);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.rose;
      ctx.font = `${Math.round(17 * px)}px ${hand}`;
      ctx.fillText("Biscuit", size * 0.5, size * 0.5);
      ctx.fillStyle = COLORS.inkSoft;
      ctx.font = `italic ${Math.round(4.6 * px)}px ${display}`;
      ctx.fillText("a sweet little life, in chapters", size * 0.5, size * 0.62);
      ctx.fillStyle = COLORS.inkFaint;
      ctx.font = `${Math.round(3 * px)}px ${display}`;
      ctx.letterSpacing = `${Math.round(0.9 * px)}px`;
      ctx.fillText("2016 · 2024", size * 0.5, size * 0.69);
      ctx.letterSpacing = "0px";
      break;
    }
    case "peek-yours": {
      ctx.fillStyle = COLORS.paper;
      ctx.fillRect(0, 0, w, h);
      const fw = size * 0.64 * 0.82;
      const fh = (fw * 3.4) / 4;
      ctx.save();
      ctx.translate(size * 0.5, size * 0.4);
      ctx.rotate((2 * Math.PI) / 180);
      ctx.shadowColor = "rgb(59 42 49 / 0.22)";
      ctx.shadowBlur = size * 0.03;
      ctx.shadowOffsetY = size * 0.012;
      ctx.fillStyle = COLORS.card;
      ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
      ctx.shadowColor = "transparent";
      const inset = size * 0.022;
      ctx.fillStyle = "rgb(251 234 230 / 0.6)";
      ctx.fillRect(-fw / 2 + inset, -fh / 2 + inset, fw - 2 * inset, fh - 2 * inset);
      ctx.setLineDash([size * 0.014, size * 0.009]);
      ctx.lineWidth = size * 0.004;
      ctx.strokeStyle = COLORS.blush;
      ctx.strokeRect(-fw / 2 + inset, -fh / 2 + inset, fw - 2 * inset, fh - 2 * inset);
      ctx.setLineDash([]);
      paw(ctx, 0, 0, fh * 0.42, "rgb(184 63 98 / 0.7)", -0.2);
      // Tape across the top.
      ctx.translate(0, -fh / 2);
      ctx.rotate((-3 * Math.PI) / 180);
      ctx.fillStyle = "rgb(180 200 166 / 0.85)";
      ctx.fillRect(-size * 0.07, -size * 0.02, size * 0.14, size * 0.04);
      ctx.restore();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.inkSoft;
      ctx.font = `${Math.round(7.4 * px)}px ${hand}`;
      ctx.fillText("your pet goes here", size * 0.5, size * 0.7);
      // The button, as printed on the sample.
      const bw = size * 0.4;
      const bh = size * 0.075;
      roundRect(ctx, size * 0.5 - bw / 2, size * 0.8 - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = COLORS.rose;
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.round(3.4 * px)}px ${display}`;
      ctx.fillText("Start their book", size * 0.5, size * 0.803);
      break;
    }
    default: {
      const src = PICTURES[name];
      ctx.fillStyle = "#fbf8f3";
      ctx.fillRect(0, 0, w, h);
      if (src) ctx.drawImage(await image(src), 0, 0, w, h);
    }
  }
  const gutter = GUTTER[name];
  if (gutter) gutterShade(ctx, 0, 0, w, h, gutter);
  return c;
}

/** The edges of the leaves, fine lines, for the block's fore-edge (`across`: lines run along v) and head and foot. */
export function drawEdge(across: boolean): HTMLCanvasElement {
  const [c, ctx] = across ? canvas(4, 64) : canvas(64, 4);
  ctx.fillStyle = "#fcf8f2";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#e2d6c6";
  for (let i = 0; i < 64; i += 4) {
    if (across) ctx.fillRect(0, i + 2, 4, 1.5);
    else ctx.fillRect(i + 2, 0, 1.5, 4);
  }
  return c;
}

const PATTERNS = {
  gingham: (ctx: CanvasRenderingContext2D, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.55;
    const cell = h / 3;
    for (let x = 0; x < w; x += cell * 2) ctx.fillRect(x, 0, cell, h);
    for (let y = 0; y < h; y += cell * 2) ctx.fillRect(0, y, w, cell);
  },
  dots: (ctx: CanvasRenderingContext2D, w: number, h: number, color: string) => {
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = 0.7;
    const step = h / 2.2;
    for (let x = step / 2; x < w; x += step)
      for (let y = step / 2; y < h; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, h * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    void color;
  },
  stripes: (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = 0.45;
    for (let x = -h; x < w; x += h * 0.5) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + h * 0.25, h);
      ctx.lineTo(x + h * 0.25 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
  },
} as const;

const CSS_COLORS: Record<string, string> = {
  "var(--color-sage)": COLORS.sage,
  "var(--color-blush)": COLORS.blush,
  "var(--color-butter)": COLORS.butter,
  "var(--color-lilac)": COLORS.lilac,
};

function tape(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, angle: number, color: string, pattern: keyof typeof PATTERNS): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-w / 2, -h / 2);
  ctx.beginPath();
  // Torn ends.
  const teeth = 5;
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  for (let i = 0; i <= teeth; i += 1) ctx.lineTo(w - (i % 2 ? h * 0.06 : 0), (i / teeth) * h);
  ctx.lineTo(0, h);
  for (let i = teeth; i >= 0; i -= 1) ctx.lineTo(i % 2 ? h * 0.06 : 0, (i / teeth) * h);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  PATTERNS[pattern](ctx, w, h, "rgb(255 255 255 / 0.5)");
  ctx.restore();
}

/** A keepsake that flies in, as a picture, and how wide it is in pixels (at `k` = 1). */
export async function drawFlyer(look: FlyerLook, scale: number): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const s = scale;
  switch (look.kind) {
    case "photo": {
      const w = 150;
      const pad = 7;
      const foot = 24;
      const ih = ((w - 2 * pad) * 600) / 520;
      const h = ih + pad + foot;
      const margin = 14;
      const [c, ctx] = canvas((w + 2 * margin) * s, (h + 2 * margin) * s);
      ctx.scale(s, s);
      ctx.translate(margin, margin);
      ctx.fillStyle = COLORS.card;
      roundRect(ctx, 0, 0, w, h, 3);
      ctx.fill();
      const img = await image(look.src);
      // Cover-fit the photo.
      const ratio = img.width / img.height;
      const want = (w - 2 * pad) / ih;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (ratio > want) {
        sw = img.height * want;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / want;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, pad, pad, w - 2 * pad, ih);
      tape(ctx, w / 2, 1, 64, 20, (-4 * Math.PI) / 180, CSS_COLORS[look.tape] ?? COLORS.sage, look.pattern);
      return { canvas: c, width: w + 2 * margin, height: h + 2 * margin };
    }
    case "tape": {
      const [c, ctx] = canvas(112 * s, 34 * s);
      ctx.scale(s, s);
      tape(ctx, 56, 17, 104, 26, 0, CSS_COLORS[look.color] ?? COLORS.sage, look.pattern);
      return { canvas: c, width: 112, height: 34 };
    }
    case "sticker": {
      const size = look.size;
      const margin = 6;
      const [c, ctx] = canvas((size + 2 * margin) * s, (size + 2 * margin) * s);
      const img = await ornament(look.orn);
      if (img) {
        const iw = size * s;
        const ih = (iw * img.height) / img.width;
        const x = margin * s;
        const y = margin * s + (iw - ih) / 2;
        // The white die-cut edge: the shape stamped round in white, then itself on top.
        const [edge, ectx] = canvas(c.width, c.height);
        const r = 2.2 * s;
        for (let a = 0; a < 16; a += 1) {
          ectx.drawImage(img, x + Math.cos((a / 16) * Math.PI * 2) * r, y + Math.sin((a / 16) * Math.PI * 2) * r, iw, ih);
        }
        ectx.globalCompositeOperation = "source-in";
        ectx.fillStyle = "#fff";
        ectx.fillRect(0, 0, edge.width, edge.height);
        ctx.drawImage(edge, 0, 0);
        ctx.drawImage(img, x, y, iw, ih);
      }
      return { canvas: c, width: size + 2 * margin, height: size + 2 * margin };
    }
    case "tag": {
      const { hand } = await fonts();
      const w = 132;
      const h = 54;
      const [c, ctx] = canvas((w + 8) * s, (h + 8) * s);
      ctx.scale(s, s);
      ctx.translate(4, 4);
      ctx.beginPath();
      ctx.moveTo(w * 0.14, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.14, h);
      ctx.lineTo(0, h * 0.7);
      ctx.lineTo(0, h * 0.3);
      ctx.closePath();
      ctx.fillStyle = "#f3e3c7";
      ctx.fill();
      ctx.strokeStyle = "rgb(120 80 40 / 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, h / 2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#fbf3ea";
      ctx.fill();
      ctx.strokeStyle = "rgb(120 80 40 / 0.35)";
      ctx.stroke();
      ctx.fillStyle = COLORS.ink;
      ctx.font = `21px ${hand}`;
      ctx.textBaseline = "middle";
      ctx.fillText(look.text, 28, h / 2 + 1);
      return { canvas: c, width: w + 8, height: h + 8 };
    }
  }
}

/** A soft round glow, for light and sparkles. */
export function drawGlow(star: boolean): HTMLCanvasElement {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgb(255 250 230 / 1)");
  g.addColorStop(0.25, "rgb(255 226 150 / 0.75)");
  g.addColorStop(0.6, "rgb(250 200 100 / 0.22)");
  g.addColorStop(1, "rgb(250 200 100 / 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  if (star) {
    ctx.fillStyle = "rgb(255 252 240 / 1)";
    ctx.beginPath();
    ctx.moveTo(64, 4);
    ctx.quadraticCurveTo(68, 60, 124, 64);
    ctx.quadraticCurveTo(68, 68, 64, 124);
    ctx.quadraticCurveTo(60, 68, 4, 64);
    ctx.quadraticCurveTo(60, 60, 64, 4);
    ctx.fill();
  }
  return c;
}

/** A ring of light where a keepsake sinks into the page. */
export function drawRing(): HTMLCanvasElement {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgb(255 255 245 / 0.95)");
  g.addColorStop(0.3, "rgb(255 228 160 / 0.7)");
  g.addColorStop(0.6, "rgb(255 210 110 / 0.22)");
  g.addColorStop(1, "rgb(255 210 110 / 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}
