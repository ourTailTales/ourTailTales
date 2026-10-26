import { alertOps } from "@/lib/ops/alert";
import { createHmac, timingSafeEqual } from "node:crypto";

import { readEnv, routeError } from "@/lib/env";
import { sendShippingNotificationEmail } from "@/lib/email/send";
import { mapLuluStatus, trackingUrlsOf } from "@/lib/lulu/client";
import { allowedFrom } from "@/lib/lulu/transitions";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Lulu print-job status updates.
 *
 * The HMAC is verified against the raw request body before any JSON parsing,
 * and a rejected job is flagged for review rather than silently resubmitted.
 *
 * Lulu signs with the owning API client secret for this environment — use
 * LULU_CLIENT_SECRET (or an optional LULU_WEBHOOK_SECRET override).
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const secret =
      readEnv("LULU_WEBHOOK_SECRET") ?? readEnv("LULU_CLIENT_SECRET");
    if (!secret) {
      return Response.json(
        { error: "Lulu webhooks are not configured." },
        { status: 503 },
      );
    }

    // Verify against the exact bytes Lulu signed, before parsing.
    const rawBody = await request.text();
    const signature = request.headers.get("Lulu-HMAC-SHA256");

    if (!signature || !isValidSignature(rawBody, signature, secret)) {
      console.error("[ourTailTales] Lulu HMAC rejected");
      return Response.json({ error: "Invalid signature." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      topic?: string;
      data?: {
        id?: number | string;
        external_id?: string;
        status?: { name?: string; message?: string };
        line_items?: unknown[];
        line_item_statuses?: unknown[];
        tracking_urls?: unknown;
      };
    };

    if (payload.topic && payload.topic !== "PRINT_JOB_STATUS_CHANGED") {
      return Response.json({ received: true });
    }

    const printJobId = payload.data?.id;
    const luluStatus = payload.data?.status?.name;
    if (printJobId === undefined || !luluStatus) {
      return Response.json({ error: "Unrecognised payload." }, { status: 400 });
    }

    const status = mapLuluStatus(luluStatus);
    if (!status) return Response.json({ received: true });

    // A rejection, an error at the press, or a cancellation from Lulu's side
    // all stop a book somebody has paid for. None of them refunds anybody, so
    // none of them is "canceled" on our side: that status tells the customer
    // nothing more will be charged and lets the nightly cleanup delete the
    // print files after ninety days. They are held for a person instead.
    const stopped = status === "rejected" || status === "canceled";
    const update: Record<string, unknown> = {
      status: stopped ? "needs_review" : status,
      lulu_status: luluStatus,
      lulu_status_message: payload.data?.status?.message ?? null,
    };

    const trackingUrls = trackingUrlsOf(payload.data);
    if (trackingUrls.length > 0) {
      update.tracking_urls = trackingUrls;
    }

    if (stopped) {
      update.review_reason =
        status === "rejected"
          ? "The printer found a problem with this book. We are looking at it and will be in touch."
          : "The printer cancelled this book. We are looking at it and will be in touch.";
      console.error(
        `[ourTailTales] Lulu ${luluStatus} print job`,
        printJobId,
        payload.data?.status?.message,
      );
    }

    const { data: updated, error } = await supabaseAdmin()
      .from("orders")
      .update(update)
      .eq("lulu_print_job_id", String(printJobId))
      // Forward only. An event is applied to an order that is still behind
      // it, so a repeated or late one cannot move a delivered book back to
      // shipped, send the shipped email twice, or lift a hold that a refund,
      // a dispute or a person put on the order.
      .in("status", allowedFrom(status))
      .select("id, email, pet_name")
      .maybeSingle();

    if (error) throw new Error(error.message);

    // A rejection or a cancellation at the printer stops a paid book, and
    // nothing else looks at these orders again.
    if (updated && stopped) {
      await alertOps(`The printer reported ${luluStatus} on a paid order`, {
        order: updated.id,
        printJob: String(printJobId),
        reason: payload.data?.status?.message ?? "no reason given",
        note: "The order is held. Fix the cause and reprint with POST /api/admin/orders/<id>/reprint, or refund it.",
      });
    }

    if (status === "shipped" && updated?.email) {
      // Awaited: a function that has answered may be frozen before an
      // unawaited send leaves.
      const sent = await sendShippingNotificationEmail({
        to: updated.email,
        petName: updated.pet_name ?? "",
        orderId: updated.id,
        trackingUrl: trackingUrls[0] ?? null,
      });
      if (!sent.sent) {
        await alertOps("A shipped email was not delivered", {
          order: updated.id,
          reason: sent.reason,
        });
      }
    }

    return Response.json({ received: true });
  } catch (error) {
    return routeError(error, "Lulu webhook handling failed.");
  }
}

/** Lulu documents base64; hex is accepted defensively. */
function isValidSignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  return (
    safeEquals(signature, digest.toString("base64")) ||
    safeEquals(signature, digest.toString("hex"))
  );
}

function safeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
