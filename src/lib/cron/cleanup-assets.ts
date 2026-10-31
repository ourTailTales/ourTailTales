import { EXPIRED_CHECKOUT_REASON } from "@/lib/order/checkout-access";
import { alertOps } from "@/lib/ops/alert";
import { readEnv } from "@/lib/env";
import { isLiveKey, stripeClient } from "@/lib/stripe";
import { removeOrderPrintFiles } from "@/lib/storage/print-store";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Daily cleanup of print files.
 *
 * Print PDFs are a means to an end, not an archive, but the end is later than
 * the day the book ships. A book that arrives damaged or misprinted is
 * reprinted free if we are told within 30 days of delivery, and a reprint
 * needs the files. So a finished order keeps them for 90 days from the day it
 * was placed. Printing and the slowest delivery can take about a month, and
 * the 30 days start at delivery, so 60 was not always enough. This is also
 * what the Privacy Policy says. An order nobody paid for keeps them a week.
 */

/** Abandoned checkouts: nothing was bought, so nothing is owed. */
const UNPAID_RETENTION_DAYS = 7;

/** Finished orders: long enough to honour the reprint promise. */
const FINISHED_RETENTION_DAYS = 90;

const UNPAID_STATUSES = ["pending_payment"];
const FINISHED_STATUSES = ["shipped", "delivered", "canceled"];

/*
 * Every other status (paid, submitted, production, needs_review, rejected) is
 * an order that may still need its files, and is never touched here.
 */

/**
 * The most orders of each kind looked at in one night, oldest first. Each
 * abandoned checkout costs two Stripe calls and an R2 listing, and the job
 * shares one function invocation with the rest of the daily run; whatever is
 * left over is the oldest work tomorrow.
 */
const BATCH = 50;

/** Used when called on its own (the manual route), without the daily run's deadline. */
const DEFAULT_BUDGET_MS = 45_000;

const daysAgo = (days: number): string =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/**
 * Extracted from the route handler so the daily dispatcher can call it
 * directly, without a second HTTP hop or a second cold start.
 *
 * Order by order: close it (if nobody paid), delete its files, clear its
 * paths, then the next. Clearing the paths only after every delete in the
 * batch had finished meant a run cut off part way left every order it had
 * already emptied still pointing at files, to be gone through again, and a
 * large batch never finished at all. It stops starting orders at `deadline`.
 */
export async function cleanupAssets(
  deadline: number = Date.now() + DEFAULT_BUDGET_MS,
): Promise<Record<string, unknown>> {
  const supabase = supabaseAdmin();

  const stale = (statuses: string[], days: number) =>
    supabase
      .from("orders")
      .select("id, status, interior_path, cover_path, stripe_payment_intent_id")
      .lt("created_at", daysAgo(days))
      .in("status", statuses)
      .or("interior_path.not.is.null,cover_path.not.is.null")
      .order("created_at", { ascending: true })
      .limit(BATCH);

  const [unpaid, finished] = await Promise.all([
    stale(UNPAID_STATUSES, UNPAID_RETENTION_DAYS),
    stale(FINISHED_STATUSES, FINISHED_RETENTION_DAYS),
  ]);

  const error = unpaid.error ?? finished.error;
  if (error) throw new Error(error.message);

  const candidates: { order: StaleOrder; unpaid: boolean }[] = [
    ...((unpaid.data ?? []) as StaleOrder[]).map((order) => ({ order, unpaid: true })),
    ...((finished.data ?? []) as StaleOrder[]).map((order) => ({ order, unpaid: false })),
  ];

  let deleted = 0;
  let orders = 0;
  let outOfTime = false;
  for (const { order, unpaid: isUnpaid } of candidates) {
    if (Date.now() > deadline) {
      outOfTime = true;
      break;
    }
    // An unpaid order's payment is closed before its files go. Deleting them
    // used to leave the payment open: a payment page left in a tab could
    // still charge the card, and the order was then held with its print files
    // gone and no way to make them again, because the photographs never leave
    // the customer's browser.
    if (isUnpaid && !(await closeUnpaidCheckout(order))) continue;

    try {
      // Every file an order can have, by name, not only the two the row
      // points at, in Supabase Storage and in R2 (`print-store.ts`). Once an
      // order is paid the row points at the frozen copies, so the files the
      // customer's browser uploaded were never removed and stayed for good,
      // photographs included. Removing a path that is not there is not an
      // error.
      deleted += await removeOrderPrintFiles([
        { id: order.id, paths: [order.interior_path, order.cover_path] },
      ]);
      const { error: clearError } = await supabase
        .from("orders")
        .update({ interior_path: null, cover_path: null })
        .eq("id", order.id);
      if (clearError) throw new Error(clearError.message);
      orders += 1;
    } catch (removeError) {
      // One order's storage trouble must not keep the rest on disk.
      console.error("[ourTailTales] Could not remove an order's print files", order.id, removeError);
    }
  }

  return outOfTime ? { deleted, orders, outOfTime } : { deleted, orders };
}

type StaleOrder = {
  id: string;
  status: string;
  interior_path: string | null;
  cover_path: string | null;
  stripe_payment_intent_id: string | null;
};

/** Payment states in which nobody has been charged and the payment can be cancelled. */
const CANCELLABLE_INTENT = new Set([
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
]);

/**
 * Whether Stripe answered that this payment exists only in test mode, while
 * this server holds a live key.
 *
 * Production shares its database with preview and local runs, so it finds
 * orders opened on test keys. The live key cannot read their payments, and
 * those used to be kept "for another night" for ever, files and all. A
 * test-mode payment never moves real money, so there is nothing to protect.
 * Only this exact answer counts: any other failure to read a payment still
 * leaves the order alone.
 */
function isTestModePaymentSeenLive(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return (
    isLiveKey(readEnv("STRIPE_SECRET_KEY") ?? "") &&
    /similar object exists in test mode/i.test(message)
  );
}

/**
 * Cancels an abandoned checkout's payment and closes the order, returning
 * whether its files may now be deleted.
 *
 * An order whose payment turns out to have gone through is kept, files and
 * all, and a person is told: the reconcile that runs before this job will
 * have tried to fulfil it, and if it is still unpaid here something is wrong.
 * An order whose payment cannot be read or cancelled is kept for another
 * night rather than guessed about.
 */
async function closeUnpaidCheckout(order: StaleOrder): Promise<boolean> {
  const supabase = supabaseAdmin();

  if (order.stripe_payment_intent_id) {
    try {
      const intent = await stripeClient().paymentIntents.retrieve(
        order.stripe_payment_intent_id,
      );
      if (intent.status === "succeeded" || intent.status === "processing") {
        await alertOps("An unpaid order's payment has gone through", {
          order: order.id,
          paymentIntent: intent.id,
          status: intent.status,
          note: "Its files were kept. Check why the payment was never recorded.",
        });
        return false;
      }
      if (CANCELLABLE_INTENT.has(intent.status)) {
        await stripeClient().paymentIntents.cancel(intent.id, {
          cancellation_reason: "abandoned",
        });
      } else if (intent.status !== "canceled") {
        return false;
      }
    } catch (stripeError) {
      if (!isTestModePaymentSeenLive(stripeError)) {
        console.error("[ourTailTales] Could not close an abandoned payment", order.id, stripeError);
        return false;
      }
    }
  }

  const { data: closedRows, error } = await supabase
    .from("orders")
    .update({ status: "canceled", review_reason: EXPIRED_CHECKOUT_REASON })
    .eq("id", order.id)
    .eq("status", "pending_payment")
    .select("id");
  if (error) {
    console.error("[ourTailTales] Could not close an abandoned checkout", order.id, error);
    return false;
  }
  // Paid in the moment between: leave it alone.
  return Boolean(closedRows && closedRows.length > 0);
}
