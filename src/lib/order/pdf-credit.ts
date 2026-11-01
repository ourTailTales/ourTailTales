import { DRAFT_PAYMENT_INTENT_COLUMN } from "@/lib/order/after-payment";
import { pdfCreditRule, type PdfCredit } from "@/lib/order/pdf-credit-rule";
import { DIGITAL_PRICE } from "@/lib/pricing";
import { stripeClient } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/server";

export type { PdfCredit };

/**
 * The PDF credit a draft has right now, if any.
 *
 * Read from the draft (when its PDF was bought, and the payment behind it),
 * the orders on it (whether that payment was a hardcover's, and whether a
 * paid hardcover already used the credit) and Stripe (what was actually
 * paid, since the PDF's price has changed over time). Any lookup that fails
 * means no credit: the customer is never charged more than the price shown,
 * but a credit is only given when it can be shown to be owed.
 */
export async function pdfCreditForDraft(draftId: string): Promise<PdfCredit | null> {
  try {
    const supabase = supabaseAdmin();
    const { data: draft, error } = await supabase
      .from("book_drafts")
      .select(`digital_purchased_at, ${DRAFT_PAYMENT_INTENT_COLUMN}`)
      .eq("id", draftId)
      .maybeSingle();
    if (error || !draft) return null;
    const row = draft as unknown as {
      digital_purchased_at: string | null;
      digital_stripe_payment_intent_id: string | null;
    };
    const intentId = row.digital_stripe_payment_intent_id;
    if (!row.digital_purchased_at || !intentId) return null;

    // Cheap checks first: most drafts end here without asking Stripe.
    const early = pdfCreditRule({
      purchasedAt: row.digital_purchased_at,
      paidCents: Math.round(DIGITAL_PRICE * 100),
      cameWithHardcover: false,
      alreadyUsed: false,
    });
    if (!early) return null;

    const { data: orders, error: ordersError } = await supabase
      .from("orders")
      .select("stripe_payment_intent_id, credit_price, paid_at")
      .eq("draft_id", draftId);
    if (ordersError) return null;
    const rows = (orders ?? []) as {
      stripe_payment_intent_id: string | null;
      credit_price: number | string | null;
      paid_at: string | null;
    }[];
    const cameWithHardcover = rows.some((order) => order.stripe_payment_intent_id === intentId);
    const alreadyUsed = rows.some(
      (order) => order.paid_at !== null && Number(order.credit_price ?? 0) > 0,
    );

    const intent = await stripeClient().paymentIntents.retrieve(intentId, {
      expand: ["latest_charge"],
    });
    // What was paid and kept: a partial refund on the PDF lowers the credit.
    const charge = intent.latest_charge;
    const kept =
      charge && typeof charge === "object"
        ? Math.max(0, charge.amount - charge.amount_refunded)
        : intent.amount_received;
    return pdfCreditRule({
      purchasedAt: row.digital_purchased_at,
      paidCents: intent.status === "succeeded" ? kept : 0,
      cameWithHardcover,
      alreadyUsed,
    });
  } catch (error) {
    console.error("[ourTailTales] Could not work out a PDF credit", draftId, error);
    return null;
  }
}
