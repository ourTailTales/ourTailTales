import { DELIVERY_BUSINESS_DAYS } from "@/lib/offer";

/**
 * When to ask a customer what they thought of their book.
 *
 * Once, about five days after it reached them. We do not record a delivery
 * time: Lulu tells us when a book ships (the webhook and the nightly
 * reconcile move the order to `shipped`), and its own delivery status is
 * rarely sent. So the best signal we hold is `submitted_at`, the moment the
 * book went to the printer, plus the slowest delivery we quote
 * (`DELIVERY_BUSINESS_DAYS.max`, which already includes printing). That is
 * the latest a book on the cheapest option should arrive, so an ask timed
 * from it never lands before the book does. Faster shipping only means the
 * ask comes a few days later than five.
 *
 * Only orders Lulu has said are shipped or delivered are asked at all, and
 * only while the ask is recent (`LATE_LIMIT_DAYS`), so turning this on does
 * not mail every book ever sold.
 */

/** Days after the book is expected at the door. */
export const REVIEW_DELAY_DAYS = 5;

/**
 * How long after its due date an order is still asked. Long enough to ride
 * out a few missed cron runs, short enough that the first run after this
 * ships does not write to customers from months ago.
 */
export const LATE_LIMIT_DAYS = 14;

/** Statuses that mean the book has left the printer. */
export const REVIEWABLE_STATUSES = ["shipped", "delivered"] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * `days` business days after `from`, counting Monday to Friday in UTC.
 * Public holidays are not counted out; at worst that moves the ask a day.
 */
export function addBusinessDays(from: Date, days: number): Date {
  const out = new Date(from.getTime());
  let left = Math.max(0, Math.floor(days));
  while (left > 0) {
    out.setUTCDate(out.getUTCDate() + 1);
    const day = out.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return out;
}

/** The latest a book sent to the printer at `submittedAt` should be delivered. */
export function estimatedDeliveryAt(submittedAt: Date): Date {
  return addBusinessDays(submittedAt, DELIVERY_BUSINESS_DAYS.max);
}

/** When to ask about a book sent to the printer at `submittedAt`. */
export function reviewDueAt(submittedAt: Date): Date {
  return new Date(estimatedDeliveryAt(submittedAt).getTime() + REVIEW_DELAY_DAYS * DAY_MS);
}

/**
 * The earliest `submitted_at` still worth looking at: anything older is past
 * `LATE_LIMIT_DAYS`. Generous by a few days so weekends never cut an order
 * out of the query that the precise check below would keep.
 */
export function oldestSubmittedToConsider(now: Date): Date {
  const calendarDaysForDelivery = Math.ceil((DELIVERY_BUSINESS_DAYS.max * 7) / 5) + 4;
  return new Date(now.getTime() - (calendarDaysForDelivery + REVIEW_DELAY_DAYS + LATE_LIMIT_DAYS) * DAY_MS);
}

export type ReviewCandidate = {
  id: string;
  email: string | null;
  pet_name: string | null;
  status: string;
  submitted_at: string | null;
  review_requested_at: string | null;
};

/** Whether this order should be asked for a review now. */
export function dueForReviewRequest(order: ReviewCandidate, now: Date): boolean {
  if (order.review_requested_at) return false;
  if (!(REVIEWABLE_STATUSES as readonly string[]).includes(order.status)) return false;
  if (!order.email || !order.email.includes("@")) return false;
  if (!order.submitted_at) return false;
  const submitted = new Date(order.submitted_at);
  if (Number.isNaN(submitted.getTime())) return false;
  const due = reviewDueAt(submitted).getTime();
  return due <= now.getTime() && now.getTime() - due <= LATE_LIMIT_DAYS * DAY_MS;
}

/** The orders to ask now, one ask per email address per run. */
export function selectForReviewRequest(orders: readonly ReviewCandidate[], now: Date): ReviewCandidate[] {
  const seen = new Set<string>();
  const out: ReviewCandidate[] = [];
  for (const order of orders) {
    if (!dueForReviewRequest(order, now)) continue;
    const address = order.email!.trim().toLowerCase();
    if (seen.has(address)) continue;
    seen.add(address);
    out.push(order);
  }
  return out;
}
