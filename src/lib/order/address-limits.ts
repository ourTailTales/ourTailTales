/**
 * The printer's address rules that the browser needs too: field lengths and
 * which speeds can reach a PO box. No server code here, so the checkout form
 * can check the same things the routes do before anything is sent.
 *
 * Lulu limits a name to 35 characters and each street line and the city to
 * 30. See `address-rules.ts` for why these are enforced at all.
 */
export const LULU_ADDRESS_LIMITS = {
  name: 35,
  street1: 30,
  street2: 30,
  city: 30,
  phone: 20,
} as const;

/**
 * The pattern Lulu checks every delivery phone number against, from its
 * published API spec (`phone_number`: "Validation Regex Pattern:
 * `^\+?[\d\s\-.\/()]{8,20}$`", on both the cost calculation and the print
 * job): an optional plus, then 8 to 20 digits, spaces, dashes, dots, slashes
 * or brackets. Nothing else, so no letters and no "ext."
 */
const LULU_PHONE_PATTERN = /^\+?[\d\s\-./()]{8,20}$/;

/** How a phone number is written in the form's hint and its messages. */
export const PHONE_EXAMPLE = "415-555-0134";

/**
 * What is wrong with a delivery phone number, in words for the customer, or
 * null when Lulu and the courier will take it.
 *
 * We took anything of 7 characters or more. Lulu wants 8 at the least, so a
 * number typed without its area code ("555-0134") passed the form, and then
 * the shipping quote failed with "Check the address", which sent the
 * customer looking at the wrong field. On top of Lulu's own pattern, a US
 * number must have its area code: ten digits, or eleven starting with the
 * country code 1. A number starting with "+" and another country code is
 * taken as Lulu takes it, so a gift sent by someone abroad still goes
 * through. The number is sent as typed; this only decides whether it can be.
 */
export function phoneProblem(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return `Please add a phone number with its area code, like ${PHONE_EXAMPLE}.`;
  if (/[a-z#*,;]/i.test(value)) {
    return `Please write the phone number with digits only, like ${PHONE_EXAMPLE}, without an extension.`;
  }
  const digits = value.replace(/\D/g, "");
  if (value.startsWith("+") && !value.startsWith("+1")) {
    if (digits.length >= 8 && digits.length <= 15 && LULU_PHONE_PATTERN.test(value)) return null;
    return `Please check the phone number. It should be a full international number, like +44 20 7946 0000.`;
  }
  // "+1" or a leading 1 is the country code, and then all ten digits follow.
  const withCountry = value.startsWith("+") || (digits.length === 11 && digits.startsWith("1"));
  const national = withCountry && digits.startsWith("1") ? digits.slice(1) : digits;
  // A US area code and exchange never start with 0 or 1, so a short number
  // padded out by its country code ("1 415 554 400") is not ten digits of one.
  if (national.length !== 10 || !/^[2-9]\d{2}[2-9]\d{6}$/.test(national)) {
    return `Please add the full phone number with its area code, like ${PHONE_EXAMPLE}.`;
  }
  if (!LULU_PHONE_PATTERN.test(value)) {
    return `Please write the phone number with digits, spaces or dashes only, like ${PHONE_EXAMPLE}.`;
  }
  return null;
}

/** Delivery speeds that can reach a PO box: the postal service's own. */
export const PO_BOX_LEVELS: ReadonlySet<string> = new Set(["MAIL", "PRIORITY_MAIL"]);

/**
 * Whether this address is a PO box or a military one (APO/FPO/DPO).
 *
 * Ground and express go by courier, and couriers do not deliver to either.
 * Offered anyway, the speed was paid for, the job was made, and the parcel
 * came back.
 */
export function isPostOfficeBox(address: {
  street1?: string | null;
  street2?: string | null;
  city?: string | null;
  state?: string | null;
}): boolean {
  const street = `${address.street1 ?? ""} ${address.street2 ?? ""}`;
  // A box line is always followed by its number: "PO Box 12", "P.O.B. 9".
  // Requiring the number is what keeps "Pobox Rd" and "Boxwood Lane" out.
  if (
    /\b(p\.?\s*o\.?\s*b(ox)?\.?|post\s*office\s*box|postal\s*box|pob)\s*#?\s*\d/i.test(street)
  ) {
    return true;
  }
  if (/\b(psc|unit|cmr)\s+\d+.*\bbox\b/i.test(street)) return true;
  if (/^(apo|fpo|dpo)$/i.test((address.city ?? "").trim())) return true;
  return ["AA", "AE", "AP"].includes((address.state ?? "").trim().toUpperCase());
}

/** Why this speed cannot go to this address, in words for the customer, or null. */
export function deliveryProblem(
  address: Parameters<typeof isPostOfficeBox>[0],
  level: string,
): string | null {
  if (isPostOfficeBox(address) && !PO_BOX_LEVELS.has(level)) {
    return "Couriers cannot deliver to a PO box or a military address. Choose a mail delivery option, or use a street address.";
  }
  return null;
}
