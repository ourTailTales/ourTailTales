import { PART_SIZE, partCount } from "@/lib/order/multipart-upload";
import {
  R2Error,
  completeMultipartUpload,
  createMultipartUpload,
  deleteObject,
  headObject,
  listParts,
  presignUploadPart,
  sameEtag,
} from "@/lib/storage/r2";

/**
 * The server's side of a print file's multipart upload to R2, for one object
 * key. `/api/order-assets/multipart` calls these once it has checked the
 * order; the end-to-end check (`scripts/r2-e2e.test.ts`) calls them directly.
 */

/** How long a part's upload URL works. The browser asks again after 20 minutes. */
export const PART_URL_TTL_SECONDS = 30 * 60;

export async function startPrintUpload(key: string): Promise<{ uploadId: string; partSize: number }> {
  return { uploadId: await createMultipartUpload(key, "application/pdf"), partSize: PART_SIZE };
}

export async function signPrintParts(key: string, uploadId: string, partNumbers: number[]): Promise<Record<number, string>> {
  const urls: Record<number, string> = {};
  for (const partNumber of new Set(partNumbers)) {
    urls[partNumber] = await presignUploadPart(key, uploadId, partNumber, PART_URL_TTL_SECONDS);
  }
  return urls;
}

export type CompleteOutcome = "ok" | "parts_incomplete" | "not_whole";

/**
 * Finishes the upload from what R2 says it holds, not from what the browser
 * says it sent: every part from 1 to the last must be there at the size this
 * file needs. An ETag the browser read that disagrees with R2's means a part
 * was replaced in between, and it is sent again rather than guessed about.
 * Throws `R2Error` `NoSuchUpload` when the upload is gone.
 */
export async function completePrintUpload(
  key: string,
  uploadId: string,
  size: number,
  claimed: { partNumber: number; etag: string }[],
): Promise<CompleteOutcome> {
  const count = partCount(size, PART_SIZE);
  let listed: Awaited<ReturnType<typeof listParts>>;
  try {
    listed = await listParts(key, uploadId);
  } catch (error) {
    // Already completed, by an earlier call whose answer was lost.
    if (error instanceof R2Error && error.code === "NoSuchUpload") {
      const object = await headObject(key);
      if (object?.size === size) return "ok";
    }
    throw error;
  }
  const stored = new Map(listed.map((part) => [part.partNumber, part]));
  const sizeOf = (n: number): number => Math.min(PART_SIZE, size - (n - 1) * PART_SIZE);

  const parts: { partNumber: number; etag: string }[] = [];
  for (let n = 1; n <= count; n += 1) {
    const part = stored.get(n);
    const said = claimed.find((entry) => entry.partNumber === n)?.etag;
    if (!part || part.size !== sizeOf(n) || (said && !sameEtag(said, part.etag))) return "parts_incomplete";
    parts.push({ partNumber: n, etag: part.etag });
  }

  await completeMultipartUpload(key, uploadId, parts);

  const object = await headObject(key);
  if (!object || object.size !== size) {
    // Not what was declared. Removed, so the payment gate sees no file.
    await deleteObject(key).catch(() => undefined);
    return "not_whole";
  }
  return "ok";
}
