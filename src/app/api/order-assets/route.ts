import { z } from "zod";

import { routeError } from "@/lib/env";
import { requireOrderToken } from "@/lib/order/token";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { printFilePath, printStore } from "@/lib/storage/print-store";
import {
  STORAGE_BUCKET,
  resumableUploadEndpoint,
  supabaseAdmin,
} from "@/lib/supabase/server";

const requestSchema = z.object({ orderId: z.string().uuid() });

/**
 * Says where one order's two print files go, and records those paths on the
 * order.
 *
 * With R2 configured (`printStore()`), the answer is only the paths: the
 * browser then uploads each file as an S3 multipart upload through
 * `/api/order-assets/multipart`, which checks the same token on every call
 * and only ever signs URLs for these two keys. Nothing can be completed there
 * once the order is paid. Without R2, it is Supabase Storage, as below.
 *
 * Supabase: mints short-lived signed upload tokens for the two files. The bucket is private and the service-role key stays on the server; the
 * browser only ever receives these scoped, expiring tokens. Each names one
 * object path and lasts two hours. The browser sends the files with them in
 * resumable pieces (`resumable-upload.ts`), to `endpoint`, and asks here
 * again for fresh ones when an upload outlasts them; asking again is
 * harmless, the paths written below stay the same.
 *
 * Requires the order's token. Without it, anyone who learned an order id could
 * mint an upload URL for somebody else's print files.
 *
 * Note what this does NOT protect: a signed upload URL stays usable for hours
 * after it is minted, so the customer who legitimately owns it can still
 * replace their own print files later, including after paying. That is handled
 * where it has to be, by copying the files to a path no client holds a URL for
 * at the moment payment lands: `freezePrintFiles`, called from the Stripe
 * webhook before anything reads these paths.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const limited = await enforceRateLimit(request, LIMITS.order);
    if (limited) return limited;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Unknown order." }, { status: 400 });
    }

    const { orderId } = parsed.data;
    const unauthorized = requireOrderToken(request, orderId);
    if (unauthorized) return unauthorized;
    const supabase = supabaseAdmin();

    const { data: order, error: lookupError } = await supabase
      .from("orders")
      .select("id, status")
      .eq("id", orderId)
      .maybeSingle();

    if (lookupError) throw new Error(lookupError.message);
    if (!order) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }
    if (order.status !== "pending_payment") {
      return Response.json(
        { error: "This order has already been submitted for printing." },
        { status: 409 },
      );
    }

    const backend = printStore();
    const interiorPath = printFilePath(orderId, "interior", backend);
    const coverPath = printFilePath(orderId, "cover", backend);

    const [interior, cover] =
      backend === "supabase"
        ? await Promise.all([signUpload(interiorPath), signUpload(coverPath)])
        : [{ path: interiorPath }, { path: coverPath }];

    const { error: updateError } = await supabase
      .from("orders")
      .update({ interior_path: interiorPath, cover_path: coverPath })
      .eq("id", orderId)
      // Paid in the moment since the read above: the files have been frozen
      // and the order must keep pointing at the frozen copies.
      .eq("status", "pending_payment");

    if (updateError) throw new Error(updateError.message);

    if (backend === "r2") {
      return Response.json({ backend, interior, cover });
    }
    return Response.json({
      backend,
      endpoint: resumableUploadEndpoint(),
      bucket: STORAGE_BUCKET,
      interior,
      cover,
    });
  } catch (error) {
    return routeError(error, "Upload URLs could not be created.");
  }
}

async function signUpload(
  path: string,
): Promise<{ path: string; signedUrl: string; token: string }> {
  const { data, error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .createSignedUploadUrl(path, { upsert: true });

  if (error || !data) {
    throw new Error(error?.message ?? `Could not sign upload for ${path}`);
  }
  return { path, signedUrl: data.signedUrl, token: data.token };
}
