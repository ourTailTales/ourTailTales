import type Stripe from "stripe";

import { bookUrl } from "@/lib/drafts/storage";
import { sendDigitalPurchaseEmail } from "@/lib/email/send";
import { DRAFT_PAYMENT_INTENT_COLUMN } from "@/lib/order/after-payment";
import { alertOps } from "@/lib/ops/alert";
import { captureServerEvent } from "@/lib/posthog-server";
import { stripeClient } from "@/lib/stripe";
import { isMissingColumnError } from "@/lib/supabase/missing-column";
import { supabaseAdmin } from "@/lib/supabase/server";

const PAYMENT_INTENT_COLUMN = DRAFT_PAYMENT_INTENT_COLUMN;

/** The database is missing supabase/migrations/20260927200000_draft_refund_tracking.sql. */
export async function alertMigrationPending(
  draftId?: string,
  paymentIntentId?: string | null,
): Promise<void> {
  await alertOps(`book_drafts.${PAYMENT_INTENT_COLUMN} is missing`, {
    draft: draftId,
    paymentIntent: paymentIntentId,
    note: "Apply supabase/migrations/20260927200000_draft_refund_tracking.sql. Until then, digital purchases are granted but a refund or dispute cannot revoke them.",
  });
}

/**
 * What a grant came to, for a caller that has a customer looking at it.
 *
 * - `granted`: this call released the clean PDF.
 * - `already`: it was released before, by this payment or the webhook.
 * - `held`: the payment went through and nothing was released. A person has
 *   been told why; the customer must be told to expect us.
 * - `unpaid`: the session has not been paid, so there is nothing to do.
 * - `reversed`: it was paid, then refunded in full or disputed. Nothing is
 *   released, and the buyer is not told the book is on its way.
 */
export type GrantOutcome = "granted" | "already" | "held" | "unpaid" | "reversed";

/**
 * Whether the money behind a paid session has gone back: refunded in full,
 * or disputed.
 *
 * A Checkout Session says `payment_status: "paid"` forever; a refund or a
 * chargeback never changes it. And the refund handler (`revokeDigitalAccess`)
 * reopens the very claim a grant makes, by setting `digital_purchased_at`
 * back to null. So without asking the payment itself, the book page (from
 * the success URL in the buyer's history) or the nightly reconcile would
 * release the PDF again after the refund took it back. The rule matches the
 * revoke's: a partial refund leaves the purchase standing.
 */
async function paymentTakenBack(paymentIntentId: string): Promise<boolean> {
  const intent = await stripeClient().paymentIntents.retrieve(paymentIntentId, {
    expand: ["latest_charge"],
  });
  const charge = intent.latest_charge;
  if (!charge || typeof charge === "string") return false;
  return (
    charge.disputed === true ||
    charge.refunded === true ||
    (charge.amount > 0 && charge.amount_refunded >= charge.amount)
  );
}

/**
 * Releases the clean PDF after a digital purchase.
 *
 * The only place that grant happens. It runs from the
 * `checkout.session.completed` webhook, from the book page when Stripe
 * redirects back before the webhook has landed (or when it never does), and
 * from the nightly reconcile. All three can race, so the write is a claim:
 * conditional on the draft not being bought yet, which makes every later run
 * a no-op. Clearing `expires_at` is what makes the book permanent, so the
 * expiry sweep will no longer touch it.
 */
export async function grantDigitalAccess(
  session: Stripe.Checkout.Session,
): Promise<GrantOutcome> {
  if (session.payment_status !== "paid") return "unpaid";

  const draftId = session.metadata?.draftId;
  if (!draftId) return "unpaid";

  const supabase = supabaseAdmin();

  // So a later refund or dispute — matched by this same id — has something
  // to revoke. Without it, a refunded digital purchase would keep its buyer's
  // access forever: there would be nothing to look the draft up by.
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);

  // Asked before the claim, and before the duplicate-payment path below: a
  // duplicate this code already refunded comes back through the reconcile for
  // two days and must not be "refunded" again (or reported as unrefundable
  // once Stripe's idempotency key has expired).
  if (paymentIntentId && (await paymentTakenBack(paymentIntentId))) return "reversed";

  // The length the session was opened for is kept in its metadata for the
  // record, but no longer limits the grant. The PDF is one flat price
  // (`DIGITAL_PRICE`), so a book that grew between checkout and payment has
  // still been paid for in full; holding it would hold a paid book for a
  // difference that does not exist.
  const paidChapters = Math.floor(Number(session.metadata?.chapterCount));

  // Conditional on not already being purchased, so a redelivered webhook
  // cannot re-grant or send a second confirmation. Conditional, too, on the
  // clean file still being there: the expiry sweep can delete it between the
  // checkout opening and the payment landing, and releasing a file that no
  // longer exists turned "yours to keep" into "this preview has expired".
  const claim = (withPaymentIntent: boolean) => {
    const query = supabase
      .from("book_drafts")
      .update({
        digital_purchased_at: new Date().toISOString(),
        ...(withPaymentIntent
          ? { [PAYMENT_INTENT_COLUMN]: paymentIntentId }
          : {}),
        watermarked: false,
        expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", draftId)
      .is("digital_purchased_at", null)
      .not("clean_pdf_storage_path", "is", null);
    return query.select("id, pet_name").maybeSingle();
  };

  let { data: claimed, error } = await claim(true);

  // The buyer has paid, so a database that is behind on migrations must not
  // stop the grant. PostgREST rejects the whole update before it runs, so the
  // retry is still the first and only write. The cost is that this purchase
  // has no link for a later refund to match.
  if (isMissingColumnError(error, PAYMENT_INTENT_COLUMN)) {
    await alertMigrationPending(draftId, paymentIntentId);
    ({ data: claimed, error } = await claim(false));
  }

  if (error) throw new Error(error.message);
  if (!claimed) {
    return explainMissedClaim(
      session,
      draftId,
      paymentIntentId,
      Number.isFinite(paidChapters) && paidChapters > 0 ? paidChapters : null,
    );
  }

  await captureServerEvent(
    session.metadata?.posthogDistinctId || draftId,
    "digital_purchase_completed",
    { amount: (session.amount_total ?? 0) / 100 },
  );
  await captureServerEvent(
    session.metadata?.posthogDistinctId || draftId,
    "order_completed",
    {
      product: "digital",
      revenue: (session.amount_total ?? 0) / 100,
      currency: session.currency ?? "usd",
      draft_id: draftId,
    },
  );

  const email = session.customer_details?.email ?? session.customer_email;
  const secret = session.metadata?.draftSecret;
  if (!email || !secret) return "granted";

  try {
    const result = await sendDigitalPurchaseEmail({
      to: email,
      petName: claimed.pet_name ?? "",
      bookUrl: bookUrl(draftId, secret),
    });
    // The link in this email is the buyer's only way back to the file from
    // another device. Refused mail comes back as a result, not a throw.
    if (!result.sent) {
      await alertOps("A PDF buyer's email was not delivered", {
        draft: draftId,
        reason: result.reason,
        note: "Send the customer their book link by hand.",
      });
    }
  } catch (sendError) {
    console.error("[ourTailTales] Digital purchase email failed", draftId, sendError);
  }
  return "granted";
}

/**
 * A paid session whose claim matched nothing.
 *
 * Usually a redelivery, which is fine. The rest have taken money and released
 * nothing, and each is said out loud: a second payment for a book already
 * bought is given back, because nothing more can be delivered for it; a book
 * whose file is gone, or that has grown past what was paid for, is put to a
 * person.
 */
async function explainMissedClaim(
  session: Stripe.Checkout.Session,
  draftId: string,
  paymentIntentId: string | null,
  paidChapters: number | null,
): Promise<GrantOutcome> {
  const supabase = supabaseAdmin();
  const { data: current } = await supabase
    .from("book_drafts")
    .select(`digital_purchased_at, chapter_count, clean_pdf_storage_path, ${PAYMENT_INTENT_COLUMN}`)
    .eq("id", draftId)
    .maybeSingle();
  const row = current as {
    digital_purchased_at: string | null;
    chapter_count: number | null;
    clean_pdf_storage_path: string | null;
    digital_stripe_payment_intent_id?: string | null;
  } | null;

  if (!row) {
    await alertOps("A PDF was paid for a book that no longer exists", {
      draft: draftId,
      paymentIntent: paymentIntentId,
      note: "Refund the payment.",
    });
    return "held";
  }

  if (row.digital_purchased_at) {
    const recorded = row.digital_stripe_payment_intent_id ?? null;
    if (!paymentIntentId || !recorded || recorded === paymentIntentId) {
      return "already";
    }
    // Two checkouts on one book, both paid: the editor tab and the emailed
    // link, say. The second bought nothing the first had not, and refunding
    // the wrong one by hand later would have locked the book again.
    const refunded = await refundDuplicate(paymentIntentId, draftId);
    await alertOps("A PDF was paid for twice", {
      draft: draftId,
      kept: recorded,
      duplicate: paymentIntentId,
      note: refunded
        ? "The duplicate payment was refunded automatically."
        : "The duplicate payment could NOT be refunded automatically. Refund it in Stripe.",
    });
    return "already";
  }

  if (!row.clean_pdf_storage_path) {
    await alertOps("A PDF was paid for but its file is gone", {
      draft: draftId,
      paymentIntent: paymentIntentId,
      session: session.id,
      note: "The draft expired and was cleaned up before the payment landed. Refund the payment, or ask the customer to open their book in the browser they made it in so it can be saved again.",
    });
    return "held";
  }

  // Unpaid, its file present, and still the claim matched nothing: a write
  // landing at the same moment, most likely. Nothing here explains it, so a
  // person looks.
  await alertOps("A PDF was paid for but not released", {
    draft: draftId,
    paymentIntent: paymentIntentId,
    paidForChapters: paidChapters ?? "unknown",
    bookChapters: row.chapter_count,
    note: "Check the draft, then release it by hand or refund the payment.",
  });
  return "held";
}

async function refundDuplicate(paymentIntentId: string, draftId: string): Promise<boolean> {
  try {
    await stripeClient().refunds.create(
      {
        payment_intent: paymentIntentId,
        metadata: { reason: "duplicate_digital_purchase", draftId },
      },
      { idempotencyKey: `duplicate-digital-${paymentIntentId}` },
    );
    return true;
  } catch (error) {
    console.error("[ourTailTales] Could not refund a duplicate PDF payment", paymentIntentId, error);
    return false;
  }
}
