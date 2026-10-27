import { decklePath, rectPath, scallopRectPath } from "@/lib/book/design/paths";
import { between, walk, type OrnamentShape, type PathShape, type PatternPaint, type Shape } from "@/lib/book/design/primitives";
import type { Season } from "@/lib/book/design/theme";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";
import type { SceneId } from "@/types/theme";

/**
 * What a page of photographs is printed on: never the bare paper twice in a
 * row. Each theme has a handful of backgrounds in its own character — a
 * painted wash, petals blown across the page, a strip of patterned paper
 * torn along one edge, a soft sky, snow falling — and a page takes the
 * next one along from the page before it (`turn`), so two pages side by
 * side are never printed on the same thing.
 *
 * All of it sits under the photographs and stays pale: the pictures and
 * the words are the page, this is only the paper they are on. Everything
 * is a pattern tile or an ornament the file already carries, so forty pages
 * of it add little to the print file.
 */

export type BackgroundContext = {
  style: ThemeStyle;
  random: () => number;
  /** The page's place in the book. */
  turn: number;
  scene: SceneId;
  season: Season | null;
  memorial: boolean;
};

export type BackgroundRecipe = {
  /** For reading a page's design back: which background it is printed on. */
  name: string;
  draw: (context: BackgroundContext) => Shape[];
  /** Leaves itself out where it would not make sense (snow falling in July). */
  fits?: (context: BackgroundContext) => boolean;
};

/* ------------------------------ pieces ------------------------------ */

/** The whole page printed faintly with a pattern, out into the bleed. */
export function texture(paint: PatternPaint): PathShape {
  return { kind: "path", cx: 0.5, cy: 0.5, w: 1.02, h: 1.02, rotation: 0, d: rectPath(643, 643), pattern: paint };
}

/** An ornament laid under everything, allowed off the edge. */
export function laid(art: string, style: ThemeStyle, at: { cx: number; cy: number; size: number; rotation?: number; flip?: boolean; opacity?: number }): OrnamentShape {
  return {
    kind: "ornament",
    art,
    cx: at.cx,
    cy: at.cy,
    size: at.size,
    rotation: at.rotation ?? 0,
    tint: style.tint,
    bleed: true,
    ...(at.flip ? { flip: true } : {}),
    ...(at.opacity !== undefined && at.opacity < 1 ? { opacity: at.opacity } : {}),
  };
}

type Edge = "top" | "bottom" | "left" | "right";

/**
 * A strip of paper along one edge of the page, its inner edge torn,
 * scalloped or cut straight, tilted a degree or two and running off into
 * the bleed on the other three sides.
 */
export function strip(args: {
  edge: Edge;
  depth: number;
  fill: string;
  pattern?: PatternPaint;
  cut: "torn" | "scallop" | "straight";
  tilt: number;
  random: () => number;
  opacity?: number;
}): PathShape {
  const { edge, depth, random } = args;
  const across = edge === "top" || edge === "bottom";
  const length = 1.16;
  const thick = depth + 0.08;
  const w = across ? length : thick;
  const h = across ? thick : length;
  const cx = across ? 0.5 : edge === "left" ? depth - thick / 2 : 1 - depth + thick / 2;
  const cy = across ? (edge === "top" ? depth - thick / 2 : 1 - depth + thick / 2) : 0.5;
  const wPt = w * 630;
  const hPt = h * 630;
  const d = args.cut === "torn" ? decklePath(wPt, hPt, 3.4, random) : args.cut === "scallop" ? scallopRectPath(wPt, hPt, 7) : rectPath(wPt, hPt);
  return {
    kind: "path",
    cx,
    cy,
    w,
    h,
    rotation: args.tilt,
    d,
    fill: args.fill,
    ...(args.opacity !== undefined ? { opacity: args.opacity } : {}),
    ...(args.pattern ? { pattern: args.pattern } : {}),
    shadow: true,
  };
}

export function gradientTop(from: string, to: string, height: number): Shape {
  return { kind: "gradient", x: -0.02, y: -0.02, w: 1.04, h: height + 0.02, from, to };
}

export const side = (random: () => number): 1 | -1 => (random() < 0.5 ? 1 : -1);

/** Two soft washes in opposite corners. */
export function washes(style: ThemeStyle, random: () => number, first: string, second: string): Shape[] {
  const flip = random() < 0.5;
  const x = (value: number) => (flip ? 1 - value : value);
  return [
    laid(first, style, { cx: x(0.14), cy: 0.12, size: between(random, 0.62, 0.74), rotation: between(random, -20, 20) }),
    laid(second, style, { cx: x(0.86), cy: 0.88, size: between(random, 0.5, 0.62), rotation: between(random, -20, 20) }),
  ];
}

/** Petals, snow or stars over the whole page. */
export function confetti(art: string, style: ThemeStyle, random: () => number, opacity = 1): Shape {
  return laid(art, style, { cx: 0.5, cy: 0.5, size: 1.04, rotation: random() < 0.5 ? 0 : 180, flip: random() < 0.5, opacity });
}

/** A torn strip of one paper with a narrower torn strip of another over it. */
export function layered(style: ThemeStyle, random: () => number, edge: Edge, first: number, second: number): Shape[] {
  const papers = style.papers;
  const a = papers[first % papers.length]!;
  const b = papers[second % papers.length]!;
  const tilt = side(random) * between(random, 0.8, 2.2);
  return [
    strip({ edge, depth: between(random, 0.17, 0.22), fill: a.base, pattern: a.pattern, cut: "torn", tilt, random }),
    strip({ edge, depth: between(random, 0.08, 0.11), fill: b.base, pattern: b.pattern, cut: "torn", tilt: -tilt * 0.6, random }),
  ];
}

export const WATER: readonly SceneId[] = ["beach", "lake"];

/**
 * The background of one page of photographs: the theme's next one along
 * from the page before, skipping any that would not make sense in the
 * chapter.
 */
export function photoBackground(recipes: readonly BackgroundRecipe[], context: BackgroundContext): { name: string; shapes: Shape[] } {
  const all = recipes;
  const usable = all.filter((recipe) => !recipe.fits || recipe.fits(context));
  const recipe = usable[walk(context.turn, usable.length)]!;
  return { name: recipe.name, shapes: recipe.draw(context) };
}
