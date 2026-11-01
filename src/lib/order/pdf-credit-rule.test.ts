import { describe, expect, it } from "vitest";

import { pdfCreditRule } from "@/lib/order/pdf-credit-rule";
import { DIGITAL_PRICE } from "@/lib/pricing";

const bought = "2026-11-01T12:00:00.000Z";
const at = (days: number) => Date.parse(bought) + days * 24 * 60 * 60 * 1000;
const base = {
  purchasedAt: bought,
  paidCents: 1499,
  cameWithHardcover: false,
  alreadyUsed: false,
};

describe("the PDF's credit toward the hardcover", () => {
  it("is what was paid for the PDF, for thirty days", () => {
    expect(pdfCreditRule({ ...base, now: at(1) })).toEqual({
      amount: 14.99,
      expiresAt: "2026-12-01T12:00:00.000Z",
    });
    expect(pdfCreditRule({ ...base, now: at(29.9) })?.amount).toBe(14.99);
    expect(pdfCreditRule({ ...base, now: at(30) })).toBeNull();
  });

  it("is what was actually paid when the PDF cost less, never more than today's price", () => {
    expect(pdfCreditRule({ ...base, paidCents: 499, now: at(1) })?.amount).toBe(4.99);
    expect(pdfCreditRule({ ...base, paidCents: 9999, now: at(1) })?.amount).toBe(DIGITAL_PRICE);
  });

  it("is not given for a PDF that came free with a hardcover", () => {
    expect(pdfCreditRule({ ...base, cameWithHardcover: true, now: at(1) })).toBeNull();
  });

  it("is used once", () => {
    expect(pdfCreditRule({ ...base, alreadyUsed: true, now: at(1) })).toBeNull();
  });

  it("is not given without a purchase, or for nothing paid", () => {
    expect(pdfCreditRule({ ...base, purchasedAt: null, now: at(1) })).toBeNull();
    expect(pdfCreditRule({ ...base, paidCents: 0, now: at(1) })).toBeNull();
    expect(pdfCreditRule({ ...base, purchasedAt: "not a date", now: at(1) })).toBeNull();
  });
});
