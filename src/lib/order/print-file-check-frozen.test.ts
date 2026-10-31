import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
let file: Uint8Array = new Uint8Array();
let reportedSize: number | null = null;
const downloadPrintFile = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => fake.client }));
vi.mock("@/lib/storage/print-store", () => ({
  printFileSize: async () => reportedSize ?? file.length,
  signPrintDownload: async () => "https://storage.example/interior.pdf?sig=1",
  downloadPrintFile: (...args: unknown[]) => downloadPrintFile(...args),
}));

import { checkFrozenInterior } from "@/lib/order/print-file-check";

async function pdfOf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([630, 630]);
  return doc.save();
}

/** Storage that honours ranges, or (with `ignoreRange`) answers 200 with everything. */
function stubStorage(options: { ignoreRange?: boolean } = {}) {
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get("Range");
    if (options.ignoreRange || !range) return new Response(new Uint8Array(file), { status: 200 });
    const [, start, end] = /bytes=(\d+)-(\d+)/.exec(range)!;
    return new Response(new Uint8Array(file.slice(Number(start), Number(end) + 1)), { status: 206 });
  });
}

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  reportedSize = null;
  downloadPrintFile.mockReset();
  downloadPrintFile.mockImplementation(async () => file);
  queue.push({ data: { total_pages: 32, interior_path: "r2:orders/o/interior.pdf", frozen_interior_path: null }, error: null });
});

afterEach(() => vi.unstubAllGlobals());

describe("checkFrozenInterior", () => {
  it("counts by range without downloading the file", async () => {
    file = await pdfOf(32);
    stubStorage();
    expect(await checkFrozenInterior("o")).toEqual({ ok: true, pages: 32 });
    expect(downloadPrintFile).not.toHaveBeenCalled();
  });

  it("still catches a file longer than the order", async () => {
    file = await pdfOf(40);
    stubStorage();
    expect(await checkFrozenInterior("o")).toMatchObject({ ok: false, pages: 40 });
  });

  it("falls back to reading the whole file when storage ignores ranges", async () => {
    file = await pdfOf(32);
    stubStorage({ ignoreRange: true });
    expect(await checkFrozenInterior("o")).toEqual({ ok: true, pages: 32 });
    expect(downloadPrintFile).toHaveBeenCalledOnce();
  });

  it("holds a file too big to read whole when the ranged count cannot read it", async () => {
    file = await pdfOf(32);
    reportedSize = 900_000_000;
    stubStorage({ ignoreRange: true });
    const verdict = await checkFrozenInterior("o");
    expect(verdict).toMatchObject({ ok: false, pages: null });
    expect(downloadPrintFile).not.toHaveBeenCalled();
  });
});
