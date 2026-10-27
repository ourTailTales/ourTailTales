import type Stripe from "stripe";

/*
 * Shared by the operator routes that send a held order to print (resubmit and
 * reprint): neither may print a book whose money has gone back.
 */

/**
 * Why this payment does not entitle the order to print, or null when it does.
 *
 * `forceAmount` skips the comparison of what was paid with what the order
 * costs, and only that.
 */
export function paymentRefusal(
  intent: Stripe.PaymentIntent,
  expected: number | null,
  forceAmount: boolean,
): string | null {
  if (intent.status !== "succeeded") {
    return `The payment is ${intent.status}, not succeeded. Nothing was sent to print.`;
  }

  const charge =
    intent.latest_charge && typeof intent.latest_charge !== "string"
      ? intent.latest_charge
      : null;
  if (!charge) {
    return "The charge behind this payment could not be read, so a refund or dispute cannot be ruled out. Nothing was sent to print.";
  }
  // A full refund ends it. A part refund is how an overpayment is put right,
  // which is exactly what the hold tells the operator to do, so it is counted
  // in the amount check below rather than refused outright.
  if (charge.refunded || charge.amount_refunded >= charge.amount) {
    return `This payment has been refunded (${charge.amount_refunded} of ${charge.amount} cents). A refunded order is not printed.`;
  }
  const kept = intent.amount_received - charge.amount_refunded;
  if (charge.disputed) {
    return "This payment is disputed. A disputed order is not printed.";
  }

  if (!forceAmount) {
    if (expected === null) {
      return "This order has no locked shipping price, so what it should have cost is unknown. Settle the amount by hand, then retry with ?force=amount.";
    }
    if (kept !== expected) {
      return `The payment kept ${kept} cents after refunds and the order costs ${expected} cents. Charge or refund the difference, then retry with ?force=amount.`;
    }
  }
  return null;
}
