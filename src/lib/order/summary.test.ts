import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { orderSummary } from "@/lib/order/summary";
import {
  BASE_CHAPTERS,
  BASE_PRICE,
  CHAPTER_TIERS,
  MIN_PRINTABLE_INTERIOR_PAGES,
} from "@/lib/pricing";
import { VIDEO_MEMORIES_PER_PACK } from "@/lib/video-memory/config";

const placementsFor = (videoIds: string[]) =>
  videoIds.map((videoAssetId) => ({ videoAssetId }));

describe("what the finished book costs before shipping", () => {
  // After the launch sale, so the quote is the list price.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2027, 0, 2));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("quotes the base book with nothing added", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: [],
    });
    expect(summary.bookPrice).toBe(BASE_PRICE);
    expect(summary.videoMemoryPackCount).toBe(0);
    expect(summary.videoMemoryPrice).toBe(0);
    expect(summary.subtotal).toBe(BASE_PRICE);
    expect(summary.interiorPages).toBe(54);
  });

  it("charges for the chapters past the base five", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS + 3,
      pageCount: 84,
      placements: [],
    });
    // Rounded to the cent, which is what `bookPrice` promises and what raw
    // floating-point addition of 69.99 and three 5.99s does not give.
    expect(summary.bookPrice).toBe(87.96);
    expect(summary.subtotal).toBe(summary.bookPrice);
  });

  it("shows the invoice which band each chapter was billed at", () => {
    const summary = orderSummary({
      chapterCount: 12,
      pageCount: 124,
      placements: [],
    });
    expect(
      summary.bookPriceLines.map((line) => [
        line.tier.id,
        line.chapters,
        line.subtotal,
      ]),
    ).toEqual([
      ["keepsake", 5, BASE_PRICE],
      ["chronicle", 7, 41.93],
    ]);
    // What the customer is shown adds up to what they are charged.
    expect(
      summary.bookPriceLines.reduce((total, line) => total + line.subtotal, 0),
    ).toBeCloseTo(summary.bookPrice, 2);
    expect(summary.bookPriceLines[0]!.tier).toBe(CHAPTER_TIERS[0]);
  });

  it("gives the base book a single band", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: [],
    });
    expect(summary.bookPriceLines).toHaveLength(1);
    expect(summary.bookPriceLines[0]!.subtotal).toBe(BASE_PRICE);
  });

  it("counts a pack for the videos that have a QR code in the book", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: placementsFor(["a", "b", "c"]),
    });
    expect(summary.videoMemoryCount).toBe(3);
    expect(summary.videoMemoryPackCount).toBe(1);
    expect(summary.subtotal).toBe(
      Math.round((summary.bookPrice + summary.videoMemoryPrice) * 100) / 100,
    );
  });

  it("counts a video once however many times its code is printed", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: placementsFor(["a", "a", "a", "b"]),
    });
    expect(summary.videoMemoryCount).toBe(2);
    expect(summary.videoMemoryPackCount).toBe(1);
  });

  it("opens a second pack one video past the first one's capacity", () => {
    const ids = Array.from({ length: VIDEO_MEMORIES_PER_PACK + 1 }, (_, i) => `v${i}`);
    const full = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: placementsFor(ids.slice(0, VIDEO_MEMORIES_PER_PACK)),
    });
    const over = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 54,
      placements: placementsFor(ids),
    });
    expect(full.videoMemoryPackCount).toBe(1);
    expect(over.videoMemoryPackCount).toBe(2);
    expect(over.videoMemoryPrice).toBe(full.videoMemoryPrice * 2);
  });

  it("pads a short book up to what the printer will bind", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 19,
      placements: [],
    });
    expect(summary.interiorPages).toBe(MIN_PRINTABLE_INTERIOR_PAGES);
  });

  it("orders an even number of pages, because a leaf has two sides", () => {
    const summary = orderSummary({
      chapterCount: BASE_CHAPTERS,
      pageCount: 41,
      placements: [],
    });
    expect(summary.interiorPages % 2).toBe(0);
  });
});

describe("the quote during the launch sale", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 10, 15));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("charges the sale price and keeps the list price beside it", () => {
    const summary = orderSummary({ chapterCount: BASE_CHAPTERS, pageCount: 54, placements: [] });
    expect(summary.listPrice).toBe(BASE_PRICE);
    expect(summary.bookPrice).toBe(52.49);
    expect(summary.subtotal).toBe(52.49);
  });
});
