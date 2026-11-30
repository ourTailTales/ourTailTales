import { describe, expect, it } from "vitest";

import { OFFERED_SHIPPING_LEVELS } from "@/lib/lulu/client";
import { DELIVERY_BUSINESS_DAYS } from "@/lib/offer";
import { DELIVERY_DAYS_BY_LEVEL, deliveryEstimate } from "@/lib/order/delivery-estimate";
import { quotedDaysFrom } from "@/lib/order/payment-intent";

describe("when a paid book should arrive", () => {
  it("has a range for every speed checkout offers, Mail the range the home page quotes", () => {
    for (const level of OFFERED_SHIPPING_LEVELS) {
      const days = DELIVERY_DAYS_BY_LEVEL[level];
      expect(days, level).toBeDefined();
      expect(days!.min).toBeLessThanOrEqual(days!.max);
    }
    expect(DELIVERY_DAYS_BY_LEVEL.MAIL).toEqual(DELIVERY_BUSINESS_DAYS);
    expect(DELIVERY_DAYS_BY_LEVEL.EXPEDITED!.max).toBeLessThan(DELIVERY_DAYS_BY_LEVEL.MAIL!.max);
  });

  it("counts business days from the next one, skipping weekends", () => {
    // Paid on Monday 30 November 2026, by Economy mail: 10 to 13 business days.
    const estimate = deliveryEstimate("MAIL", new Date("2026-11-30T18:00:00Z"))!;
    expect(estimate.earliest.toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(estimate.latest.toISOString().slice(0, 10)).toBe("2026-12-17");
    expect(estimate.between).toBe("Monday, December 14 and Thursday, December 17");
    expect(estimate.short).toBe("Dec 14 – Dec 17");
  });

  it("never lands on a weekend, from any day of the week", () => {
    for (let day = 0; day < 7; day += 1) {
      const from = new Date(Date.UTC(2026, 11, 6 + day, 15));
      for (const level of OFFERED_SHIPPING_LEVELS) {
        const estimate = deliveryEstimate(level, from)!;
        expect([0, 6]).not.toContain(estimate.earliest.getUTCDay());
        expect([0, 6]).not.toContain(estimate.latest.getUTCDay());
      }
    }
  });

  it("uses Lulu's own quote for the order when it was saved", () => {
    // Lulu quoted 11 to 15 business days to Dudley, Massachusetts, by mail.
    const quoted = deliveryEstimate("MAIL", new Date("2026-11-30T18:00:00Z"), { min: 11, max: 15 })!;
    expect(quoted.min).toBe(11);
    expect(quoted.max).toBe(15);
    expect(quoted.short).toBe("Dec 15 – Dec 21");
    // A quote that makes no sense is ignored, not shown.
    expect(deliveryEstimate("MAIL", new Date("2026-11-30T18:00:00Z"), { min: 0, max: 0 })!.max).toBe(13);
  });

  it("reads the quote back from the payment, and nothing from a payment without one", () => {
    expect(quotedDaysFrom({ deliveryDaysMin: "11", deliveryDaysMax: "15" })).toEqual({ min: 11, max: 15 });
    expect(quotedDaysFrom({ deliveryDaysMin: "", deliveryDaysMax: "" })).toBeNull();
    expect(quotedDaysFrom({})).toBeNull();
    expect(quotedDaysFrom({ deliveryDaysMin: "15", deliveryDaysMax: "11" })).toBeNull();
  });

  it("says nothing for a speed it has no range for", () => {
    expect(deliveryEstimate("CARRIER_PIGEON", new Date())).toBeNull();
    expect(deliveryEstimate(null, new Date())).toBeNull();
    expect(deliveryEstimate("MAIL", new Date("not a date"))).toBeNull();
  });
});
