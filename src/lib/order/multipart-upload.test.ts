import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PART_SIZE,
  URL_RENEW_AFTER_MS,
  UploadGoneError,
  multipartUpload,
  type MultipartApi,
  type UploadedPart,
} from "@/lib/order/multipart-upload";
import { TicketRefusedError, type KeyValueStore } from "@/lib/order/resumable-upload";

/**
 * R2 stood in for twice over: `api` is the server route (create, sign, list,
 * complete) over an in-memory multipart store, and the global `fetch` is the
 * presigned part URL the browser PUTs to, which answers with an ETag.
 */
type Upload = { parts: Map<number, { bytes: Uint8Array; etag: string }>; completed: boolean };

let uploads: Map<string, Upload>;
let signed: { uploadId: string; partNumbers: number[] }[];
let completed: { uploadId: string; size: number; parts: { partNumber: number; etag: string }[] }[];
let puts: number[];
let failPut: ((partNumber: number, attempt: number) => "throw" | number | null) | null;
let clock: number;
let created: number;

const etagOf = (bytes: Uint8Array): string => `"etag-${bytes.byteLength}-${bytes[0]}-${bytes[bytes.byteLength - 1]}"`;

function makeApi(overrides: Partial<MultipartApi> = {}): MultipartApi & { calls: string[] } {
  const calls: string[] = [];
  const api: MultipartApi = {
    async create() {
      calls.push("create");
      created += 1;
      const id = `upload-${created}`;
      uploads.set(id, { parts: new Map(), completed: false });
      return { uploadId: id, partSize: PART_SIZE };
    },
    async sign(uploadId, partNumbers) {
      calls.push(`sign ${partNumbers.join(",")}`);
      signed.push({ uploadId, partNumbers });
      return Object.fromEntries(partNumbers.map((n) => [n, `https://r2.test/orders/o/interior.pdf?partNumber=${n}&uploadId=${uploadId}&signedAt=${clock}`]));
    },
    async list(uploadId) {
      calls.push("list");
      const upload = uploads.get(uploadId);
      if (!upload || upload.completed) throw new UploadGoneError("gone");
      return [...upload.parts.entries()].map(([partNumber, part]): UploadedPart => ({ partNumber, etag: part.etag, size: part.bytes.byteLength }));
    },
    async complete(uploadId, size, parts) {
      calls.push("complete");
      completed.push({ uploadId, size, parts });
      uploads.get(uploadId)!.completed = true;
    },
    ...overrides,
  };
  return Object.assign(api, { calls });
}

const attempts = new Map<number, number>();

beforeEach(() => {
  uploads = new Map();
  signed = [];
  completed = [];
  puts = [];
  failPut = null;
  clock = 1_000_000;
  created = 0;
  attempts.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input);
      const partNumber = Number(url.searchParams.get("partNumber"));
      const uploadId = url.searchParams.get("uploadId")!;
      const attempt = (attempts.get(partNumber) ?? 0) + 1;
      attempts.set(partNumber, attempt);
      const failure = failPut?.(partNumber, attempt) ?? null;
      if (failure === "throw") throw new TypeError("Failed to fetch");
      if (typeof failure === "number") return new Response("", { status: failure });
      const upload = uploads.get(uploadId);
      if (!upload) return new Response("<Error><Code>NoSuchUpload</Code></Error>", { status: 404 });
      const bytes = new Uint8Array(await (init.body as Blob).arrayBuffer());
      const etag = etagOf(bytes);
      upload.parts.set(partNumber, { bytes, etag });
      puts.push(partNumber);
      return new Response(null, { status: 200, headers: { ETag: etag } });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function file(size: number): Blob {
  const bytes = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) bytes[index] = (index * 7 + 3) % 251;
  return new Blob([bytes]);
}

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
  };
}

const sleeps: number[] = [];
const options = (overrides: Record<string, unknown> = {}) => ({
  path: "r2:orders/o/interior.pdf",
  store: null,
  now: () => clock,
  sleep: async (ms: number) => {
    sleeps.push(ms);
  },
  retryDelays: [0, 10, 20],
  maxConcurrency: 1,
  ...overrides,
});

beforeEach(() => {
  sleeps.length = 0;
});

describe("multipartUpload", () => {
  it("sends the file in 5 MiB parts, collects each part's ETag and completes with them", async () => {
    const blob = file(2 * PART_SIZE + 1234);
    const api = makeApi();
    const progress: number[] = [];
    await multipartUpload({ ...options(), file: blob, api, onProgress: (sent) => progress.push(sent) }).start();

    expect(puts).toEqual([1, 2, 3]);
    const upload = uploads.get("upload-1")!;
    expect([...upload.parts.values()].map((part) => part.bytes.byteLength)).toEqual([PART_SIZE, PART_SIZE, 1234]);
    expect(completed).toHaveLength(1);
    expect(completed[0].size).toBe(blob.size);
    expect(completed[0].parts).toEqual([1, 2, 3].map((n) => ({ partNumber: n, etag: upload.parts.get(n)!.etag })));
    // The parts put back together are the file.
    const joined = new Uint8Array(await new Blob([...upload.parts.values()].map((part) => part.bytes as BlobPart)).arrayBuffer());
    expect(Buffer.from(joined).equals(Buffer.from(await blob.arrayBuffer()))).toBe(true);
    expect(progress.at(-1)).toBe(blob.size);
    expect(api.calls).toEqual(["create", "sign 1,2,3", "complete"]);
  });

  it("retries a failed part after a wait, asking R2 what it has first, and does not resend the rest", async () => {
    failPut = (partNumber, attempt) => (partNumber === 2 && attempt === 1 ? "throw" : null);
    const api = makeApi();
    await multipartUpload({ ...options(), file: file(3 * PART_SIZE), api }).start();

    expect(puts).toEqual([1, 2, 3]);
    expect(sleeps).toEqual([0]);
    expect(api.calls).toEqual(["create", "sign 1,2,3", "list", "sign 2,3", "complete"]);
    expect(completed).toHaveLength(1);
  });

  it("resumes from the parts R2 lists after giving up, and from a new page with the same file", async () => {
    const store = memoryStore();
    const blob = file(3 * PART_SIZE);
    failPut = (partNumber) => (partNumber === 3 ? 503 : null);
    const first = multipartUpload({ ...options({ store, retryDelays: [] }), file: blob, api: makeApi() });
    await expect(first.start()).rejects.toThrow(/503/);
    expect(puts).toEqual([1, 2]);

    // The same client, started again: lists, and sends only part 3.
    failPut = null;
    const again = makeApi();
    const second = multipartUpload({ ...options({ store }), file: blob, api: again });
    await second.start();
    expect(again.calls).toEqual(["list", "sign 3", "complete"]);
    expect(puts).toEqual([1, 2, 3]);
    expect(completed[0].uploadId).toBe("upload-1");
    // Finished, so nothing is remembered for next time.
    expect(store.length).toBe(0);
  });

  it("starts a new upload when R2 no longer has the remembered one", async () => {
    const store = memoryStore();
    const blob = file(PART_SIZE + 10);
    failPut = (partNumber) => (partNumber === 2 ? "throw" : null);
    await expect(multipartUpload({ ...options({ store, retryDelays: [] }), file: blob, api: makeApi() }).start()).rejects.toThrow();
    uploads.delete("upload-1"); // aborted by R2's lifecycle rule

    failPut = null;
    const api = makeApi();
    await multipartUpload({ ...options({ store }), file: blob, api }).start();
    expect(api.calls).toEqual(["list", "create", "sign 1,2", "complete"]);
    expect(completed[0].uploadId).toBe("upload-2");
  });

  it("asks for fresh part URLs before old ones expire, and after a refused one", async () => {
    const api = makeApi();
    // Each part takes 12 minutes: the third needs a URL signed after the first.
    const slowPut = async (url: string, body: Blob) => {
      const response = await fetch(url, { method: "PUT", body });
      clock += 12 * 60 * 1000;
      return { status: response.status, etag: response.headers.get("etag") };
    };
    await multipartUpload({ ...options(), file: file(3 * PART_SIZE), api, put: slowPut }).start();
    expect(signed.map((call) => call.partNumbers)).toEqual([[1, 2, 3], [3]]);
    expect(URL_RENEW_AFTER_MS).toBeLessThan(30 * 60 * 1000);

    signed = [];
    failPut = (partNumber, attempt) => (partNumber === 1 && attempt === 2 ? 403 : null);
    attempts.clear();
    attempts.set(1, 1);
    const refusedOnce = makeApi();
    await multipartUpload({ ...options(), file: file(2 * PART_SIZE), api: refusedOnce }).start();
    expect(signed.map((call) => call.partNumbers)).toEqual([[1, 2], [1, 2]]);
  });

  it("stops at once when the server refuses, without waiting or retrying", async () => {
    const api = makeApi({
      sign: async () => {
        throw new TicketRefusedError("This order has already been submitted for printing.");
      },
    });
    await expect(multipartUpload({ ...options(), file: file(PART_SIZE), api }).start()).rejects.toBeInstanceOf(TicketRefusedError);
    expect(sleeps).toEqual([]);
    expect(puts).toEqual([]);
  });

  it("gives up after its retries with no progress at all", async () => {
    failPut = () => "throw";
    const api = makeApi();
    await expect(multipartUpload({ ...options(), file: file(PART_SIZE), api }).start()).rejects.toThrow(/Failed to fetch/);
    expect(sleeps).toEqual([0, 10, 20]);
  });

  it("completes again, without listing, when the completion's answer was lost", async () => {
    let completeCalls = 0;
    const base = makeApi();
    const api = makeApi({
      complete: async (uploadId, size, parts) => {
        completeCalls += 1;
        await base.complete(uploadId, size, parts);
        if (completeCalls === 1) throw new TypeError("Failed to fetch");
      },
    });
    await multipartUpload({ ...options(), file: file(PART_SIZE), api }).start();
    expect(completeCalls).toBe(2);
    expect(api.calls).not.toContain("list");
  });
});
