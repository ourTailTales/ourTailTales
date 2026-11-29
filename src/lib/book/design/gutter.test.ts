import { describe, expect, it } from "vitest";

import { designPage } from "@/lib/book/design";
import { FACES } from "@/lib/book/design/faces";
import { photoPolygon, polygonBounds, polygonsTouch, textPolygon } from "@/lib/book/design/geometry";
import { THEMES, worstBook } from "@/lib/book/design/no-truncation.fixture";
import { layoutTextBlock } from "@/lib/book/design/text";
import { boundEdge, safeBounds } from "@/lib/book/gutter";
import type { BookPage } from "@/types/book";

const INCH = 1 / 8.75;
/** The trim, as a share of the 8.75in bleed page. */
const TRIM = 0.125 * INCH;

/** How far a box is from the trim on the page's bound edge, in inches. */
function fromBinding(page: BookPage, bounds: { minX: number; maxX: number }): number {
  const share = boundEdge(page.pageNumber) === "left" ? bounds.minX : 1 - bounds.maxX;
  return (share - TRIM) / INCH;
}

describe("the gutter on the pages", () => {
  for (const theme of THEMES) {
    it(`keeps ${theme}'s words out of the binding, the same size or larger than they read, and off the photographs`, { timeout: 120000 }, () => {
      const { pages, contextFor } = worstBook(theme, false);
      let words = 0;
      let short = 0;
      for (const raw of pages) {
        const context = contextFor(raw);
        const flat = designPage({ ...raw, gutter: 0 }, context);
        for (const gutter of [0.125, 0.5]) {
          const page = { ...raw, gutter };
          const bound = designPage(page, context);
          const safe = safeBounds(page);
          const label = `${theme} ${raw.id} at ${gutter}in`;

          // What prints into the bleed is drawn exactly as before.
          flat.under.forEach((shape, index) => {
            const before = JSON.stringify(shape);
            if (before.includes('"w":1') || before.includes('"w":1.')) expect(JSON.stringify(bound.under[index]), label).toBe(before);
          });
          expect(bound.paper, label).toBe(flat.paper);

          bound.texts.forEach((block, index) => {
            const polygon = textPolygon(block);
            const was = flat.texts[index] ? textPolygon(flat.texts[index]!) : null;
            if (!polygon || !was) return;
            const now = polygonBounds(polygon);
            const then = polygonBounds(was);
            words += 1;
            // Never nearer the binding than before, and at the gutter's line
            // unless its words were already as small as they read.
            expect(fromBinding(page, now), label).toBeGreaterThanOrEqual(fromBinding(page, then) - 0.01);
            const line = (boundEdge(page.pageNumber) === "left" ? safe.minX - TRIM : 1 - safe.maxX - TRIM) / INCH;
            if (fromBinding(page, now) < line - 0.02) short += 1;
            // Short of it only by a little: words at their smallest, or in a
            // column beside a photograph printed to the edge (Clean Bold's
            // captions reach 0.88in of the 1in).
            expect(fromBinding(page, now), label).toBeGreaterThanOrEqual(line - 0.26);
            // Never nearer the outer trim than half an inch, if it was not before.
            const outer = boundEdge(page.pageNumber) === "left" ? (1 - TRIM - now.maxX) / INCH : (now.minX - TRIM) / INCH;
            const outerThen = boundEdge(page.pageNumber) === "left" ? (1 - TRIM - then.maxX) / INCH : (then.minX - TRIM) / INCH;
            if (outerThen >= 0.5 - 0.005) expect(outer, label).toBeGreaterThanOrEqual(0.5 - 0.005);
            // Never set smaller than its face reads at.
            for (const line of layoutTextBlock(block).lines) {
              expect(line.size, `${label} "${line.text}"`).toBeGreaterThanOrEqual(FACES[line.font].minSize - 1e-6);
            }
          });

          // No words newly over a photograph.
          const touching = (design: typeof bound) =>
            design.texts.reduce((count, block) => {
              const polygon = textPolygon(block);
              if (!polygon) return count;
              return count + design.prints.filter((print) => polygonsTouch(polygon, photoPolygon(print))).length;
            }, 0);
          expect(touching(bound), label).toBeLessThanOrEqual(touching(flat));
        }
      }
      // Nearly everything reaches the gutter's line; what does not is words
      // already as small as they read, or tied to something running off the page.
      expect(short / words, theme).toBeLessThan(0.1);
    });
  }
});
