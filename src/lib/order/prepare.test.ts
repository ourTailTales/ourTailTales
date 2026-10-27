import fs from "node:fs";
import path from "node:path";

import { PDFDocument } from "pdf-lib";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { paginateBook } from "@/lib/book/pagination";
import { clearCustomCoverFile, setCustomCoverFile } from "@/lib/book/customCoverStore";
import { fontEmbedding } from "@/lib/book/pdf-embedded-fonts";
import { setFontLoader } from "@/lib/book/pdf-fonts";
import { PrintFileProblem, missingPhotosMessage, prepareOrder } from "@/lib/order/prepare";
import * as assetStore from "@/lib/photo/assetStore";
import { orderedInteriorPages } from "@/lib/pricing";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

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
        interior: { path: "i.pdf", signedUrl: "https://storage.example/interior" },
        cover: { path: "c.pdf", signedUrl: "https://storage.example/cover" },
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

  it("decodes each original at the size it prints, upright, through one canvas it then gives back", async () => {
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
    // One canvas per render (interior, cover), each emptied at the end.
    expect(canvases).toHaveLength(2);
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
      await run({ meta: { ...meta, coverPhotoId: "gone", coverLayoutId: "collage", themeId: "garden" }, customCover });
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
