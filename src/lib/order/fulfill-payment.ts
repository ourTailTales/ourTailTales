import type Stripe from "stripe";

import { videosEligibleForArchival } from "@/lib/archival/can-archive";
import {
  confirmByEmail,
  includeDigitalCopy,
  quietly,
} from "@/lib/order/after-payment";
import { AMOUNT_MISMATCH_REASON, expectedOrderAmount } from "@/lib/order/amount";
import { freezePrintFiles } from "@/lib/order/freeze-print-files";
import {
  PRINT_FILE_MISMATCH_REASON,
  checkFrozenInterior,
} from "@/lib/order/print-file-check";
import { shippingFingerprint } from "@/lib/order/shipping-fingerprint";
import { markNeedsReview, submitPaidOrderToLulu } from "@/lib/order/submit-print";
import { recordSalesTax } from "@/lib/order/tax";
import { alertOps } from "@/lib/ops/alert";
import { captureServerEvent } from "@/lib/posthog-server";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { FrozenBookRevision } from "@/types/video-memory";

/**
 * What happens when a hardcover's payment succeeds.
 *
 * Lived inside the Stripe webhook, which made the webhook the only way a paid
 * order could ever move. When the webhook did not arrive (a wrong signing
 * secret, an endpoint missing the event, Deployment Protection in front of
 * it, or every retry failing) the customer was charged and their order sat
 * on "pending payment" for good, until the nightly cleanup deleted its print
 * files. Here it can be run from the nightly reconcile too, against an intent
 * read back from Stripe, and the claim on `pending_payment` keeps it to once.
 *
 * The order of work is deliberate: claim, check the amount, freeze the files,
 * send to print. The email, the PDF unlock and the analytics come after, each
 * on a short leash, because they talk to other people's servers and a slow
 * one must not use up the seconds the print job needs.
 */
export async function fulfillPaidIntent(
  paymentIntent: Stripe.PaymentIntent,
): Promise<void> {
  if (paymentIntent.status !== "succeeded") return;

  const orderId = paymentIntent.metadata?.orderId;
  if (!orderId) {
    console.error("[ourTailTales] PaymentIntent without orderId", paymentIntent.id);
    return;
  }

  const supabase = supabaseAdmin();

  // Read before the claim only to tell a redelivery from a second payment
  // and an unknown order from a known one. The price is NOT taken from here:
  // see the claim below.
  const { data: priced, error: pricedError } = await supabase
    .from("orders")
    .select("status, stripe_payment_intent_id")
    .eq("id", orderId)
    .maybeSingle();
  if (pricedError) throw new Error(pricedError.message);
  if (!priced) {
    await alertOps("A payment succeeded for an order that does not exist", {
      order: orderId,
      paymentIntent: paymentIntent.id,
    });
    return;
  }

  const { data: claimed, error: claimError } = await supabase
    .from("orders")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "pending_payment")
    .is("lulu_print_job_id", null)
    // What the order costs comes back from the claim itself. The amount on
    // the intent was fixed when delivery was chosen; the delivery speed, the
    // address and the number of copies can all be changed while the order is
    // unpaid. Read in a separate statement before the claim, a change landing
    // between the two was checked against the old price and printed as
    // changed. The claim ends the order's unpaid state, so nothing can move
    // these columns after the row this returns.
    .select(
      "id, archival_consent_at, book_snapshot, selected_video_count, interior_path, cover_path, frozen_interior_path, stripe_payment_intent_id, book_price, credit_price, quantity, shipping_price, tax_price, tax_calculation_id, video_memory_total_cents, draft_id, chapter_count",
    )
    .maybeSingle();

  if (claimError) throw new Error(claimError.message);
  if (!claimed) {
    // A redelivery of the payment already handled is the ordinary case. A
    // different payment on an order already paid for is a second charge.
    if (
      priced.stripe_payment_intent_id &&
      priced.stripe_payment_intent_id !== paymentIntent.id
    ) {
      await alertOps("An order may have been paid for twice", {
        order: orderId,
        paymentIntent: paymentIntent.id,
        recorded: priced.stripe_payment_intent_id,
        note: "Refund one of the two payments in Stripe.",
      });
    }
    return;
  }

  // The same sum the charge was made from, over the same stored columns.
  const expected = expectedOrderAmount(claimed);
  const paid = paymentIntent.amount_received ?? paymentIntent.amount;
  if (
    expected === null ||
    paid !== expected ||
    claimed.stripe_payment_intent_id !== paymentIntent.id
  ) {
    // No confirmation is sent for this hold. The resubmit route reads this
    // reason to know the customer is still owed one.
    await markNeedsReview(orderId, AMOUNT_MISMATCH_REASON);
    await alertOps("A paid order does not match its price", {
      order: orderId,
      paymentIntent: paymentIntent.id,
      paidCents: paid,
      expectedCents: expected ?? "price was unlocked after the amount was fixed",
      note: "Delivery details or copies changed after the amount was set. Charge or refund the difference, then POST /api/admin/orders/<id>/resubmit with the cron secret (add ?force=amount once the difference is settled).",
    });
    return;
  }

  // The amount matches. Now the details it was quoted on: the address, speed
  // and copies the print job is about to be made from must be the ones this
  // payment was priced for. A payment set up before this digest existed
  // carries none and is let through on the amount alone.
  const pricedFor = paymentIntent.metadata?.shippingFingerprint;
  if (pricedFor) {
    const { data: shipping, error: shippingError } = await supabase
      .from("order_shipping")
      .select("name, phone, street1, street2, city, state, postcode, country, shipping_level")
      .eq("order_id", orderId)
      .maybeSingle();
    if (shippingError) throw new Error(shippingError.message);
    const stored = shipping
      ? shippingFingerprint({
          address: shipping,
          level: shipping.shipping_level ?? "",
          quantity: claimed.quantity,
        })
      : null;
    if (stored !== pricedFor) {
      await markNeedsReview(orderId, AMOUNT_MISMATCH_REASON);
      await alertOps("A paid order's delivery details do not match what was priced", {
        order: orderId,
        paymentIntent: paymentIntent.id,
        note: "The address, delivery speed or copies on the order are not the ones the payment was quoted for. Check the order, settle any difference, then POST /api/admin/orders/<id>/resubmit with the cron secret (add ?force=amount once settled).",
      });
      return;
    }
  }

  // The print job first. Everything after it is a courtesy by comparison, and
  // it used to run ahead of this: a slow mail or analytics call could use up
  // the function's time and leave a paid order with no print job.
  let printError: unknown = null;
  try {
    await sendToPrint(orderId, claimed);
  } catch (error) {
    // Kept until the customer has been told their payment landed. Rethrown
    // below so Stripe's log shows the failure; the claim above means a retry
    // cannot print or send anything twice.
    printError = error;
    console.error("[ourTailTales] Fulfilment failed after payment", orderId, error);
  }

  // Claiming the row is what makes this run once, so the confirmation cannot
  // be duplicated by a webhook retry. Awaited, because a function that has
  // answered may be frozen before an unawaited send leaves, but each step is
  // cut off rather than waited on for ever.
  const distinctId = paymentIntent.metadata?.posthogDistinctId || orderId;
  // The tax the customer has just paid, put on Stripe's tax records. After
  // the print job, because it is bookkeeping and the book is not.
  if (claimed.tax_calculation_id) {
    await quietly("Sales tax record", async () => {
      const transactionId = await recordSalesTax({
        orderId,
        calculationId: claimed.tax_calculation_id,
      });
      if (!transactionId) return;
      const { error } = await supabase
        .from("orders")
        .update({ tax_transaction_id: transactionId })
        .eq("id", orderId);
      if (error) throw new Error(error.message);
    });
  }
  await quietly("Order confirmation email", () => confirmByEmail(orderId), 10_000);
  // The clean PDF comes with the hardcover.
  await quietly("Included PDF unlock", () =>
    includeDigitalCopy({
      draftId: claimed.draft_id,
      paymentIntentId: paymentIntent.id,
      chapterCount: claimed.chapter_count,
    }),
  );
  await quietly(
    "payment_completed capture",
    () =>
      captureServerEvent(distinctId, "payment_completed", {
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency,
        video_memory_count: Number(claimed.selected_video_count ?? 0),
      }),
    4_000,
  );
  // The one conversion event, whatever was bought, so a single funnel
  // (book_created → order_completed) covers both products.
  await quietly(
    "order_completed capture",
    () =>
      captureServerEvent(distinctId, "order_completed", {
        product: "hardcover",
        revenue: paymentIntent.amount / 100,
        currency: paymentIntent.currency,
        order_id: orderId,
      }),
    4_000,
  );

  if (printError) throw printError;
}

/**
 * Freezes a claimed order's files and sends it to print, or queues its Video
 * Memories for archival. Every expected failure ends as a hold on the order.
 */
async function sendToPrint(
  orderId: string,
  claimed: {
    archival_consent_at: string | null;
    book_snapshot: unknown;
  },
): Promise<void> {
  const supabase = supabaseAdmin();

  // Before anything else reads them. The signed upload URLs the customer used
  // are still live, so from here on we print from a copy they cannot reach.
  let frozen = false;
  try {
    frozen = await freezePrintFiles(orderId);
  } catch (error) {
    console.error("[ourTailTales] Could not freeze print files", orderId, error);
  }
  if (!frozen) {
    await markNeedsReview(orderId, "Print files were missing at payment time.");
    return;
  }

  const revision = claimed.book_snapshot as FrozenBookRevision | null;
  const videos = revision ? videosEligibleForArchival(revision) : [];

  // The frozen file, counted. With Video Memories the interior is rebuilt by
  // our own server before it prints, so only the browser's file is checked.
  if (videos.length === 0) {
    let verdict: Awaited<ReturnType<typeof checkFrozenInterior>>;
    try {
      verdict = await checkFrozenInterior(orderId);
    } catch (error) {
      console.error("[ourTailTales] Could not check the print file", orderId, error);
      verdict = { ok: false, pages: null, detail: "The print file could not be checked." };
    }
    if (!verdict.ok) {
      await markNeedsReview(orderId, PRINT_FILE_MISMATCH_REASON);
      await alertOps("A paid order's print file does not match the order", {
        order: orderId,
        detail: verdict.detail,
        note: "Look at the interior file. If it is right, POST /api/admin/orders/<id>/resubmit with the cron secret to print it. If not, refund the order.",
      });
      return;
    }
  }

  if (videos.length === 0) {
    try {
      await submitPaidOrderToLulu(orderId);
    } catch (error) {
      console.error("[ourTailTales] Lulu submission failed", orderId, error);
      await markNeedsReview(
        orderId,
        error instanceof Error ? error.message : "Lulu submission failed.",
      );
    }
    return;
  }

  if (!claimed.archival_consent_at) {
    await markNeedsReview(orderId, "Video Memory consent was missing.");
    return;
  }

  // The work first, the flag that says the work exists second.
  //
  // The other way round is how an order ends up paid, marked as awaiting
  // archival, and carrying no archival work at all: supabase-js returns its
  // errors rather than throwing them, so a failed insert here used to pass
  // silently, and a webhook retry could not put it right because the claim
  // above had already moved the row out of `pending_payment`. Nothing sweeps
  // that state. The money is taken and no book is ever made.
  for (const video of videos) {
    const { error: queueError } = await supabase
      .from("order_video_memories")
      .upsert(
        {
          order_id: orderId,
          video_asset_id: video.videoAssetId,
          processed_path: video.processedPath,
          processed_bytes: video.processedBytes,
          content_sha256: video.contentSha256,
          duration_ms: video.durationMs,
          width: video.width,
          height: video.height,
          status: "pending",
        },
        { onConflict: "order_id,video_asset_id" },
      );

    if (queueError) {
      console.error("[ourTailTales] Could not queue a Video Memory", orderId, queueError);
      await markNeedsReview(orderId, "Video Memory work could not be queued.");
      return;
    }
  }

  const { error: stageError } = await supabase
    .from("orders")
    .update({ fulfillment_stage: "pending_archive" })
    .eq("id", orderId);

  if (stageError) {
    console.error("[ourTailTales] Could not stage for archival", orderId, stageError);
    await markNeedsReview(orderId, "The order could not be staged for archival.");
  }
}
