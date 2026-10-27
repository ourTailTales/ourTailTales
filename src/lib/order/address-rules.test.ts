import { afterEach, describe, expect, it } from "vitest";

import {
  customerShippingPrice,
  deliveryProblem,
  isPostOfficeBox,
  usAddressSchema,
} from "@/lib/order/address-rules";

const address = {
  name: "Ada Lovelace",
  phone: "415-555-0134",
  street1: "12 Market St",
  street2: "",
  city: "Austin",
  state: "tx",
  postcode: "78701",
  country: "US" as const,
};

afterEach(() => {
  delete process.env.STRIPE_TAX_ENABLED;
});

describe("usAddressSchema", () => {
  it("accepts a US address and saves the state as its code", () => {
    const parsed = usAddressSchema.safeParse(address);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.state).toBe("TX");
  });

  it("refuses what the printer's label cannot hold", () => {
    expect(
      usAddressSchema.safeParse({ ...address, street1: "1234 Extraordinarily Long Boulevard Name" })
        .success,
    ).toBe(false);
    expect(usAddressSchema.safeParse({ ...address, name: "x".repeat(36) }).success).toBe(false);
  });

  it("refuses a state that is not one, and a ZIP that is not one", () => {
    expect(usAddressSchema.safeParse({ ...address, state: "ZZ" }).success).toBe(false);
    expect(usAddressSchema.safeParse({ ...address, postcode: "7870" }).success).toBe(false);
    expect(usAddressSchema.safeParse({ ...address, postcode: "78701-1234" }).success).toBe(true);
  });
});

describe("isPostOfficeBox", () => {
  it.each(["PO Box 12", "P.O. Box 9", "p o box 3", "Post Office Box 5", "POB 77"])(
    "spots %s",
    (street1) => {
      expect(isPostOfficeBox({ street1 })).toBe(true);
    },
  );

  it("spots military addresses", () => {
    expect(isPostOfficeBox({ street1: "Unit 2050 Box 4190", city: "APO", state: "AE" })).toBe(true);
    expect(isPostOfficeBox({ street1: "PSC 1234 Box 5678" })).toBe(true);
  });

  it("leaves ordinary streets alone", () => {
    for (const street1 of ["12 Boxwood Lane", "1 Post Office Square", "88 Pobox Rd"]) {
      expect(isPostOfficeBox({ street1, city: "Boston", state: "MA" })).toBe(false);
    }
  });
});

describe("deliveryProblem", () => {
  it("refuses a courier to a PO box and allows the mail", () => {
    expect(deliveryProblem({ street1: "PO Box 1" }, "GROUND")).toMatch(/PO box/);
    expect(deliveryProblem({ street1: "PO Box 1" }, "MAIL")).toBeNull();
    expect(deliveryProblem({ street1: "12 Main St" }, "EXPEDITED")).toBeNull();
  });
});

describe("customerShippingPrice", () => {
  it("charges Lulu's taxed figure when we collect no tax ourselves", () => {
    expect(
      customerShippingPrice({
        shipping_cost: { total_cost_incl_tax: "7.54", total_cost_excl_tax: "6.99" },
      }),
    ).toBe(7.54);
  });

  it("charges the untaxed figure when Stripe Tax adds its own", () => {
    process.env.STRIPE_TAX_ENABLED = "true";
    expect(
      customerShippingPrice({
        shipping_cost: { total_cost_incl_tax: "7.54", total_cost_excl_tax: "6.99" },
      }),
    ).toBe(6.99);
  });

  it("never turns a missing figure into free shipping", () => {
    expect(customerShippingPrice({})).toBeNull();
    expect(customerShippingPrice({ shipping_cost: { total_cost_incl_tax: "0.00" } })).toBeNull();
  });
});
