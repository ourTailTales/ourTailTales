import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { isConfigured, readEnv, requireEnv } from "@/lib/env";

/**
 * Server-only Supabase access.
 *
 * The service-role key never leaves the server: no Supabase client is ever
 * constructed in the browser, and the storage bucket is private. Clients only
 * ever receive short-lived signed URLs minted by route handlers.
 */

export const STORAGE_BUCKET =
  readEnv("SUPABASE_STORAGE_BUCKET") ?? "ourtailtales-orders";

/**
 * Preview books — free drafts and saved book projects alike. Private, like
 * every other bucket; readers only ever get signed URLs.
 */
export const PREVIEW_BUCKET = "book-previews";

let cached: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (cached) return cached;

  const [url, serviceRoleKey] = requireEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
  );

  cached = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export function supabaseConfigured(): boolean {
  return isConfigured("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY");
}

/**
 * Where browsers send resumable (TUS) uploads that carry a signed upload
 * token: the `/sign` variant of Supabase's resumable endpoint, which takes
 * the token as `x-signature` instead of a user's JWT. On a hosted project
 * this is the direct storage hostname, which Supabase recommends for large
 * uploads.
 */
export function resumableUploadEndpoint(): string {
  const [url] = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const base = new URL(url);
  const hosted = base.hostname.match(/^([a-z0-9]+)\.supabase\.co$/);
  if (hosted) base.hostname = `${hosted[1]}.storage.supabase.co`;
  return `${base.origin}/storage/v1/upload/resumable/sign`;
}

/** Object paths for one order's temporary print files. */
/**
 * `interior` and `cover` are where the browser uploads, through signed URLs
 * that stay usable for hours afterwards. The `frozen-` pair is where the
 * server copies them the moment payment lands, and no client is ever given a
 * URL for those. What gets printed is read from the frozen pair.
 */
export function orderAssetPath(
  orderId: string,
  kind: "interior" | "cover" | "frozen-interior" | "frozen-cover",
): string {
  return `orders/${orderId}/${kind}.pdf`;
}
