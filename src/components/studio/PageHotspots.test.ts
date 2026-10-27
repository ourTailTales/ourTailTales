import { describe, expect, it } from "vitest";

import { SOFT_PPI, effectivePpi } from "@/components/studio/PageHotspots";
import { PAGE_INCHES } from "@/lib/book/layouts";

describe("how sharply a photo prints in its frame", () => {
  // A frame a little under four inches wide and three high.
  const frame = { w: 4 / PAGE_INCHES, h: 3 / PAGE_INCHES };

  it("is decided by the side that runs out first", () => {
    const ppi = effectivePpi({ width: 1200, height: 1200, orientation: "square" }, frame);
    // 1200 px over 4 in is 300, over 3 in is 400: cropping to fill keeps 300.
    expect(ppi).toBeCloseTo(300);
  });

  it("reads a photo in the way the album shows it", () => {
    const stored = effectivePpi({ width: 3000, height: 1000, orientation: "portrait" }, frame);
    const shown = effectivePpi({ width: 1000, height: 3000, orientation: "portrait" }, frame);
    expect(stored).toBe(shown);
  });

  it("flags a small photo in a big frame as soft", () => {
    const big = { w: 8 / PAGE_INCHES, h: 8 / PAGE_INCHES };
    expect(effectivePpi({ width: 1024, height: 768, orientation: "landscape" }, big)).toBeLessThan(SOFT_PPI);
    expect(effectivePpi({ width: 4032, height: 3024, orientation: "landscape" }, big)).toBeGreaterThan(SOFT_PPI);
  });
});
