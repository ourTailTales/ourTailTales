import { STORAGE_BUCKET, orderAssetPath, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Whether both of an order's print files are in storage, not only promised.
 *
 * An order's file paths are written when its upload URLs are handed out
 * (`/api/order-assets`), before anything has been uploaded. The upload now
 * carries on behind the checkout pages (`print-upload.ts`), so a payment
 * must not be set up on the strength of the paths alone: a tab closed or
 * reloaded part way through would leave an order paid for with no book to
 * print. An object only appears in storage once its upload has finished.
 */
export async function printFilesStored(orderId: string): Promise<boolean> {
  const interior = orderAssetPath(orderId, "interior");
  const cover = orderAssetPath(orderId, "cover");
  const folder = interior.slice(0, interior.lastIndexOf("/"));
  const { data, error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .list(folder, { limit: 100 });
  if (error) throw new Error(error.message);
  const sizeOf = (path: string): number => {
    const name = path.slice(path.lastIndexOf("/") + 1);
    const file = (data ?? []).find((entry) => entry.name === name);
    return Number((file?.metadata as { size?: number } | null)?.size ?? 0);
  };
  return sizeOf(interior) > 0 && sizeOf(cover) > 0;
}
