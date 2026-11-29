import { z } from "zod";

import { US_STATE_CODES } from "@/components/checkout/us-states";
import { LULU_ADDRESS_LIMITS, phoneProblem } from "@/lib/order/address-limits";
import { salesTaxEnabled } from "@/lib/order/tax";

export {
  LULU_ADDRESS_LIMITS,
  PHONE_EXAMPLE,
  PO_BOX_LEVELS,
  deliveryProblem,
  isPostOfficeBox,
  phoneProblem,
} from "@/lib/order/address-limits";

/**
 * What a delivery address must be for Lulu to print and post it.
 *
 * Three routes take an address (saving it, quoting it, and paying for it)
 * and each had its own copy of these rules, looser than Lulu's. Lulu limits
 * a name to 35 characters and each street line and the city to 30; we took
 * 120 and 200. The cost calculation is lenient about that, so a long address
 * was quoted and paid for, and then the print job, which is not lenient, was
 * refused after the money had been taken. The state was only checked in the
 * browser, so any two or three letters reached the printer.
 *
 * One schema, the printer's limits, checked on the server.
 */
export const usAddressSchema = z.object({
  name: z.string().trim().min(1).max(LULU_ADDRESS_LIMITS.name),
  // Lulu's own pattern, and a US number with its area code (`phoneProblem`).
  // Looser than that, the quote failed after the form had said yes.
  phone: z
    .string()
    .trim()
    .max(LULU_ADDRESS_LIMITS.phone)
    .superRefine((value, context) => {
      const problem = phoneProblem(value);
      if (problem) context.addIssue({ code: "custom", message: problem });
    }),
  street1: z.string().trim().min(1).max(LULU_ADDRESS_LIMITS.street1),
  street2: z.string().trim().max(LULU_ADDRESS_LIMITS.street2).optional().default(""),
  city: z.string().trim().min(1).max(LULU_ADDRESS_LIMITS.city),
  state: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => US_STATE_CODES.has(value), "Unknown state."),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{5}(-?\d{4})?$/, "A US ZIP code is five digits."),
  country: z.literal("US"),
});

/**
 * The customer's words for a request whose address did not pass, or the
 * route's own fallback.
 *
 * A route answered every failed address with one line ("Please check your
 * details"), so a phone number Lulu would refuse looked like a problem with
 * the address. The phone check writes its own sentence; this hands it back.
 */
export function addressRequestError(error: z.ZodError, fallback: string): string {
  const phone = error.issues.find(
    (issue) => issue.path.includes("phone") && issue.code === "custom" && issue.message,
  );
  return phone?.message ?? fallback;
}

/**
 * What the customer pays for delivery, from Lulu's cost calculation, or null
 * when Lulu did not say.
 *
 * Lulu's figure including its own tax is what Lulu charges us, so it is what
 * the customer pays when we collect no sales tax ourselves. When Stripe Tax
 * is on, it adds the tax on shipping itself, and charging Lulu's taxed figure
 * as well taxed the shipping twice. A missing figure used to become $0, and
 * Lulu billed us the real cost.
 */
export function customerShippingPrice(cost: {
  shipping_cost?: {
    total_cost_incl_tax?: string | number | null;
    total_cost_excl_tax?: string | number | null;
  } | null;
}): number | null {
  const shipping = cost.shipping_cost;
  const raw = salesTaxEnabled()
    ? (shipping?.total_cost_excl_tax ?? null)
    : (shipping?.total_cost_incl_tax ?? shipping?.total_cost_excl_tax ?? null);
  const value = Number(raw);
  if (raw === null || raw === "" || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}
