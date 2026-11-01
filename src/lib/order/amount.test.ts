import { describe, expect, it } from "vitest";

import { booksAfterCredit, expectedOrderAmount, orderCredit } from "@/lib/order/amount";
import { copiesTotal, extraCopyPrice } from "@/lib/pricing";

describe("what an order should have been charged", () => {
  it("adds one book and its shipping, in cents", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: null,
        shipping_price: 5.49,
      }),
    ).toBe(5548);
  });

  it("charges further copies at the discounted price", () => {
    const expected = Math.round(
      (49.99 + 2 * extraCopyPrice(49.99) + 7.25) * 100,
    );
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 3,
        video_memory_total_cents: 0,
        shipping_price: 7.25,
      }),
    ).toBe(expected);
    expect(expected).toBe(Math.round((copiesTotal(49.99, 3) + 7.25) * 100));
  });

  it("includes Video Memories", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: 999,
        shipping_price: 5,
      }),
    ).toBe(4999 + 999 + 500);
  });

  it("reads the numeric strings the database returns", () => {
    expect(
      expectedOrderAmount({
        book_price: "84.92",
        quantity: 2,
        video_memory_total_cents: null,
        shipping_price: "6.10",
      }),
    ).toBe(Math.round((copiesTotal(84.92, 2) + 6.1) * 100));
  });

  it("treats a missing quantity as one copy and never more than the cap", () => {
    const one = expectedOrderAmount({
      book_price: 49.99,
      quantity: null,
      video_memory_total_cents: null,
      shipping_price: 0,
    });
    expect(one).toBe(4999);
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 99,
        video_memory_total_cents: null,
        shipping_price: 0,
      }),
    ).toBe(Math.round(copiesTotal(49.99, 5) * 100));
  });

  it("has no answer while the shipping price is unlocked", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: null,
        shipping_price: null,
      }),
    ).toBeNull();
  });

  it("counts free shipping as a locked price of zero", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: null,
        shipping_price: 0,
      }),
    ).toBe(4999);
  });

  it("adds sales tax when the order carries it", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: null,
        shipping_price: 5.49,
        tax_price: 4.58,
      }),
    ).toBe(6006);
  });

  it("treats a missing or null tax as none", () => {
    const base = {
      book_price: 49.99,
      quantity: 1,
      video_memory_total_cents: null,
      shipping_price: 5.49,
    };
    expect(expectedOrderAmount({ ...base, tax_price: null })).toBe(5548);
    expect(expectedOrderAmount(base)).toBe(5548);
  });

  it("will not price an order whose tax is not a number", () => {
    expect(
      expectedOrderAmount({
        book_price: 49.99,
        quantity: 1,
        video_memory_total_cents: null,
        shipping_price: 5.49,
        tax_price: "abc",
      }),
    ).toBeNull();
  });
});

describe("the PDF credit on a hardcover", () => {
  it("comes off once, not off every copy", () => {
    expect(
      expectedOrderAmount({
        book_price: 52.49,
        quantity: 2,
        video_memory_total_cents: null,
        shipping_price: 5.69,
        credit_price: 14.99,
      }),
    ).toBe(Math.round((copiesTotal(52.49, 2) - 14.99 + 5.69) * 100));
  });

  it("reads the database's numeric string and treats null as none", () => {
    const base = {
      book_price: "69.99",
      quantity: 1,
      video_memory_total_cents: null,
      shipping_price: "5.69",
    };
    expect(expectedOrderAmount({ ...base, credit_price: "14.99" })).toBe(6069);
    expect(expectedOrderAmount({ ...base, credit_price: null })).toBe(7568);
    expect(expectedOrderAmount(base)).toBe(7568);
  });

  it("never takes the books below nothing", () => {
    expect(
      booksAfterCredit({ book_price: 10, quantity: 1, credit_price: 14.99 }),
    ).toBe(0);
    expect(orderCredit({ credit_price: -5 })).toBe(0);
  });
});
