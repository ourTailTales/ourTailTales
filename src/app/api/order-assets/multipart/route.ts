import { z } from "zod";

import { routeError } from "@/lib/env";
import {
  MAX_PRINT_FILE_BYTES,
  PART_SIZE,
  SIGN_BATCH,
  partCount,
} from "@/lib/order/multipart-upload";
import { requireOrderToken } from "@/lib/order/token";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { parsePrintPath, printFilePath } from "@/lib/storage/print-store";
import {
  PART_URL_TTL_SECONDS,
  completePrintUpload,
  signPrintParts,
  startPrintUpload,
} from "@/lib/storage/print-multipart";
import { R2Error, abortMultipartUpload, listParts, r2Configured } from "@/lib/storage/r2";
import { supabaseAdmin } from "@/lib/supabase/server";

const MAX_PARTS = partCount(MAX_PRINT_FILE_BYTES, PART_SIZE);

const base = {
  orderId: z.string().uuid(),
  kind: z.enum(["interior", "cover"]),
};
const uploadId = z.string().min(1).max(1024);

const requestSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("create"), size: z.number().int().min(1).max(MAX_PRINT_FILE_BYTES) }),
  z.object({
    ...base,
    action: z.literal("sign"),
    uploadId,
    partNumbers: z.array(z.number().int().min(1).max(MAX_PARTS)).min(1).max(SIGN_BATCH),
  }),
  z.object({ ...base, action: z.literal("list"), uploadId }),
  z.object({
    ...base,
    action: z.literal("complete"),
    uploadId,
    size: z.number().int().min(1).max(MAX_PRINT_FILE_BYTES),
    parts: z
      .array(z.object({ partNumber: z.number().int().min(1).max(MAX_PARTS), etag: z.string().max(256) }))
      .max(MAX_PARTS),
  }),
  z.object({ ...base, action: z.literal("abort"), uploadId }),
]);

/**
 * The server half of a print file's multipart upload to R2
 * (`multipart-upload.ts` is the browser half).
 *
 * Every call needs the order's token and an order still waiting for payment
 * whose recorded path for this file is in R2 (`/api/order-assets` writes it).
 * The object key is always derived from the order id and the kind, never
 * taken from the request, so the URLs signed here can only ever write this
 * order's `interior.pdf` or `cover.pdf`. A part URL lasts thirty minutes, and
 * a part on its own is nothing: only `complete`, which is refused once the
 * order is paid, makes an object of them.
 *
 * Errors the browser must tell apart carry a `code`: `upload_gone` (start a
 * new upload) and `parts_incomplete` (list again and resend). Any other 4xx
 * is final.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "Unknown order." }, { status: 400 });
    }
    const body = parsed.data;

    const unauthorized = requireOrderToken(request, body.orderId);
    if (unauthorized) return unauthorized;

    const limited = await enforceRateLimit(request, LIMITS.printUpload, `order:${body.orderId}`);
    if (limited) return limited;

    if (!r2Configured()) {
      return Response.json({ error: "Uploads are not set up this way. Please reload the page." }, { status: 409 });
    }

    const { data: order, error: lookupError } = await supabaseAdmin()
      .from("orders")
      .select("id, status, interior_path, cover_path")
      .eq("id", body.orderId)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (!order) return Response.json({ error: "Unknown order." }, { status: 404 });
    if (order.status !== "pending_payment") {
      return Response.json({ error: "This order has already been submitted for printing." }, { status: 409 });
    }

    const expected = printFilePath(body.orderId, body.kind, "r2");
    const recorded = body.kind === "interior" ? order.interior_path : order.cover_path;
    if (recorded !== expected) {
      return Response.json({ error: "Please reload the page and try again." }, { status: 409 });
    }
    const key = parsePrintPath(expected).key;

    try {
      switch (body.action) {
        case "create":
          return Response.json(await startPrintUpload(key));
        case "sign": {
          const urls = await signPrintParts(key, body.uploadId, body.partNumbers);
          return Response.json({ urls, expiresIn: PART_URL_TTL_SECONDS });
        }
        case "list": {
          const parts = await listParts(key, body.uploadId);
          return Response.json({ parts });
        }
        case "complete": {
          const outcome = await completePrintUpload(key, body.uploadId, body.size, body.parts);
          if (outcome === "parts_incomplete") {
            return Response.json(
              { error: "Some of the file has not arrived yet.", code: "parts_incomplete" },
              { status: 409 },
            );
          }
          if (outcome === "not_whole") {
            return Response.json(
              { error: "The file did not arrive whole. Please try again.", code: "upload_gone" },
              { status: 422 },
            );
          }
          return Response.json({ ok: true });
        }
        case "abort":
          await abortMultipartUpload(key, body.uploadId);
          return Response.json({ ok: true });
      }
    } catch (error) {
      if (error instanceof R2Error && error.code === "NoSuchUpload") {
        return Response.json({ error: "The upload has expired.", code: "upload_gone" }, { status: 410 });
      }
      throw error;
    }
  } catch (error) {
    return routeError(error, "The upload could not continue.");
  }
}
