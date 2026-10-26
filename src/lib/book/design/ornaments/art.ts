import {
  IDENTITY,
  apply,
  blob,
  ellipsePath,
  multiply,
  normalizePath,
  num,
  pathBounds,
  rotate,
  scale,
  serializePath,
  strokeScale,
  translate,
  type Matrix,
  type PathCommand,
} from "@/lib/book/design/paths";

/**
 * How an ornament is described: layers of flat-colour vector paths, each
 * painted from a colour *role* rather than a colour.
 *
 * A peony is "petal, petalLight, petalDeep, leaf"; the theme says what those
 * are (a garden book's blush and rose, a seaside book's coral and peach), so
 * one drawing serves every theme and every pet's palette. Nothing here is a
 * bitmap, a gradient or a filter — the watercolour look is translucent flat
 * fills with a darker edge, which both an `<svg>` and a PDF path with a
 * constant-alpha graphics state draw identically.
 *
 * Every drawing is built once, on first use, into `ArtDef`: normalized paths
 * (`paths.ts`), the roles it paints with, and the box its ink actually
 * covers — which is what a design checks against photographs and words.
 */

/** A colour role (see `TintRole`), or a literal `#rrggbb`. */
export type Paint = TintRole | `#${string}`;

export type TintRole =
  /* flowers */
  | "petal"
  | "petalLight"
  | "petalDeep"
  | "lilac"
  | "lilacDeep"
  | "blue"
  | "blueDeep"
  | "center"
  | "centerDeep"
  | "white"
  | "edge"
  | "berry"
  | "ribbon"
  | "ribbonDeep"
  /* leaves */
  | "leaf"
  | "leafLight"
  | "leafDeep"
  | "stem"
  /* the shore */
  | "shell"
  | "shellLight"
  | "shellDeep"
  | "sea"
  | "seaDeep"
  | "sand"
  | "rock"
  | "sun"
  | "sky"
  /* the woods */
  | "fern"
  | "moss"
  | "mossDeep"
  | "autumn"
  | "autumnDeep"
  | "gold"
  | "goldDeep"
  | "bark"
  | "barkDeep"
  | "cap"
  | "cream"
  /* everything */
  | "ink"
  | "accent"
  | "pet"
  | "paper";

/** The colours one placement of an ornament is painted in. */
export type Tint = Record<TintRole, string>;

const TINT_ROLES: readonly TintRole[] = [
  "petal", "petalLight", "petalDeep", "lilac", "lilacDeep", "blue", "blueDeep", "center", "centerDeep", "white",
  "edge", "berry", "ribbon", "ribbonDeep", "leaf", "leafLight", "leafDeep", "stem", "shell", "shellLight",
  "shellDeep", "sea", "seaDeep", "sand", "rock", "sun", "sky", "fern", "moss", "mossDeep", "autumn",
  "autumnDeep", "gold", "goldDeep", "bark", "barkDeep", "cap", "cream", "ink", "accent", "pet", "paper",
];

/** Every role in one colour — for a single quiet mark, like Clean Classic's map pin. */
export function solidTint(color: string): Tint {
  return Object.fromEntries(TINT_ROLES.map((role) => [role, color])) as Tint;
}

export type ArtStyle = {
  fill?: Paint;
  stroke?: Paint;
  /** Stroke width, in the art's own units. */
  width?: number;
  /** Fill opacity. */
  op?: number;
  /** Stroke opacity. */
  sop?: number;
  cap?: "round" | "butt";
  join?: "round" | "miter";
  dash?: readonly [number, number];
};

export type ArtLayer =
  | ({ kind: "shape"; d: string } & ArtStyle)
  /** Everything until the matching `unclip` is drawn only inside `d`. */
  | { kind: "clip"; d: string }
  | { kind: "unclip" };

export type ArtDef = {
  id: string;
  /** The drawing's box, in its own units; a placement's `size` is this box's width. */
  w: number;
  h: number;
  layers: readonly ArtLayer[];
  /** Where ink actually lands, in the same units — often past the box. */
  ink: { x: number; y: number; w: number; h: number };
  /** Every role the layers paint with, for cache keys. */
  roles: readonly TintRole[];
};

/* ------------------------------ the builder ------------------------------ */

/**
 * The pen the library draws with: SVG's path language and a transform
 * stack, writing normalized layers. Ported mockup code reads almost exactly
 * like the SVG it was first written as.
 */
export class Pen {
  readonly layers: ArtLayer[] = [];
  private stack: Matrix[] = [IDENTITY];

  private get matrix(): Matrix {
    return this.stack[this.stack.length - 1]!;
  }

  /** Draws `body` with the current transform followed by `m`. */
  with(m: Matrix, body: () => void): void {
    this.stack.push(multiply(this.matrix, m));
    try {
      body();
    } finally {
      this.stack.pop();
    }
  }

  /** translate, then rotate (degrees), then scale — the order an SVG `transform` lists them in. */
  at(x: number, y: number, degrees: number, body: () => void, sx = 1, sy = sx): void {
    this.with(multiply(translate(x, y), multiply(rotate(degrees), scale(sx, sy))), body);
  }

  path(d: string, style: ArtStyle): void {
    if (!d) return;
    const m = this.matrix;
    const commands = normalizePath(d, m);
    const factor = strokeScale(m);
    this.layers.push({
      kind: "shape",
      d: serializePath(commands),
      ...style,
      ...(style.width !== undefined ? { width: style.width * factor } : {}),
      ...(style.dash ? { dash: [style.dash[0] * factor, style.dash[1] * factor] as const } : {}),
    });
  }

  circle(cx: number, cy: number, r: number, style: ArtStyle): void {
    this.path(ellipsePath(cx, cy, r, r), style);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, style: ArtStyle, degrees = 0): void {
    if (degrees) this.with(rotate(degrees, cx, cy), () => this.path(ellipsePath(cx, cy, rx, ry), style));
    else this.path(ellipsePath(cx, cy, rx, ry), style);
  }

  /**
   * A watercolour wash: the shape filled translucently, and a fainter edge
   * where the pigment pooled.
   */
  wash(d: string, color: Paint, options: { op?: number; edge?: number; edgeWidth?: number } = {}): void {
    const { op = 0.55, edge = 0.35, edgeWidth = 2.2 } = options;
    this.path(d, { fill: color, op });
    if (edge) this.path(d, { stroke: color, sop: edge, width: edgeWidth, join: "round" });
  }

  /** Two offset translucent copies of a blob: the wash under a whole bouquet. */
  washBlob(cx: number, cy: number, rx: number, ry: number, color: Paint, seed: number, op = 0.5): void {
    this.wash(blob(cx, cy, rx, ry, { seed, wobble: 0.14 }), color, { op: op * 0.7, edge: 0.3 });
    this.wash(blob(cx + rx * 0.06, cy - ry * 0.05, rx * 0.86, ry * 0.84, { seed: seed + 7, wobble: 0.18 }), color, {
      op: op * 0.6,
      edge: 0,
    });
  }

  clip(d: string, body: () => void): void {
    this.layers.push({ kind: "clip", d: serializePath(normalizePath(d, this.matrix)) });
    body();
    this.layers.push({ kind: "unclip" });
  }
}

/* ------------------------------ the registry ------------------------------ */

type Builder = { w: number; h: number; draw: (pen: Pen) => void };

const BUILDERS = new Map<string, Builder>();
const BUILT = new Map<string, ArtDef>();

/** Adds a drawing to the library. Built lazily, the first time a page asks for it. */
export function defineArt(id: string, w: number, h: number, draw: (pen: Pen) => void): string {
  if (BUILDERS.has(id)) throw new Error(`Ornament ${id} is defined twice.`);
  BUILDERS.set(id, { w, h, draw });
  return id;
}

export function hasArt(id: string): boolean {
  return BUILDERS.has(id);
}

export function artIds(): string[] {
  return [...BUILDERS.keys()];
}

export function artOf(id: string): ArtDef {
  let def = BUILT.get(id);
  if (def) return def;
  const builder = BUILDERS.get(id);
  if (!builder) throw new Error(`No ornament called ${id}.`);
  const pen = new Pen();
  builder.draw(pen);
  def = finish(id, builder.w, builder.h, pen.layers);
  BUILT.set(id, def);
  return def;
}

function finish(id: string, w: number, h: number, layers: ArtLayer[]): ArtDef {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const roles = new Set<TintRole>();
  let clipDepth = 0;
  for (const layer of layers) {
    if (layer.kind === "clip") {
      clipDepth += 1;
      continue;
    }
    if (layer.kind === "unclip") {
      clipDepth -= 1;
      continue;
    }
    for (const paint of [layer.fill, layer.stroke]) {
      if (paint && !paint.startsWith("#")) roles.add(paint as TintRole);
    }
    // Ink under a clip is bounded by the clip; the clip's own outline is
    // counted from the shapes it holds, which is conservative enough.
    void clipDepth;
    const box = pathBounds(normalizePath(layer.d));
    const pad = layer.stroke ? (layer.width ?? 1) / 2 : 0;
    minX = Math.min(minX, box.x - pad);
    minY = Math.min(minY, box.y - pad);
    maxX = Math.max(maxX, box.x + box.w + pad);
    maxY = Math.max(maxY, box.y + box.h + pad);
  }
  const ink =
    minX === Infinity ? { x: 0, y: 0, w, h } : { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  return { id, w, h, layers, ink, roles: [...roles].sort() };
}

/* ------------------------------ painting ------------------------------ */

export function paintOf(paint: Paint | undefined, tint: Tint): string | undefined {
  if (!paint) return undefined;
  return paint.startsWith("#") ? paint : tint[paint as TintRole];
}

/** The colours a drawing actually uses from a tint — the part that makes two placements the same picture. */
export function tintKey(def: ArtDef, tint: Tint): string {
  return def.roles.map((role) => tint[role]).join(",");
}

/** How wide the white die-cut edge of a sticker is, in the art's units per 100 of width. */
export const STICKER_EDGE = 7;

/**
 * The die-cut edge behind a sticker: every filled shape again, in white,
 * with a thick white stroke — and under that, a faint offset copy for the
 * lift. Flat layers, so the print file draws exactly what the screen does.
 */
export function stickerBacking(def: ArtDef): ArtLayer[] {
  const edge = (STICKER_EDGE * def.w) / 100;
  const shadow: ArtLayer[] = [];
  const white: ArtLayer[] = [];
  const offset = translateLayer(def.w * 0.012, def.w * 0.02);
  for (const layer of def.layers) {
    if (layer.kind !== "shape" || !layer.fill) continue;
    shadow.push({ kind: "shape", d: offset(layer.d), fill: "#4a3a30", op: 0.16, stroke: "#4a3a30", sop: 0.16, width: edge * 2, join: "round" });
    white.push({ kind: "shape", d: layer.d, fill: "#ffffff", stroke: "#ffffff", width: edge * 2, join: "round" });
  }
  return [...shadow, ...white];
}

function translateLayer(dx: number, dy: number): (d: string) => string {
  return (d) => {
    const moved: PathCommand[] = normalizePath(d).map((command) => {
      switch (command.op) {
        case "M":
        case "L":
          return { ...command, x: command.x + dx, y: command.y + dy };
        case "C":
          return {
            ...command,
            x1: command.x1 + dx,
            y1: command.y1 + dy,
            x2: command.x2 + dx,
            y2: command.y2 + dy,
            x: command.x + dx,
            y: command.y + dy,
          };
        default:
          return command;
      }
    });
    return serializePath(moved);
  };
}

/** The layers a placement draws, sticker edge and all. */
export function layersFor(def: ArtDef, sticker: boolean): readonly ArtLayer[] {
  return sticker ? [...stickerBacking(def), ...def.layers] : def.layers;
}

/** Where ink lands once a sticker's edge is added. */
export function inkOf(def: ArtDef, sticker: boolean): { x: number; y: number; w: number; h: number } {
  if (!sticker) return def.ink;
  const edge = (STICKER_EDGE * def.w) / 100 + def.w * 0.02;
  return { x: def.ink.x - edge, y: def.ink.y - edge, w: def.ink.w + edge * 2, h: def.ink.h + edge * 2 };
}

const MARKUP = new Map<string, { url: string; box: { x: number; y: number; w: number; h: number } }>();

/**
 * One placement as a standalone SVG document, for an `<img>` on screen.
 *
 * Built once per drawing, palette and sticker edge, and reused by every page
 * and thumbnail that shows it: the browser decodes it once, and a filmstrip
 * of sixty pages holds sixty `<img>` elements rather than sixty copies of a
 * bouquet's two hundred paths.
 */
export function artImage(
  def: ArtDef,
  tint: Tint,
  sticker: boolean,
): { url: string; box: { x: number; y: number; w: number; h: number } } {
  const key = `${def.id}|${sticker ? 1 : 0}|${tintKey(def, tint)}`;
  const cached = MARKUP.get(key);
  if (cached) return cached;
  const ink = inkOf(def, sticker);
  // A little air round the ink so antialiasing at the edge is not cut off.
  const pad = Math.max(def.w, def.h) * 0.01;
  const box = { x: ink.x - pad, y: ink.y - pad, w: ink.w + pad * 2, h: ink.h + pad * 2 };
  const body = svgLayers(layersFor(def, sticker), tint, def.id);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(box.x)} ${num(box.y)} ${num(box.w)} ${num(box.h)}" width="${num(box.w)}" height="${num(box.h)}">${body}</svg>`;
  const entry = { url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, box };
  MARKUP.set(key, entry);
  return entry;
}

/** The layers as SVG elements. */
export function svgLayers(layers: readonly ArtLayer[], tint: Tint, idPrefix: string): string {
  let out = "";
  let clips = 0;
  let open = 0;
  for (const layer of layers) {
    if (layer.kind === "clip") {
      const id = `${idPrefix.replace(/[^a-z0-9]/gi, "")}c${clips}`;
      clips += 1;
      out += `<clipPath id="${id}"><path d="${layer.d}"/></clipPath><g clip-path="url(#${id})">`;
      open += 1;
      continue;
    }
    if (layer.kind === "unclip") {
      if (open > 0) {
        out += "</g>";
        open -= 1;
      }
      continue;
    }
    const fill = paintOf(layer.fill, tint);
    const stroke = paintOf(layer.stroke, tint);
    let attributes = `d="${layer.d}" fill="${fill ?? "none"}"`;
    if (fill && layer.op !== undefined && layer.op !== 1) attributes += ` fill-opacity="${Math.round(layer.op * 1000) / 1000}"`;
    if (stroke) {
      attributes += ` stroke="${stroke}" stroke-width="${num(layer.width ?? 1)}"`;
      if (layer.sop !== undefined && layer.sop !== 1) attributes += ` stroke-opacity="${Math.round(layer.sop * 1000) / 1000}"`;
      if (layer.cap === "round") attributes += ` stroke-linecap="round"`;
      if (layer.join === "round") attributes += ` stroke-linejoin="round"`;
      if (layer.dash) attributes += ` stroke-dasharray="${num(layer.dash[0])} ${num(layer.dash[1])}"`;
    }
    out += `<path ${attributes}/>`;
  }
  out += "</g>".repeat(open);
  return out;
}

/** A placement's art box corner → page, for the tests' and placers' geometry. */
export function artPoint(def: ArtDef, x: number, y: number, size: number): [number, number] {
  const k = size / def.w;
  return apply(scale(k), x - def.w / 2, y - def.h / 2);
}
