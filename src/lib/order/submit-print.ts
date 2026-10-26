import {
  cancelPrintJob,
  createPrintJob,
  findPrintJobByExternalId,
  trackingUrlsOf,
} from "@/lib/lulu/client";
import { alertOps } from "@/lib/ops/alert";
import { fulfilmentModeMismatch } from "@/lib/stripe";
import { STORAGE_BUCKET, supabaseAdmin } from "@/lib/supabase/server";
import type { ShippingAddress } from "@/types/order";

const DOWNLOAD_TTL_SECONDS = 60 * 60 * 24 * 7;

export async function signDownload(path: string): Promise<string> {
  const { data, error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .createSignedUrl(path, DOWNLOAD_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? `Could not sign download for ${path}`);
  }
  return data.signedUrl;
}

export async function markNeedsReview(orderId: string, reason: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("orders")
    .update({ status: "needs_review", review_reason: reason })
    .eq("id", orderId);

  // Every one of these is a customer who has paid and whose book has stopped.
  // Writing a column and nothing else meant nobody found out until they asked.
  // Sent whether or not the write landed: a hold that could not be recorded is
  // the one a person most needs to hear about.
  await alertOps("An order needs review", {
    order: orderId,
    reason,
    ...(error
      ? { note: `The hold could NOT be written to the order: ${error.message}` }
      : {}),
  });

  // supabase-js returns its errors rather than throwing them, so this used to
  // pass silently and the caller carried on as though the order were held.
  if (error) {
    console.error("[ourTailTales] Could not mark an order for review", orderId, error);
    throw new Error(`Could not mark order ${orderId} for review: ${error.message}`);
  }
}

/**
 * Sends a paid order to Lulu.
 *
 * Only an order that is `paid` right now is sent. Freezing and checking the
 * files takes seconds, and a refund handled in those seconds cancels the
 * order; it used to be printed anyway, because nothing here looked at the
 * status, and the write that recorded the job then put "submitted" over
 * "canceled". So the status is checked on the way in, again immediately
 * before the job is created, and the job is only recorded against an order
 * that is still paid. A job that loses that last race is cancelled at Lulu.
 */
export async function submitPaidOrderToLulu(
  orderId: string,
  options: { externalId?: string } = {},
): Promise<void> {
  const supabase = supabaseAdmin();
  const externalId = options.externalId ?? orderId;
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      "id, status, email, pet_name, total_pages, quantity, interior_path, cover_path, lulu_print_job_id",
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!order || order.lulu_print_job_id) return;
  if (order.status !== "paid") {
    console.warn("[ourTailTales] Not printing an order that is", order.status, orderId);
    return;
  }
  if (!order.interior_path || !order.cover_path) {
    await markNeedsReview(orderId, "Print files were missing at submission time.");
    return;
  }
  if (!order.email) {
    await markNeedsReview(orderId, "No customer email was recorded.");
    return;
  }
  // Checked before anything is signed or sent. A live charge whose print job
  // goes to the sandbox is indistinguishable from success on both dashboards,
  // so the order stops here and waits for a human rather than disappearing.
  if (fulfilmentModeMismatch()) {
    await markNeedsReview(
      orderId,
      "Stripe and Lulu are in different modes (live and sandbox, or test and production) — refused to send this order to print.",
    );
    return;
  }

  const { data: shipping, error: shippingError } = await supabase
    .from("order_shipping")
    .select("*")
    .eq("order_id", orderId)
    .maybeSingle();

  if (shippingError) throw new Error(shippingError.message);
  if (!shipping) {
    await markNeedsReview(orderId, "No shipping address was recorded.");
    return;
  }

  // Ask Lulu whether it already has this order before sending it again.
  //
  // `createPrintJob` carries no idempotency key, and a POST that succeeds
  // while its response is lost leaves the job sitting at Lulu with nothing on
  // our side pointing at it. The retry then prints and ships a second book at
  // full cost, to the same address, and the first anyone knows is when the
  // customer says two arrived. The order id is already sent as Lulu's
  // `external_id`, so it is the thing to ask about.
  let existing: Awaited<ReturnType<typeof findPrintJobByExternalId>>;
  try {
    existing = await findPrintJobByExternalId(externalId);
  } catch (lookupError) {
    // Emphatically not "no job exists".
    //
    // The outage that loses a POST's response is the same outage that fails
    // this lookup, so swallowing the error reintroduced the double print at
    // exactly the moment it mattered. Printing is the irreversible half of
    // this, so an unanswered question stops here and waits for a person.
    console.error("[ourTailTales] Could not ask Lulu about", orderId, lookupError);
    await markNeedsReview(
      orderId,
      "We could not confirm this order with the printer. It is being checked by hand.",
    );
    return;
  }

  if (existing) {
    console.warn(
      "[ourTailTales] Adopting an existing Lulu job rather than printing twice",
      orderId,
      existing.id,
    );
    await recordPrintJob(orderId, existing);
    return;
  }

  const [interiorUrl, coverUrl] = await Promise.all([
    signDownload(order.interior_path),
    signDownload(order.cover_path),
  ]);

  // The last look before something that cannot be undone. A refund or a
  // dispute may have landed while the files were being frozen and counted.
  const { data: latest, error: latestError } = await supabase
    .from("orders")
    .select("status, lulu_print_job_id")
    .eq("id", orderId)
    .maybeSingle();
  if (latestError) throw new Error(latestError.message);
  if (latest?.status !== "paid" || latest.lulu_print_job_id) {
    console.warn("[ourTailTales] Order changed before printing; not sent", orderId, latest?.status);
    return;
  }

  const printJob = await createPrintJob({
    orderId,
    externalId,
    title: order.pet_name ? `${order.pet_name} · ourTailTales` : "ourTailTales",
    pageCount: order.total_pages,
    interiorUrl,
    coverUrl,
    email: order.email,
    address: {
      name: shipping.name,
      phone: shipping.phone,
      street1: shipping.street1,
      street2: shipping.street2 ?? undefined,
      city: shipping.city,
      state: shipping.state,
      postcode: shipping.postcode,
      country: "US",
    } satisfies ShippingAddress,
    shippingLevel: shipping.shipping_level,
    quantity: Math.min(Math.max(Number(order.quantity ?? 1), 1), 5),
  });

  await recordPrintJob(orderId, printJob);
}

/** Attaches a Lulu job to the order, whether we just made it or found it. */
async function recordPrintJob(
  orderId: string,
  printJob: {
    id: number | string;
    status?: { name?: string } | null;
    line_items?: unknown[] | null;
    tracking_urls?: unknown;
  },
): Promise<void> {
  const trackingUrls = trackingUrlsOf(printJob);
  const { data, error } = await supabaseAdmin()
    .from("orders")
    .update({
      lulu_print_job_id: String(printJob.id),
      lulu_status: printJob.status?.name ?? null,
      tracking_urls: trackingUrls.length > 0 ? trackingUrls : null,
      status: "submitted",
      fulfillment_stage: "submitted",
      submitted_at: new Date().toISOString(),
    })
    .eq("id", orderId)
    .eq("status", "paid")
    .is("lulu_print_job_id", null)
    .select("id");

  if (error) throw new Error(error.message);
  if (data && data.length > 0) return;

  const { data: current } = await supabaseAdmin()
    .from("orders")
    .select("status, lulu_print_job_id")
    .eq("id", orderId)
    .maybeSingle();

  // A job id was already there: two submissions overlapped and both reached
  // Lulu. One of them is a second book, printed and shipped at full cost.
  if (current?.lulu_print_job_id && current.lulu_print_job_id !== String(printJob.id)) {
    const canceled = await cancelPrintJob(String(printJob.id));
    await alertOps("An order may have been printed twice", {
      order: orderId,
      printJob: String(printJob.id),
      recorded: current.lulu_print_job_id,
      note: canceled
        ? "The second job was cancelled at Lulu."
        : "A second print job was created while one was already recorded. Cancel one at Lulu.",
    });
    return;
  }
  if (current?.lulu_print_job_id === String(printJob.id)) return;

  // The order stopped being paid while the job was being made: a refund or a
  // dispute landed in between. The book must not go out.
  const canceled = await cancelPrintJob(String(printJob.id));
  await alertOps("A print job was made for an order that was refunded or disputed meanwhile", {
    order: orderId,
    status: current?.status ?? "unknown",
    printJob: String(printJob.id),
    note: canceled
      ? "The print job was cancelled at Lulu."
      : "The print job could NOT be cancelled automatically. Cancel it at Lulu now.",
  });
}
