import { printFileSize } from "@/lib/storage/print-store";

/**
 * Whether both of an order's print files are in storage, not only promised.
 *
 * An order's file paths are written when its upload is set up
 * (`/api/order-assets`), before anything has been uploaded. The upload now
 * carries on behind the checkout pages (`print-upload.ts`), so a payment
 * must not be set up on the strength of the paths alone: a tab closed or
 * reloaded part way through would leave an order paid for with no book to
 * print. An object only appears in storage once its upload has finished (on
 * R2, once the multipart upload is completed).
 *
 * Takes the paths recorded on the order, which say which store holds them
 * (`print-store.ts`).
 */
export async function printFilesStored(interiorPath: string, coverPath: string): Promise<boolean> {
  const [interior, cover] = await Promise.all([printFileSize(interiorPath), printFileSize(coverPath)]);
  return (interior ?? 0) > 0 && (cover ?? 0) > 0;
}
