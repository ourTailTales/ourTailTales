import { RETRY_DELAYS, TicketRefusedError, fingerprint, type KeyValueStore } from "@/lib/order/resumable-upload";

/**
 * One print file's upload to Cloudflare R2, as an S3 multipart upload.
 *
 * The server (`/api/order-assets/multipart`, behind the order's token) starts
 * the upload, hands out presigned `UploadPart` URLs for this order's key only,
 * lists what R2 already holds, and completes it. The browser only PUTs the
 * bytes, a part at a time, to those URLs, and never sees an R2 credential.
 *
 * A part is all or nothing: one dropped connection loses the part it was on
 * and nothing before it. After a failure the client waits (the same backoff
 * as the TUS upload it replaces), asks the server which parts R2 has, and
 * sends only the rest. The upload's id is kept in `localStorage` under a
 * fingerprint of the file, so the same bytes resume even from a new page.
 *
 * Part size: R2 takes parts of at least 5 MiB (the last may be smaller), and
 * every part but the last must be the same size. The smallest allowed is used
 * deliberately. On Supabase, Cloudflare cut any single request at about
 * 125 s, and connections at ~25 KB/s only got through because TUS kept a
 * cut-off piece's partial bytes; a cut-off S3 part keeps nothing. A 5 MiB part
 * needs about 42 KB/s to finish inside 125 s, so if R2's endpoint cuts long
 * requests the same way, links slower than that will retry the same part
 * forever and give up. That has to be measured live; the size is one constant.
 * To give each part the whole connection, the two files go one after the
 * other (`print-upload.ts`) and parts go one at a time, until parts are seen
 * finishing quickly, when a few are sent side by side.
 */

/** R2's minimum part size, and every part's size but the last's. */
export const PART_SIZE = 5 * 1024 * 1024;

/** The largest print file accepted. Real interiors are 100 to 250 MB. */
export const MAX_PRINT_FILE_BYTES = 1024 * 1024 * 1024;

/** Part URLs asked for in one request. */
export const SIGN_BATCH = 16;

/** Part URLs last 30 minutes (`URL_TTL_SECONDS` on the server); fresh ones are asked for after 20. */
export const URL_RENEW_AFTER_MS = 20 * 60 * 1000;

/** A part this quick means the connection has room for more than one at a time. */
const FAST_PART_MS = 15_000;
const SLOW_PART_MS = 45_000;
const MAX_CONCURRENCY = 3;

/** R2 aborts unfinished multipart uploads after seven days by default. */
const UPLOAD_KEPT_MS = 6 * 24 * 60 * 60 * 1000;

export function partCount(size: number, partSize: number = PART_SIZE): number {
  return Math.max(1, Math.ceil(size / partSize));
}

/** The server no longer has this upload (aborted, expired or completed). */
export class UploadGoneError extends Error {}

/** A failure worth waiting and trying again after. */
export class RetryableUploadError extends Error {}

/** The server could not complete because parts were missing or changed. */
export class PartsIncompleteError extends RetryableUploadError {}

class AbortedError extends Error {}

export type UploadedPart = { partNumber: number; etag: string; size: number };

/** The server half, for one file. Each call is authorised by the order's token. */
export type MultipartApi = {
  create(size: number): Promise<{ uploadId: string; partSize: number }>;
  sign(uploadId: string, partNumbers: number[]): Promise<Record<number, string>>;
  /** Throws `UploadGoneError` when the upload no longer exists. */
  list(uploadId: string): Promise<UploadedPart[]>;
  complete(uploadId: string, size: number, parts: { partNumber: number; etag: string }[]): Promise<void>;
};

export type PutResult = { status: number; etag: string | null };

/** Sends one part. Rejects on a network failure, resolves with any HTTP status. */
export type PutPart = (
  url: string,
  body: Blob,
  options: { signal: AbortSignal; onProgress: (loaded: number) => void },
) => Promise<PutResult>;

export type MultipartFile = {
  /** Uploads or carries on until stored. Rejects once retries run out; calling again resumes. */
  start(): Promise<void>;
  abort(): void;
};

type Options = {
  file: Blob;
  /** Names the file in `localStorage`; the order's path for this kind. */
  path: string;
  api: MultipartApi;
  onProgress?: (sent: number, total: number) => void;
  store?: KeyValueStore | null;
  put?: PutPart;
  retryDelays?: number[];
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  maxConcurrency?: number;
};

const STORE_PREFIX = "ourtailtales-multipart::";

export function multipartUpload(options: Options): MultipartFile {
  const { file, api } = options;
  const total = file.size;
  const now = options.now ?? Date.now;
  const delays = options.retryDelays ?? RETRY_DELAYS;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const put = options.put ?? defaultPut;
  const store = options.store === undefined ? browserStore() : options.store;
  const maxConcurrency = options.maxConcurrency ?? MAX_CONCURRENCY;

  let uploadId: string | null = null;
  let partSize = PART_SIZE;
  let checkedStore = false;
  /** Parts R2 has, as far as this client knows. */
  let done = new Map<number, UploadedPart>();
  /** Whether `done` must be read again from the server before trusting it. */
  let mustList = false;
  const urls = new Map<number, { url: string; at: number }>();
  let signing: Promise<void> | null = null;
  const inFlight = new Map<number, number>();
  let concurrency = 1;
  let running: Promise<void> | null = null;
  let aborted = false;
  let controller: AbortController | null = null;
  let storeKey: string | null = null;

  const report = (): void => {
    let sent = 0;
    for (const part of done.values()) sent += part.size;
    for (const loaded of inFlight.values()) sent += loaded;
    options.onProgress?.(Math.min(sent, total), total);
  };

  const sizeOf = (partNumber: number): number => Math.min(partSize, total - (partNumber - 1) * partSize);

  /* -------- the upload's id, remembered for resuming from a new page -------- */

  const keyFor = async (): Promise<string> => (storeKey ??= `${STORE_PREFIX}${await fingerprint(file, options.path)}`);

  const remembered = async (): Promise<{ uploadId: string; partSize: number } | null> => {
    if (!store) return null;
    try {
      const raw = store.getItem(await keyFor());
      if (!raw) return null;
      const saved = JSON.parse(raw) as { uploadId?: string; partSize?: number; at?: number };
      if (!saved.uploadId || !saved.partSize || now() - Number(saved.at ?? 0) > UPLOAD_KEPT_MS) {
        store.removeItem(await keyFor());
        return null;
      }
      return { uploadId: saved.uploadId, partSize: saved.partSize };
    } catch {
      return null;
    }
  };

  const remember = async (): Promise<void> => {
    if (!store || !uploadId) return;
    try {
      store.setItem(await keyFor(), JSON.stringify({ uploadId, partSize, at: now() }));
    } catch {
      // Full or blocked: it still uploads, it just cannot resume after a reload.
    }
  };

  const forget = async (): Promise<void> => {
    if (!store) return;
    try {
      store.removeItem(await keyFor());
    } catch {
      // Nothing to do.
    }
  };

  /* ------------------------------- part URLs ------------------------------- */

  const fresh = (partNumber: number): string | null => {
    const entry = urls.get(partNumber);
    return entry && now() - entry.at < URL_RENEW_AFTER_MS ? entry.url : null;
  };

  const urlFor = async (partNumber: number, pending: number[]): Promise<string> => {
    for (let round = 0; round < 3; round += 1) {
      const url = fresh(partNumber);
      if (url) return url;
      if (!signing) {
        const wanted = [partNumber, ...pending.filter((n) => n !== partNumber && !fresh(n))].slice(0, SIGN_BATCH);
        const id = uploadId!;
        signing = api
          .sign(id, wanted)
          .then((signed) => {
            const at = now();
            for (const [n, url] of Object.entries(signed)) urls.set(Number(n), { url, at });
          })
          .finally(() => {
            signing = null;
          });
      }
      await signing;
    }
    throw new RetryableUploadError(`No upload URL was issued for part ${partNumber}`);
  };

  /* --------------------------------- parts --------------------------------- */

  const sendPart = async (partNumber: number, pending: number[], signal: AbortSignal): Promise<void> => {
    const url = await urlFor(partNumber, pending);
    if (signal.aborted) throw new AbortedError("aborted");
    const start = (partNumber - 1) * partSize;
    const body = file.slice(start, start + sizeOf(partNumber));
    const began = now();
    inFlight.set(partNumber, 0);
    let result: PutResult;
    try {
      result = await put(url, body, {
        signal,
        onProgress: (loaded) => {
          inFlight.set(partNumber, Math.min(loaded, body.size));
          report();
        },
      });
    } catch (error) {
      if (signal.aborted) throw new AbortedError("aborted");
      // R2 answers an expired URL with a 403 that carries no CORS headers, so
      // the browser reports it as a network failure. Fresh URLs are one
      // request away, so every failure gets them.
      urls.clear();
      throw new RetryableUploadError(`Part ${partNumber} failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      inFlight.delete(partNumber);
    }
    if (result.status === 404) throw new UploadGoneError("The upload is no longer on the server");
    if (result.status === 403) {
      // An expired or refused URL: every URL in hand is suspect.
      urls.clear();
      throw new RetryableUploadError(`Part ${partNumber} was refused (403)`);
    }
    if (result.status < 200 || result.status >= 300) {
      urls.clear();
      throw new RetryableUploadError(`Part ${partNumber} failed (${result.status})`);
    }
    // Without the ETag (a bucket whose CORS does not expose it) the part is
    // still stored; the server reads the ETags back from R2 to complete.
    done.set(partNumber, { partNumber, etag: result.etag ?? "", size: body.size });
    const took = now() - began;
    if (took < FAST_PART_MS) concurrency = maxConcurrency;
    else if (took > SLOW_PART_MS) concurrency = 1;
    report();
  };

  const sendAll = (pending: number[], signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      const queue = [...pending];
      let active = 0;
      let failed = false;
      const pump = (): void => {
        if (failed) return;
        if (queue.length === 0 && active === 0) {
          resolve();
          return;
        }
        while (active < concurrency && queue.length > 0) {
          const partNumber = queue.shift()!;
          active += 1;
          sendPart(partNumber, queue, signal).then(
            () => {
              active -= 1;
              pump();
            },
            (error: unknown) => {
              if (failed) return;
              failed = true;
              reject(error);
            },
          );
        }
      };
      pump();
    });

  /* -------------------------------- attempts -------------------------------- */

  /** Set while the server is asked to complete; a retry then asks again rather than listing. */
  let completing = false;

  const attempt = async (signal: AbortSignal): Promise<void> => {
    completing = false;
    if (!uploadId && !checkedStore) {
      checkedStore = true;
      const saved = await remembered();
      if (saved) {
        uploadId = saved.uploadId;
        partSize = saved.partSize;
        mustList = true;
      }
    }

    if (uploadId && mustList) {
      const listed = await api.list(uploadId);
      // Only parts of the size this file needs count; anything else is
      // sent again (and replaced).
      done = new Map(
        listed
          .filter((part) => part.partNumber >= 1 && part.partNumber <= partCount(total, partSize) && part.size === sizeOf(part.partNumber))
          .map((part) => [part.partNumber, part]),
      );
      mustList = false;
      report();
    }

    if (!uploadId) {
      const created = await api.create(total);
      uploadId = created.uploadId;
      partSize = created.partSize;
      done = new Map();
      urls.clear();
      await remember();
    }

    const count = partCount(total, partSize);
    const pending: number[] = [];
    for (let n = 1; n <= count; n += 1) if (!done.has(n)) pending.push(n);
    await sendAll(pending, signal);

    const parts = [...done.values()].sort((a, b) => a.partNumber - b.partNumber);
    completing = true;
    await api.complete(uploadId, total, parts.map(({ partNumber, etag }) => ({ partNumber, etag })));
    await forget();
  };

  const run = async (): Promise<void> => {
    let failures = 0;
    for (;;) {
      if (aborted) throw new AbortedError("aborted");
      controller = new AbortController();
      const before = done.size;
      try {
        await attempt(controller.signal);
        options.onProgress?.(total, total);
        return;
      } catch (error) {
        if (aborted || error instanceof AbortedError) throw new AbortedError("aborted");
        if (error instanceof TicketRefusedError) throw error;
        if (error instanceof UploadGoneError) {
          uploadId = null;
          done = new Map();
          urls.clear();
          mustList = false;
          await forget();
          report();
        } else {
          // What R2 holds is read again before the next try: a part whose
          // response was lost may be there, one thought sent may not be. A
          // completion that failed in transit is simply asked for again (it
          // may have gone through, and listing a finished upload finds
          // nothing), unless the server said parts were missing.
          mustList = uploadId !== null && (!completing || error instanceof PartsIncompleteError);
        }
        // The count starts again whenever a part got through.
        if (done.size > before) failures = 0;
        if (failures >= delays.length) throw error;
        await sleep(delays[failures]);
        failures += 1;
      }
    }
  };

  return {
    start() {
      aborted = false;
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
    abort() {
      aborted = true;
      controller?.abort();
    },
  };
}

/**
 * `XMLHttpRequest` in a browser, for upload progress within a part (a 5 MiB
 * part can take minutes on a slow link); `fetch` elsewhere.
 */
const defaultPut: PutPart = (url, body, { signal, onProgress }) => {
  if (typeof XMLHttpRequest === "undefined") {
    return fetch(url, { method: "PUT", body, signal }).then((response) => {
      onProgress(body.size);
      return { status: response.status, etag: response.headers.get("etag") };
    });
  }
  return new Promise<PutResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => resolve({ status: xhr.status, etag: xhr.getResponseHeader("ETag") });
    xhr.onerror = () => reject(new Error("network error"));
    xhr.ontimeout = () => reject(new Error("timed out"));
    xhr.onabort = () => reject(new Error("aborted"));
    const stop = (): void => xhr.abort();
    signal.addEventListener("abort", stop, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    xhr.send(body);
  });
};

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
