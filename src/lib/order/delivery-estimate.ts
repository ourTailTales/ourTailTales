import { DELIVERY_BUSINESS_DAYS } from "@/lib/offer";
import { addBusinessDays } from "@/lib/review/request";

/**
 * When a paid hardcover should reach the door, from the delivery speed the
 * customer chose.
 *
 * Checkout shows Lulu's own estimate for each speed at the address entered
 * ("About 10–12 business days, including printing", `ShippingStep`), and
 * then the estimate vanished: the payment page, the confirmation email and
 * the order page said nothing about when. The speed is saved with the order
 * (`order_shipping.shipping_level`); these are Lulu's ranges for each speed,
 * printing included, so the same "about" can be said everywhere after it.
 *
 * SOURCE: Lulu's shipping options for this book (8.5in square casewrap,
 * one copy). Production, 29 November 2026, San Francisco: Mail 10–12,
 * Ground (home) 8–10, Priority Mail 8–10, Expedited 5–7. Sandbox, 2 November
 * 2026, four US cities (`lib/offer.ts`): Mail 10–13, Ground (home) and
 * Priority 8–11, Expedited 5–8. The wider of each is used, so the promise
 * holds for every address; Mail is `DELIVERY_BUSINESS_DAYS`, the range the
 * home page quotes.
 */
export const DELIVERY_DAYS_BY_LEVEL: Readonly<Record<string, { min: number; max: number }>> = {
  MAIL: DELIVERY_BUSINESS_DAYS,
  GROUND: { min: 8, max: 11 },
  GROUND_HD: { min: 8, max: 11 },
  PRIORITY_MAIL: { min: 8, max: 11 },
  EXPEDITED: { min: 5, max: 8 },
};

export type DeliveryEstimate = {
  min: number;
  max: number;
  earliest: Date;
  latest: Date;
  /** "Monday, December 14 and Thursday, December 17" */
  between: string;
  /** "Dec 14 – Dec 17" */
  short: string;
};

const LONG = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * The window a book ordered at `from` on `level` should arrive in, counted
 * in business days (Monday to Friday) from the next one, as Lulu counts.
 * Null for a speed we have no range for.
 */
export function deliveryEstimate(
  level: string | null | undefined,
  from: Date,
  /**
   * Lulu's own quote for this order (its `total_days_min`/`max` for the
   * speed and address chosen, saved on the payment, `readQuotedDeliveryDays`).
   * Used in place of the speed's usual range whenever it is known: Lulu
   * quoted 11 to 15 days to Massachusetts where the range said 10 to 13.
   */
  quoted?: { min: number; max: number } | null,
): DeliveryEstimate | null {
  const days =
    quoted && quoted.min > 0 && quoted.max >= quoted.min
      ? quoted
      : level
        ? DELIVERY_DAYS_BY_LEVEL[level]
        : undefined;
  if (!days || Number.isNaN(from.getTime())) return null;
  const earliest = addBusinessDays(from, days.min);
  const latest = addBusinessDays(from, days.max);
  return {
    ...days,
    earliest,
    latest,
    between: `${LONG.format(earliest)} and ${LONG.format(latest)}`,
    short: `${SHORT.format(earliest)} – ${SHORT.format(latest)}`,
  };
}
