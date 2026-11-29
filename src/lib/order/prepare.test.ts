import fs from "node:fs";
import path from "node:path";

import { PDFDocument } from "pdf-lib";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { paginateBook } from "@/lib/book/pagination";
import { clearCustomCoverFile, setCustomCoverFile } from "@/lib/book/customCoverStore";
import { fontEmbedding } from "@/lib/book/pdf-embedded-fonts";
import { setFontLoader } from "@/lib/book/pdf-fonts";
import { printConcurrency } from "@/lib/book/print-raster";
import { renderInteriorPdf } from "@/lib/book/interior-pdf";
import {
  PrintFileProblem,
  missingPhotosMessage,
  prepareOrder,
  prerenderPrintFiles,
} from "@/lib/order/prepare";
import { printFilesKnown } from "@/lib/order/print-files";
import { printUploadSnapshot, waitForPrintUpload } from "@/lib/order/print-upload";
import * as assetStore from "@/lib/photo/assetStore";
import { orderedInteriorPages } from "@/lib/pricing";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

// The resumable upload has its own tests against a TUS server stand-in
// (`resumable-upload.test.ts`). Here each file is one PUT to its endpoint
// and path, so what was sent can be read back from the fetch stub.
vi.mock("@/lib/order/resumable-upload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/order/resumable-upload")>()),
  resumableUpload: ({ file, ticket, onProgress }: { file: Blob; ticket: { endpoint: string; path: string }; onProgress?: (sent: number, total: number) => void }) => ({
    async start() {
      const response = await fetch(`${ticket.endpoint}/${ticket.path}`, { method: "PUT", body: file });
      if (!response.ok) throw new Error(`PUT failed (${response.status})`);
      onProgress?.(file.size, file.size);
    },
    useTicket() {},
    abort() {},
  }),
}));

const FONT_DIR = path.join(process.cwd(), "public", "fonts");
const fromDisk = async (file: string) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, file)));

/** A 2x2 JPEG: what the stand-in canvas below "encodes" every placement as. */
const TINY_JPEG = Uint8Array.from(
  atob(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDQooor58+wP//Z",
  ),
  (character) => character.charCodeAt(0),
);

/**
 * The browser's image decoding and canvas, stood in for. A decoded photo is
 * only its size — the original's, or the size it was asked to be resized to
 * as it was decoded — and the canvas hands back the same small JPEG for
 * every placement, which is all pdf-lib needs to embed one.
 */
const decodes: ImageBitmapOptions[] = [];
const canvases: { width: number; height: number }[] = [];
const ORIGINAL = { width: 4000, height: 3000 };

class FakeCanvas {
  constructor(
    public width: number,
    public height: number,
  ) {
    canvases.push(this);
  }
  getContext() {
    return { drawImage() {}, imageSmoothingQuality: "low" };
  }
  async convertToBlob() {
    return new Blob([TINY_JPEG as unknown as BlobPart], { type: "image/jpeg" });
  }
}

beforeEach(() => {
  decodes.length = 0;
  canvases.length = 0;
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
  vi.stubGlobal("createImageBitmap", async (_file: Blob, options: ImageBitmapOptions = {}) => {
    decodes.push(options);
    const width = options.resizeWidth ?? ORIGINAL.width;
    return { width, height: Math.round((width * ORIGINAL.height) / ORIGINAL.width), close() {} };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  assetStore.releaseAll();
});

afterAll(() =>
  setFontLoader(async () => {
    throw new Error("no fonts in tests by default");
  }),
);

function photoAsset(id: string, size = ORIGINAL): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 1000,
    capturedAt: null,
    dateSource: "unknown",
    ...size,
    orientation: "landscape",
    qualityScore: 0.8,
    dHash: "0",
    fingerprint: id,
    isDuplicate: false,
    usable: true,
    thumbUrl: `blob:${id}`,
  };
}

function book() {
  const photos = new Map<string, PhotoAsset>();
  const chapters: Chapter[] = Array.from({ length: 5 }, (_, index) => {
    const photoIds = Array.from({ length: 8 }, (_u, photo) => `photo-${index}-${photo}`);
    for (const id of photoIds) photos.set(id, photoAsset(id));
    return {
      id: `chapter-${index + 1}`,
      index,
      photoIds,
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `Chapter ${index + 1}`,
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: photoIds[0]!,
      aiStatus: "done",
    };
  });
  const meta: BookMeta = { petName: "Biscuit", birthYear: "2011", deathYear: "2024", coverPhotoId: "photo-0-0" };
  const pages = paginateBook(meta, chapters, photos);
  return { meta, chapters, pages, photos, chapterCount: 5 };
}

/** Every photo's original, back in the browser's store. */
function storeAll(photos: Map<string, PhotoAsset>): void {
  for (const id of photos.keys()) {
    assetStore.putAsset(id, new File([TINY_JPEG as unknown as BlobPart], `${id}.jpg`, { type: "image/jpeg" }), new Blob());
  }
}

/** The app's API, answering as it would, and a record of what was asked. */
function serverStub() {
  const calls: string[] = [];
  const fetchStub = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url === "/api/lulu/cover-dimensions") return json({ width: 19.25 * 72, height: 10.25 * 72 });
    if (url === "/api/orders") return json({ orderId: "order-1", orderToken: "token-1" });
    if (url === "/api/order-assets") {
      return json({
        endpoint: "https://storage.example",
        bucket: "orders",
        interior: { path: "interior", token: "t-interior" },
        cover: { path: "cover", token: "t-cover" },
      });
    }
    if (url.startsWith("https://storage.example/")) return new Response(null, { status: 200 });
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchStub);
  return calls;
}

const run = (overrides: Partial<Parameters<typeof prepareOrder>[0]> = {}) => {
  const { meta, chapters, pages, photos, chapterCount } = book();
  return prepareOrder({
    meta,
    chapters,
    pages,
    photos,
    chapterCount,
    email: "reader@example.com",
    onStatus: () => {},
    ...overrides,
  });
};

describe("preparing an order", () => {
  it("renders both files before it creates the order, then uploads them", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { photos } = book();
    storeAll(photos);

    const prepared = await run();
    // The order is handed back as soon as it exists; the files go up behind
    // the checkout pages.
    expect(calls.slice(0, 2)).toEqual(["POST /api/lulu/cover-dimensions", "POST /api/orders"]);
    await prepared.uploaded;
    expect(calls).toEqual([
      "POST /api/lulu/cover-dimensions",
      "POST /api/orders",
      "POST /api/order-assets",
      "PUT https://storage.example/interior",
      "PUT https://storage.example/cover",
    ]);
    expect(prepared).toMatchObject({ orderId: "order-1", orderToken: "token-1", lowResPlacements: 0, lowResPages: [] });
    expect(prepared.totalPages).toBe(orderedInteriorPages(book().pages.length, 5));
  });

  it("decodes each original at the size it prints, upright, through canvases it then gives back", async () => {
    setFontLoader(fromDisk);
    serverStub();
    storeAll(book().photos);
    await run();
    expect(decodes.length).toBeGreaterThan(0);
    for (const options of decodes) {
      expect(options.imageOrientation).toBe("from-image");
      // Never larger than the original.
      expect(options.resizeWidth ?? ORIGINAL.width).toBeLessThanOrEqual(ORIGINAL.width);
    }
    expect(decodes.some((options) => options.resizeWidth && options.resizeWidth < ORIGINAL.width)).toBe(true);
    // One canvas per photo drawn at once, and one for the cover, each
    // emptied at the end.
    expect(canvases.length).toBeLessThanOrEqual(printConcurrency() + 1);
    expect(canvases.every((canvas) => canvas.width === 0 && canvas.height === 0)).toBe(true);
  });

  it("lists the pages whose photos are below print resolution", async () => {
    setFontLoader(fromDisk);
    serverStub();
    const { meta, chapters, pages, photos } = book();
    storeAll(photos);
    // Small originals: the decode is not resized, and the canvas keeps them small.
    vi.stubGlobal("createImageBitmap", async () => ({ width: 400, height: 300, close() {} }));
    const small = new Map([...photos].map(([id, photo]) => [id, { ...photo, width: 400, height: 300 }]));
    const prepared = await prepareOrder({
      meta,
      chapters,
      pages,
      photos: small,
      chapterCount: 5,
      email: null,
      onStatus: () => {},
    });
    expect(prepared.lowResPlacements).toBeGreaterThan(0);
    expect(prepared.lowResPages[0]).toBe(0);
    expect(prepared.lowResPages).toEqual([...new Set(prepared.lowResPages)].sort((a, b) => a - b));
  });

  it("refuses photos that would print as empty boxes, before there is an order", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { photos, pages } = book();
    storeAll(photos);
    // A reload drops the originals; two pages' worth are gone, and the cover's.
    const lost = pages.filter((page) => page.photoIds.length > 0).slice(3, 5);
    for (const page of lost) for (const id of page.photoIds) assetStore.releaseAsset(id);
    assetStore.releaseAsset("photo-0-0");

    const error = await run().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PrintFileProblem);
    const problem = error as PrintFileProblem;
    expect(problem.kind).toBe("missing_photos");
    expect(problem.name).toBe("PrintFileProblem");
    expect(problem.pages[0]).toBe(0);
    for (const page of lost) expect(problem.pages).toContain(page.pageNumber);
    expect(problem.message).toMatch(/^\d+ photos on the cover and pages /);
    expect(calls).not.toContain("POST /api/orders");
    expect(calls.some((call) => call.startsWith("PUT"))).toBe(false);
  });

  it("prints the photo the editor's cover shows when none was picked", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { meta, photos } = book();
    storeAll(photos);
    // The editor falls back to the album's first photo; so does the print.
    await expect(run({ meta: { ...meta, coverPhotoId: null } })).resolves.toMatchObject({ orderId: "order-1" });
    expect(calls).toContain("POST /api/orders");
  });

  it("prints the customer's own uploaded cover, whatever style the book's cover is set in", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const fetchStub = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const { meta, photos, pages } = book();
    storeAll(photos);
    setCustomCoverFile(new File([TINY_JPEG as unknown as BlobPart], "my-cover.jpg", { type: "image/jpeg" }));
    try {
      const totalPages = orderedInteriorPages(pages.length, 5);
      const customCover = { fileName: "my-cover.jpg", mimeType: "image/jpeg", sizeBytes: TINY_JPEG.length, validatedForPages: totalPages, widthPt: 19.25 * 72, heightPt: 10.25 * 72 };
      // The designed cover could not even be printed: its photograph is in no browser. The customer's file is what goes.
      const prepared = await run({ meta: { ...meta, coverPhotoId: "gone", coverLayoutId: "collage", themeId: "garden" }, customCover });
      await prepared.uploaded;
      expect(calls).toContain("PUT https://storage.example/cover");
      const upload = fetchStub.mock.calls.find(([url]) => url === "https://storage.example/cover")!;
      const pdf = await PDFDocument.load(new Uint8Array(await (upload[1]!.body as Blob).arrayBuffer()));
      expect(pdf.getPageCount()).toBe(1);
      const size = pdf.getPage(0).getSize();
      expect(Math.round(size.width)).toBe(19.25 * 72);
      expect(Math.round(size.height)).toBe(10.25 * 72);
      // The customer's picture, and nothing of ours set over it.
      expect(fontEmbedding(pdf).fonts).toEqual([]);
    } finally {
      clearCustomCoverFile();
    }
  });

  it("refuses a book with a chapter that has no words, before rendering or ordering anything", async () => {
    const calls = serverStub();
    const { chapters, pages, photos } = book();
    storeAll(photos);
    // The AI could not write chapter 3, and nobody wrote it by hand.
    const gap = chapters.map((chapter, index) =>
      index === 2 ? { ...chapter, aiStatus: "error" as const, aiError: "The story service is busy." } : chapter,
    );
    const error = await run({ chapters: gap }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PrintFileProblem);
    const problem = error as PrintFileProblem;
    expect(problem.kind).toBe("unwritten_chapters");
    expect(problem.message).toMatch(/^Chapter 3 isn't written yet/);
    const opener = pages.find((page) => page.chapterId === "chapter-3" && page.kind === "chapter-opener")!;
    expect(problem.pages).toEqual([opener.pageNumber]);
    expect(calls).toEqual([]);
  });

  it("orders a chapter the AI could not write once the customer has written it", async () => {
    serverStub();
    const { chapters, photos } = book();
    storeAll(photos);
    const own = chapters.map((chapter, index) =>
      index === 2 ? { ...chapter, aiStatus: "error" as const, blurb: "The week of the big snow." } : chapter,
    );
    const prepared = await run({ chapters: own });
    expect(prepared.orderId).toBe("order-1");
  });

  it("refuses a file without its fonts, before rendering or ordering anything", async () => {
    setFontLoader(async () => {
      throw new Error("offline");
    });
    const calls = serverStub();
    storeAll(book().photos);
    const error = await run().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PrintFileProblem);
    expect((error as PrintFileProblem).kind).toBe("fonts_not_embedded");
    expect((error as PrintFileProblem).pages).toEqual([]);
    expect(calls).toEqual([]);
  });
});

describe("print files made ahead of the order", () => {
  it("are used by the order instead of being made again", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { meta, chapters, pages, photos, chapterCount } = book();
    storeAll(photos);
    prerenderPrintFiles({ meta, chapters, pages, photos, chapterCount });
    // The order is asked for part way through: it waits for the same files.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const statuses: string[] = [];
    const prepared = await prepareOrder({
      meta,
      chapters,
      pages,
      photos,
      chapterCount,
      email: null,
      onStatus: (message) => statuses.push(message),
    });
    expect(prepared.orderId).toBe("order-1");
    // One interior and one cover, not two of each.
    expect(calls.filter((call) => call === "POST /api/lulu/cover-dimensions")).toHaveLength(1);
    expect(statuses.some((message) => /page \d+ of \d+/.test(message))).toBe(true);
  });

  it("are made again for a book that changed after them", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { meta, chapters, pages, photos, chapterCount } = book();
    storeAll(photos);
    prerenderPrintFiles({ meta, chapters, pages, photos, chapterCount });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const renamed = { ...meta, petName: "Pip" };
    await prepareOrder({ meta: renamed, chapters, pages, photos, chapterCount, email: null, onStatus: () => {} });
    // The first, for Biscuit, was stopped or thrown away; Pip's was made.
    expect(calls.filter((call) => call === "POST /api/orders")).toHaveLength(1);
    const order = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => url === "/api/orders")!;
    expect(JSON.parse(order[1]!.body as string).petName).toBe("Pip");
  });

  it("give way to any render somebody is waiting for", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const { meta, chapters, pages, photos, chapterCount } = book();
    storeAll(photos);
    prerenderPrintFiles({ meta, chapters, pages, photos, chapterCount });
    // A foreground render (the teaser, the saved book) starts while it runs.
    expect(printFilesKnown({ meta, chapters, pages, photos, chapterCount })).toBe(true);
    await renderInteriorPdf({ pages: pages.slice(0, 2), chapters, meta, photos, targetPpi: 110 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The one made ahead stopped and was let go, so the order makes its own.
    expect(printFilesKnown({ meta, chapters, pages, photos, chapterCount })).toBe(false);
    await expect(
      prepareOrder({ meta, chapters, pages, photos, chapterCount, email: null, onStatus: () => {} }),
    ).resolves.toMatchObject({ orderId: "order-1" });
    expect(calls.filter((call) => call === "POST /api/orders")).toHaveLength(1);
  });
});

describe("the upload behind the checkout pages", () => {
  it("is waited for before payment, and tried again after a failure", async () => {
    setFontLoader(fromDisk);
    const calls = serverStub();
    const fetchStub = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const passthrough = fetchStub.getMockImplementation()!;
    let failInterior = true;
    fetchStub.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "https://storage.example/interior" && failInterior) {
        calls.push("PUT https://storage.example/interior (failed)");
        return new Response(null, { status: 500 });
      }
      return passthrough(url, init);
    });
    storeAll(book().photos);
    const prepared = await run();
    await expect(prepared.uploaded).rejects.toThrow(/could not be uploaded/);
    expect(printUploadSnapshot()).toMatchObject({ orderId: "order-1", status: "failed" });

    failInterior = false;
    await expect(waitForPrintUpload("order-1")).resolves.toBe("done");
    expect(printUploadSnapshot()).toEqual({ orderId: "order-1", status: "done", percent: 100 });
    expect(calls.filter((call) => call === "POST /api/order-assets")).toHaveLength(2);
    expect(calls).toContain("PUT https://storage.example/interior");
    // Another order, or none in this tab: the server decides.
    await expect(waitForPrintUpload("order-2")).resolves.toBe("none");
  });
});

describe("telling the customer which photos are missing", () => {
  it("names the cover and the pages", () => {
    expect(missingPhotosMessage([0])).toMatch(/^A photo on the cover could not be read/);
    expect(missingPhotosMessage([4], 1)).toMatch(/^A photo on page 4 /);
    expect(missingPhotosMessage([0, 4, 12], 5)).toMatch(/^5 photos on the cover and pages 4 and 12 /);
    expect(missingPhotosMessage([3, 4, 12], 3)).toContain("pages 3, 4 and 12");
    expect(missingPhotosMessage([3], 2)).toMatch(/not been charged\.$/);
    expect(missingPhotosMessage([1, 2, 3, 4, 5, 6], 6)).toContain("pages 1, 2, 3, 4, 5 and 6 ");
    expect(missingPhotosMessage([1, 2, 3, 4, 5, 6, 7, 8, 9], 9)).toContain("pages 1, 2, 3, 4, 5 and 4 more ");
  });
});
