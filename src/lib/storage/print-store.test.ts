import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);

vi.mock("@/lib/supabase/server", () => ({
  STORAGE_BUCKET: "ourtailtales-orders",
  orderAssetPath: (id: string, kind: string) => `orders/${id}/${kind}.pdf`,
  supabaseAdmin: () => fake.client,
}));

import {
  backendOf,
  copyPrintFile,
  parsePrintPath,
  printFilePath,
  printFileSize,
  printStore,
  removeOrderPrintFiles,
  signPrintDownload,
  siblingPrintPath,
} from "@/lib/storage/print-store";

const R2 = {
  R2_ACCOUNT_ID: "abc123",
  R2_ACCESS_KEY_ID: "AKIDEXAMPLE",
  R2_SECRET_ACCESS_KEY: "secret-for-tests",
  R2_BUCKET: "print-files",
};

function withR2(): void {
  for (const [name, value] of Object.entries(R2)) vi.stubEnv(name, value);
  vi.stubEnv("R2_ENDPOINT", "");
}

function withoutR2(): void {
  for (const name of Object.keys(R2)) vi.stubEnv(name, "");
  vi.stubEnv("R2_ENDPOINT", "");
}

const seenFetches: { method: string; url: string }[] = [];

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  seenFetches.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the print store switch", () => {
  it("sends new files to Supabase until all four R2 variables are set", () => {
    withoutR2();
    expect(printStore()).toBe("supabase");
    vi.stubEnv("R2_ACCOUNT_ID", R2.R2_ACCOUNT_ID);
    vi.stubEnv("R2_BUCKET", R2.R2_BUCKET);
    expect(printStore()).toBe("supabase");
    withR2();
    expect(printStore()).toBe("r2");
  });

  it("writes where a file lives into its path, and reads it back", () => {
    expect(printFilePath("o1", "interior", "supabase")).toBe("orders/o1/interior.pdf");
    expect(printFilePath("o1", "interior", "r2")).toBe("r2:orders/o1/interior.pdf");
    expect(parsePrintPath("r2:orders/o1/cover.pdf")).toEqual({ backend: "r2", key: "orders/o1/cover.pdf" });
    // Every order from before R2 has a bare path: Supabase.
    expect(parsePrintPath("orders/o1/cover.pdf")).toEqual({ backend: "supabase", key: "orders/o1/cover.pdf" });
    expect(backendOf("orders/o1/frozen-interior.pdf")).toBe("supabase");
  });

  it("keeps an order's frozen copies in the store its uploads are in, whatever the switch says now", () => {
    withR2();
    expect(siblingPrintPath("orders/o1/interior.pdf", "o1", "frozen-interior")).toBe("orders/o1/frozen-interior.pdf");
    withoutR2();
    expect(siblingPrintPath("r2:orders/o1/interior.pdf", "o1", "frozen-interior")).toBe("r2:orders/o1/frozen-interior.pdf");
  });

  it("signs an old order's download with Supabase even once R2 is on", async () => {
    withR2();
    queue.push({ data: { signedUrl: "https://supabase.test/signed" }, error: null });
    expect(await signPrintDownload("orders/o1/frozen-interior.pdf", 3600)).toBe("https://supabase.test/signed");
    expect(fake.chains[0].table).toBe("storage:ourtailtales-orders");
    expect(fake.chains[0].calls).toContainEqual(["createSignedUrl", ["orders/o1/frozen-interior.pdf", 3600]]);
  });

  it("presigns an R2 download for Lulu on the account's host, for at most seven days", async () => {
    withR2();
    const url = new URL(await signPrintDownload("r2:orders/o1/frozen-interior.pdf", 30 * 24 * 60 * 60));
    expect(url.origin).toBe("https://abc123.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/print-files/orders/o1/frozen-interior.pdf");
    expect(url.searchParams.get("X-Amz-Expires")).toBe(String(7 * 24 * 60 * 60));
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(/^AKIDEXAMPLE\/\d{8}\/auto\/s3\/aws4_request$/);
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(url.toString()).not.toContain(R2.R2_SECRET_ACCESS_KEY);
  });

  it("refuses to touch an R2 file when R2 is not configured, rather than looking in Supabase", async () => {
    withoutR2();
    await expect(printFileSize("r2:orders/o1/interior.pdf")).rejects.toThrow(/R2_\*/);
    expect(fake.chains).toHaveLength(0);
  });

  it("asks R2 for an R2 file's size with a signed HEAD, and reads a missing one as missing", async () => {
    withR2();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        seenFetches.push({ method: request.method, url: request.url });
        expect(request.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\//);
        return request.url.endsWith("interior.pdf")
          ? new Response(null, { status: 200, headers: { "content-length": "123456789" } })
          : new Response(null, { status: 404 });
      }),
    );
    expect(await printFileSize("r2:orders/o1/interior.pdf")).toBe(123456789);
    expect(await printFileSize("r2:orders/o1/cover.pdf")).toBeNull();
    expect(seenFetches.map((call) => call.method)).toEqual(["HEAD", "HEAD"]);
  });

  it("will not copy between stores", async () => {
    withR2();
    await expect(copyPrintFile("orders/o1/interior.pdf", "r2:orders/o1/frozen-interior.pdf")).rejects.toThrow(/different stores/);
  });

  it("removes an order's files from both stores, R2 by its folder", async () => {
    withR2();
    queue.push({ data: null, error: null }); // Supabase remove
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        seenFetches.push({ method: request.method, url: request.url });
        if (request.method === "GET") {
          return new Response(
            "<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>orders/o1/interior.pdf</Key><Size>5</Size></Contents><Contents><Key>orders/o1/frozen-interior.pdf</Key><Size>5</Size></Contents></ListBucketResult>",
          );
        }
        return new Response(null, { status: 204 });
      }),
    );
    const deleted = await removeOrderPrintFiles([{ id: "o1", paths: ["r2:orders/o1/frozen-interior.pdf", "r2:orders/o1/frozen-cover.pdf"] }]);

    expect(fake.chains[0].calls[0][0]).toBe("remove");
    const deletes = seenFetches.filter((call) => call.method === "DELETE").map((call) => new URL(call.url).pathname);
    expect(deletes.sort()).toEqual([
      "/print-files/orders/o1/frozen-cover.pdf",
      "/print-files/orders/o1/frozen-interior.pdf",
      "/print-files/orders/o1/interior.pdf",
    ]);
    expect(deleted).toBe(4 + 3);
  });
});
