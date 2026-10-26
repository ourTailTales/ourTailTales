import { describe, expect, it } from "vitest";

import {
  BASE_CHAPTERS,
  BASE_PRICE,
  CHAPTER_TIERS,
  DIGITAL_PRICE,
  MAX_CHAPTERS,
  FIXED_INTERIOR_PAGES,
  MARGIN_FLOOR,
  MIN_PHOTOS_FOR_BOOK,
  MIN_PRINTABLE_INTERIOR_PAGES,
  PHOTOS_PER_CHAPTER_TARGET,
  bookPrice,
  chaptersForSpan,
  chaptersForTier,
  digitalPriceFor,
  lengthUpgrades,
  photoRangeForTier,
  photosForTier,
  printCost,
  printMargin,
  recommendedTier,
  tierIsAvailable,
  luluInteriorPages,
  maxSupportedChapters,
  orderedInteriorPages,
  priceBreakdown,
  storedPriceBreakdown,
  storyPages,
  tierForChapterCount,
  MAX_COPIES,
  clampCopies,
  copiesTotal,
  extraCopyPrice,
} from "@/lib/pricing";

describe("book pricing", () => {
  it("covers the first five chapters with the base price", () => {
    expect(BASE_CHAPTERS).toBe(5);
    expect(BASE_PRICE).toBe(49.99);
    expect(storyPages(5)).toBe(50);
    expect(luluInteriorPages(5)).toBe(54);
    expect(bookPrice(5)).toBe(BASE_PRICE);
    // Nothing shorter is sold, so nothing shorter is cheaper.
    expect(bookPrice(1)).toBe(BASE_PRICE);
    expect(CHAPTER_TIERS[0]!.ratePerChapter).toBe(0);
  });

  it("charges each chapter past the fifth at its own band's rate", () => {
    // Twelve is the last Chronicle chapter; only the thirteenth and beyond
    // are charged at the Archive rate.
    expect(bookPrice(6)).toBe(54.98);
    expect(bookPrice(12)).toBe(84.92);
    expect(bookPrice(13)).toBe(88.91);
    expect(bookPrice(MAX_CHAPTERS)).toBe(236.54);
  });

  it("quotes every rate in whole dollars and ninety-nine cents", () => {
    expect(BASE_PRICE % 1).toBeCloseTo(0.99, 2);
    for (const tier of CHAPTER_TIERS) {
      if (tier.ratePerChapter === 0) continue;
      expect(tier.ratePerChapter % 1).toBeCloseTo(0.99, 2);
    }
  });

  it("never charges more for a shorter book", () => {
    // The trap a flat per-band rate falls into: at the boundary, one chapter
    // more would have cost less than one chapter fewer.
    for (let chapters = BASE_CHAPTERS; chapters < MAX_CHAPTERS; chapters += 1) {
      expect(bookPrice(chapters + 1)).toBeGreaterThan(bookPrice(chapters));
    }
  });

  it("caps at the longest book we bind", () => {
    expect(bookPrice(MAX_CHAPTERS + 10)).toBe(bookPrice(MAX_CHAPTERS));
  });

  it("leaves no gap or overlap between the bands", () => {
    expect(CHAPTER_TIERS[0]!.fromChapter).toBe(1);
    expect(CHAPTER_TIERS[0]!.toChapter).toBe(BASE_CHAPTERS);
    expect(CHAPTER_TIERS.at(-1)!.toChapter).toBe(MAX_CHAPTERS);
    for (const [index, tier] of CHAPTER_TIERS.slice(1).entries()) {
      expect(tier.fromChapter).toBe(CHAPTER_TIERS[index]!.toChapter + 1);
      // Longer books never cost more per chapter, the free first band aside.
      if (index > 0) {
        expect(tier.ratePerChapter).toBeLessThan(CHAPTER_TIERS[index]!.ratePerChapter);
      }
    }
  });

  it("breaks a price into the bands that made it", () => {
    const lines = priceBreakdown(15);
    expect(lines.map((line) => [line.tier.id, line.chapters, line.subtotal])).toEqual([
      ["keepsake", 5, BASE_PRICE],
      ["chronicle", 7, 34.93],
      ["archive", 3, 11.97],
    ]);
    expect(lines.reduce((total, line) => total + line.subtotal, 0)).toBeCloseTo(
      bookPrice(15),
      2,
    );
    // The base price is shown against the chapters it covers, not as a rate.
    expect(lines[0]!.includedInBase).toBe(true);
    expect(lines[1]!.includedInBase).toBe(false);
    // Bands the book never reaches are not printed on the invoice.
    expect(priceBreakdown(BASE_CHAPTERS)).toHaveLength(1);
  });

  it("names the band a book's last chapter falls in", () => {
    expect(tierForChapterCount(BASE_CHAPTERS).id).toBe("keepsake");
    expect(tierForChapterCount(6).id).toBe("chronicle");
    expect(tierForChapterCount(12).id).toBe("chronicle");
    expect(tierForChapterCount(13).id).toBe("archive");
    expect(tierForChapterCount(MAX_CHAPTERS).id).toBe("archive");
  });

  it("will not explain an old total with today's rates", () => {
    expect(storedPriceBreakdown(15, bookPrice(15))).toHaveLength(3);
    // A price from before a rate change: the receipt shows the total alone.
    expect(storedPriceBreakdown(15, 999.99)).toEqual([]);
  });
});

describe("the digital PDF's price", () => {
  it("is one flat price, whatever the book's length", () => {
    expect(DIGITAL_PRICE).toBe(14.99);
    for (let chapters = 0; chapters <= MAX_CHAPTERS + 10; chapters += 1) {
      expect(digitalPriceFor(chapters)).toBe(DIGITAL_PRICE);
    }
  });

  it("is a whole number of cents, so Stripe charges exactly it", () => {
    expect(Math.round(DIGITAL_PRICE * 100) / 100).toBe(DIGITAL_PRICE);
  });

  it("stays below the cheapest hardcover", () => {
    expect(DIGITAL_PRICE).toBeLessThan(bookPrice(BASE_CHAPTERS));
  });
});

describe("the length add-on at purchase", () => {
  it("offers two more, four more, and the longest the album can fill", () => {
    const steps = lengthUpgrades(5, 20);
    expect(steps.map((step) => step.chapters)).toEqual([7, 9, 20]);
  });

  it("prices every step with the same bands as a book bought that long", () => {
    for (const step of lengthUpgrades(5, MAX_CHAPTERS)) {
      expect(step.total).toBe(bookPrice(step.chapters));
      expect(step.extraPrice).toBe(Math.round((step.total - bookPrice(5)) * 100) / 100);
    }
    // Two Chronicle chapters on a Keepsake book.
    expect(lengthUpgrades(5, 20)[0]).toEqual({ chapters: 7, extraPrice: 9.98, total: 59.97 });
    // Across the band edge: two Chronicle chapters and two Archive ones.
    expect(lengthUpgrades(10, 14)).toEqual([
      { chapters: 12, extraPrice: 9.98, total: bookPrice(12) },
      { chapters: 14, extraPrice: round(9.98 + 2 * 3.99), total: bookPrice(14) },
    ]);
  });

  it("never offers more than the album supports or the printer binds", () => {
    expect(lengthUpgrades(5, 8).map((step) => step.chapters)).toEqual([7, 8]);
    expect(lengthUpgrades(5, 6).map((step) => step.chapters)).toEqual([6]);
    expect(lengthUpgrades(48, 200).map((step) => step.chapters)).toEqual([MAX_CHAPTERS]);
    for (const step of lengthUpgrades(5, 200)) {
      expect(step.chapters).toBeLessThanOrEqual(MAX_CHAPTERS);
    }
  });

  it("offers nothing to a book already as long as it can be", () => {
    expect(lengthUpgrades(12, 12)).toEqual([]);
    expect(lengthUpgrades(12, 9)).toEqual([]);
    expect(lengthUpgrades(MAX_CHAPTERS, MAX_CHAPTERS + 5)).toEqual([]);
    expect(lengthUpgrades(Number.NaN, 20)).toEqual([]);
  });

  it("reads a book shorter than the base as the base book", () => {
    expect(lengthUpgrades(3, 9).map((step) => step.chapters)).toEqual([7, 9]);
    expect(lengthUpgrades(3, 9)[0]!.extraPrice).toBe(9.98);
  });

  it("only ever adds to the price, in the order offered", () => {
    const steps = lengthUpgrades(6, 40);
    for (let index = 0; index < steps.length; index += 1) {
      expect(steps[index]!.extraPrice).toBeGreaterThan(index === 0 ? 0 : steps[index - 1]!.extraPrice);
    }
  });
});

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

describe("how long a book the album wants to be", () => {
  const year = 365.2425 * 24 * 60 * 60 * 1000;
  const span = (years: number) => ({ firstAt: 0, lastAt: years * year });
  // Enough photographs that the album never limits the answer.
  const plenty = MAX_CHAPTERS * PHOTOS_PER_CHAPTER_TARGET.min;

  it("gives a chapter to each year between the first photo and the last", () => {
    expect(chaptersForSpan(0, 8 * year)).toBe(8);
    expect(chaptersForSpan(0, 14 * year)).toBe(14);
  });

  it("never proposes a book shorter or longer than we make", () => {
    expect(chaptersForSpan(0, 0)).toBe(BASE_CHAPTERS);
    expect(chaptersForSpan(0, 2 * year)).toBe(BASE_CHAPTERS);
    expect(chaptersForSpan(0, 90 * year)).toBe(MAX_CHAPTERS);
    // An album whose photographs carry no dates at all.
    expect(chaptersForSpan(null, null)).toBe(BASE_CHAPTERS);
  });

  it("recommends the band that span falls in", () => {
    expect(recommendedTier({ ...span(1), usablePhotoCount: plenty }).id).toBe("keepsake");
    expect(recommendedTier({ ...span(8), usablePhotoCount: plenty }).id).toBe("chronicle");
    expect(recommendedTier({ ...span(16), usablePhotoCount: plenty }).id).toBe("archive");
  });

  it("will not recommend a book the album cannot fill", () => {
    // Sixteen years of photographs, but only thirty of them.
    expect(recommendedTier({ ...span(16), usablePhotoCount: 30 }).id).toBe("chronicle");
    expect(recommendedTier({ ...span(16), usablePhotoCount: 25 }).id).toBe("keepsake");
  });

  it("offers a band only once the album can fill its shortest book", () => {
    const [keepsake, chronicle, archive] = CHAPTER_TIERS;
    expect(tierIsAvailable(keepsake!, MIN_PHOTOS_FOR_BOOK)).toBe(true);
    expect(tierIsAvailable(chronicle!, MIN_PHOTOS_FOR_BOOK)).toBe(false);
    expect(tierIsAvailable(chronicle!, photosForTier(chronicle!))).toBe(true);
    expect(tierIsAvailable(archive!, photosForTier(archive!) - 5)).toBe(false);
    expect(tierIsAvailable(archive!, photosForTier(archive!))).toBe(true);
  });

  it("quotes a band's total photos, shortest book to longest", () => {
    const [keepsake, chronicle, archive] = CHAPTER_TIERS;
    expect(photoRangeForTier(keepsake!)).toEqual({ min: 25, max: 150 });
    expect(photoRangeForTier(chronicle!)).toEqual({ min: 30, max: 360 });
    expect(photoRangeForTier(archive!)).toEqual({ min: 65, max: 1500 });
  });

  it("fits the wanted length to the band picked and the photos on hand", () => {
    const [keepsake, chronicle, archive] = CHAPTER_TIERS;
    // An eight-year album: Chronicle gives it the eight it asked for.
    expect(
      chaptersForTier(chronicle!, { wantedChapters: 8, usablePhotoCount: plenty }),
    ).toBe(8);
    // The same album held to Keepsake, or stretched to Archive.
    expect(
      chaptersForTier(keepsake!, { wantedChapters: 8, usablePhotoCount: plenty }),
    ).toBe(BASE_CHAPTERS);
    expect(
      chaptersForTier(archive!, { wantedChapters: 8, usablePhotoCount: plenty }),
    ).toBe(archive!.fromChapter);
    // Never more chapters than the photographs can fill.
    expect(
      chaptersForTier(chronicle!, { wantedChapters: 12, usablePhotoCount: 40 }),
    ).toBe(8);
  });

  it("uses five to thirty photos per chapter", () => {
    expect(PHOTOS_PER_CHAPTER_TARGET).toEqual({ min: 5, max: 30 });
    expect(MIN_PHOTOS_FOR_BOOK).toBe(25);
    expect(maxSupportedChapters(25)).toBe(5);
    expect(maxSupportedChapters(29)).toBe(5);
    expect(maxSupportedChapters(30)).toBe(6);
  });
});

describe("the pages a book orders", () => {
  it("orders the book that was made, not a fixed ten pages a chapter", () => {
    // A five-chapter book of thirty-four pages orders thirty-four.
    expect(orderedInteriorPages(34, 5)).toBe(34);
    // An odd length rounds up: a leaf has two sides.
    expect(orderedInteriorPages(35, 5)).toBe(36);
  });

  it("never orders more than the chapters that were paid for", () => {
    expect(orderedInteriorPages(200, 5)).toBe(luluInteriorPages(5));
  });

  it("pads a very short book up to what the printer will bind", () => {
    expect(orderedInteriorPages(12, 5)).toBe(MIN_PRINTABLE_INTERIOR_PAGES);
    expect(orderedInteriorPages(MIN_PRINTABLE_INTERIOR_PAGES, 5)).toBe(
      MIN_PRINTABLE_INTERIOR_PAGES,
    );
  });
});

describe("the print margin these rates leave", () => {
  /**
   * Lulu's print cost, from the four quotes in the pricing review: $2.148 a
   * chapter marginal, $11.84 fixed, which reproduces all four to the cent.
   *
   * The rates are a product decision and this is the check on it. It does not
   * assert that every length clears the floor, because at these rates not
   * every length does — it pins where the line actually falls, so that moving
   * a rate has to say what it did to the margin rather than passing silently.
   */
  it("clears the floor up to thirty-two chapters", () => {
    for (let chapters = BASE_CHAPTERS; chapters <= 32; chapters += 1) {
      expect(printMargin(chapters), `${chapters} chapters`).toBeGreaterThan(
        MARGIN_FLOOR,
      );
    }
  });

  it("slides under it on the longest books, which is the open question", () => {
    // Reachable only by choosing Archive on an album whose dates are wrong —
    // the size step itself proposes a chapter per year of the album's span.
    expect(printMargin(33)).toBeLessThan(MARGIN_FLOOR);
    expect(printMargin(MAX_CHAPTERS)).toBeCloseTo(0.496, 3);
    // Still well clear of printing at a loss, which is the line that matters
    // most: the base and the early chapters carry the late ones.
    expect(printMargin(MAX_CHAPTERS)).toBeGreaterThan(0.45);
  });

  it("reproduces the quoted print cost", () => {
    expect(printCost(5)).toBeCloseTo(22.58, 2);
    expect(printCost(MAX_CHAPTERS)).toBeCloseTo(119.24, 2);
  });
});

describe("the estimate shown before a word is written", () => {
  it("quotes the same price and pages the finished book is charged at", () => {
    // The size step renders these two functions and nothing of its own, so
    // this is the estimate: what it promises is what `prepareOrder` later
    // writes onto the order row.
    for (const [chapters, price] of [
      [5, 49.99],
      [6, 54.98],
      [12, 84.92],
      [13, 88.91],
      [30, 156.74],
      [50, 236.54],
    ] as const) {
      expect(bookPrice(chapters)).toBe(price);
      expect(luluInteriorPages(chapters)).toBe(chapters * 10 + FIXED_INTERIOR_PAGES);
    }
  });
});

describe("extra copies of one book", () => {
  it("charges the first copy in full and each further copy at 20% off", () => {
    expect(extraCopyPrice(49.99)).toBe(39.99);
    expect(copiesTotal(49.99, 1)).toBe(49.99);
    expect(copiesTotal(49.99, 2)).toBe(89.98);
    expect(copiesTotal(49.99, 5)).toBe(209.95);
  });

  it("never prices fewer than one copy or more than the cap", () => {
    expect(clampCopies(0)).toBe(1);
    expect(clampCopies(-3)).toBe(1);
    expect(clampCopies(null)).toBe(1);
    expect(clampCopies(2.9)).toBe(2);
    expect(clampCopies(99)).toBe(MAX_COPIES);
    expect(copiesTotal(49.99, 99)).toBe(copiesTotal(49.99, MAX_COPIES));
  });

  it("keeps an extra copy above its print cost at every book length", () => {
    for (const chapters of [5, 12, 30, MAX_CHAPTERS]) {
      expect(extraCopyPrice(bookPrice(chapters))).toBeGreaterThan(printCost(chapters));
    }
  });
});
