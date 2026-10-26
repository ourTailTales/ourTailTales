/**
 * Vector paths, in the one dialect both renderers draw.
 *
 * Every outline a design or an ornament produces — a ticket's notches, a
 * peony petal, the arch over a cover photograph — ends up here as an SVG
 * path string made of nothing but absolute `M`, `L`, `C` and `Z`. The screen
 * hands that string to an `<svg>` as it is; the print renderer walks the
 * same commands into PDF path operators (`design-pdf.ts`). Keeping to four
 * commands is what lets the PDF side be a twenty-line loop rather than an
 * SVG implementation, and lets an ornament be moved, turned and scaled by
 * transforming its points once, when the library is built.
 *
 * `normalizePath` turns anything an artist writes — relative commands,
 * quadratics, smooth curves, elliptical arcs — into that dialect, so the
 * ornament library can be drawn with the full SVG path language.
 */

export type Point = [number, number];

/** One command of a normalized path. */
export type PathCommand =
  | { op: "M"; x: number; y: number }
  | { op: "L"; x: number; y: number }
  | { op: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: "Z" };

/** Two decimals: a hundredth of a unit is far below anything either renderer resolves. */
export function num(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/* ------------------------------ affine maps ------------------------------ */

/** `[a, b, c, d, e, f]`: x' = a·x + c·y + e, y' = b·x + d·y + f — SVG's own matrix order. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function translate(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

/** Clockwise on a y-down page, in degrees, about (cx, cy). */
export function rotate(degrees: number, cx = 0, cy = 0): Matrix {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return multiply(translate(cx, cy), multiply([cos, sin, -sin, cos, 0, 0], translate(-cx, -cy)));
}

export function scale(sx: number, sy = sx): Matrix {
  return [sx, 0, 0, sy, 0, 0];
}

export function apply(m: Matrix, x: number, y: number): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** How much a matrix scales a stroke, taken as the square root of its area change. */
export function strokeScale(m: Matrix): number {
  return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
}

/* ------------------------------ parsing ------------------------------ */

const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function tokenize(d: string): (string | number)[] {
  const tokens: (string | number)[] = [];
  const pattern = /([MLHVCSQTAZmlhvcsqtaz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(d))) {
    tokens.push(match[1] ? match[1] : Number(match[2]));
  }
  return tokens;
}

/**
 * Any SVG path → absolute M/L/C/Z, through `m`.
 *
 * Quadratics are raised to cubics exactly; arcs are cut into quarter-turn
 * cubic pieces, which stay within a few thousandths of the true ellipse.
 */
export function normalizePath(d: string, m: Matrix = IDENTITY): PathCommand[] {
  const tokens = tokenize(d);
  const out: PathCommand[] = [];
  let index = 0;
  let command = "";
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  // The last control point, for S and T.
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;

  const line = (nx: number, ny: number) => {
    const [px, py] = apply(m, nx, ny);
    out.push({ op: "L", x: px, y: py });
  };
  const cubic = (x1: number, y1: number, x2: number, y2: number, nx: number, ny: number) => {
    const a = apply(m, x1, y1);
    const b = apply(m, x2, y2);
    const c = apply(m, nx, ny);
    out.push({ op: "C", x1: a[0], y1: a[1], x2: b[0], y2: b[1], x: c[0], y: c[1] });
  };

  while (index < tokens.length) {
    const token = tokens[index];
    if (typeof token === "string") {
      command = token;
      index += 1;
      if (command === "Z" || command === "z") {
        out.push({ op: "Z" });
        x = startX;
        y = startY;
        lastCubic = null;
        lastQuad = null;
        continue;
      }
    } else if (!command) {
      throw new Error(`Path starts with a number: ${d.slice(0, 40)}`);
    }
    const upper = command.toUpperCase();
    const count = ARGS[upper] ?? 0;
    const args = tokens.slice(index, index + count) as number[];
    if (args.length < count || args.some((value) => typeof value !== "number")) break;
    index += count;
    const relative = command !== upper;
    const ox = relative ? x : 0;
    const oy = relative ? y : 0;

    switch (upper) {
      case "M": {
        x = args[0]! + ox;
        y = args[1]! + oy;
        startX = x;
        startY = y;
        const [px, py] = apply(m, x, y);
        out.push({ op: "M", x: px, y: py });
        // Further pairs after a moveto are linetos.
        command = relative ? "l" : "L";
        lastCubic = null;
        lastQuad = null;
        break;
      }
      case "L":
        x = args[0]! + ox;
        y = args[1]! + oy;
        line(x, y);
        lastCubic = null;
        lastQuad = null;
        break;
      case "H":
        x = args[0]! + ox;
        line(x, y);
        lastCubic = null;
        lastQuad = null;
        break;
      case "V":
        y = args[0]! + oy;
        line(x, y);
        lastCubic = null;
        lastQuad = null;
        break;
      case "C": {
        const [x1, y1, x2, y2, nx, ny] = [args[0]! + ox, args[1]! + oy, args[2]! + ox, args[3]! + oy, args[4]! + ox, args[5]! + oy];
        cubic(x1, y1, x2, y2, nx, ny);
        lastCubic = [x2, y2];
        lastQuad = null;
        x = nx;
        y = ny;
        break;
      }
      case "S": {
        const [x1, y1] = lastCubic ? [2 * x - lastCubic[0], 2 * y - lastCubic[1]] : [x, y];
        const [x2, y2, nx, ny] = [args[0]! + ox, args[1]! + oy, args[2]! + ox, args[3]! + oy];
        cubic(x1, y1, x2, y2, nx, ny);
        lastCubic = [x2, y2];
        lastQuad = null;
        x = nx;
        y = ny;
        break;
      }
      case "Q": {
        const [qx, qy, nx, ny] = [args[0]! + ox, args[1]! + oy, args[2]! + ox, args[3]! + oy];
        cubic(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), nx + (2 / 3) * (qx - nx), ny + (2 / 3) * (qy - ny), nx, ny);
        lastQuad = [qx, qy];
        lastCubic = null;
        x = nx;
        y = ny;
        break;
      }
      case "T": {
        const reflected: Point = lastQuad ? [2 * x - lastQuad[0], 2 * y - lastQuad[1]] : [x, y];
        const qx: number = reflected[0];
        const qy: number = reflected[1];
        const [nx, ny] = [args[0]! + ox, args[1]! + oy];
        cubic(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), nx + (2 / 3) * (qx - nx), ny + (2 / 3) * (qy - ny), nx, ny);
        lastQuad = [qx, qy];
        lastCubic = null;
        x = nx;
        y = ny;
        break;
      }
      case "A": {
        const [rx, ry, angle, large, sweep] = args as [number, number, number, number, number];
        const nx = args[5]! + ox;
        const ny = args[6]! + oy;
        for (const piece of arcToCubics(x, y, rx, ry, angle, large !== 0, sweep !== 0, nx, ny)) {
          cubic(...piece);
        }
        if (rx === 0 || ry === 0) line(nx, ny);
        x = nx;
        y = ny;
        lastCubic = null;
        lastQuad = null;
        break;
      }
    }
  }
  return out;
}

/** SVG's endpoint arc → cubic pieces of at most a quarter turn each. */
function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  angle: number,
  large: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): [number, number, number, number, number, number][] {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [];
  const phi = (angle * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy;
  const yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = large === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const denominator = rx * rx * yp * yp + ry * ry * xp * xp;
  const coefficient = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cxp = (coefficient * rx * yp) / ry;
  const cyp = (-coefficient * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angleOf = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const length = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const value = Math.acos(Math.min(1, Math.max(-1, dot / length)));
    return ux * vy - uy * vx < 0 ? -value : value;
  };
  const theta1 = angleOf(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let delta = angleOf((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && delta > 0) delta -= Math.PI * 2;
  if (sweep && delta < 0) delta += Math.PI * 2;

  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
  const step = delta / segments;
  const k = (4 / 3) * Math.tan(step / 4);
  const point = (t: number): Point => [
    cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
    cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
  ];
  const derivative = (t: number): Point => [
    -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin,
    -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos,
  ];
  const pieces: [number, number, number, number, number, number][] = [];
  for (let index = 0; index < segments; index += 1) {
    const a = theta1 + index * step;
    const b = a + step;
    const [ax, ay] = point(a);
    const [bx, by] = point(b);
    const [dax, day] = derivative(a);
    const [dbx, dby] = derivative(b);
    pieces.push([ax + k * dax, ay + k * day, bx - k * dbx, by - k * dby, bx, by]);
  }
  // Land exactly on the endpoint the path asked for.
  const last = pieces[pieces.length - 1]!;
  last[4] = x2;
  last[5] = y2;
  return pieces;
}

/** Back to a string, in the four-command dialect. */
export function serializePath(commands: readonly PathCommand[]): string {
  let out = "";
  for (const command of commands) {
    switch (command.op) {
      case "M":
      case "L":
        out += `${command.op}${num(command.x)} ${num(command.y)}`;
        break;
      case "C":
        out += `C${num(command.x1)} ${num(command.y1)} ${num(command.x2)} ${num(command.y2)} ${num(command.x)} ${num(command.y)}`;
        break;
      case "Z":
        out += "Z";
        break;
    }
  }
  return out;
}

/** Any SVG path, normalized and moved through `m`, as a string. */
export function pathThrough(d: string, m: Matrix = IDENTITY): string {
  return serializePath(normalizePath(d, m));
}

/**
 * Reads a normalized path back. Only the four commands, absolute, as
 * `serializePath` writes them — which is everything this module produces.
 */
export function parseNormalized(d: string): PathCommand[] {
  return normalizePath(d);
}

/** The box every point of a path (control points included) falls inside. */
export function pathBounds(commands: readonly PathCommand[]): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const take = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const command of commands) {
    if (command.op === "Z") continue;
    if (command.op === "C") {
      take(command.x1, command.y1);
      take(command.x2, command.y2);
    }
    take(command.x, command.y);
  }
  if (minX === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/* ------------------------------ shapes ------------------------------ */

const KAPPA = 0.5522847498;

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return (
    `M${num(cx - rx)} ${num(cy)}` +
    `C${num(cx - rx)} ${num(cy - ky)} ${num(cx - kx)} ${num(cy - ry)} ${num(cx)} ${num(cy - ry)}` +
    `C${num(cx + kx)} ${num(cy - ry)} ${num(cx + rx)} ${num(cy - ky)} ${num(cx + rx)} ${num(cy)}` +
    `C${num(cx + rx)} ${num(cy + ky)} ${num(cx + kx)} ${num(cy + ry)} ${num(cx)} ${num(cy + ry)}` +
    `C${num(cx - kx)} ${num(cy + ry)} ${num(cx - rx)} ${num(cy + ky)} ${num(cx - rx)} ${num(cy)}Z`
  );
}

export function circlePath(cx: number, cy: number, r: number): string {
  return ellipsePath(cx, cy, r, r);
}

export function rectPath(w: number, h: number, x = 0, y = 0): string {
  return `M${num(x)} ${num(y)}L${num(x + w)} ${num(y)}L${num(x + w)} ${num(y + h)}L${num(x)} ${num(y + h)}Z`;
}

/** A rectangle with every corner rounded by `r`. */
export function roundedRectPath(w: number, h: number, r: number, x = 0, y = 0): string {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  if (radius === 0) return rectPath(w, h, x, y);
  const k = radius * (1 - KAPPA);
  return (
    `M${num(x + radius)} ${num(y)}L${num(x + w - radius)} ${num(y)}` +
    `C${num(x + w - k)} ${num(y)} ${num(x + w)} ${num(y + k)} ${num(x + w)} ${num(y + radius)}` +
    `L${num(x + w)} ${num(y + h - radius)}` +
    `C${num(x + w)} ${num(y + h - k)} ${num(x + w - k)} ${num(y + h)} ${num(x + w - radius)} ${num(y + h)}` +
    `L${num(x + radius)} ${num(y + h)}` +
    `C${num(x + k)} ${num(y + h)} ${num(x)} ${num(y + h - k)} ${num(x)} ${num(y + h - radius)}` +
    `L${num(x)} ${num(y + radius)}` +
    `C${num(x)} ${num(y + k)} ${num(x + k)} ${num(y)} ${num(x + radius)} ${num(y)}Z`
  );
}

/**
 * A window with a round top: a half-ellipse as wide as the box over straight
 * sides, the bottom corners rounded by `foot`.
 */
export function archPath(w: number, h: number, foot = 0, x = 0, y = 0): string {
  const r = w / 2;
  const rise = Math.min(r, h);
  const kx = r * KAPPA;
  const ky = rise * KAPPA;
  const f = Math.max(0, Math.min(foot, w / 2, h - rise));
  const fk = f * (1 - KAPPA);
  return (
    `M${num(x)} ${num(y + rise)}` +
    `C${num(x)} ${num(y + rise - ky)} ${num(x + r - kx)} ${num(y)} ${num(x + r)} ${num(y)}` +
    `C${num(x + r + kx)} ${num(y)} ${num(x + w)} ${num(y + rise - ky)} ${num(x + w)} ${num(y + rise)}` +
    `L${num(x + w)} ${num(y + h - f)}` +
    (f > 0 ? `C${num(x + w)} ${num(y + h - fk)} ${num(x + w - fk)} ${num(y + h)} ${num(x + w - f)} ${num(y + h)}` : "") +
    `L${num(x + f)} ${num(y + h)}` +
    (f > 0 ? `C${num(x + fk)} ${num(y + h)} ${num(x)} ${num(y + h - fk)} ${num(x)} ${num(y + h - f)}` : "") +
    `Z`
  );
}

/**
 * A soft, plump heart filling a w × h box: two round lobes and a gently
 * rounded point, so a photograph cut to it keeps most of the picture.
 */
export function heartPath(w: number, h: number, x = 0, y = 0): string {
  const X = (u: number) => num(x + u * w);
  const Y = (v: number) => num(y + v * h);
  return (
    `M${X(0.5)} ${Y(0.2)}` +
    `C${X(0.6)} ${Y(0.02)} ${X(0.98)} ${Y(-0.01)} ${X(1)} ${Y(0.3)}` +
    `C${X(1.01)} ${Y(0.55)} ${X(0.72)} ${Y(0.78)} ${X(0.53)} ${Y(0.98)}` +
    `C${X(0.51)} ${Y(1)} ${X(0.49)} ${Y(1)} ${X(0.47)} ${Y(0.98)}` +
    `C${X(0.28)} ${Y(0.78)} ${X(-0.01)} ${Y(0.55)} ${X(0)} ${Y(0.3)}` +
    `C${X(0.02)} ${Y(-0.01)} ${X(0.4)} ${Y(0.02)} ${X(0.5)} ${Y(0.2)}Z`
  );
}

/**
 * A puffy cloud filling a w × h box: round bumps all the way round an
 * oval, bigger along the top, flatter along the bottom, bulging out by
 * about `depth`.
 */
export function cloudPath(w: number, h: number, depth: number, x = 0, y = 0, bumps = 11): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2 - depth;
  const ry = h / 2 - depth;
  const at = (a: number, push: number): Point => [cx + Math.cos(a) * (rx + push), cy + Math.sin(a) * (ry + push)];
  const step = (Math.PI * 2) / bumps;
  let d = "";
  for (let i = 0; i < bumps; i += 1) {
    const a0 = -Math.PI / 2 + i * step;
    const a1 = a0 + step;
    const mid = (a0 + a1) / 2;
    // Bumps along the bottom (sin > 0) are lower, so the cloud sits flat.
    const lift = depth * (Math.sin(mid) > 0.3 ? 1.1 : 2.1);
    const [x0, y0] = at(a0, 0);
    const [x1, y1] = at(a1, 0);
    const [c1x, c1y] = at(a0 + step * 0.12, lift * 1.15);
    const [c2x, c2y] = at(a1 - step * 0.12, lift * 1.15);
    if (i === 0) d += `M${num(x0)} ${num(y0)}`;
    d += `C${num(c1x)} ${num(c1y)} ${num(c2x)} ${num(c2y)} ${num(x1)} ${num(y1)}`;
  }
  return `${d}Z`;
}

/**
 * A lace doily round a w × h box: a finely scalloped round edge and a ring
 * of small holes, cut as reverse-wound circles so the paper under shows.
 */
export function doilyPath(w: number, h: number, x = 0, y = 0): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) / 2;
  const n = Math.max(24, Math.round(r / 3.2));
  let d = "";
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    const inner = r * 0.94;
    const p0: Point = [cx + Math.cos(a0) * inner, cy + Math.sin(a0) * inner];
    const p1: Point = [cx + Math.cos(a1) * inner, cy + Math.sin(a1) * inner];
    const c: Point = [cx + Math.cos(mid) * r * 1.07, cy + Math.sin(mid) * r * 1.07];
    if (i === 0) d += `M${num(p0[0])} ${num(p0[1])}`;
    d += `C${num(p0[0] + (c[0] - p0[0]) * 0.9)} ${num(p0[1] + (c[1] - p0[1]) * 0.9)} ${num(p1[0] + (c[0] - p1[0]) * 0.9)} ${num(p1[1] + (c[1] - p1[1]) * 0.9)} ${num(p1[0])} ${num(p1[1])}`;
  }
  d += "Z";
  // The holes: small circles drawn the other way round, so they cut through.
  const holes = Math.max(16, Math.round(n * 0.75));
  const hr = r * 0.035;
  for (let i = 0; i < holes; i += 1) {
    const a = ((i + 0.5) / holes) * Math.PI * 2;
    const hx = cx + Math.cos(a) * r * 0.84;
    const hy = cy + Math.sin(a) * r * 0.84;
    const k = hr * 0.5523;
    d +=
      `M${num(hx + hr)} ${num(hy)}` +
      `C${num(hx + hr)} ${num(hy - k)} ${num(hx + k)} ${num(hy - hr)} ${num(hx)} ${num(hy - hr)}` +
      `C${num(hx - k)} ${num(hy - hr)} ${num(hx - hr)} ${num(hy - k)} ${num(hx - hr)} ${num(hy)}` +
      `C${num(hx - hr)} ${num(hy + k)} ${num(hx - k)} ${num(hy + hr)} ${num(hx)} ${num(hy + hr)}` +
      `C${num(hx + k)} ${num(hy + hr)} ${num(hx + hr)} ${num(hy + k)} ${num(hx + hr)} ${num(hy)}Z`;
  }
  return d;
}

/** Paper with a scalloped edge all round: half-round bites of about `r`. */
export function scallopRectPath(w: number, h: number, r: number): string {
  const across = Math.max(2, Math.round(w / (r * 2)));
  const down = Math.max(2, Math.round(h / (r * 2)));
  const sx = w / across;
  const sy = h / down;
  let d = "M0 0";
  for (let i = 0; i < across; i += 1) d += ` A${num(sx / 2)} ${num(r)} 0 0 1 ${num((i + 1) * sx)} 0`;
  for (let i = 0; i < down; i += 1) d += ` A${num(r)} ${num(sy / 2)} 0 0 1 ${num(w)} ${num((i + 1) * sy)}`;
  for (let i = across - 1; i >= 0; i -= 1) d += ` A${num(sx / 2)} ${num(r)} 0 0 1 ${num(i * sx)} ${num(h)}`;
  for (let i = down - 1; i >= 0; i -= 1) d += ` A${num(r)} ${num(sy / 2)} 0 0 1 0 ${num(i * sy)}`;
  return pathThrough(`${d}Z`);
}

/**
 * A ticket: rounded corners bitten out of all four corners and a half-round
 * notch out of each long side at `notchAt` (a share of the width).
 */
export function ticketPath(w: number, h: number, corner: number, notchAt?: number, notch = corner): string {
  const c = corner;
  let d = `M${c} 0`;
  if (notchAt !== undefined) {
    const nx = w * notchAt;
    d += ` L${nx - notch} 0 A${notch} ${notch} 0 0 0 ${nx + notch} 0`;
  }
  d += ` L${w - c} 0 A${c} ${c} 0 0 0 ${w} ${c} L${w} ${h - c} A${c} ${c} 0 0 0 ${w - c} ${h}`;
  if (notchAt !== undefined) {
    const nx = w * notchAt;
    d += ` L${nx + notch} ${h} A${notch} ${notch} 0 0 0 ${nx - notch} ${h}`;
  }
  d += ` L${c} ${h} A${c} ${c} 0 0 0 0 ${h - c} L0 ${c} A${c} ${c} 0 0 0 ${c} 0 Z`;
  return pathThrough(d);
}

/** A pass with a half-round notch in the middle of each short side. */
export function passPath(w: number, h: number, notch: number): string {
  return pathThrough(
    `M0 0 H${w} V${h / 2 - notch} A${notch} ${notch} 0 0 0 ${w} ${h / 2 + notch} V${h} H0 V${h / 2 + notch} A${notch} ${notch} 0 0 0 0 ${h / 2 - notch} Z`,
  );
}

/** A luggage tag: the left end clipped to a point-less wedge, the right corners rounded. */
export function tagPath(w: number, h: number, cut: number, r = 8): string {
  const c = h * cut;
  return pathThrough(
    `M${c} 0 H${w - r} Q${w} 0 ${w} ${r} V${h - r} Q${w} ${h} ${w - r} ${h} H${c} L0 ${h - c} V${c} Z`,
  );
}

/** A postage stamp's perforated edge: half-round bites every `gap`. */
export function stampPath(w: number, h: number, r: number, gap: number): string {
  const across = Math.floor(w / gap);
  const padX = (w - across * gap) / 2;
  const down = Math.floor(h / gap);
  const padY = (h - down * gap) / 2;
  let d = `M0 0 L${padX} 0`;
  for (let i = 0; i < across; i += 1) {
    const x = padX + i * gap + gap / 2;
    d += ` L${x - r} 0 A${r} ${r} 0 0 0 ${x + r} 0`;
  }
  d += ` L${w} 0`;
  for (let i = 0; i < down; i += 1) {
    const y = padY + i * gap + gap / 2;
    d += ` L${w} ${y - r} A${r} ${r} 0 0 0 ${w} ${y + r}`;
  }
  d += ` L${w} ${h}`;
  for (let i = across - 1; i >= 0; i -= 1) {
    const x = padX + i * gap + gap / 2;
    d += ` L${x + r} ${h} A${r} ${r} 0 0 0 ${x - r} ${h}`;
  }
  d += ` L0 ${h}`;
  for (let i = down - 1; i >= 0; i -= 1) {
    const y = padY + i * gap + gap / 2;
    d += ` L0 ${y + r} A${r} ${r} 0 0 0 0 ${y - r}`;
  }
  return pathThrough(`${d} Z`);
}

/** Torn, deckled paper: every edge wanders by up to `depth`, seeded. */
export function decklePath(w: number, h: number, depth: number, random: () => number): string {
  const points: Point[] = [];
  const step = Math.max(depth * 2.2, 6);
  const edge = (from: Point, to: Point, inward: Point) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(2, Math.round(length / step));
    for (let i = 0; i < count; i += 1) {
      const t = i / count;
      const wobble = random() * depth;
      points.push([from[0] + (to[0] - from[0]) * t + inward[0] * wobble, from[1] + (to[1] - from[1]) * t + inward[1] * wobble]);
    }
  };
  edge([0, 0], [w, 0], [0, 1]);
  edge([w, 0], [w, h], [-1, 0]);
  edge([w, h], [0, h], [0, -1]);
  edge([0, h], [0, 0], [1, 0]);
  return `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join("L")}Z`;
}

/* ------------------------------ freehand ------------------------------ */

/** Catmull-Rom through the points, as cubic Béziers: every hand-drawn wobble, baked in. */
export function smoothPath(points: readonly Point[], closed = true, tension = 1): string {
  const n = points.length;
  if (n < 2) return "";
  const at = (i: number): Point =>
    closed ? points[((i % n) + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!;
  let d = `M${num(points[0]![0])} ${num(points[0]![1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1: Point = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2: Point = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += `C${num(c1[0])} ${num(c1[1])} ${num(c2[0])} ${num(c2[1])} ${num(p2[0])} ${num(p2[1])}`;
  }
  return d + (closed ? "Z" : "");
}

/** A small, fast generator for the ornament library's fixed seeds (xorshift). */
export function artRandom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** A noisy ellipse — the basic watercolour shape every petal and leaf is made from. */
export function blob(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  options: { n?: number; wobble?: number; rotation?: number; seed?: number } = {},
): string {
  const { n = 11, wobble = 0.12, rotation = 0, seed = 1 } = options;
  const random = artRandom(seed);
  const start = random() * Math.PI * 2;
  const cos = Math.cos((rotation * Math.PI) / 180);
  const sin = Math.sin((rotation * Math.PI) / 180);
  const points: Point[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = start + (i / n) * Math.PI * 2;
    const k = 1 + (random() - 0.5) * 2 * wobble;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    points.push([cx + x * cos - y * sin, cy + x * sin + y * cos]);
  }
  return smoothPath(points, true);
}
