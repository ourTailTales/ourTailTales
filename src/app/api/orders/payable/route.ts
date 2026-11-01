import { routeError } from "@/lib/env";
import { expectedOrderAmount, orderCredit } from "@/lib/order/amount";
import { pdfCreditForDraft } from "@/lib/order/pdf-credit";
import { pdfCreditAmount } from "@/lib/pricing";
import { requireOrderToken } from "@/lib/order/token";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Whether the payment this order's page is holding may still be taken.
 *
 * Asked by the payment page the moment before it charges. The amount on a
 * payment is fixed when delivery is chosen, and a payment page can sit open,
 * or come back from the browser's cache, long after the address or the number
 * of copies was changed in another tab. Paying then takes the old amount for
 * an order that now costs something else, and the book is held for review.
 *
 * Also says what the order costs right now, in cents. A payment page restored
 * by the Back button can show an older total on its button than the amount
 * the payment was last set to, and nobody should be charged a figure other
 * than the one they are looking at.
 *
 * And whether the order is still open at all (`open`): the editor asks that
 * before reusing an order it started for the same book, so a second tap on
 * Order does not leave a second abandoned order behind the first.
 *
 * Requires the order's token.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const orderId = url.searchParams.get("orderId") ?? "";
    // Asked by the editor before reusing an order (`reuse=1`), which is the
    // only caller that needs the PDF credit checked, and the only one that
    // can wait for Stripe.
    const forReuse = url.searchParams.get("reuse") === "1";
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }

    const unauthorized = requireOrderToken(request, orderId);
    if (unauthorized) return unauthorized;

    const { data: order, error } = await supabaseAdmin()
      .from("orders")
      .select(
        "status, shipping_price, tax_price, stripe_payment_intent_id, book_price, credit_price, quantity, video_memory_total_cents, interior_path, cover_path, selected_video_count, draft_id",
      )
      .eq("id", orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!order) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }

    // The print files too. Without them a payment is money taken for a book
    // that can never be made, so it is refused before the card is charged.
    // A Video Memory book prints from a file made after archival instead.
    const filesReady =
      Number(order.selected_video_count ?? 0) > 0 ||
      Boolean(order.interior_path && order.cover_path);
    const payable =
      order.status === "pending_payment" &&
      order.shipping_price !== null &&
      Boolean(order.stripe_payment_intent_id) &&
      filesReady;

    // An order opened before the customer bought the PDF (or one whose
    // credit has since run out) carries a different credit from the one the
    // buy sheet now quotes. It is not reused: a new order is opened, which
    // works the credit out afresh. Only reuse is affected; a payment already
    // set up keeps the amount it was set up with (`payable` is unchanged).
    let open = order.status === "pending_payment";
    if (open && forReuse && order.draft_id) {
      const credit = await pdfCreditForDraft(order.draft_id);
      const owed = credit ? pdfCreditAmount(credit.amount, Number(order.book_price)) : 0;
      if (Math.round(owed * 100) !== Math.round(orderCredit(order) * 100)) open = false;
    }

    return Response.json(
      {
        payable,
        open,
        amountCents: payable ? expectedOrderAmount(order) : null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return routeError(error, "This order could not be checked.");
  }
}
