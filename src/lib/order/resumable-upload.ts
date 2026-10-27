import { Upload, type DetailedError, type HttpRequest, type HttpResponse, type PreviousUpload, type UrlStorage } from "tus-js-client";

/**
 * One print file's upload to Supabase Storage, in resumable pieces.
 *
 * A print file can be hundreds of megabytes, and a customer's connection
 * can run at a few dozen kilobytes a second. A single PUT of the whole file
 * is all or nothing: one drop, or one proxy that gives up on a request
 * after a few minutes, and it starts again from nothing. This sends it with
 * the TUS protocol instead (Supabase's `/upload/resumable` endpoint), 6 MB
 * at a time, and after a drop asks the server how much it has and carries
 * on from there.
 *
 * Authorisation is the signed upload token `createSignedUploadUrl` makes for
 * one object path (issued by `/api/order-assets`, which checks the order's
 * token), sent as `x-signature` to the signed variant of the endpoint. The
 * token names its path and lasts two hours; every request carries it, so a
 * long upload asks for a fresh one before it runs out, and again if one is
 * refused. The service key never reaches the browser.
 *
 * Where the upload is (its TUS URL) is kept in `localStorage` under the
 * order's path and a fingerprint of the file's bytes, so the same file
 * picks up where it stopped even after the page that started it is gone.
 */

/** Supabase's resumable endpoint takes 6 MB chunks, and only those. */
export const CHUNK_SIZE = 6 * 1024 * 1024;

/**
 * Waits between attempts after a failure, in ms. The count starts again
 * whenever a chunk gets through, so this is how long the upload keeps
 * trying with no progress at all (about eight minutes) before it gives up
 * and asks the customer.
 */
export const RETRY_DELAYS = [0, 1_000, 3_000, 5_000, 10_000, 20_000, 30_000, 30_000, 60_000, 60_000, 60_000, 60_000, 60_000, 60_000];

/** Tokens last two hours; a fresh one is asked for well before that. */
export const TICKET_RENEW_AFTER_MS = 60 * 60 * 1000;

/** Supabase keeps an unfinished upload for 24 hours. */
const UPLOAD_KEPT_MS = 24 * 60 * 60 * 1000;

/** What `/api/order-assets` hands out for one file. */
export type UploadTicket = {
  /** The signed resumable endpoint, `…/storage/v1/upload/resumable/sign`. */
  endpoint: string;
  bucket: string;
  path: string;
  /** The signed upload token for `path`. */
  token: string;
};

/** Thrown by a `renewTicket` that will not succeed by asking again. */
export class TicketRefusedError extends Error {}

/** A response that says the token was not accepted. */
class TokenNotAcceptedError extends Error {}

/** A HEAD that failed for a reason other than the upload being gone. */
class ResumeCheckFailedError extends Error {}

export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem"> & {
  readonly length: number;
  key(index: number): string | null;
};

export type ResumableFile = {
  /**
   * Uploads the file, or carries on with it, until it is stored. Rejects
   * once the retries run out; calling it again then resumes from where the
   * server has it. While it runs, calling it again returns the same promise.
   */
  start(): Promise<void>;
  /** Uses this token from now on (a retry gets fresh ones). */
  useTicket(ticket: UploadTicket): void;
  abort(): void;
};

type Options = {
  file: Blob | Uint8Array;
  ticket: UploadTicket;
  /** A fresh ticket for the same path, when the one in hand is old or refused. */
  renewTicket: () => Promise<UploadTicket>;
  onProgress?: (sent: number, total: number) => void;
  /** Where the upload's URL is kept for resuming. Defaults to `localStorage`. */
  store?: KeyValueStore | null;
  retryDelays?: number[];
  now?: () => number;
};

export function resumableUpload(options: Options): ResumableFile {
  const now = options.now ?? Date.now;
  const store = options.store === undefined ? browserStore() : options.store;
  let ticket = options.ticket;
  let ticketAt = now();
  let stale = false;
  let renewing: Promise<void> | null = null;
  let running: Promise<void> | null = null;
  let resumedFromStore = false;

  const renew = (): Promise<void> => {
    renewing ??= options
      .renewTicket()
      .then((fresh) => {
        ticket = fresh;
        ticketAt = now();
        stale = false;
      })
      .finally(() => {
        renewing = null;
      });
    return renewing;
  };

  let settle: { resolve: () => void; reject: (error: Error) => void } | null = null;

  const upload = new Upload(options.file as Blob, {
    endpoint: ticket.endpoint,
    chunkSize: CHUNK_SIZE,
    retryDelays: options.retryDelays ?? RETRY_DELAYS,
    uploadDataDuringCreation: false,
    removeFingerprintOnSuccess: true,
    storeFingerprintForResuming: store != null,
    urlStorage: store ? keyValueUrlStorage(store, now) : noUrlStorage,
    fingerprint: () => fingerprint(options.file, ticket.path),
    metadata: {
      bucketName: ticket.bucket,
      objectName: ticket.path,
      contentType: "application/pdf",
      cacheControl: "3600",
    },
    headers: { "x-upsert": "true" },
    async onBeforeRequest(req: HttpRequest) {
      if (stale || now() - ticketAt > TICKET_RENEW_AFTER_MS) await renew();
      req.setHeader("x-signature", ticket.token);
    },
    async onAfterResponse(req: HttpRequest, res: HttpResponse) {
      if (tokenNotAccepted(req, res)) {
        stale = true;
        // Thrown here rather than left to the library, so the upload's URL
        // is kept: a refused HEAD would otherwise start the file over.
        throw new TokenNotAcceptedError(`Upload token not accepted (${res.getStatus()})`);
      }
      const status = res.getStatus();
      if (req.getMethod() === "HEAD" && (status < 200 || status >= 300) && status !== 404 && status !== 410) {
        // Likewise: left alone, the library answers any failed HEAD (a 502
        // from a proxy, say) by starting a new upload from nothing. Only a
        // lost upload (404, 410: Supabase drops them after 24 hours) should.
        throw new ResumeCheckFailedError(`Could not check the upload (${status})`);
      }
    },
    // Only asked while retries remain (the library counts them).
    onShouldRetry(error: DetailedError) {
      const cause = error.causingError;
      if (cause instanceof TicketRefusedError) return false;
      if (cause instanceof TokenNotAcceptedError || cause instanceof ResumeCheckFailedError) return true;
      const status = error.originalResponse?.getStatus() ?? 0;
      // Network failures (0), server errors, locks and conflicts pass; the
      // library's default gives up while the browser says it is offline,
      // which on a flaky phone is exactly when waiting a moment helps.
      return status === 0 || status >= 500 || status === 409 || status === 423 || status === 429;
    },
    onProgress(sent: number, total: number) {
      options.onProgress?.(sent, total);
    },
    onSuccess() {
      settle?.resolve();
    },
    onError(error: Error) {
      settle?.reject(error);
    },
  });

  return {
    start() {
      running ??= (async () => {
        try {
          await new Promise<void>((resolve, reject) => {
            settle = { resolve, reject };
            void (async () => {
              if (!resumedFromStore && store) {
                resumedFromStore = true;
                const previous = await upload.findPreviousUploads().catch(() => []);
                const latest = previous.sort((a, b) => b.creationTime.localeCompare(a.creationTime))[0];
                if (latest) upload.resumeFromPreviousUpload(latest);
              }
              upload.start();
            })().catch(reject);
          });
        } finally {
          running = null;
          settle = null;
        }
      })();
      return running;
    },
    useTicket(fresh: UploadTicket) {
      ticket = fresh;
      ticketAt = now();
      stale = false;
    },
    abort() {
      void upload.abort();
    },
  };
}

function tokenNotAccepted(req: HttpRequest, res: HttpResponse): boolean {
  const status = res.getStatus();
  if (status !== 400 && status !== 401 && status !== 403) return false;
  // A HEAD has no body to read; a refused token is the only 400/401/403 it
  // gives (a lost upload is a 404).
  if (req.getMethod() === "HEAD") return true;
  return /signature|jws|jwt|expired|token|unauthori[sz]ed|access ?denied/i.test(res.getBody() ?? "");
}

/**
 * Names this file at this path: the path (which holds the order), the size,
 * and a hash of its first and last 64 KB, so a different file made for the
 * same order never resumes into this one's upload.
 */
export async function fingerprint(file: Blob | Uint8Array, path: string): Promise<string> {
  const size = file instanceof Blob ? file.size : file.byteLength;
  const edge = 64 * 1024;
  const read = async (start: number, end: number): Promise<Uint8Array> =>
    file instanceof Blob ? new Uint8Array(await file.slice(start, end).arrayBuffer()) : file.subarray(start, end);
  let hash = "";
  try {
    const head = await read(0, Math.min(edge, size));
    const tail = await read(Math.max(0, size - edge), size);
    const joined = new Uint8Array(head.byteLength + tail.byteLength);
    joined.set(head, 0);
    joined.set(tail, head.byteLength);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", joined);
    hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    // No WebCrypto (an insecure origin): the path and size still separate orders.
  }
  return `ourtailtales:${path}:${size}:${hash}`;
}

const STORE_PREFIX = "ourtailtales-upload::";

/** One remembered upload per fingerprint, dropped once Supabase would have. */
export function keyValueUrlStorage(store: KeyValueStore, now: () => number = Date.now): UrlStorage {
  const keyFor = (fingerprint: string): string => `${STORE_PREFIX}${fingerprint}`;
  const read = (key: string): PreviousUpload | null => {
    try {
      const raw = store.getItem(key);
      if (!raw) return null;
      const upload = JSON.parse(raw) as PreviousUpload;
      if (now() - Date.parse(upload.creationTime) > UPLOAD_KEPT_MS) {
        store.removeItem(key);
        return null;
      }
      return { ...upload, urlStorageKey: key };
    } catch {
      return null;
    }
  };
  const keys = (): string[] => {
    const found: string[] = [];
    try {
      for (let index = 0; index < store.length; index += 1) {
        const key = store.key(index);
        if (key?.startsWith(STORE_PREFIX)) found.push(key);
      }
    } catch {
      // Storage unavailable: nothing remembered.
    }
    return found;
  };
  return {
    async findAllUploads() {
      return keys().flatMap((key) => read(key) ?? []);
    },
    async findUploadsByFingerprint(fingerprint: string) {
      const upload = read(keyFor(fingerprint));
      return upload ? [upload] : [];
    },
    async removeUpload(urlStorageKey: string) {
      try {
        store.removeItem(urlStorageKey);
      } catch {
        // Nothing to do.
      }
    },
    async addUpload(fingerprint: string, upload: PreviousUpload) {
      const key = keyFor(fingerprint);
      for (const other of keys()) read(other); // drops expired ones
      try {
        store.setItem(key, JSON.stringify(upload));
      } catch {
        // Full or blocked: the upload still runs, it just cannot be resumed after a reload.
      }
      return key;
    },
  };
}

const noUrlStorage: UrlStorage = {
  findAllUploads: async () => [],
  findUploadsByFingerprint: async () => [],
  removeUpload: async () => {},
  addUpload: async () => "",
};

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
