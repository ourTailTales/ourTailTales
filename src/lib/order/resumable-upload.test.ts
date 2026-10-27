import http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  CHUNK_SIZE,
  TICKET_RENEW_AFTER_MS,
  TicketRefusedError,
  resumableUpload,
  type KeyValueStore,
  type UploadTicket,
} from "@/lib/order/resumable-upload";

/**
 * A stand-in for Supabase's signed resumable endpoint: TUS 1.0 creation,
 * HEAD and PATCH, each checking `x-signature` against the tokens it was
 * told about, and a hook to make any request fail.
 */
type Stored = { path: string; length: number; offset: number; body: Buffer[]; metadata: Record<string, string>; upsert: string | undefined };
type Seen = { method: string; offset?: number; bytes?: number; status: number; signature?: string };
type Hook = (req: http.IncomingMessage, res: http.ServerResponse, seen: Seen[]) => boolean;

let server: http.Server;
let endpoint: string;
let uploads: Map<string, Stored>;
let tokens: Map<string, string>;
let seen: Seen[];
let hook: Hook | null;

beforeEach(async () => {
  uploads = new Map();
  tokens = new Map();
  seen = [];
  hook = null;
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("error", () => {});
    req.on("end", () => handle(req, res, Buffer.concat(chunks)));
    if (hook?.(req, res, seen)) req.resume();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/storage/v1/upload/resumable/sign`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function handle(req: http.IncomingMessage, res: http.ServerResponse, body: Buffer): void {
  if (res.writableEnded || res.destroyed || req.socket.destroyed) return;
  const signature = req.headers["x-signature"] as string | undefined;
  const record = (status: number, extra: Partial<Seen> = {}) =>
    seen.push({ method: req.method!, status, signature, ...extra });
  const reply = (status: number, headers: Record<string, string> = {}, text = "") => {
    res.writeHead(status, { "Tus-Resumable": "1.0.0", ...headers });
    res.end(text);
  };
  if (req.method === "POST") {
    const metadata = Object.fromEntries(
      String(req.headers["upload-metadata"] ?? "")
        .split(",")
        .map((pair) => pair.split(" "))
        .map(([key, value]) => [key, Buffer.from(value ?? "", "base64").toString()]),
    );
    if (!signature || tokens.get(signature) !== metadata.objectName) {
      record(400);
      return reply(400, {}, "Invalid signature");
    }
    const id = `u${uploads.size + 1}`;
    uploads.set(id, {
      path: metadata.objectName,
      length: Number(req.headers["upload-length"]),
      offset: 0,
      body: [],
      metadata,
      upsert: req.headers["x-upsert"] as string | undefined,
    });
    record(201);
    return reply(201, { Location: `${endpoint}/${id}` });
  }
  const upload = uploads.get(req.url!.split("/").pop()!);
  if (!upload) {
    record(404);
    return reply(404);
  }
  if (!signature || tokens.get(signature) !== upload.path) {
    record(400);
    return reply(400, {}, req.method === "HEAD" ? "" : "Invalid signature");
  }
  if (req.method === "HEAD") {
    record(200, { offset: upload.offset });
    return reply(200, { "Upload-Offset": String(upload.offset), "Upload-Length": String(upload.length), "Cache-Control": "no-store" });
  }
  if (req.method === "PATCH") {
    const offset = Number(req.headers["upload-offset"]);
    if (offset !== upload.offset) {
      record(409, { offset });
      return reply(409);
    }
    upload.body.push(body);
    upload.offset += body.length;
    record(204, { offset, bytes: body.length });
    return reply(204, { "Upload-Offset": String(upload.offset) });
  }
  reply(405);
}

const PATH = "orders/order-1/interior.pdf";

function file(size: number): Buffer {
  const bytes = Buffer.alloc(size);
  for (let index = 0; index < size; index += 1) bytes[index] = (index * 31 + 7) % 251;
  return bytes;
}

function ticket(token: string, path = PATH): UploadTicket {
  tokens.set(token, path);
  return { endpoint, bucket: "ourtailtales-orders", path, token };
}

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

const stored = (): Buffer => Buffer.concat([...uploads.values()][0]!.body);
const patches = () => seen.filter((entry) => entry.method === "PATCH" && entry.status === 204);

describe("a resumable print-file upload", () => {
  it("sends the file in 6 MB pieces with the path's token, upserting, and reports progress", async () => {
    const bytes = file(CHUNK_SIZE * 2 + 1234);
    const progress: number[] = [];
    await resumableUpload({
      file: bytes,
      ticket: ticket("t1"),
      renewTicket: async () => ticket("t2"),
      onProgress: (sent) => progress.push(sent),
      store: null,
      retryDelays: [0],
    }).start();

    expect(stored().equals(bytes)).toBe(true);
    expect(patches().map((entry) => entry.bytes)).toEqual([CHUNK_SIZE, CHUNK_SIZE, 1234]);
    expect(seen.every((entry) => entry.signature === "t1")).toBe(true);
    const upload = [...uploads.values()][0]!;
    expect(upload.metadata).toMatchObject({ bucketName: "ourtailtales-orders", objectName: PATH, contentType: "application/pdf" });
    expect(upload.upsert).toBe("true");
    expect(progress.at(-1)).toBe(bytes.length);
  });

  it("carries on from the last piece after the connection drops, without starting over", async () => {
    const bytes = file(CHUNK_SIZE * 2 + 10);
    let dropped = false;
    hook = (req) => {
      // The second piece's connection dies part way.
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE) && !dropped) {
        dropped = true;
        req.once("data", () => req.socket.destroy());
        return true;
      }
      return false;
    };
    await resumableUpload({ file: bytes, ticket: ticket("t1"), renewTicket: async () => ticket("t2"), store: null, retryDelays: [0, 0, 0] }).start();

    expect(dropped).toBe(true);
    expect(stored().equals(bytes)).toBe(true);
    expect(seen.filter((entry) => entry.method === "POST")).toHaveLength(1);
    // It asked where it was, then sent from there.
    const afterDrop = seen.slice(seen.findIndex((entry) => entry.method === "HEAD"));
    expect(afterDrop[0]).toMatchObject({ method: "HEAD", offset: CHUNK_SIZE });
    expect(patches().map((entry) => entry.offset)).toEqual([0, CHUNK_SIZE, CHUNK_SIZE * 2]);
  });

  it("resumes from where it was stored in a new page, with the same file", async () => {
    const bytes = file(CHUNK_SIZE * 2 + 99);
    const store = memoryStore();
    // The first page goes away while the second piece is on its way.
    hook = (req) => {
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE)) {
        req.socket.destroy();
        return true;
      }
      return false;
    };
    const first = resumableUpload({ file: bytes, ticket: ticket("t1"), renewTicket: async () => ticket("t1"), store, retryDelays: [] });
    await expect(first.start()).rejects.toThrow();
    expect(store.length).toBe(1);

    hook = null;
    seen.length = 0;
    await resumableUpload({ file: bytes, ticket: ticket("t2"), renewTicket: async () => ticket("t3"), store, retryDelays: [0] }).start();

    expect(seen.map((entry) => entry.method)).toEqual(["HEAD", "PATCH", "PATCH"]);
    expect(patches().map((entry) => entry.offset)).toEqual([CHUNK_SIZE, CHUNK_SIZE * 2]);
    expect(stored().equals(bytes)).toBe(true);
    // Done: nothing left to resume.
    expect(store.length).toBe(0);
  });

  it("does not resume a different file made for the same order", async () => {
    const store = memoryStore();
    hook = (req) => {
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE)) {
        req.socket.destroy();
        return true;
      }
      return false;
    };
    await expect(
      resumableUpload({ file: file(CHUNK_SIZE + 5), ticket: ticket("t1"), renewTicket: async () => ticket("t1"), store, retryDelays: [] }).start(),
    ).rejects.toThrow();
    hook = null;
    seen.length = 0;
    const other = Buffer.from(file(CHUNK_SIZE + 5)).fill(1, 0, 10);
    await resumableUpload({ file: other, ticket: ticket("t2"), renewTicket: async () => ticket("t3"), store, retryDelays: [0] }).start();
    expect(seen.map((entry) => entry.method)).toEqual(["POST", "PATCH", "PATCH"]);
  });

  it("asks for a fresh token when one is refused, and keeps its place", async () => {
    const bytes = file(CHUNK_SIZE + 10);
    let renewed = 0;
    hook = (req) => {
      // The first token stops working after the first piece (it expired).
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE)) tokens.delete("t1");
      return false;
    };
    await resumableUpload({
      file: bytes,
      ticket: ticket("t1"),
      renewTicket: async () => {
        renewed += 1;
        return ticket("t2");
      },
      store: null,
      retryDelays: [0, 0],
    }).start();

    expect(renewed).toBe(1);
    expect(stored().equals(bytes)).toBe(true);
    expect(seen.filter((entry) => entry.method === "POST")).toHaveLength(1);
    expect(seen.at(-1)).toMatchObject({ method: "PATCH", status: 204, signature: "t2" });
  });

  it("keeps its place when a HEAD is refused for an old token", async () => {
    const bytes = file(CHUNK_SIZE + 10);
    let dropped = false;
    hook = (req) => {
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE) && !dropped) {
        dropped = true;
        req.once("data", () => {
          tokens.delete("t1");
          req.socket.destroy();
        });
        return true;
      }
      return false;
    };
    await resumableUpload({ file: bytes, ticket: ticket("t1"), renewTicket: async () => ticket("t2"), store: null, retryDelays: [0, 0, 0] }).start();
    expect(seen.map((entry) => `${entry.method} ${entry.status}`)).toEqual(["POST 201", "PATCH 204", "HEAD 400", "HEAD 200", "PATCH 204"]);
    expect(stored().equals(bytes)).toBe(true);
  });

  it("renews a token before it gets old", async () => {
    let clock = 0;
    let renewed = 0;
    const bytes = file(CHUNK_SIZE + 10);
    hook = (req) => {
      if (req.method === "PATCH") clock += TICKET_RENEW_AFTER_MS + 1;
      return false;
    };
    await resumableUpload({
      file: bytes,
      ticket: ticket("t1"),
      renewTicket: async () => {
        renewed += 1;
        return ticket(`t${renewed + 1}`);
      },
      store: null,
      retryDelays: [0],
      now: () => clock,
    }).start();
    expect(renewed).toBe(1);
    expect(seen.map((entry) => entry.signature)).toEqual(["t1", "t1", "t2"]);
  });

  it("stops at once when the server will not issue a token", async () => {
    tokens.clear();
    const upload = resumableUpload({
      file: file(100),
      ticket: { endpoint, bucket: "b", path: PATH, token: "unknown" },
      renewTicket: async () => {
        throw new TicketRefusedError("This order has already been submitted for printing.");
      },
      store: null,
      retryDelays: [0, 0, 0, 0, 0],
    });
    await expect(upload.start()).rejects.toThrow(/already been submitted/);
    expect(seen).toHaveLength(1);
  });

  it("gives up after its retries, and resumes when started again", async () => {
    const bytes = file(CHUNK_SIZE + 10);
    let failing = false;
    hook = (req, res) => {
      if (req.method === "PATCH" && req.headers["upload-offset"] === String(CHUNK_SIZE)) failing = true;
      if (failing && req.method !== "POST") {
        res.writeHead(503).end();
        seen.push({ method: req.method!, status: 503 });
        return true;
      }
      return false;
    };
    const upload = resumableUpload({ file: bytes, ticket: ticket("t1"), renewTicket: async () => ticket("t1"), store: null, retryDelays: [0, 0] });
    await expect(upload.start()).rejects.toThrow();
    // The failed piece and two checks, none of them starting a new upload.
    expect(seen.map((entry) => `${entry.method} ${entry.status}`)).toEqual(["POST 201", "PATCH 204", "PATCH 503", "HEAD 503", "HEAD 503"]);

    hook = null;
    seen.length = 0;
    await upload.start();
    expect(seen.map((entry) => entry.method)).toEqual(["HEAD", "PATCH"]);
    expect(stored().equals(bytes)).toBe(true);
  });
});
