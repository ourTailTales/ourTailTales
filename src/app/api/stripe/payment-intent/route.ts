import { z } from "zod";

import { routeError } from "@/lib/env";
import { requireOrderToken } from "@/lib/order/token";
import {
  captureServerEvent,
  captureServerException,
  postHogDistinctId,
} from "@/lib/posthog-server";
import {
  calculatePrintJobCost,
  fetchShippingOptions,
  isOfferedShippingLevel,
} from "@/lib/lulu/client";
import {
  addressRequestError,
  customerShippingPrice,
  deliveryProblem,
  usAddressSchema,
} from "@/lib/order/address-rules";
import { booksAfterCredit, expectedOrderAmount, orderCredit } from "@/lib/order/amount";
import { QUOTED_DAYS_METADATA } from "@/lib/order/payment-intent";
import { shippingFingerprint } from "@/lib/order/shipping-fingerprint";
import { calculateSalesTax } from "@/lib/order/tax";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { clampCopies, copiesTotal } from "@/lib/pricing";
import { fulfilmentModeMismatch, stripeClient, toMinorUnits } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { ShippingAddress } from "@/types/order";
import { videosEligibleForArchival } from "@/lib/archival/can-archive";
import { estimatePermanentStorageCost } from "@/lib/archival/turbo";
import {
  STORAGE_UNAVAILABLE_MESSAGE,
  VIDEO_MEMORY_MAX_STORAGE_COST_RATIO,
} from "@/lib/video-memory/config";
import { centsToUsd, videoMemoryQuote } from "@/lib/video-memory/pricing";
import { printFilesStored } from "@/lib/order/print-files-stored";
import type { FrozenBookRevision } from "@/types/video-memory";

// The customer is waiting on this at checkout, and it makes a print-cost call
// at Lulu (up to fifteen seconds), two or three Stripe calls and two storage
// checks. The platform default could cut that off with a 504 on a slow day.
export const maxDuration = 60;

/**
 * Locks the quote and creates the PaymentIntent.
 *
 * Both the book price and the shipping price are recalculated here. Nothing the
 * browser sends about money is trusted, and no fulfilment happens on this path:
 * only the Stripe webhook may submit a print job.
 *
 * Requires the order's token, because this writes the email and the shipping
 * address onto the order. Without it, an order id was enough to redirect
 * somebody else's book to a different doorstep.
 */

const requestSchema = z.object({
  orderId: z.string().uuid(),
  email: z.string().email().max(200),
  shippingLevel: z
    .string()
    .min(2)
    .max(32)
    .refine(isOfferedShippingLevel, "Unsupported shipping level."),
  address: usAddressSchema,
  /** Required when Lulu returned an address warning or suggested correction. */
  acceptedAddressWarning: z.boolean().optional(),
  archivalConsent: z.boolean().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: addressRequestError(parsed.error, "Please check your details and try again.") },
        { status: 400 },
      );
    }

    const unauthorized = requireOrderToken(request, parsed.data.orderId);
    if (unauthorized) return unauthorized;

    const limited =
      (await enforceRateLimit(request, LIMITS.paymentCaller)) ??
      (await enforceRateLimit(request, LIMITS.payment, `order:${parsed.data.orderId}`));
    if (limited) return limited;

    const undeliverable = deliveryProblem(parsed.data.address, parsed.data.shippingLevel);
    if (undeliverable) {
      return Response.json({ error: undeliverable }, { status: 422 });
    }

    // Asked before anybody is charged. The same check used to run only after
    // the payment had been taken, which left a real customer with a receipt
    // and a book that could not be sent to print.
    if (fulfilmentModeMismatch()) {
      console.error(
        "[ourTailTales] Refusing to take payment: Stripe is live but LULU_ENV is not production.",
      );
      return Response.json(
        { error: "Hardcover orders are not open yet. Please check back soon." },
        { status: 503 },
      );
    }

    const {
      orderId,
      email,
      shippingLevel,
      address,
      acceptedAddressWarning,
      archivalConsent,
    } = parsed.data;
    const supabase = supabaseAdmin();
    const distinctId = postHogDistinctId(request, orderId);
    const sessionId = request.headers.get("x-posthog-session-id");
    const analyticsMetadata = {
      orderId,
      shippingLevel,
      posthogDistinctId: distinctId,
      ...(sessionId ? { posthogSessionId: sessionId } : {}),
    };

    const { data: order, error } = await supabase
      .from("orders")
      .select(
        "id, chapter_count, book_price, credit_price, quantity, total_pages, status, stripe_payment_intent_id, interior_path, cover_path, frozen_interior_path, book_snapshot, lulu_print_job_id",
      )
      .eq("id", orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!order) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }
    if (order.status !== "pending_payment") {
      return Response.json(
        { error: "This order has already been paid for." },
        { status: 409 },
      );
    }
    if (order.lulu_print_job_id) {
      return Response.json(
        { error: "This book has already been sent to print." },
        { status: 409 },
      );
    }
    // A payment that has already been made, or is on its way through, is
    // left alone. Stripe refuses to change it, and unlocking the price for a
    // change that then fails left an honest paid order with no price, which
    // the webhook holds as a mismatch. This happens to a customer who pays and
    // then presses Back, or has checkout open in a second tab.
    //
    // A payment that was cancelled (in the dashboard, or by the cleanup of
    // an abandoned checkout) cannot be changed or paid. It used to be passed
    // straight to the update below, which Stripe refuses, so the customer saw
    // "Payment could not be set up" on every try for good. It is replaced.
    let replacing: string | null = null;
    if (order.stripe_payment_intent_id) {
      const existing = await stripeClient().paymentIntents.retrieve(
        order.stripe_payment_intent_id,
      );
      if (
        existing.status === "succeeded" ||
        existing.status === "processing" ||
        existing.status === "requires_capture"
      ) {
        return Response.json(
          { error: "This order has already been paid for." },
          { status: 409 },
        );
      }
      if (existing.status === "canceled") replacing = existing.id;
    }

    const revision = order.book_snapshot as FrozenBookRevision | null;
    const placedVideos = revision ? videosEligibleForArchival(revision) : [];
    const quote = videoMemoryQuote(placedVideos.length);

    if (quote.includedUniqueVideoCount > 0) {
      if (!order.frozen_interior_path || !order.cover_path || !revision) {
        return Response.json(
          { error: "Your book is still being prepared. Please try again." },
          { status: 409 },
        );
      }
      if (!archivalConsent) {
        return Response.json(
          { error: "Please confirm the Video Memories archival notice to continue." },
          { status: 400 },
        );
      }
    } else if (
      !order.interior_path ||
      !order.cover_path ||
      // The paths are written before the files are uploaded, and the upload
      // finishes behind the checkout pages; only files actually stored count.
      !(await printFilesStored(order.interior_path, order.cover_path))
    ) {
      return Response.json(
        {
          error:
            "Your book's print files have not finished uploading. Keep the page you ordered from open and try again in a moment, or go back to your book and order again. You have not been charged.",
          code: "print_files_uploading",
        },
        { status: 409 },
      );
    }

    const cost = await calculatePrintJobCost({
      pageCount: order.total_pages,
      address: address as ShippingAddress,
      shippingLevel,
      email,
      quantity: clampCopies(order.quantity),
    });

    const needsAddressConfirm = addressNeedsConfirmation(
      cost,
      address as ShippingAddress,
    );
    if (needsAddressConfirm && !acceptedAddressWarning) {
      return Response.json(
        {
          error:
            "Please confirm or update the suggested shipping address before paying.",
        },
        { status: 422 },
      );
    }

    const shippingPrice = customerShippingPrice(cost);
    if (shippingPrice === null) {
      console.error("[ourTailTales] Lulu returned no shipping cost", orderId, shippingLevel);
      return Response.json(
        { error: "We couldn't price delivery to this address just now. Please try again." },
        { status: 502 },
      );
    }

    const quantity = clampCopies(order.quantity);

    // Lulu's own estimate for this speed to this address, printing included,
    // saved with the amount so the payment page, the confirmation email and
    // the order page quote it. Lulu gives it only with the shipping options;
    // without it they fall back to the speed's usual range.
    let quotedDays: { min: number; max: number } | null = null;
    try {
      const options = await fetchShippingOptions(order.total_pages, address as ShippingAddress, quantity);
      const chosen = options
        .filter((option) => option.level === shippingLevel && option.total_days_min && option.total_days_max)
        .sort((a, b) => Number(a.cost_excl_tax ?? Infinity) - Number(b.cost_excl_tax ?? Infinity))[0];
      if (chosen?.total_days_min && chosen.total_days_max) {
        quotedDays = { min: chosen.total_days_min, max: chosen.total_days_max };
      }
    } catch (quoteError) {
      console.warn("[ourTailTales] No delivery estimate from Lulu", orderId, quoteError);
    }
    // The price stored when the order was opened, not one worked out again
    // from the chapter count. The payment webhook checks what was paid against
    // the stored price, so charging from anything else lets the two disagree
    // the day the rates change, and every order open across that deploy would
    // be paid for and then held.
    const unitPrice = Number(order.book_price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Order ${orderId} has no stored book price.`);
    }
    // Every copy together. `book_price` on the order stays the price of one.
    const book = copiesTotal(unitPrice, quantity);
    // A PDF bought earlier for this book comes off once, as it was stored
    // when the order was opened.
    const creditPrice = orderCredit(order);
    const booksCharged = booksAfterCredit({
      book_price: unitPrice,
      quantity,
      credit_price: creditPrice,
    });
    const videoMemoryPrice = centsToUsd(quote.totalCents);

    let estimatedBytes = 0;
    let estimatedStorageCost = 0;
    if (placedVideos.length > 0) {
      estimatedBytes = placedVideos.reduce(
        (sum, video) => sum + video.processedBytes,
        0,
      );
      try {
        const estimate = await estimatePermanentStorageCost(estimatedBytes);
        estimatedStorageCost = estimate.costUsd;
      } catch {
        return Response.json({ error: STORAGE_UNAVAILABLE_MESSAGE }, { status: 503 });
      }
      if (
        videoMemoryPrice > 0 &&
        estimatedStorageCost > videoMemoryPrice * VIDEO_MEMORY_MAX_STORAGE_COST_RATIO
      ) {
        console.error("[ourTailTales] storage cost safety guard", {
          orderId,
          estimatedStorageCost,
          videoMemoryPrice,
        });
        return Response.json({ error: STORAGE_UNAVAILABLE_MESSAGE }, { status: 503 });
      }
    }

    // Sales tax for the delivery address, on the books and the shipping.
    // Zero unless Stripe Tax is switched on and the account is registered in
    // the state the book is going to.
    const salesTax = await calculateSalesTax({
      orderId,
      goodsCents: toMinorUnits(booksCharged) + quote.totalCents,
      shippingCents: toMinorUnits(shippingPrice),
      address,
    });
    const taxPrice = salesTax.amountCents / 100;

    // The same helper the webhook checks the payment with, over the values
    // about to be stored, so the charge and its check cannot differ.
    const amount = expectedOrderAmount({
      book_price: unitPrice,
      quantity,
      video_memory_total_cents: quote.totalCents,
      shipping_price: shippingPrice,
      tax_price: taxPrice,
      credit_price: creditPrice,
    });
    if (amount === null) throw new Error(`Order ${orderId} could not be priced.`);

    const stripe = stripeClient();
    let intentId = replacing ? null : order.stripe_payment_intent_id;
    if (!intentId) {
      // Created from what can never change on this order, under a key that is
      // the order and nothing else. A double submit of the delivery step, or a
      // retry after our own write failed, gets the same intent back. Stripe
      // refuses a reused key whose parameters differ, so nothing that can
      // differ between two tries (the email, the delivery speed, the copies,
      // and so the real amount) is sent here. The amount is the price of one
      // copy as a stand-in; the update below sets the real one before the
      // client secret ever leaves this server.
      const created = await stripe.paymentIntents.create(
        {
          amount: toMinorUnits(unitPrice),
          currency: "usd",
          // Cards only, which still covers Apple Pay and Google Pay. A bank
          // debit can take days to settle and can bounce after the book has
          // been printed; pay-later methods add the same delay. Neither is
          // worth it for a made-to-order book.
          payment_method_types: ["card"],
          metadata: { orderId },
        },
        {
          // A replacement gets a key of its own, tied to the payment it
          // replaces, or Stripe would hand back the cancelled one.
          idempotencyKey: replacing
            ? `order-intent-${orderId}-after-${replacing}`
            : `order-intent-${orderId}`,
        },
      );
      intentId = created.id;
    }

    // Unlocked before the amount on the payment moves. If the write that
    // locks the new price below then fails, the order is left with no price,
    // which the Pay button and the webhook both treat as "go back through
    // delivery", instead of with the old price beside a payment for the new
    // amount.
    if (order.stripe_payment_intent_id) {
      const { error: unlockError } = await supabase
        .from("orders")
        .update({ shipping_price: null, tax_price: null, tax_calculation_id: null })
        .eq("id", orderId)
        .eq("status", "pending_payment");
      if (unlockError) throw new Error(unlockError.message);
    }

    const paymentIntent = await stripe.paymentIntents.update(intentId, {
      amount,
      receipt_email: email,
      // Refreshed every time, so the number of copies on the receipt is the
      // number being paid for.
      description: `ourTailTales hardcover (${order.chapter_count} chapters${quantity > 1 ? `, ${quantity} copies` : ""})`,
      // The digest of what this amount was quoted on, set in the same call
      // as the amount. The webhook compares it with the delivery details the
      // print job is made from.
      metadata: {
        ...analyticsMetadata,
        shippingFingerprint: shippingFingerprint({
          address,
          level: shippingLevel,
          quantity,
        }),
        // An empty value removes a range saved for an earlier speed.
        [QUOTED_DAYS_METADATA.min]: quotedDays ? String(quotedDays.min) : "",
        [QUOTED_DAYS_METADATA.max]: quotedDays ? String(quotedDays.max) : "",
      },
    });

    // The delivery details first, the locked price last. Whatever fails on
    // the way, the order is never left with a price locked for details that
    // were not saved.
    const { error: shippingError } = await supabase
      .from("order_shipping")
      .upsert(
        {
          order_id: orderId,
          name: address.name,
          phone: address.phone,
          street1: address.street1,
          street2: address.street2 || null,
          city: address.city,
          state: address.state.toUpperCase(),
          postcode: address.postcode,
          country: address.country,
          shipping_level: shippingLevel,
        },
        { onConflict: "order_id" },
      );

    if (shippingError) throw new Error(shippingError.message);

    const { error: orderUpdateError } = await supabase
      .from("orders")
      .update({
        email: email.toLowerCase().trim(),
        shipping_price: shippingPrice,
        // Locked with the shipping price it was worked out on.
        tax_price: salesTax.amountCents > 0 ? taxPrice : null,
        tax_calculation_id: salesTax.calculationId,
        stripe_payment_intent_id: paymentIntent.id,
        selected_video_count: quote.includedUniqueVideoCount,
        video_memory_pack_count: quote.packCount,
        video_memory_pack_unit_price_cents: quote.unitPriceCents,
        video_memory_total_cents: quote.totalCents,
        estimated_permanent_bytes: estimatedBytes || null,
        estimated_permanent_storage_cost: estimatedStorageCost || null,
        estimated_video_memory_margin_cents:
          quote.totalCents - Math.round(estimatedStorageCost * 100),
        archival_consent_at:
          quote.includedUniqueVideoCount > 0
            ? new Date().toISOString()
            : null,
      })
      .eq("id", orderId)
      .eq("status", "pending_payment");

    if (orderUpdateError) throw new Error(orderUpdateError.message);

    await captureServerEvent(distinctId, "payment_intent_created", {
      total: amount / 100,
      book_price: book,
      pdf_credit: creditPrice,
      copies: quantity,
      shipping_price: shippingPrice,
      tax_price: taxPrice,
      video_memory_price: videoMemoryPrice,
      video_memory_count: quote.includedUniqueVideoCount,
      shipping_level: shippingLevel,
    });

    return Response.json({
      clientSecret: paymentIntent.client_secret,
      bookPrice: book,
      creditPrice,
      videoMemoryPrice,
      shippingPrice,
      taxPrice,
      total: amount / 100,
    });
  } catch (error) {
    await captureServerException(
      error,
      postHogDistinctId(request, "server_payment_request"),
    );
    return routeError(error, "Payment could not be set up.");
  }
}

function addressNeedsConfirmation(
  cost: {
    warnings?: { message?: string }[];
    shipping_address?: {
      warnings?: { message?: string }[];
      suggested_address?: {
        street1?: string | null;
        city?: string | null;
        state_code?: string | null;
        postcode?: string | null;
      };
    };
  },
  entered: ShippingAddress,
): boolean {
  const warnings = [
    ...(cost.warnings ?? []),
    ...(cost.shipping_address?.warnings ?? []),
  ].filter((item) => item.message);

  if (warnings.length > 0) return true;

  const raw = cost.shipping_address?.suggested_address;
  if (!raw) return false;

  const postcodeDiffers =
    raw.postcode &&
    normalizePostcode(raw.postcode) !== normalizePostcode(entered.postcode);
  const streetDiffers = raw.street1 && raw.street1 !== entered.street1;
  const cityDiffers = raw.city && raw.city !== entered.city;
  const stateDiffers = raw.state_code && raw.state_code !== entered.state;

  return Boolean(postcodeDiffers || streetDiffers || cityDiffers || stateDiffers);
}

function normalizePostcode(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}
