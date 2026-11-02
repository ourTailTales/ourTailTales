import { sendReviewRequestEmail } from "@/lib/email/send";
import {
  REVIEWABLE_STATUSES,
  oldestSubmittedToConsider,
  selectForReviewRequest,
  type ReviewCandidate,
} from "@/lib/review/request";
import { isMissingColumnError } from "@/lib/supabase/missing-column";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * The daily review ask: one email per order, about five days after the book
 * should have reached its door (see `lib/review/request.ts` for the timing).
 *
 * `orders.review_requested_at` is what makes it once. The order is claimed
 * by setting it before the mail goes, guarded on it still being empty, so
 * two overlapping runs cannot both send; a send that fails clears it again
 * so tomorrow's run tries once more.
 *
 * Safe to deploy before its migration
 * (`20261102090000_order_review_requested_at.sql`): while the column is
 * missing, the job logs that and does nothing.
 */

export const REVIEW_REQUEST_COLUMN = "review_requested_at";

/** Most asks one run makes. Keeps a run inside its time budget. */
const BATCH = 40;

export async function sendReviewRequests(
  deadline: number = Number.POSITIVE_INFINITY,
  now: () => Date = () => new Date(),
): Promise<Record<string, unknown>> {
  const supabase = supabaseAdmin();
  const startedAt = now();

  const { data, error } = await supabase
    .from("orders")
    .select(`id, email, pet_name, status, submitted_at, ${REVIEW_REQUEST_COLUMN}`)
    .in("status", [...REVIEWABLE_STATUSES])
    .is(REVIEW_REQUEST_COLUMN, null)
    .gte("submitted_at", oldestSubmittedToConsider(startedAt).toISOString())
    .order("submitted_at", { ascending: true })
    .limit(200);

  if (isMissingColumnError(error, REVIEW_REQUEST_COLUMN)) {
    console.info(
      `[ourTailTales] Review requests skipped: orders.${REVIEW_REQUEST_COLUMN} does not exist yet. Apply the migration to turn them on.`,
    );
    return { skipped: "column missing", asked: 0 };
  }
  if (error) throw new Error((error as { message?: string }).message ?? "orders query failed");

  const due = selectForReviewRequest((data ?? []) as ReviewCandidate[], startedAt).slice(0, BATCH);

  let asked = 0;
  let failed = 0;
  for (const order of due) {
    if (Date.now() > deadline) break;

    const claimedAt = now().toISOString();
    const { data: claimed, error: claimError } = await supabase
      .from("orders")
      .update({ [REVIEW_REQUEST_COLUMN]: claimedAt })
      .eq("id", order.id)
      .is(REVIEW_REQUEST_COLUMN, null)
      .select("id")
      .maybeSingle();
    if (claimError) throw new Error((claimError as { message?: string }).message ?? "claim failed");
    // Another run got there first.
    if (!claimed) continue;

    const sent = await sendReviewRequestEmail({ to: order.email!, petName: order.pet_name ?? "" });
    if (sent.sent) {
      asked += 1;
      continue;
    }

    failed += 1;
    console.error("[ourTailTales] Review request not sent", order.id, sent.reason);
    // Let tomorrow try again, within the window.
    await supabase
      .from("orders")
      .update({ [REVIEW_REQUEST_COLUMN]: null })
      .eq("id", order.id)
      .eq(REVIEW_REQUEST_COLUMN, claimedAt);
  }

  return { due: due.length, asked, failed };
}
