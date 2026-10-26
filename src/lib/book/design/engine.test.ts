import { describe, expect, it } from "vitest";

import { SCRAPBOOK_THEMES, isScrapbookTheme } from "@/lib/book/design/designs/registry";
import { labelBlock, ornamentPolygon, photoPlacement, polygonBounds, printOutline } from "@/lib/book/design/geometry";
import { artOf, defineArt, inkOf, stickerBacking } from "@/lib/book/design/ornaments/art";
import { normalizePath, pathBounds } from "@/lib/book/design/paths";
import { definePattern, defineTapePattern, paperTile, tapeTile } from "@/lib/book/design/patterns";
import { flatPrint, seededRandom, type Print, type PrintShape } from "@/lib/book/design/primitives";
import { THEME_OPTIONS } from "@/lib/book/design/theme";
import { Decorator } from "@/lib/book/design/themes/decorate";
import { fitWindow } from "@/lib/book/design/themes/pieces";

/**
 * The engine's extension points: what a theme drawn after these can rely on
 * without another change to the page builder.
 */

const TINT = SCRAPBOOK_THEMES.garden.style.tint;

describe("stickers and ink", () => {
  const strokeOnly = defineArt("test-zzz", 100, 100, (pen) => pen.path("M20 20 L80 20 L20 80 L80 80", { stroke: "ink", width: 6 }));
  const clipped = defineArt("test-clipped", 100, 100, (pen) => {
    pen.circle(50, 50, 20, { fill: "petal" });
    pen.clip("M30 30 H70 V70 H30Z", () => pen.path("M-200 45 H300 V55 H-200Z", { fill: "petalDeep" }));
  });

  it("give a stroke-only drawing its white die-cut edge", () => {
    const backing = stickerBacking(artOf(strokeOnly));
    expect(backing.length).toBeGreaterThan(0);
    const white = backing.filter((layer) => layer.kind === "shape" && layer.stroke === "#ffffff");
    expect(white.length).toBe(1);
    expect(white[0]!.kind === "shape" && (white[0]!.width ?? 0)).toBeGreaterThan(6);
  });

  it("keep a clipped shape's edge and footprint inside its clip", () => {
    const def = artOf(clipped);
    // The 500-wide bar under the clip counts only as far as the clip reaches.
    expect(def.ink.x).toBeGreaterThanOrEqual(29.9);
    expect(def.ink.x + def.ink.w).toBeLessThanOrEqual(70.1);
    for (const layer of stickerBacking(def)) {
      if (layer.kind !== "shape") continue;
      const box = pathBounds(normalizePath(layer.d));
      expect(box.x).toBeGreaterThan(-10);
      expect(box.x + box.w).toBeLessThan(110);
    }
    const hull = polygonBounds(ornamentPolygon({ kind: "ornament", art: clipped, cx: 0.5, cy: 0.5, size: 0.2, rotation: 0, tint: TINT }));
    expect(hull.maxX - hull.minX).toBeLessThan(0.2 * 0.42);
    expect(inkOf(def, true).w).toBeGreaterThan(def.ink.w);
  });
});

describe("labels", () => {
  const tag = defineArt("test-tag", 200, 100, (pen) => pen.path("M0 0 H200 V100 H0Z", { fill: "cream" }), {
    textBoxes: { main: { x: 40, y: 20, w: 140, h: 60 } },
  });

  it("set their words in the box the drawing declares, turned and mirrored with it", () => {
    const shape = { kind: "ornament" as const, art: tag, cx: 0.5, cy: 0.5, size: 0.4, rotation: 10, tint: TINT };
    const block = labelBlock(shape, "main", [{ text: "Cannon Beach", font: "lora", size: 12, color: "#333333" }])!;
    expect(block.w).toBeCloseTo((140 / 200) * 0.4);
    expect(block.h).toBeCloseTo((60 / 200) * 0.4);
    expect(block.rotation).toBe(10);
    // The box sits right of centre (x 40..180 of 200), so its middle is right of the label's.
    expect(block.x + block.w / 2).toBeGreaterThan(0.5);
    const mirrored = labelBlock({ ...shape, flip: true }, "main", block.paragraphs)!;
    expect(mirrored.x + mirrored.w / 2).toBeLessThan(0.5);
    expect(labelBlock(shape, "nope", [])).toBeNull();
  });
});

describe("patterns", () => {
  it("take patterns and tape prints a theme registers", () => {
    definePattern("test-quilt", (paint) => ({ w: 10, h: 10, shapes: [{ d: "M0 0 L10 10", fill: paint.ink }] }));
    defineTapePattern("test-sprinkles", (ink) => ({ w: 6, h: 6, shapes: [{ d: "M1 1 L2 2", fill: ink }] }));
    expect(paperTile({ id: "test-quilt", ink: "#123456" }).shapes[0]!.fill).toBe("#123456");
    expect(tapeTile("test-sprinkles", "#ffffff").shapes).toHaveLength(1);
    expect(() => definePattern("gingham", () => ({ w: 1, h: 1, shapes: [] }))).toThrow();
    // An unknown pattern prints nothing rather than failing a book.
    expect(paperTile({ id: "never-defined", ink: "#000000" }).shapes).toEqual([]);
  });
});

describe("spots", () => {
  const garland = defineArt("test-garland", 300, 100, (pen) => pen.path("M0 0 H300 V100 H0Z", { fill: "petal" }));
  const band = defineArt("test-band", 1200, 200, (pen) => pen.path("M0 0 H1200 V200 H0Z", { fill: "sea" }));

  it("hang a garland upright along the top edge", () => {
    const decorator = new Decorator(seededRandom("hang"), [], TINT);
    expect(decorator.corner({ art: garland, spot: "hang", size: [0.4, 0.3] }, 0)).toBe(true);
    const placed = decorator.placed[0]!;
    expect(Math.abs(placed.rotation)).toBeLessThan(5);
    expect(placed.cy).toBeLessThan(0.15);
    expect(decorator.corner({ art: garland, spot: "hang", size: [0.4, 0.3] }, 2)).toBe(false);
  });

  it("lay a band full width along the foot or the head", () => {
    const decorator = new Decorator(seededRandom("band"), [], TINT);
    expect(decorator.corner({ art: band, spot: "band", size: [1.06, 1] }, 3)).toBe(true);
    const foot = decorator.placed[0]!;
    expect(foot.cx).toBe(0.5);
    expect(foot.cy).toBeGreaterThan(0.85);
    expect(foot.bleed).toBe(true);
    expect(decorator.corner({ art: band, spot: "band", size: [1.06, 1], edge: "top" }, 3)).toBe(true);
    expect(decorator.placed[1]!.cy).toBeLessThan(0.15);
  });
});

describe("frames", () => {
  const print = (shape: PrintShape, extra: Partial<Print> = {}): Print => ({
    ...flatPrint({ x: 0.2, y: 0.2, w: 0.4, h: 0.3 }, "photo-1"),
    side: 0.02,
    bottom: 0.02,
    shape,
    ...extra,
  });

  it("draw every outline a theme can ask for, the photograph inside the paper", () => {
    for (const shape of ["rect", "rounded", "oval", "circle", "arch", "scallop", "deckle", "stamp", "heart", "cloud", "doily", "thick"] as const) {
      const outer = pathBounds(normalizePath(printOutline(print(shape), "outer")));
      const inner = pathBounds(normalizePath(printOutline(print(shape), "window")));
      expect(inner.w, shape).toBeGreaterThan(0);
      expect(inner.x, shape).toBeGreaterThanOrEqual(outer.x - 1e-6);
      expect(inner.x + inner.w, shape).toBeLessThanOrEqual(outer.x + outer.w + 1e-6);
      expect(printOutline(print(shape), "outer"), shape).toBe(printOutline(print(shape), "outer"));
    }
  });

  it("crop round the subject when something knows where it is", () => {
    const centred = photoPlacement(print("rect"));
    expect(centred.whole).toBe(false);
    // A tall photograph in a wide window, its subject near the top.
    const focused = photoPlacement(print("rect", { focus: { x: 0.5, y: 0.2 }, photoAspect: 0.75 }));
    expect(focused.whole).toBe(true);
    const window = { x: 0.02, y: 0.02, w: 0.36, h: 0.26 };
    expect(focused.w).toBeCloseTo(window.w);
    expect(focused.h).toBeCloseTo(window.w / 0.75);
    // Slid down so the top of the picture shows, never past it.
    expect(focused.y).toBeLessThanOrEqual(window.y + 1e-9);
    expect(focused.y + focused.h).toBeGreaterThanOrEqual(window.y + window.h - 1e-9);
    expect(focused.y).toBeGreaterThan(window.y + window.h / 2 - 0.5 * focused.h);
  });

  it("fit a window to the photograph, cropping at most a sixth", () => {
    const [w, h] = fitWindow([0.6, 0.3], 0.75);
    expect(h).toBeCloseTo(0.3);
    expect(w / h).toBeLessThanOrEqual(0.75 / 0.84 + 1e-6);
    expect(fitWindow([0.4, 0.4], 1)).toEqual([0.4, 0.4]);
  });
});

describe("the theme registry", () => {
  it("lists every decorated theme the picker offers, each complete", () => {
    const decorated = THEME_OPTIONS.filter((option) => option.group !== "simple").map((option) => option.id);
    expect(Object.keys(SCRAPBOOK_THEMES).sort()).toEqual([...decorated].sort());
    for (const [id, theme] of Object.entries(SCRAPBOOK_THEMES)) {
      expect(theme.id).toBe(id);
      expect(theme.style.id).toBe(id);
      expect(theme.backgrounds.length, id).toBeGreaterThanOrEqual(4);
      expect(new Set(theme.backgrounds.map((recipe) => recipe.name)).size, id).toBe(theme.backgrounds.length);
      expect(theme.style.frames.single.length, id).toBeGreaterThanOrEqual(3);
      expect(theme.kits.cheerful.corner.length + theme.kits.cheerful.loose.length, id).toBeGreaterThanOrEqual(8);
      expect(theme.tagline.cheerful).not.toBe(theme.tagline.memorial);
    }
    expect(isScrapbookTheme("garden")).toBe(true);
    expect(isScrapbookTheme("classic")).toBe(false);
    expect(isScrapbookTheme("toString")).toBe(false);
  });

  it("draws each theme in its own artwork, not another's recoloured", () => {
    const own = (id: string) => {
      const theme = SCRAPBOOK_THEMES[id as keyof typeof SCRAPBOOK_THEMES];
      return new Set([...theme.kits.cheerful.corner, ...theme.kits.cheerful.loose].map((item) => item.art));
    };
    const ids = Object.keys(SCRAPBOOK_THEMES);
    for (const a of ids) {
      for (const b of ids) {
        if (a >= b) continue;
        const shared = [...own(a)].filter((art) => own(b).has(art));
        expect(shared, `${a} and ${b}`).toEqual([]);
      }
    }
  });
});
