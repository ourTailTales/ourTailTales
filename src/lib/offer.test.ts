import { describe, expect, it } from "vitest";

import * as offer from "@/lib/offer";
import { BASE_CHAPTERS, EXTRA_COPY_DISCOUNT } from "@/lib/pricing";

/** Every customer-facing string this module exports. */
function allCopy(): string[] {
  const out: string[] = [];
  for (const value of Object.values(offer)) {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) out.push(...value.filter((item): item is string => typeof item === "string"));
  }
  return out;
}

describe("the Love it first offer", () => {
  it("names the promise and states it in one line", () => {
    expect(offer.OFFER_NAME).toBe("Love it first");
    expect(offer.OFFER_PROMISE).toBe(
      "Read their whole book before you pay. If it arrives damaged or misprinted, we reprint it free.",
    );
  });

  it("lists the value stack in order, from pricing's numbers", () => {
    expect(offer.VALUE_STACK).toHaveLength(5);
    expect(offer.VALUE_STACK[0]).toMatch(/^The hardcover: 8\.5 inch square/);
    expect(offer.VALUE_STACK[0]).toContain(`${BASE_CHAPTERS} chapters`);
    expect(offer.VALUE_STACK[1]).toMatch(/digital PDF, free with every hardcover/);
    expect(offer.VALUE_STACK[2]).toMatch(/^Unlimited edits before print/);
    expect(offer.VALUE_STACK[3]).toMatch(/phone wallpaper and a square cover image/);
    expect(offer.VALUE_STACK[4]).toBe(`${Math.round(EXTRA_COPY_DISCOUNT * 100)}% off every extra copy`);
  });

  it("quotes a delivery range that reads the right way round", () => {
    const { min, max } = offer.DELIVERY_BUSINESS_DAYS;
    expect(min).toBeGreaterThan(0);
    expect(max).toBeGreaterThanOrEqual(min);
    expect(offer.DELIVERY_LINE).toBe(`At your door in about ${min} to ${max} business days`);
    expect(offer.FAQ_WHEN_WILL_IT_ARRIVE).toContain(`${min} to ${max} business days`);
    expect(offer.FAQ_WHEN_WILL_IT_ARRIVE).toMatch(/United States only/);
  });

  it("keeps to the copy rules", () => {
    for (const line of allCopy()) {
      // No em dashes, en dashes or spaced hyphens used as pauses.
      expect(line, line).not.toMatch(/[–—]|\s-\s/);
      // The name is written one way only.
      for (const name of line.match(/our\s?tail\s?tales/gi) ?? []) expect(name).toBe("ourTailTales");
      // Videos never go in the book.
      expect(line, line).not.toMatch(/video|QR/i);
      // No pressure.
      expect(line, line).not.toMatch(/hurry|last chance|only \d+ left|before it'?s too late/i);
    }
  });
});
