import type Stripe from "stripe";

import { authorizeCron } from "@/lib/cron/auth";
import { routeError } from "@/lib/env";
import { fetchPrintJob } from "@/lib/lulu/client";
import { expectedOrderAmount } from "@/lib/order/amount";
import { paymentRefusal } from "@/lib/order/payment-refusal";
import { markNeedsReview, submitPaidOrderToLulu } from "@/lib/order/submit-print";
import { stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Lulu statuses after which a job will never print, so a new one is needed. */
const DEAD_JOB_STATUSES = new Set(["REJECTED", "ERROR", "CANCELED"]);

/**
 * Prints a held order again after the printer gave up on its first job.
 *
 * `resubmit` refuses an order that already has a print job, and with reason:
 * the job may be on its way. But a job Lulu rejected, cancelled or errored on
 * will never print, and the order had no way forward. Clearing the job id by
 * hand did not help either, because submission asks Lulu for a job under the
 * order id first and would have adopted the dead one straight back. This is
 * also how a free reprint of a damaged book is sent.
 *
 *   curl -X POST https://www.ourtailtales.com/api/admin/orders/<id>/reprint \
 *     -H "Authorization: Bearer $CRON_SECRET"
 *
 * The old job is asked about at Lulu, not taken from our row, and must be
 * dead (`?damaged=1` skips that check, for a book that was delivered damaged
 * and needs a replacement). The payment is asked about at Stripe, as resubmit
 * does: a refunded or disputed order is never printed. The new job is filed
 * under `<order id>-r-<old job id>`, which is stable for each attempt, so
 * calling this twice for the same dead job cannot print twice.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const unauthorized = authorizeCron(request);
  if (unauthorized) return unauthorized;

  try {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }
    const damaged = new URL(request.url).searchParams.get("damaged") === "1";

    const supabase = supabaseAdmin();
    const { data: order, error } = await supabase
      .from("orders")
      .select(
        "id, status, paid_at, lulu_print_job_id, stripe_payment_intent_id, book_price, credit_price, quantity, shipping_price, tax_price, video_memory_total_cents, selected_video_count, interior_path, cover_path",
      )
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) return Response.json({ error: "Unknown order." }, { status: 404 });

    if (!order.paid_at || !order.stripe_payment_intent_id) {
      return Response.json({ error: "This order was never paid for." }, { status: 409 });
    }
    if (!order.lulu_print_job_id) {
      return Response.json(
        { error: "This order has no print job. Use /resubmit instead." },
        { status: 409 },
      );
    }
    if (Number(order.selected_video_count ?? 0) > 0) {
      return Response.json(
        { error: "Orders with Video Memories cannot be reprinted from here." },
        { status: 409 },
      );
    }
    const reprintable = damaged
      ? ["needs_review", "shipped", "delivered"]
      : ["needs_review"];
    if (!reprintable.includes(order.status)) {
      return Response.json(
        { error: `An order that is ${order.status} cannot be reprinted.` },
        { status: 409 },
      );
    }
    if (!order.interior_path || !order.cover_path) {
      return Response.json(
        { error: "The print files for this order are gone." },
        { status: 409 },
      );
    }

    const oldJobId = order.lulu_print_job_id;
    let oldStatus: string | undefined;
    try {
      oldStatus = (await fetchPrintJob(oldJobId)).status?.name;
    } catch (luluError) {
      console.error("[ourTailTales] Could not read the old print job", oldJobId, luluError);
      return Response.json(
        { error: "The old print job could not be checked with Lulu. Nothing was sent." },
        { status: 502 },
      );
    }
    if (!damaged && !DEAD_JOB_STATUSES.has(oldStatus ?? "")) {
      return Response.json(
        {
          error: `The old print job is ${oldStatus ?? "unknown"}, not rejected, errored or cancelled. It may still print. Use /release, or add ?damaged=1 for a replacement copy.`,
        },
        { status: 409 },
      );
    }

    let intent: Stripe.PaymentIntent;
    try {
      intent = await stripeClient().paymentIntents.retrieve(
        order.stripe_payment_intent_id,
        { expand: ["latest_charge"] },
      );
    } catch (stripeError) {
      console.error("[ourTailTales] Could not read the payment for", id, stripeError);
      return Response.json(
        { error: "The payment could not be checked with Stripe. Nothing was sent to print." },
        { status: 502 },
      );
    }
    // The amount was settled when the order first printed; only a refund or
    // a dispute stops a reprint.
    const refusal = paymentRefusal(intent, expectedOrderAmount(order), true);
    if (refusal) {
      return Response.json({ error: refusal, paymentIntent: intent.id }, { status: 409 });
    }

    // Conditional on the job and status just checked, so two operators, or a
    // refund landing now, cannot both win.
    const { data: reopened, error: reopenError } = await supabase
      .from("orders")
      .update({
        status: "paid",
        lulu_print_job_id: null,
        lulu_status: null,
        lulu_status_message: `Reprint of Lulu job ${oldJobId} (${oldStatus ?? "unknown"})`,
        review_reason: null,
      })
      .eq("id", id)
      .eq("status", order.status)
      .eq("lulu_print_job_id", oldJobId)
      .select("id");
    if (reopenError) throw new Error(reopenError.message);
    if (!reopened || reopened.length === 0) {
      return Response.json(
        { error: "This order changed while it was being checked. Look at it again before retrying." },
        { status: 409 },
      );
    }

    try {
      await submitPaidOrderToLulu(id, { externalId: `${id}-r-${oldJobId}` });
    } catch (submitError) {
      await markNeedsReview(
        id,
        submitError instanceof Error ? submitError.message : "Lulu submission failed.",
      );
      return Response.json(
        { ok: false, error: "The printer refused the reprint. It is back in review." },
        { status: 502 },
      );
    }

    const { data: after } = await supabase
      .from("orders")
      .select("status, lulu_print_job_id, review_reason")
      .eq("id", id)
      .maybeSingle();

    return Response.json({
      ok: Boolean(after?.lulu_print_job_id),
      status: after?.status ?? null,
      printJob: after?.lulu_print_job_id ?? null,
      replaced: oldJobId,
      ...(after?.lulu_print_job_id ? {} : { heldBecause: after?.review_reason ?? null }),
    });
  } catch (error) {
    return routeError(error, "The order could not be reprinted.");
  }
}
