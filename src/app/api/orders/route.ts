import { z } from "zod";

import { routeError } from "@/lib/env";
import {
  captureServerEvent,
  captureServerException,
  postHogDistinctId,
} from "@/lib/posthog-server";
import {
  BASE_CHAPTERS,
  FIXED_INTERIOR_PAGES,
  MAX_CHAPTERS,
  chargedPrice,
  luluInteriorPages,
  pdfCreditAmount,
  orderedInteriorPages,
} from "@/lib/pricing";
import { resolveDraft } from "@/lib/drafts/resolve";
import { pdfCreditForDraft } from "@/lib/order/pdf-credit";
import { mintOrderToken } from "@/lib/order/token";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/server";

const requestSchema = z.object({
  petName: z.string().max(80).default(""),
  chapterCount: z.number().int().min(BASE_CHAPTERS).max(MAX_CHAPTERS),
  /**
   * How long the book actually turned out — chapters run to the length their
   * photographs are worth. Clamped below to what the chapters bought allow,
   * so a browser can only ever ask for a shorter book than it paid for.
   */
  interiorPages: z.number().int().min(1).max(2000).optional(),
  email: z.string().email().max(200).nullable().optional(),
  draftId: z.string().uuid().optional(),
});

/**
 * Opens an order in `pending_payment`.
 *
 * The book price is always recomputed here from the chapter count (with any
 * sale that is on), and a PDF credit from the draft; a price sent by the
 * browser is never trusted. The page count is the one thing the
 * browser knows better — a chapter is as long as its photographs are worth —
 * and it is clamped to the chapters bought, so it can only ever come out
 * shorter than what was paid for, never longer.
 *
 * Returns a token alongside the id. From here on, every route that changes
 * this order wants it: the id alone is an identifier, not a credential.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    // Nothing authenticates this route — it is where a funnel begins — so the
    // only thing standing between a script and unbounded rows is this.
    const limited = await enforceRateLimit(request, LIMITS.order);
    if (limited) return limited;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "That book size isn't one we can print." },
        { status: 400 },
      );
    }

    const { petName, chapterCount, interiorPages, email, draftId } = parsed.data;
    // A draft is only attached to an order by somebody who holds its secret.
    // The clean PDF that comes with a hardcover is found through this link, so
    // an id alone must not be enough to claim somebody else's draft.
    const draft = draftId ? await resolveDraft(request) : null;
    const ownedDraftId = draft && draft.id === draftId ? draft.id : null;
    const orderId = crypto.randomUUID();
    const totalPages = orderedInteriorPages(
      interiorPages ?? luluInteriorPages(chapterCount),
      chapterCount,
    );
    // The price is fixed here, sale and all, and kept on the order: a sale
    // that ends while somebody is at checkout does not change their price.
    const unitPrice = chargedPrice(chapterCount);
    // A PDF of this same book bought in the last 30 days counts toward it,
    // once. Only for a draft this caller holds the secret to.
    const credit = ownedDraftId ? await pdfCreditForDraft(ownedDraftId) : null;
    const creditPrice = credit ? pdfCreditAmount(credit.amount, unitPrice) : 0;

    const { error } = await supabaseAdmin().from("orders").insert({
      id: orderId,
      email: email ?? null,
      pet_name: petName || null,
      chapter_count: chapterCount,
      story_pages: totalPages - FIXED_INTERIOR_PAGES,
      total_pages: totalPages,
      book_price: unitPrice,
      ...(creditPrice > 0 ? { credit_price: creditPrice } : {}),
      draft_id: ownedDraftId,
      status: "pending_payment",
    });

    if (error) throw new Error(error.message);

    await captureServerEvent(postHogDistinctId(request, orderId), "order_created", {
      chapters: chapterCount,
      total_pages: totalPages,
      book_price: unitPrice,
      pdf_credit: creditPrice,
      has_draft: Boolean(draftId),
    });

    return Response.json({
      orderId,
      orderToken: mintOrderToken(orderId),
      totalPages,
      bookPrice: unitPrice,
      creditPrice,
    });
  } catch (error) {
    await captureServerException(
      error,
      postHogDistinctId(request, "server_order_request"),
    );
    return routeError(error, "Your order could not be started.");
  }
}
