import { describe, expect, it } from "vitest";

import {
  anchorOf,
  bookPages,
  bookSpreads,
  editLabel,
  leafLocked,
  spreadIndexOf,
  spreadLabel,
  type Spread,
} from "@/lib/book/spreads";
import { buildSlides } from "@/lib/book/studio";
import { TEASER_INTERIOR_PAGES, isLeafLocked } from "@/lib/book/teaser";
import type { BookPage, PageKind } from "@/types/book";

function book(count: number): BookPage[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    kind: (index === 0 ? "title" : "photos") as PageKind,
    layoutId: null,
    photoIds: [],
    pageNumber: index + 1,
  }));
}

/** Each spread as its leaf keys, which is what the pairing is about. */
const keys = (spreads: Spread[]): string[][] =>
  spreads.map((spread) => spread.leaves.map((leaf) => leaf.key));

describe("bookSpreads", () => {
  it("opens with page 1 alone on the right, then pairs even with odd", () => {
    expect(keys(bookSpreads(book(5)))).toEqual([
      ["cover"],
      ["blank-inside-front", "p1"],
      ["p2", "p3"],
      ["p4", "p5"],
      ["back-cover"],
    ]);
  });

  it("leaves the right-hand side blank opposite an even last page", () => {
    expect(keys(bookSpreads(book(4)))).toEqual([
      ["cover"],
      ["blank-inside-front", "p1"],
      ["p2", "p3"],
      ["p4", "blank-after-last"],
      ["back-cover"],
    ]);
  });

  it("has one spread per leaf of paper, plus the two boards", () => {
    for (const count of [1, 2, 3, 28, 29, 54]) {
      const spreads = bookSpreads(book(count));
      expect(spreads).toHaveLength(2 + 1 + Math.ceil((count - 1) / 2));
      // Every page shows exactly once, in order.
      const shown = spreads.flatMap((spread) =>
        spread.leaves.flatMap((leaf) => (leaf.kind === "page" ? [leaf.page.pageNumber] : [])),
      );
      expect(shown).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    }
  });

  it("puts every even page on the left and every odd page on the right", () => {
    for (const spread of bookSpreads(book(11))) {
      const [left, right] = spread.leaves;
      if (left?.kind === "page") expect(left.page.pageNumber % 2).toBe(0);
      if (right?.kind === "page") expect(right.page.pageNumber % 2).toBe(1);
    }
  });

  it("is only the cover while there are no pages", () => {
    expect(keys(bookSpreads([]))).toEqual([["cover"]]);
  });

  it("gives every spread a distinct key", () => {
    const spreads = bookSpreads(book(9));
    expect(new Set(spreads.map((spread) => spread.key)).size).toBe(spreads.length);
  });
});

describe("bookPages", () => {
  it("is the cover, every page, then the back, with no blank sides", () => {
    expect(keys(bookPages(book(3)))).toEqual([["cover"], ["p1"], ["p2"], ["p3"], ["back-cover"]]);
  });
});

describe("finding a place again", () => {
  it("finds the spread holding a page, and the same page a page at a time", () => {
    const pages = book(9);
    const spreads = bookSpreads(pages);
    const single = bookPages(pages);
    expect(spreadIndexOf(spreads, "p1")).toBe(1);
    expect(spreadIndexOf(spreads, "p6")).toBe(4);
    expect(spreadIndexOf(spreads, "p7")).toBe(4);
    expect(spreadIndexOf(spreads, "back-cover")).toBe(spreads.length - 1);
    expect(spreadIndexOf(single, "p6")).toBe(6);
    expect(spreadIndexOf(spreads, "gone")).toBe(-1);
    expect(spreadIndexOf(spreads, null)).toBe(-1);
  });

  it("remembers a spread by its first printed side, never a blank", () => {
    const spreads = bookSpreads(book(4));
    expect(spreads.map(anchorOf)).toEqual(["cover", "p1", "p2", "p4", "back-cover"]);
    // Two pages to one and back lands where it started.
    const single = bookPages(book(4));
    for (const [index, spread] of spreads.entries()) {
      const there = single[spreadIndexOf(single, anchorOf(spread))]!;
      expect(spreadIndexOf(spreads, anchorOf(there))).toBe(index);
    }
  });
});

describe("labels", () => {
  it("says which pages are showing", () => {
    expect(bookSpreads(book(4)).map(spreadLabel)).toEqual([
      "Front cover",
      "Page 1",
      "Pages 2–3",
      "Page 4",
      "Back cover",
    ]);
  });

  it("names what each pencil opens", () => {
    const [cover, opening, middle] = bookSpreads(book(3));
    expect(editLabel(cover!.leaves[0]!)).toBe("Edit the cover");
    expect(editLabel(opening!.leaves[1]!)).toBe("Edit the title page");
    expect(editLabel(middle!.leaves[1]!)).toBe("Edit page 3");
  });
});

describe("the free preview", () => {
  it("locks interior pages from the tenth and the back cover, without an account", () => {
    expect(isLeafLocked("cover", false)).toBe(false);
    expect(isLeafLocked(0, false)).toBe(false);
    expect(isLeafLocked(TEASER_INTERIOR_PAGES - 1, false)).toBe(false);
    expect(isLeafLocked(TEASER_INTERIOR_PAGES, false)).toBe(true);
    expect(isLeafLocked(40, false)).toBe(true);
    expect(isLeafLocked("back-cover", false)).toBe(true);
  });

  it("locks nothing once there is an account", () => {
    for (const at of ["cover", 0, TEASER_INTERIOR_PAGES, 40, "back-cover"] as const) {
      expect(isLeafLocked(at, true)).toBe(false);
    }
  });

  it("locks exactly what the editor locks, a spread or a page at a time", () => {
    for (const unlocked of [false, true]) {
      const pages = book(23);
      const editor = new Map(buildSlides(pages, [], { unlocked }).map((slide) => [slide.key, slide.locked]));
      for (const spreads of [bookSpreads(pages), bookPages(pages)]) {
        for (const leaf of spreads.flatMap((spread) => spread.leaves)) {
          if (leaf.kind === "blank") expect(leafLocked(leaf, unlocked)).toBe(false);
          else expect(leafLocked(leaf, unlocked)).toBe(editor.get(leaf.key));
        }
      }
    }
  });

  it("splits the spread where the preview ends: page 9 readable, page 10 not", () => {
    const spreads = bookSpreads(book(12));
    const edge = spreads[spreadIndexOf(spreads, "p10")]!;
    expect(edge.leaves.map((leaf) => [leaf.key, leafLocked(leaf, false)])).toEqual([
      ["p10", true],
      ["p11", true],
    ]);
    const before = spreads[spreadIndexOf(spreads, "p9")]!;
    expect(before.leaves.map((leaf) => [leaf.key, leafLocked(leaf, false)])).toEqual([
      ["p8", false],
      ["p9", false],
    ]);
  });
});
