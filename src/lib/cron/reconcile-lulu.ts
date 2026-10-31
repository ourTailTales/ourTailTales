import type Stripe from "stripe";

import { grantDigitalAccess } from "@/lib/drafts/grant-digital";
import { fulfillPaidIntent } from "@/lib/order/fulfill-payment";
import { markNeedsReview } from "@/lib/order/submit-print";
import {
  fetchPrintJob,
  findPrintJobByExternalId,
  isMissingPrintJobError,
  mapLuluStatus,
  trackingUrlsOf,
} from "@/lib/lulu/client";
import { sendShippingNotificationEmail } from "@/lib/email/send";
import { alertOps } from "@/lib/ops/alert";
import { stripeClient } from "@/lib/stripe";
import { isMissingColumnError } from "@/lib/supabase/missing-column";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Reconcile payments and print jobs whose webhooks were missed.
 *
 * Two kinds of thing are put right here, in this order:
 *
 * 1. Payments Stripe took that we never heard about. Both products were
 *    fulfilled only by Stripe's webhook, so a missed one (a wrong signing
 *    secret, an endpoint missing the event, Deployment Protection in front of
 *    it, every retry failing) left a customer charged with nothing delivered,
 *    and the nightly cleanup later deleted the files the book was made from.
 *    These run first, before any cleanup, for that reason.
 * 2. Print jobs: orders still paid, submitted or in production are asked
 *    about at Lulu (a paid order without a job id is looked up by its
 *    external id first, and never resubmitted automatically).
 */

const OPEN_STATUSES = ["paid", "submitted", "production"] as const;

/**
 * How long a Video Memory order may sit part-archived before somebody is told.
 *
 * Measured in days rather than hours, because archival is genuinely slow: the
 * dispatcher runs once a day and takes one video per run, so an order with
 * five videos legitimately takes the better part of a week. A threshold of
 * hours does not describe a stalled order, it describes every order.
 */
const ARCHIVE_STALL_DAYS = 10;

/** Lulu calls and mail are not free, and this runs ahead of the work that
 *  actually moves books. Both passes stay small on purpose. */
const SIDE_PASS_LIMIT = 5;

/**
 * A paid order with no print job is only stuck once its own webhook has had
 * time to finish. Without this, an order paid seconds before the run was
 * flagged and alerted on while it was being submitted.
 */
const PAID_GRACE_MS = 15 * 60 * 1000;

/** A job Lulu could not charge for sits in UNPAID. Longer than this is a problem. */
const UNPAID_ALERT_MS = 12 * 60 * 60 * 1000;

/** How far back unconfirmed payments are looked for. Stripe retries for three days. */
const PAYMENT_LOOKBACK_MS = 4 * 24 * 60 * 60 * 1000;

/** The same, for paid Checkout sessions: digital purchases. */
const SESSION_LOOKBACK_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Default time budget when no deadline is given: the second cron entry and
 * manual runs, whose route allows 300 seconds.
 */
const DEFAULT_BUDGET_MS = 240_000;

/**
 * Extracted from the route handler so the daily dispatcher can call it
 * directly, without a second HTTP hop or a second cold start.
 *
 * Runs to `deadline` (epoch ms) and stops starting new work after it. The
 * daily dispatcher only checked its budget between jobs, so a reconcile that
 * ran long was killed mid-way at the function's limit and took every job
 * after it down too.
 */
export async function reconcileLulu(
  options: { deadline?: number } = {},
): Promise<Record<string, unknown>> {
  const deadline = options.deadline ?? Date.now() + DEFAULT_BUDGET_MS;
  const outOfTime = (): boolean => Date.now() > deadline;
  const supabase = supabaseAdmin();

  const recoveredHardcover = await sweepUnconfirmedHardcoverPayments(supabase, outOfTime);
  const recoveredDigital = outOfTime() ? 0 : await sweepUnconfirmedDigitalPayments(outOfTime);

  // Oldest check first, so every open order gets its turn across nights.
  let rotation = true;
  let { data: orders, error } = await supabase
    .from("orders")
    .select(
      "id, status, email, pet_name, lulu_print_job_id, lulu_status, review_reason, fulfillment_stage, selected_video_count, paid_at, submitted_at",
    )
    .in("status", [...OPEN_STATUSES])
    .order("lulu_checked_at", { ascending: true, nullsFirst: true })
    .limit(50);
  if (isMissingColumnError(error, "lulu_checked_at")) {
    console.error(
      "[ourTailTales] orders.lulu_checked_at is missing; apply supabase/migrations/20261026090000_order_reconcile_rotation.sql",
    );
    rotation = false;
    ({ data: orders, error } = await supabase
      .from("orders")
      .select(
        "id, status, email, pet_name, lulu_print_job_id, lulu_status, review_reason, fulfillment_stage, selected_video_count, paid_at, submitted_at",
      )
      .in("status", [...OPEN_STATUSES])
      .order("created_at", { ascending: true })
      .limit(50));
  }

  if (error) throw new Error(error.message);

  let checked = 0;
  let updated = 0;
  let needsReview = 0;

  let unpaidAtPrinter = 0;

  for (const order of orders ?? []) {
    if (outOfTime()) break;
    checked += 1;
    if (rotation) {
      // Before the work, so an order that fails every night still moves to
      // the back of the queue instead of being first again tomorrow.
      await supabase
        .from("orders")
        .update({ lulu_checked_at: new Date().toISOString() })
        .eq("id", order.id)
        .then(
          () => undefined,
          () => undefined,
        );
    }

    try {
      // What the row said when it was read, kept in step with the one write
      // this loop makes ahead of the status update. Every later write is
      // conditional on it, so anything that moved the order in the meantime
      // (the printer's webhook, a refund, a person) wins.
      let knownStatus: string = order.status;

      let printJob = order.lulu_print_job_id
        ? await fetchPrintJob(order.lulu_print_job_id)
        : null;

      if (!printJob) {
        printJob = await findPrintJobByExternalId(order.id);
        if (printJob) {
          const { data: adoptedRows, error: adoptError } = await supabase
            .from("orders")
            .update({
              lulu_print_job_id: String(printJob.id),
              status: "submitted",
              submitted_at: new Date().toISOString(),
            })
            .eq("id", order.id)
            .eq("status", knownStatus)
            .is("lulu_print_job_id", null)
            .select("id");
          if (adoptError) throw new Error(adoptError.message);
          // Somebody else got to this order first. Leave it to them.
          if (!adoptedRows || adoptedRows.length === 0) continue;
          knownStatus = "submitted";
          updated += 1;
        } else if (order.status === "paid") {
          // Still within its own webhook's reach: leave it to finish.
          const paidAt = order.paid_at ? Date.parse(order.paid_at) : 0;
          if (Date.now() - paidAt < PAID_GRACE_MS) continue;

          const awaitingArchive =
            Number(order.selected_video_count ?? 0) > 0 &&
            ["pending_archive", "archiving", "preparing_print"].includes(
              order.fulfillment_stage ?? "",
            );
          if (awaitingArchive) continue;

          // Paid but no Lulu job found — do not resubmit automatically.
          console.error(
            "[ourTailTales] Paid order missing Lulu job; needs review",
            order.id,
          );
          const { error: holdError } = await supabase
            .from("orders")
            .update({
              status: "needs_review",
              review_reason:
                order.review_reason ??
                "Payment succeeded but no Lulu print job was found. Manual review required.",
            })
            .eq("id", order.id)
            .eq("status", "paid");
          await alertOps("A paid order has no print job", {
            order: order.id,
            note: holdError
              ? `The hold could NOT be written to the order: ${holdError.message}`
              : "Check it, then POST /api/admin/orders/<id>/resubmit with the cron secret.",
          });
          if (holdError) throw new Error(holdError.message);
          needsReview += 1;
          continue;
        } else {
          continue;
        }
      }

      const luluStatus = printJob.status?.name;
      if (!luluStatus) continue;

      const mapped = mapLuluStatus(luluStatus);
      if (!mapped) continue;

      // Lulu could not take payment for the job (the card on file failed or
      // there is none). Nothing prints until somebody pays, and nothing else
      // says so.
      if (luluStatus === "UNPAID") {
        const since = order.submitted_at ? Date.parse(order.submitted_at) : 0;
        if (Date.now() - since > UNPAID_ALERT_MS) {
          unpaidAtPrinter += 1;
          await alertOps("A print job is waiting for payment at Lulu", {
            order: order.id,
            printJob: String(printJob.id),
            note: "Lulu could not charge the card on file. Pay the job in the Lulu developer portal, or fix the card.",
          });
        }
      }

      // As in the printer's webhook: a rejection, an error at the press or a
      // cancellation from Lulu's side all stop a book that has been paid for,
      // and none of them refunds anybody, so each is a hold for a person.
      const stopped = mapped === "rejected" || mapped === "canceled";
      const nextStatus = stopped ? "needs_review" : mapped;
      const update: Record<string, unknown> = {
        status: nextStatus,
        lulu_status: luluStatus,
        lulu_status_message: printJob.status?.message ?? null,
      };

      const trackingUrls = trackingUrlsOf(printJob);
      if (trackingUrls.length > 0) {
        update.tracking_urls = trackingUrls;
      }

      if (stopped) {
        update.review_reason =
          mapped === "rejected"
            ? "The printer found a problem with this book. We are looking at it and will be in touch."
            : "The printer cancelled this book. We are looking at it and will be in touch.";
      }

      // Conditional on the status read above. The printer's webhook may have
      // moved this order since, in which case it has already sent the shipped
      // email, and a hold placed while this run was in flight must not be
      // overwritten by what the printer said a moment earlier.
      const { data: applied, error: updateError } = await supabase
        .from("orders")
        .update(update)
        .eq("id", order.id)
        .eq("status", knownStatus)
        .select("id");

      if (updateError) throw new Error(updateError.message);
      if (!applied || applied.length === 0) continue;
      if (nextStatus !== order.status) updated += 1;

      if (stopped) {
        console.error(
          `[ourTailTales] Reconcile: Lulu ${luluStatus}`,
          order.id,
          printJob.status?.message,
        );
        needsReview += 1;
        await alertOps(`The printer reported ${luluStatus} on a paid order`, {
          order: order.id,
          reason: printJob.status?.message ?? "no reason given",
          note: "The order is held. Fix the cause and reprint with POST /api/admin/orders/<id>/reprint, or refund it.",
        });
      }

      // The shipped email used to be sent only from the printer's webhook. If
      // that webhook was missed, or this job got here first, nobody was told
      // their book was on its way. Sent only when the write above actually
      // moved the row, which is what makes it fire once: the webhook's own
      // update is conditional the same way, so only one of the two can win.
      if (nextStatus === "shipped" && order.email) {
        const sent = await sendShippingNotificationEmail({
          to: order.email,
          petName: order.pet_name ?? "",
          orderId: order.id,
          trackingUrl: trackingUrls[0] ?? null,
        });
        if (!sent.sent) {
          await alertOps("A shipped email was not delivered", {
            order: order.id,
            reason: sent.reason,
          });
        }
      }
    } catch (jobError) {
      console.error(
        "[ourTailTales] Reconcile failed for order",
        order.id,
        jobError,
      );
      // A job the printer no longer knows will never answer differently. Left
      // alone it failed here every night for good while the customer's page
      // went on saying "Sent to the printer".
      //
      // Only when the printer itself said so: a 404 for this order's own print
      // job. Matching on the text of the message also caught a failed sign-in
      // and 404s from other calls, which on a bad night would have put every
      // open order on hold at once.
      if (isMissingPrintJobError(jobError, order.lulu_print_job_id)) {
        try {
          await markNeedsReview(
            order.id,
            "The printer has no record of this print job. It is being checked by hand.",
          );
          needsReview += 1;
        } catch (holdError) {
          // Already alerted and logged. One order must not stop the rest.
          console.error("[ourTailTales] Could not hold a lost job", order.id, holdError);
        }
      }
    }
  }

  const adopted = outOfTime() ? 0 : await adoptLostJobs(supabase);
  const stalled = outOfTime() ? 0 : await flagStalledArchives(supabase);

  return {
    recoveredHardcover,
    recoveredDigital,
    checked,
    updated,
    needsReview,
    unpaidAtPrinter,
    adopted,
    stalled,
    outOfTime: outOfTime(),
  };
}

/**
 * Hardcover payments Stripe took that never reached us.
 *
 * An order moves out of `pending_payment` only when its payment's webhook
 * arrives. The payments are listed from Stripe, not the orders from here:
 * asking about the newest few unpaid orders let abandoned payment pages (and
 * orders left over from test mode, whose payments the live key cannot even
 * read) crowd an older real payment out of the window for good. Every
 * succeeded payment in the lookback that names an order still waiting for it
 * is fulfilled exactly as the webhook would have done it: the claim on
 * `pending_payment` means a webhook landing at the same moment cannot fulfil
 * it twice.
 */
async function sweepUnconfirmedHardcoverPayments(
  supabase: ReturnType<typeof supabaseAdmin>,
  outOfTime: () => boolean,
): Promise<number> {
  const succeeded: Stripe.PaymentIntent[] = [];
  try {
    const created = { gte: Math.floor((Date.now() - PAYMENT_LOOKBACK_MS) / 1000) };
    for await (const intent of stripeClient().paymentIntents.list({
      created,
      limit: 100,
    }) as AsyncIterable<Stripe.PaymentIntent>) {
      if (outOfTime()) break;
      // PDF purchases are Checkout sessions and carry no order; the sweep
      // below looks after those.
      if (intent.status === "succeeded" && intent.metadata?.orderId) succeeded.push(intent);
    }
  } catch (listError) {
    console.error("[ourTailTales] Could not list recent payments", listError);
    return 0;
  }
  if (succeeded.length === 0) return 0;

  const { data: waiting, error } = await supabase
    .from("orders")
    .select("id")
    .eq("status", "pending_payment")
    .in(
      "id",
      [...new Set(succeeded.map((intent) => intent.metadata.orderId))],
    );
  if (error) {
    console.error("[ourTailTales] Could not look for unconfirmed payments", error);
    return 0;
  }
  const unpaid = new Set((waiting ?? []).map((order: { id: string }) => order.id));

  let recovered = 0;
  for (const intent of succeeded) {
    if (outOfTime()) break;
    const orderId = intent.metadata.orderId;
    if (!unpaid.has(orderId)) continue;
    // Two succeeded payments for one order are the webhook's to sort out
    // (the second is spotted there as a payment for a paid order).
    unpaid.delete(orderId);
    try {
      await fulfillPaidIntent(intent);
      recovered += 1;
      await alertOps("Fulfilled a paid order whose payment webhook never arrived", {
        order: orderId,
        paymentIntent: intent.id,
        note: "Check the Stripe webhook endpoint: its secret, its events, and that nothing blocks it.",
      });
    } catch (sweepError) {
      console.error("[ourTailTales] Could not recover a payment", orderId, sweepError);
    }
  }
  return recovered;
}

/**
 * Paid PDF checkouts that never released the PDF.
 *
 * Every Checkout session this shop opens is a PDF purchase. Each paid one
 * from the last couple of days is handed to `grantDigitalAccess`, which is a
 * no-op for one already released, so only a purchase whose webhook was missed
 * (and whose buyer never came back to the book page) is changed here.
 */
async function sweepUnconfirmedDigitalPayments(outOfTime: () => boolean): Promise<number> {
  let recovered = 0;
  try {
    const created = { gte: Math.floor((Date.now() - SESSION_LOOKBACK_MS) / 1000) };
    for await (const session of stripeClient().checkout.sessions.list({
      created,
      status: "complete",
      limit: 100,
    }) as AsyncIterable<Stripe.Checkout.Session>) {
      if (outOfTime()) break;
      if (session.payment_status !== "paid" || !session.metadata?.draftId) continue;
      try {
        if ((await grantDigitalAccess(session)) === "granted") {
          recovered += 1;
          await alertOps("Released a paid PDF whose webhook never arrived", {
            draft: session.metadata.draftId,
            session: session.id,
            note: "Check the Stripe webhook endpoint: its secret, its events, and that nothing blocks it.",
          });
        }
      } catch (grantError) {
        console.error("[ourTailTales] Could not recover a PDF purchase", session.id, grantError);
      }
    }
  } catch (listError) {
    console.error("[ourTailTales] Could not list recent PDF checkouts", listError);
  }
  return recovered;
}

/**
 * Finds print jobs that exist at Lulu but that we lost the receipt for.
 *
 * A POST that succeeds while its response is lost leaves the order flagged
 * for review with no job id, and `needs_review` is not one of the statuses
 * the sweep above looks at, so nothing ever went back for it. The job sat at
 * Lulu, invisible, until a human "retried" it and printed a second book.
 *
 * Its own small query rather than another status in the sweep: orders stay in
 * `needs_review` until a person moves them, so letting them into the main
 * oldest-first query would eventually fill every page of it and starve the
 * orders that are actually moving.
 *
 * Newest first, and only a handful, which means this is a safety net for a
 * receipt lost recently rather than an exhaustive search. An older one is not
 * silently abandoned: `markNeedsReview` mails a person the moment it happens,
 * which is the part that was missing. `review_reason` is left alone here so
 * adoption cannot wipe a note somebody wrote on the order.
 */
async function adoptLostJobs(
  supabase: ReturnType<typeof supabaseAdmin>,
): Promise<number> {
  const { data: orders, error: readError } = await supabase
    .from("orders")
    .select("id")
    .eq("status", "needs_review")
    .is("lulu_print_job_id", null)
    .not("paid_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(SIDE_PASS_LIMIT);
  if (readError) {
    console.error("[ourTailTales] Could not look for lost print jobs", readError);
    return 0;
  }

  let adopted = 0;
  for (const order of orders ?? []) {
    try {
      const printJob = await findPrintJobByExternalId(order.id);
      if (!printJob) continue;
      const { error } = await supabase
        .from("orders")
        .update({
          lulu_print_job_id: String(printJob.id),
          lulu_status: printJob.status?.name ?? null,
          status: "submitted",
          submitted_at: new Date().toISOString(),
        })
        .eq("id", order.id)
        .is("lulu_print_job_id", null);
      if (error) throw new Error(error.message);
      adopted += 1;
      await alertOps("Adopted a Lulu job we had lost the receipt for", {
        order: order.id,
        printJob: String(printJob.id),
      });
    } catch (jobError) {
      console.error("[ourTailTales] Could not adopt a lost job", order.id, jobError);
    }
  }
  return adopted;
}

/**
 * Notices a paid Video Memory order whose archival has stopped.
 *
 * `VIDEO_MEMORIES_STUCK_CUSTOMER` is rendered by the order page and nothing
 * in the codebase ever set it, so the one state the page was written to
 * explain could not occur. Meanwhile the sweep above steps over these orders
 * on purpose, because awaiting archival is a legitimate place to be — for a
 * while.
 */
async function flagStalledArchives(
  supabase: ReturnType<typeof supabaseAdmin>,
): Promise<number> {
  const cutoff = new Date(
    Date.now() - ARCHIVE_STALL_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: stuck, error: readError } = await supabase
    .from("orders")
    .select("id, fulfillment_stage, paid_at")
    .eq("status", "paid")
    .lt("paid_at", cutoff)
    .in("fulfillment_stage", ["pending_archive", "archiving", "preparing_print"])
    .limit(SIDE_PASS_LIMIT);
  if (readError) {
    console.error("[ourTailTales] Could not look for stalled archives", readError);
    return 0;
  }

  if (!stuck || stuck.length === 0) return 0;

  // Deliberately no write.
  //
  // The obvious thing here is to set `needs_review`, which is what the order
  // page reads to explain a stuck order to the customer. It is also what
  // `mayStartArchival` and `maybeFinishOrders` both refuse to act on, so
  // marking a slow order as stuck is not an alert at all: it is a permanent
  // stop, applied by a watchdog, to the orders it was written to rescue. One
  // mail to a person who can look is the whole of the useful part.
  await alertOps(
    `${stuck.length} paid order(s) have stopped part way through archiving`,
    {
      orders: stuck.map((order) => order.id).join(", "),
      stages: stuck.map((order) => order.fulfillment_stage ?? "?").join(", "),
      oldestPaidAt: stuck[0]?.paid_at ?? "",
      note: `Still 'paid' and mid-archive after ${ARCHIVE_STALL_DAYS} days. Nothing has been changed on these orders.`,
    },
  );

  return stuck.length;
}
