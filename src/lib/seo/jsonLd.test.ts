import { afterEach, describe, expect, it, vi } from "vitest";

import { DELIVERY_BUSINESS_DAYS, PRINT_BUSINESS_DAYS, SHIPPING_FROM_USD } from "@/lib/offer";
import { LAUNCH_SALE } from "@/lib/pricing";
import { productLd } from "@/lib/seo/jsonLd";

type Ld = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const offerAt = (ms: number): Ld => {
  vi.useFakeTimers();
  vi.setSystemTime(ms);
  return (productLd({ path: "/", description: "A book." }) as Ld).offers;
};

afterEach(() => {
  vi.useRealTimers();
});

describe("the product's structured data", () => {
  it("states what Search Console asks of a merchant listing", () => {
    const offer = offerAt(LAUNCH_SALE.startsAt + 1000);
    expect(offer.validFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const shipping = offer.shippingDetails;
    expect(shipping.shippingRate).toEqual({ "@type": "MonetaryAmount", value: SHIPPING_FROM_USD.toFixed(2), currency: "USD" });
    expect(shipping.deliveryTime.handlingTime.unitCode).toBe("DAY");
    expect(shipping.deliveryTime.transitTime.unitCode).toBe("DAY");
    expect(offer.hasMerchantReturnPolicy).toMatchObject({
      applicableCountry: "US",
      returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
    });
  });

  it("splits delivery into printing and transit that add up to the estimate the page quotes", () => {
    const { handlingTime, transitTime } = offerAt(LAUNCH_SALE.startsAt + 1000).shippingDetails.deliveryTime;
    expect(handlingTime.minValue + transitTime.minValue).toBe(DELIVERY_BUSINESS_DAYS.min);
    expect(handlingTime.maxValue + transitTime.maxValue).toBe(DELIVERY_BUSINESS_DAYS.max);
    for (const time of [handlingTime, transitTime]) {
      expect(Number.isInteger(time.minValue) && time.minValue >= 0).toBe(true);
      expect(time.maxValue).toBeGreaterThanOrEqual(time.minValue);
    }
    expect(handlingTime).toMatchObject({ minValue: PRINT_BUSINESS_DAYS.min, maxValue: PRINT_BUSINESS_DAYS.max });
  });

  it("dates the sale price from the sale's first day to its last", () => {
    const offer = offerAt(LAUNCH_SALE.startsAt + 1000);
    expect(offer.validFrom).toBe("2026-11-01");
    expect(offer.priceValidUntil).toBe("2026-12-31");
  });

  it("dates the list price from the day the sale ended, with no end of its own", () => {
    const offer = offerAt(LAUNCH_SALE.endsAt + 1000);
    expect(offer.validFrom).toBe("2027-01-01");
    expect(offer.priceValidUntil).toBeUndefined();
  });
});
