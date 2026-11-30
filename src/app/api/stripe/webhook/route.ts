import type Stripe from "stripe";

import { requireEnv, routeError } from "@/lib/env";
import { previewExpiryFrom } from "@/lib/drafts/expiry";
import {
  alertMigrationPending,
  grantDigitalAccess,
} from "@/lib/drafts/grant-digital";
import { cancelPrintJob, fetchPrintJob, LULU_CANCELLABLE } from "@/lib/lulu/client";
import { DRAFT_PAYMENT_INTENT_COLUMN } from "@/lib/order/after-payment";
import { REFUNDED_ORDER_REASON } from "@/lib/order/checkout-access";
import { fulfillPaidIntent } from "@/lib/order/fulfill-payment";
import { markNeedsReview } from "@/lib/order/submit-print";
import {
  reversePartialSalesTax,
  reverseSalesTax,
} from "@/lib/order/tax";
import { alertOps } from "@/lib/ops/alert";
import {
  captureServerEvent,
  captureServerException,
} from "@/lib/posthog-server";
import { stripeClient } from "@/lib/stripe";
import { isMissingColumnError } from "@/lib/supabase/missing-column";
import { supabaseAdmin } from "@/lib/supabase/server";

const PAYMENT_INTENT_COLUMN = DRAFT_PAYMENT_INTENT_COLUMN;

/**
 * The only place payment confirmation is recorded.
 *
 * Fulfilment is webhook-driven, with two fallbacks for a webhook that never
 * arrives: the book page grants a paid PDF from the Checkout Session Stripe
 * redirects back with, and the nightly reconcile reads back unconfirmed
 * hardcover payments and paid sessions. All three share the same claim-based
 * code (`fulfillPaidIntent`, `grantDigitalAccess`), so whichever lands first
 * does the work once. It never imports Turbo or transcodes video.
 */

// Freezing copies the print files, the check downloads the interior, and
// submission talks to the printer, then the confirmation email and the rest
// follow. Sixty seconds was not enough on a slow day: a function killed after
// the claim leaves an order paid with no print job until the reconcile holds
// it, and one killed during the follow-ups loses the confirmation email with
// nobody told. 300 is the Fluid compute ceiling on the Hobby plan.
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  try {
    const [webhookSecret] = requireEnv("STRIPE_WEBHOOK_SECRET");

    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return Response.json({ error: "Missing signature." }, { status: 400 });
    }

    const rawBody = await request.text();

    let event: Stripe.Event;
    try {
      event = await stripeClient().webhooks.constructEventAsync(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (error) {
      console.error("[ourTailTales] Stripe signature rejected", error);
      return Response.json({ error: "Invalid signature." }, { status: 400 });
    }

    if (event.type === "checkout.session.completed") {
      await grantDigitalAccess(event.data.object);
    } else if (event.type === "payment_intent.succeeded") {
      // A PDF bought through Checkout raises this too. It is granted from the
      // session above, and has no order to fulfil here.
      if (event.data.object.metadata?.kind !== "digital") {
        await fulfillPaidIntent(event.data.object);
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object;
      // Fires for a partial refund too. Refunding shipping as a goodwill
      // gesture must not cancel the book the customer is still waiting for.
      const whole =
        charge.refunded === true ||
        (charge.amount > 0 && charge.amount_refunded >= charge.amount);
      if (whole) {
        await moneyGoingBack(charge.payment_intent, "refunded");
      } else {
        // The tax on the part that went back comes off Stripe's records. What
        // went back this time is the change in the running total.
        const before = Number(
          (event.data.previous_attributes as { amount_refunded?: number } | undefined)
            ?.amount_refunded ?? 0,
        );
        await partialRefundTax(
          charge.payment_intent,
          charge.amount_refunded - before,
          charge.amount_refunded,
        );
        await alertOps("An order was partly refunded and left running", {
          charge: charge.id,
          refunded: charge.amount_refunded,
          of: charge.amount,
        });
      }
    } else if (event.type === "charge.dispute.created") {
      await moneyGoingBack(event.data.object.payment_intent, "disputed");
    } else if (event.type === "payment_intent.payment_failed") {
      const paymentIntent = event.data.object;
      const orderId = paymentIntent.metadata?.orderId;
      console.warn("[ourTailTales] Payment failed for order", orderId);
      await captureServerEvent(
        paymentIntent.metadata?.posthogDistinctId || orderId || "stripe_webhook",
        "payment_failed",
        {
          amount: paymentIntent.amount / 100,
          currency: paymentIntent.currency,
          has_order: Boolean(orderId),
        },
      );
    }

    return Response.json({ received: true });
  } catch (error) {
    await captureServerException(error, "stripe_webhook");
    return routeError(error, "Webhook handling failed.");
  }
}

/** Adjusts the recorded sales tax for a partial refund. Never throws. */
async function partialRefundTax(
  paymentIntent: string | { id: string } | null | undefined,
  refundedCents: number,
  refundedToDateCents: number,
): Promise<void> {
  const paymentIntentId =
    typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id;
  if (!paymentIntentId || refundedCents <= 0) return;
  try {
    const { data: order } = await supabaseAdmin()
      .from("orders")
      .select("id, tax_transaction_id")
      .eq("stripe_payment_intent_id", paymentIntentId)
      .maybeSingle();
    if (!order?.tax_transaction_id) return;
    await reversePartialSalesTax({
      orderId: order.id,
      transactionId: order.tax_transaction_id,
      refundedCents,
      refundedToDateCents,
    });
  } catch (error) {
    console.error("[ourTailTales] Could not adjust tax for a partial refund", error);
  }
}

/**
 * A refund or a dispute stops the book.
 *
 * Neither event was handled at all, so a refunded order carried on to the
 * printer and shipped: the money went back and the hardcover went out. An
 * order that has not reached Lulu yet is simply cancelled. One that has is
 * beyond our reach — the press does not un-print — so it is flagged and a
 * person is told, because there may still be time to cancel it at Lulu.
 */
async function moneyGoingBack(
  paymentIntent: string | { id: string } | null | undefined,
  kind: "refunded" | "disputed",
): Promise<void> {
  const paymentIntentId =
    typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id;
  if (!paymentIntentId) return;

  const supabase = supabaseAdmin();
  const { data: order, error } = await supabase
    .from("orders")
    .select("id, status, lulu_print_job_id, tax_transaction_id")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (!order) {
    if (await revokeDigitalAccess(paymentIntentId, kind)) return;
    // A second payment for a PDF already bought is refunded on purpose, by
    // `grantDigitalAccess`. Its refund lands here and matches nothing, which
    // is expected rather than worth a person's attention.
    if (kind === "refunded" && (await isDuplicateRefund(paymentIntentId))) return;

    // Matched neither a hardcover order nor a digital purchase. Worth saying
    // out loud rather than passing over in silence.
    await alertOps(`A ${kind} payment matched no order`, {
      paymentIntent: paymentIntentId,
      kind,
    });
    return;
  }

  // The tax goes back with the money, whatever state the book is in. A
  // dispute is not a refund until it is lost, so only a refund reverses it.
  if (kind === "refunded") {
    await reverseSalesTax({
      orderId: order.id,
      transactionId: order.tax_transaction_id,
    });
  }

  // A book already in the post is not a book we can stop, and overwriting a
  // shipped order's status would take its tracking off the customer's page
  // for no benefit.
  if (order.status === "shipped" || order.status === "delivered") {
    // The book cannot be taken back. The PDF that came with it can.
    await takeBackIncludedPdf(order.id, paymentIntentId, kind);
    await alertOps(`A ${kind} payment on an order that already shipped`, {
      order: order.id,
      status: order.status,
      note: "The order's status was left alone. The included PDF was locked again.",
    });
    return;
  }

  if (order.lulu_print_job_id) {
    // `review_reason` is printed to the customer verbatim on their order
    // page, so it says what it means to them. What to do about it goes to
    // the person who can do it.
    await markNeedsReview(
      order.id,
      "This order is on hold while we sort out the payment. Nothing further will be printed until we do.",
    );
    await takeBackIncludedPdf(order.id, paymentIntentId, kind);
    // Lulu lets a job be cancelled until it goes to the press, and that is
    // usually hours after it was submitted. Asking used to be left to a
    // person reading an email, by which time it had often gone.
    const canceledAtPrinter = await cancelIfStillPossible(order.lulu_print_job_id);
    // Refunded and stopped at the printer: the order is over, and its page
    // should say it was cancelled and refunded, not that it is on hold. A
    // dispute, or a job the printer would not cancel, stays on hold for a
    // person.
    if (canceledAtPrinter && kind === "refunded") {
      const { error: closeError } = await supabase
        .from("orders")
        .update({ status: "canceled", review_reason: REFUNDED_ORDER_REASON })
        .eq("id", order.id)
        .eq("status", "needs_review");
      if (closeError) console.error("[ourTailTales] Could not close a refunded order", order.id, closeError);
    }
    await alertOps(`An order was ${kind} after it went to the printer`, {
      order: order.id,
      printJob: order.lulu_print_job_id,
      note: canceledAtPrinter
        ? "The print job was cancelled at Lulu."
        : "The print job could NOT be cancelled automatically (it may already be at the press). Check it at Lulu.",
    });
    return;
  }

  const { error: cancelError } = await supabase
    .from("orders")
    .update({
      status: "canceled",
      review_reason:
        kind === "refunded"
          ? REFUNDED_ORDER_REASON
          : "This order is on hold while the payment is disputed.",
    })
    .eq("id", order.id)
    .not("status", "in", "(shipped,delivered,canceled)");

  // The money has gone back and the book has not been stopped. Said out loud,
  // then thrown so Stripe delivers the event again.
  if (cancelError) {
    await alertOps(`A ${kind} order could NOT be cancelled`, {
      order: order.id,
      paymentIntent: paymentIntentId,
      error: cancelError.message,
      note: "Stop this order by hand before it reaches the printer.",
    });
    throw new Error(cancelError.message);
  }

  await takeBackIncludedPdf(order.id, paymentIntentId, kind);

  await alertOps(`An order was ${kind}`, {
    order: order.id,
    previousStatus: order.status,
  });
}

/**
 * The PDF that came with a hardcover goes back with the money.
 *
 * Two steps. The draft this payment unlocked is locked again; that is quiet
 * when the payment unlocked nothing, and it leaves alone a PDF the customer
 * bought separately, because that one is recorded against its own payment.
 * Then the order lets go of the draft, which is what stops the order page
 * unlocking it afresh the next time it is opened. Never throws: the refund
 * itself has already been handled by the time this runs.
 */
async function takeBackIncludedPdf(
  orderId: string,
  paymentIntentId: string,
  kind: "refunded" | "disputed",
): Promise<void> {
  try {
    await revokeDigitalAccess(paymentIntentId, kind);
    const { error } = await supabaseAdmin()
      .from("orders")
      .update({ draft_id: null })
      .eq("id", orderId);
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("[ourTailTales] Could not take back the included PDF", orderId, error);
  }
}

/**
 * The digital-purchase half of a refund or dispute.
 *
 * The $4.99 PDF has no `orders` row to match — it lives entirely on
 * `book_drafts` — so before this it was never handled at all: refunding or
 * disputing that charge took the money back and left the buyer permanently
 * holding the clean file anyway. Matched by the PaymentIntent
 * `grantDigitalAccess` recorded at purchase time. Returns whether a draft was
 * found, so the caller only alerts on a payment that matched neither an
 * order nor a draft.
 */
async function revokeDigitalAccess(
  paymentIntentId: string,
  kind: "refunded" | "disputed",
): Promise<boolean> {
  const supabase = supabaseAdmin();
  const now = new Date();

  const { data: draft, error } = await supabase
    .from("book_drafts")
    .update({
      digital_purchased_at: null,
      digital_stripe_payment_intent_id: null,
      watermarked: true,
      // A fresh window rather than an immediate cutoff: the nightly sweep
      // already only reaps drafts whose `expires_at` has passed, so this
      // just puts the draft back on that same clock instead of deleting its
      // files out from under someone mid-dispute.
      expires_at: previewExpiryFrom(now).toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("digital_stripe_payment_intent_id", paymentIntentId)
    .select("id")
    .maybeSingle();

  // Without the column no purchase was ever linked to its payment, so there
  // is nothing to match. The caller alerts on the unmatched payment.
  if (isMissingColumnError(error, PAYMENT_INTENT_COLUMN)) {
    await alertMigrationPending();
    return false;
  }
  if (error) throw new Error(error.message);
  if (!draft) return false;

  // A hardcover of this book may already have had this PDF's price taken
  // off it. That discount stands; a person decides what, if anything, to do.
  const { data: credited } = await supabase
    .from("orders")
    .select("id, credit_price")
    .eq("draft_id", draft.id)
    .not("paid_at", "is", null)
    .gt("credit_price", 0);

  await alertOps(`A digital PDF purchase was ${kind}`, {
    draft: draft.id,
    paymentIntent: paymentIntentId,
    note: "Access to the clean PDF has been revoked.",
    ...(credited && credited.length > 0
      ? {
          pdfCreditUsedBy: credited.map((order) => order.id).join(", "),
          creditNote: "A hardcover of this book was discounted by this PDF's price. That discount was not taken back.",
        }
      : {}),
  });
  return true;
}

/** Cancels a Lulu job if it has not reached the press. Never throws. */
async function cancelIfStillPossible(printJobId: string): Promise<boolean> {
  try {
    const job = await fetchPrintJob(printJobId);
    if (!LULU_CANCELLABLE.has(job.status?.name ?? "")) return false;
    return await cancelPrintJob(printJobId);
  } catch (error) {
    console.error("[ourTailTales] Could not check a print job for cancelling", printJobId, error);
    return false;
  }
}

/** Whether this payment is one `grantDigitalAccess` refunded as a duplicate. */
async function isDuplicateRefund(paymentIntentId: string): Promise<boolean> {
  try {
    const refunds = await stripeClient().refunds.list({
      payment_intent: paymentIntentId,
      limit: 10,
    });
    return refunds.data.some(
      (refund) => refund.metadata?.reason === "duplicate_digital_purchase",
    );
  } catch {
    return false;
  }
}
