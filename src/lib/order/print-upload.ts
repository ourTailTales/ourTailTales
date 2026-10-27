import {
  TicketRefusedError,
  resumableUpload,
  type ResumableFile,
  type UploadTicket,
} from "@/lib/order/resumable-upload";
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
 * Each file goes up in resumable 6 MB pieces (`resumable-upload.ts`), so a
 * slow or flaky connection loses at most the piece it was on: after a drop
 * it waits and carries on, and "try again" after it has given up resumes
 * from what the server already has rather than starting over.
 *
 * Plain module state, like the photo store: client-side navigation keeps
 * it, from the book to the checkout pages, and a reload loses it (the files
 * themselves live only in this tab).
 */

export type PrintUploadStatus = "uploading" | "done" | "failed";

export type PrintUploadSnapshot = {
  orderId: string;
  status: PrintUploadStatus;
  /** Whole percent of both files' bytes the server has, 0 to 100. */
  percent: number;
};

type Kind = "interior" | "cover";

type Upload = {
  orderId: string;
  orderToken: string;
  /** Held until they are stored, then let go. */
  files: { interior: Blob; cover: Blob } | null;
  /** The two resumable uploads, kept across retries so they resume. */
  transfers: Record<Kind, ResumableFile> | null;
  sent: Record<Kind, number>;
  status: PrintUploadStatus;
  percent: number;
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
  snapshot = current ? { orderId: current.orderId, status: current.status, percent: current.percent } : null;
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

const UPLOAD_FAILED = "Your print files could not be uploaded. Please try again in a moment.";

type Tickets = Record<Kind, UploadTicket>;

/**
 * Upload tokens for both files, from the server, which checks the order's
 * token. Asked for at the start of every attempt (so a retry an hour later
 * is not refused) and again when a long upload outlasts them.
 */
async function issueTickets(upload: Upload): Promise<Tickets> {
  let response: Response;
  try {
    response = await fetch("/api/order-assets", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-order-token": upload.orderToken,
        ...postHogHeaders(),
      },
      body: JSON.stringify({ orderId: upload.orderId }),
    });
  } catch {
    throw new Error(UPLOAD_FAILED);
  }
  const body = (await response.json().catch(() => ({}))) as {
    endpoint?: string;
    bucket?: string;
    interior?: { path: string; token: string };
    cover?: { path: string; token: string };
    error?: string;
  };
  if (!response.ok || !body.endpoint || !body.bucket || !body.interior || !body.cover) {
    const message = body.error ?? UPLOAD_FAILED;
    // The order was paid or is unknown: asking again will not help.
    throw response.status >= 400 && response.status < 500 && response.status !== 429
      ? new TicketRefusedError(message)
      : new Error(message);
  }
  const ticket = (file: { path: string; token: string }): UploadTicket => ({
    endpoint: body.endpoint!,
    bucket: body.bucket!,
    path: file.path,
    token: file.token,
  });
  return { interior: ticket(body.interior), cover: ticket(body.cover) };
}

async function send(upload: Upload): Promise<void> {
  const files = upload.files;
  if (!files) return;
  const tickets = await issueTickets(upload);
  upload.markRegistered();

  // One request for fresh tokens serves both files.
  let renewing: Promise<Tickets> | null = null;
  const renew = (kind: Kind) => async (): Promise<UploadTicket> => {
    renewing ??= issueTickets(upload).finally(() => {
      setTimeout(() => {
        renewing = null;
      }, 0);
    });
    return (await renewing)[kind];
  };

  if (!upload.transfers) {
    const transfer = (kind: Kind): ResumableFile =>
      resumableUpload({
        file: files[kind],
        ticket: tickets[kind],
        renewTicket: renew(kind),
        onProgress: (sent) => {
          upload.sent[kind] = sent;
          const total = files.interior.size + files.cover.size;
          const percent = total > 0 ? Math.min(100, Math.floor(((upload.sent.interior + upload.sent.cover) / total) * 100)) : 0;
          if (percent !== upload.percent && upload === current) {
            upload.percent = percent;
            publish();
          }
        },
      });
    upload.transfers = { interior: transfer("interior"), cover: transfer("cover") };
  } else {
    upload.transfers.interior.useTicket(tickets.interior);
    upload.transfers.cover.useTicket(tickets.cover);
  }

  const { interior, cover } = upload.transfers;
  const results = await Promise.allSettled([interior.start(), cover.start()]);
  if (results.some((result) => result.status === "rejected")) {
    const refusal = results
      .map((result) => (result.status === "rejected" ? (result.reason as { causingError?: unknown }) : null))
      .map((reason) => (reason instanceof TicketRefusedError ? reason : reason?.causingError))
      .find((reason): reason is TicketRefusedError => reason instanceof TicketRefusedError);
    throw new Error(refusal?.message ?? UPLOAD_FAILED);
  }
}

function run(upload: Upload): Promise<void> {
  upload.status = "uploading";
  if (typeof window !== "undefined") window.addEventListener("beforeunload", holdPage);
  publish();
  upload.done = send(upload).then(
    () => {
      upload.status = "done";
      upload.percent = 100;
      upload.files = null;
      upload.transfers = null;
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
  current?.transfers?.interior.abort();
  current?.transfers?.cover.abort();
  watchConnection();
  current = {
    orderId: args.orderId,
    orderToken: args.orderToken,
    files: { interior: args.interior, cover: args.cover },
    transfers: null,
    sent: { interior: 0, cover: 0 },
    status: "uploading",
    percent: 0,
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

/**
 * A failed upload is tried again by itself when the browser says it is back
 * online, so a customer who lost signal does not have to notice.
 */
let watching = false;
function watchConnection(): void {
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener("online", () => {
    if (current?.status === "failed") retryPrintUpload(current.orderId);
  });
}
