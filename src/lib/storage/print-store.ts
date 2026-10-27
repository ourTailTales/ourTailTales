import { STORAGE_BUCKET, orderAssetPath, supabaseAdmin } from "@/lib/supabase/server";
import * as r2 from "@/lib/storage/r2";

/**
 * Where an order's print files (the interior and the cover PDFs) live.
 *
 * New uploads go to Cloudflare R2 when its four `R2_*` variables are set, and
 * to Supabase Storage otherwise, so the app keeps working before the keys are
 * added. Supabase's free plan refuses any object over 50 MB, and a real
 * interior is 100 to 250 MB, so R2 is the real home.
 *
 * Which store holds an order's files is written into the paths on the order
 * itself, so no column or migration is needed and an order keeps being read
 * from wherever its files were put, whatever the switch says today:
 *
 *   `orders/<id>/interior.pdf`     Supabase Storage (every order before R2)
 *   `r2:orders/<id>/interior.pdf`  R2, key `orders/<id>/interior.pdf`
 *
 * Everything that reads, copies, signs or deletes a print file goes through
 * here with the path from the order row. Video Memories and drafts are not
 * print files and stay on Supabase.
 */

export type PrintBackend = "r2" | "supabase";

export type PrintFileKind = "interior" | "cover" | "frozen-interior" | "frozen-cover";

export const R2_PATH_PREFIX = "r2:";

/** Where new print files go. */
export function printStore(): PrintBackend {
  return r2.r2Configured() ? "r2" : "supabase";
}

/** The path recorded on the order for one of its files in `backend`. */
export function printFilePath(orderId: string, kind: PrintFileKind, backend: PrintBackend): string {
  const path = orderAssetPath(orderId, kind);
  return backend === "r2" ? `${R2_PATH_PREFIX}${path}` : path;
}

/** The store a recorded path is in, and its key or path there. */
export function parsePrintPath(stored: string): { backend: PrintBackend; key: string } {
  return stored.startsWith(R2_PATH_PREFIX)
    ? { backend: "r2", key: stored.slice(R2_PATH_PREFIX.length) }
    : { backend: "supabase", key: stored };
}

export function backendOf(stored: string): PrintBackend {
  return parsePrintPath(stored).backend;
}

/** An order's `kind` file in the same store as `sibling`, one of its recorded paths. */
export function siblingPrintPath(sibling: string, orderId: string, kind: PrintFileKind): string {
  return printFilePath(orderId, kind, backendOf(sibling));
}

function requireR2(stored: string): void {
  if (!r2.r2Configured()) {
    throw new Error(`Print file ${stored} is in R2, but the R2_* environment variables are not set.`);
  }
}

/** The file's size in bytes, or null when it is not there. */
export async function printFileSize(stored: string): Promise<number | null> {
  const { backend, key } = parsePrintPath(stored);
  if (backend === "r2") {
    requireR2(stored);
    return (await r2.headObject(key))?.size ?? null;
  }
  const slash = key.lastIndexOf("/");
  const name = key.slice(slash + 1);
  const { data, error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .list(key.slice(0, slash), { search: name, limit: 100 });
  if (error) throw new Error(error.message);
  const entry = (data ?? []).find((file) => file.name === name);
  if (!entry) return null;
  const size = Number((entry.metadata as { size?: number } | null)?.size);
  return Number.isFinite(size) ? size : 0;
}

/** A download URL that lasts `seconds` (at most seven days on R2). */
export async function signPrintDownload(stored: string, seconds: number): Promise<string> {
  const { backend, key } = parsePrintPath(stored);
  if (backend === "r2") {
    requireR2(stored);
    return r2.presignGet(key, Math.min(seconds, r2.MAX_PRESIGN_SECONDS));
  }
  const { data, error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .createSignedUrl(key, seconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? `Could not sign download for ${stored}`);
  }
  return data.signedUrl;
}

export async function downloadPrintFile(stored: string): Promise<Uint8Array> {
  const { backend, key } = parsePrintPath(stored);
  if (backend === "r2") {
    requireR2(stored);
    return r2.getObject(key);
  }
  const { data, error } = await supabaseAdmin().storage.from(STORAGE_BUCKET).download(key);
  if (error || !data) throw new Error(error?.message ?? `Could not download ${stored}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Writes (or replaces) a PDF at `stored`. */
export async function uploadPrintFile(stored: string, bytes: Uint8Array): Promise<void> {
  const { backend, key } = parsePrintPath(stored);
  if (backend === "r2") {
    requireR2(stored);
    return r2.putObject(key, bytes, "application/pdf");
  }
  const { error } = await supabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .upload(key, bytes, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(error.message);
}

/**
 * Copies a file to another path in the same store, replacing what is there.
 * Repeatable: a retry after a half-finished run gives the same result.
 */
export async function copyPrintFile(from: string, to: string): Promise<void> {
  const source = parsePrintPath(from);
  const target = parsePrintPath(to);
  if (source.backend !== target.backend) {
    throw new Error(`Cannot copy ${from} to ${to}: they are in different stores.`);
  }
  if (source.backend === "r2") {
    requireR2(from);
    return r2.copyObject(source.key, target.key);
  }
  const storage = supabaseAdmin().storage.from(STORAGE_BUCKET);
  // Supabase's copy refuses to overwrite, so the destination is cleared first.
  await storage.remove([target.key]).then(
    () => undefined,
    () => undefined,
  );
  const { error } = await storage.copy(source.key, target.key);
  if (error) throw new Error(`Could not copy ${from}: ${error.message}`);
}

/**
 * Removes every print file these orders can have, in both stores: the paths
 * on their rows and, by name, the upload and frozen pairs (a paid order's row
 * points at the frozen copies only). Removing a path that is not there is not
 * an error. Returns how many paths were asked to go.
 */
export async function removeOrderPrintFiles(
  orders: { id: string; paths: (string | null | undefined)[] }[],
): Promise<number> {
  const supabasePaths = new Set<string>();
  const r2Keys = new Set<string>();
  const r2Prefixes = new Set<string>();
  const kinds: PrintFileKind[] = ["interior", "cover", "frozen-interior", "frozen-cover"];

  for (const order of orders) {
    for (const stored of order.paths) {
      if (typeof stored !== "string" || stored.length === 0) continue;
      const { backend, key } = parsePrintPath(stored);
      (backend === "r2" ? r2Keys : supabasePaths).add(key);
    }
    for (const kind of kinds) supabasePaths.add(orderAssetPath(order.id, kind));
    // Under R2 the whole folder goes: anything the order ever wrote there.
    const folder = orderAssetPath(order.id, "interior");
    r2Prefixes.add(folder.slice(0, folder.lastIndexOf("/") + 1));
  }

  if (supabasePaths.size > 0) {
    const { error } = await supabaseAdmin().storage.from(STORAGE_BUCKET).remove([...supabasePaths]);
    if (error) throw new Error(error.message);
  }

  if (r2.r2Configured()) {
    for (const prefix of r2Prefixes) {
      for (const entry of await r2.listObjects(prefix)) r2Keys.add(entry.key);
    }
    for (const key of r2Keys) await r2.deleteObject(key);
  } else if (r2Keys.size > 0) {
    throw new Error("Some print files are in R2, but the R2_* environment variables are not set.");
  }

  return supabasePaths.size + r2Keys.size;
}
