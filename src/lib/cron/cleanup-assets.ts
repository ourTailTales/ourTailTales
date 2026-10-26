import { EXPIRED_CHECKOUT_REASON } from "@/lib/order/checkout-access";
import { alertOps } from "@/lib/ops/alert";
import { stripeClient } from "@/lib/stripe";
import { STORAGE_BUCKET, orderAssetPath, supabaseAdmin } from "@/lib/supabase/server";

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

const daysAgo = (days: number): string =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/**
 * Extracted from the route handler so the daily dispatcher can call it
 * directly, without a second HTTP hop or a second cold start.
 */
export async function cleanupAssets(): Promise<Record<string, unknown>> {
  const supabase = supabaseAdmin();

  const stale = (statuses: string[], days: number) =>
    supabase
      .from("orders")
      .select("id, status, interior_path, cover_path, stripe_payment_intent_id")
      .lt("created_at", daysAgo(days))
      .in("status", statuses)
      .or("interior_path.not.is.null,cover_path.not.is.null");

  const [unpaid, finished] = await Promise.all([
    stale(UNPAID_STATUSES, UNPAID_RETENTION_DAYS),
    stale(FINISHED_STATUSES, FINISHED_RETENTION_DAYS),
  ]);

  const error = unpaid.error ?? finished.error;
  if (error) throw new Error(error.message);

  // An unpaid order's payment is closed before its files go. Deleting them
  // used to leave the payment open: a payment page left in a tab could still
  // charge the card, and the order was then held with its print files gone
  // and no way to make them again, because the photographs never leave the
  // customer's browser.
  const closed = await closeUnpaidCheckouts(unpaid.data ?? []);
  const orders = [...closed, ...(finished.data ?? [])];

  // Every file an order can have, by name, not only the two the row points
  // at. Once an order is paid the row points at the frozen copies, so the
  // files the customer's browser uploaded were never removed and stayed for
  // good, photographs included. Removing a path that is not there is not an
  // error.
  const paths = [
    ...new Set(
      orders.flatMap((order) => [
        ...[order.interior_path, order.cover_path].filter(
          (path): path is string => typeof path === "string" && path.length > 0,
        ),
        orderAssetPath(order.id, "interior"),
        orderAssetPath(order.id, "cover"),
        orderAssetPath(order.id, "frozen-interior"),
        orderAssetPath(order.id, "frozen-cover"),
      ]),
    ),
  ];

  if (paths.length === 0) {
    return { deleted: 0, orders: 0 };
  }

  const { error: removeError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .remove(paths);

  if (removeError) throw new Error(removeError.message);

  const { error: clearError } = await supabase
    .from("orders")
    .update({ interior_path: null, cover_path: null })
    .in(
      "id",
      orders.map((order) => order.id),
    );

  if (clearError) throw new Error(clearError.message);

  return { deleted: paths.length, orders: orders.length };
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
 * Cancels each abandoned checkout's payment and closes the order, returning
 * the ones whose files may now be deleted.
 *
 * An order whose payment turns out to have gone through is kept, files and
 * all, and a person is told: the reconcile that runs before this job will
 * have tried to fulfil it, and if it is still unpaid here something is wrong.
 * An order whose payment cannot be read or cancelled is kept for another
 * night rather than guessed about.
 */
async function closeUnpaidCheckouts(orders: StaleOrder[]): Promise<StaleOrder[]> {
  const supabase = supabaseAdmin();
  const closable: StaleOrder[] = [];

  for (const order of orders) {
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
          continue;
        }
        if (CANCELLABLE_INTENT.has(intent.status)) {
          await stripeClient().paymentIntents.cancel(intent.id, {
            cancellation_reason: "abandoned",
          });
        } else if (intent.status !== "canceled") {
          continue;
        }
      } catch (stripeError) {
        console.error("[ourTailTales] Could not close an abandoned payment", order.id, stripeError);
        continue;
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
      continue;
    }
    // Paid in the moment between: leave it alone.
    if (!closedRows || closedRows.length === 0) continue;
    closable.push(order);
  }
  return closable;
}
