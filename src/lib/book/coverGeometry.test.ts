import { describe, expect, it } from "vitest";

import {
  BLEED_PT,
  COVER_SAFETY_PT,
  TRIM_PT,
  WRAP_PT,
  coverDimensionsFromLulu,
  coverPanels,
  frontPanelOnPage,
} from "@/lib/book/coverGeometry";

/** 19.25in wide: two 8.5in boards, wrap and bleed either side, a half-inch spine. */
const SHEET = { width: 19.25 * 72, height: 10.25 * 72 };

describe("where the panels of a casewrap cover sit", () => {
  const panels = coverPanels(SHEET);

  it("lays out wrap, bleed, back, spine, front, bleed, wrap from the left", () => {
    const edge = WRAP_PT + BLEED_PT;
    expect(panels.back.trim).toEqual({ x: edge, y: edge, width: TRIM_PT, height: TRIM_PT });
    expect(panels.spineWidth).toBeCloseTo(0.5 * 72, 6);
    expect(panels.spine.trim.x).toBeCloseTo(edge + TRIM_PT, 6);
    expect(panels.front.trim.x).toBeCloseTo(edge + TRIM_PT + 36, 6);
    expect(panels.front.trim.x + TRIM_PT + edge).toBeCloseTo(SHEET.width, 6);
    expect(panels.front.trim.y + TRIM_PT + edge).toBeCloseTo(SHEET.height, 6);
  });

  it("runs the front's art to the sheet's edges but not across the spine", () => {
    const { art, trim } = panels.front;
    expect(art.x).toBe(trim.x);
    expect(art.x + art.width).toBeCloseTo(SHEET.width, 6);
    expect(art.y).toBe(0);
    expect(art.height).toBe(SHEET.height);
  });

  it("keeps the safe areas half an inch inside each trim", () => {
    for (const panel of [panels.back, panels.front]) {
      expect(panel.safe.x - panel.trim.x).toBe(COVER_SAFETY_PT);
      expect(panel.safe.width).toBe(TRIM_PT - COVER_SAFETY_PT * 2);
    }
    expect(panels.spine.safe.x).toBeGreaterThan(panels.spine.trim.x);
    expect(panels.spine.safe.x + panels.spine.safe.width).toBeLessThan(
      panels.spine.trim.x + panels.spine.trim.width,
    );
  });

  it("centres the front's trim on a preview's bleed page", () => {
    const panel = frontPanelOnPage(630);
    expect(panel.trim).toEqual({ x: 9, y: 9, width: TRIM_PT, height: TRIM_PT });
    expect(panel.art).toEqual({ x: 0, y: 0, width: 630, height: 630 });
  });
});

describe("reading Lulu's cover dimensions", () => {
  it("reads inches", () => {
    const read = coverDimensionsFromLulu({ width: "19.5", height: "10.25", unit: "inch" });
    expect(read.width).toBeCloseTo(1404, 6);
    expect(read.height).toBeCloseTo(738, 6);
    expect(read.widthInches).toBe(19.5);
  });

  it("converts points and millimetres", () => {
    expect(coverDimensionsFromLulu({ width: 1404, height: 738, unit: "pt" }).widthInches).toBeCloseTo(19.5, 6);
    expect(
      coverDimensionsFromLulu({ width: 19.5 * 25.4, height: 10.25 * 25.4, unit: "mm" }).heightInches,
    ).toBeCloseTo(10.25, 6);
  });

  it("refuses a unit it does not know", () => {
    expect(() => coverDimensionsFromLulu({ width: 19.5, height: 10.25, unit: "cubits" })).toThrow(/unit/);
  });

  it("refuses a cover that is not this book's height", () => {
    // An 8.5in paperback: bleed only, no board wrap.
    expect(() => coverDimensionsFromLulu({ width: 17.5, height: 8.75, unit: "inch" })).toThrow(/tall/);
  });

  it("refuses a width that leaves a negative spine", () => {
    expect(() => coverDimensionsFromLulu({ width: 18, height: 10.25, unit: "inch" })).toThrow(/spine/);
  });

  it("refuses an answer that is not a number", () => {
    expect(() => coverDimensionsFromLulu({ width: "wide", height: "10.25", unit: "inch" })).toThrow();
  });
});
