import { afterEach, describe, expect, it } from "vitest";

import {
  addressRequestError,
  customerShippingPrice,
  deliveryProblem,
  isPostOfficeBox,
  phoneProblem,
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

describe("the delivery phone number", () => {
  // Lulu's published pattern for `phone_number`, on the cost calculation and the print job.
  const lulu = /^\+?[\d\s\-.\/()]{8,20}$/;

  it("takes a US number with its area code, written any usual way", () => {
    for (const phone of [
      "415-554-4000",
      "(415) 554-4000",
      "415.554.4000",
      "415 554 4000",
      "4155544000",
      "+1 415 554 4000",
      "1-415-554-4000",
    ]) {
      expect(phoneProblem(phone), phone).toBeNull();
      expect(lulu.test(phone), phone).toBe(true);
      expect(usAddressSchema.safeParse({ ...address, phone }).success, phone).toBe(true);
    }
  });

  it("refuses the number Lulu refused on the live site, and others without an area code", () => {
    // "5541234" passed the old seven-character rule; Lulu's quote then failed.
    // Also a short number padded out by the country code, and area codes no US number has.
    for (const phone of ["5541234", "554-1234", "415-554-400", "", "   ", "+1 415 554 400", "1415554400", "015-554-4000", "415-054-4000", "+1 015 554 4000"]) {
      expect(phoneProblem(phone), phone).toMatch(/area code/);
      expect(usAddressSchema.safeParse({ ...address, phone }).success, phone).toBe(false);
    }
  });

  it("refuses an extension or letters, which Lulu's pattern does not allow", () => {
    for (const phone of ["415-554-4000 x2", "415-554-4000 ext 12", "415-CALL-NOW", "415-554-4000#"]) {
      expect(phoneProblem(phone), phone).toMatch(/digits only/);
      expect(usAddressSchema.safeParse({ ...address, phone }).success, phone).toBe(false);
    }
  });

  it("takes a full international number, as Lulu does", () => {
    expect(phoneProblem("+44 20 7946 0000")).toBeNull();
    expect(phoneProblem("+49 30 1234567")).toBeNull();
    expect(phoneProblem("+44 12")).toMatch(/international/);
  });

  it("never passes a number Lulu's own pattern would refuse", () => {
    for (const phone of ["415_554_4000", "+1 (415) 554-4000 [home]", "415/554/4000/0000/1111/2"]) {
      if (phoneProblem(phone) === null) expect(lulu.test(phone), phone).toBe(true);
    }
  });

  it("tells the customer what is wrong with the phone, not to check their details", () => {
    const parsed = usAddressSchema.safeParse({ ...address, phone: "5541234" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const message = addressRequestError(parsed.error, "Please check your details and try again.");
      expect(message).toMatch(/phone number/);
    }
    const otherwise = usAddressSchema.safeParse({ ...address, postcode: "7870" });
    if (!otherwise.success) {
      expect(addressRequestError(otherwise.error, "Please check the delivery address.")).toBe(
        "Please check the delivery address.",
      );
    }
  });
});
