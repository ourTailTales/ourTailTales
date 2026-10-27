import { postHogHeaders } from "@/lib/posthog-client";

/**
 * The print files' upload, carried on behind the checkout pages.
 *
 * Uploading is the one part of placing an order that waits on the
 * customer's connection rather than their device, and it can be slow: a
 * 7 MB interior took four and a half minutes to reach storage in a test on
 * a connection that was otherwise fast. It used to sit between "Order the
 * hardcover" and the address form. The files are made and checked before
 * the order exists, as before (`print-files.ts`), so once the order is
 * created the upload is started here and the customer goes on to the
 * address while it runs.
 *
 * Nothing can be paid for before it has finished. Continuing to payment
 * waits for it in this tab (`waitForPrintUpload`), and the server will not
 * set up a payment for an order whose files are not in storage
 * (`printFilesStored`), so a reload that cut the upload off is refused there
 * too. While it runs, leaving the page asks first.
 *
 * Plain module state, like the photo store: client-side navigation keeps
 * it, from the book to the checkout pages, and a reload loses it.
 */

export type PrintUploadStatus = "uploading" | "done" | "failed";

export type PrintUploadSnapshot = {
  orderId: string;
  status: PrintUploadStatus;
};

type Upload = {
  orderId: string;
  orderToken: string;
  /** Held until they are stored, then let go. */
  files: { interior: Blob; cover: Blob } | null;
  status: PrintUploadStatus;
  done: Promise<void>;
  /**
   * Settles once the upload links are issued, which is when the order is
   * recorded as having its files. The checkout pages are refused before
   * that, so the move to checkout waits for this (a second), not for the
   * upload itself.
   */
  registered: Promise<void>;
  markRegistered: () => void;
};

let current: Upload | null = null;
let snapshot: PrintUploadSnapshot | null = null;
const listeners = new Set<() => void>();

function publish(): void {
  snapshot = current ? { orderId: current.orderId, status: current.status } : null;
  for (const listener of [...listeners]) listener();
}

/** For `useSyncExternalStore`. */
export function subscribePrintUpload(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function printUploadSnapshot(): PrintUploadSnapshot | null {
  return snapshot;
}

/** Asks before the tab is closed while the files are still on their way. */
function holdPage(event: BeforeUnloadEvent): void {
  event.preventDefault();
}

async function send(upload: Upload): Promise<void> {
  const files = upload.files;
  if (!files) return;
  // Fresh URLs each time, so a retry an hour later is not refused.
  const response = await fetch("/api/order-assets", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-order-token": upload.orderToken,
      ...postHogHeaders(),
    },
    body: JSON.stringify({ orderId: upload.orderId }),
  });
  const urls = (await response.json().catch(() => ({}))) as {
    interior?: { signedUrl: string };
    cover?: { signedUrl: string };
    error?: string;
  };
  if (!response.ok || !urls.interior || !urls.cover) {
    throw new Error(urls.error ?? "Your print files could not be uploaded. Please try again in a moment.");
  }
  upload.markRegistered();
  await Promise.all([put(urls.interior.signedUrl, files.interior), put(urls.cover.signedUrl, files.cover)]);
}

async function put(signedUrl: string, blob: Blob): Promise<void> {
  const response = await fetch(signedUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf", "x-upsert": "true" },
    body: blob,
  });
  if (!response.ok) {
    throw new Error("Your print files could not be uploaded. Please try again in a moment.");
  }
}

function run(upload: Upload): Promise<void> {
  upload.status = "uploading";
  if (typeof window !== "undefined") window.addEventListener("beforeunload", holdPage);
  publish();
  upload.done = send(upload).then(
    () => {
      upload.status = "done";
      upload.files = null;
    },
    (error: unknown) => {
      upload.status = "failed";
      throw error;
    },
  );
  void upload.done
    .catch(() => {})
    .finally(() => {
      if (typeof window !== "undefined") window.removeEventListener("beforeunload", holdPage);
      publish();
    });
  return upload.done;
}

/**
 * Starts uploading an order's two print files, and returns when they are
 * stored. Replaces any earlier upload in this tab.
 */
export function startPrintUpload(args: {
  orderId: string;
  orderToken: string;
  interior: Blob;
  cover: Blob;
}): Promise<void> {
  let markRegistered = (): void => {};
  const registered = new Promise<void>((resolve) => {
    markRegistered = resolve;
  });
  current = {
    orderId: args.orderId,
    orderToken: args.orderToken,
    files: { interior: args.interior, cover: args.cover },
    status: "uploading",
    done: Promise.resolve(),
    registered,
    markRegistered,
  };
  return run(current);
}

/**
 * Resolves once this order's upload links are issued (the order then counts
 * as having its files), or rejects if the upload fails before that.
 */
export function printUploadRegistered(orderId: string): Promise<void> {
  const upload = current;
  if (!upload || upload.orderId !== orderId) return Promise.resolve();
  return Promise.race([upload.registered, upload.done]);
}

/**
 * Waits for this order's upload in this tab, trying once more if it had
 * failed. "none" when this tab is not uploading it: the files went up
 * before, or from somewhere this tab cannot see, and the server decides.
 */
export async function waitForPrintUpload(orderId: string): Promise<"done" | "failed" | "none"> {
  const upload = current;
  if (!upload || upload.orderId !== orderId) return "none";
  if (upload.status === "done") return "done";
  try {
    if (upload.status === "failed") await run(upload);
    else await upload.done;
    return "done";
  } catch {
    return "failed";
  }
}

/** Tries a failed upload again. */
export function retryPrintUpload(orderId: string): void {
  const upload = current;
  if (!upload || upload.orderId !== orderId || upload.status !== "failed") return;
  void run(upload).catch(() => {});
}
