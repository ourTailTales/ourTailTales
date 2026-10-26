import fs from "node:fs";
import path from "node:path";

import { PDFDocument } from "pdf-lib";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { renderInteriorPdf } from "@/lib/book/interior-pdf";
import { paginateBook } from "@/lib/book/pagination";
import { fontEmbedding } from "@/lib/book/pdf-embedded-fonts";
import { setFontLoader } from "@/lib/book/pdf-fonts";
import * as assetStore from "@/lib/photo/assetStore";
import type { BookMeta, Chapter, DesignId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

const FONT_DIR = path.join(process.cwd(), "public", "fonts");
const fromDisk = async (file: string) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, file)));
const offline = async (): Promise<Uint8Array> => {
  throw new Error("offline");
};

function photoAsset(id: string): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 1000,
    capturedAt: null,
    dateSource: "unknown",
    width: 4000,
    height: 3000,
    orientation: "landscape",
    qualityScore: 0.8,
    dHash: "0",
    fingerprint: id,
    isDuplicate: false,
    usable: true,
    thumbUrl: `blob:${id}`,
  };
}

function bookOf(petName: string, designId: DesignId = "scrapbook") {
  const photos = new Map<string, PhotoAsset>();
  const chapters: Chapter[] = Array.from({ length: 2 }, (_, index) => {
    const photoIds = Array.from({ length: 6 }, (_u, photo) => `photo-${index}-${photo}`);
    for (const id of photoIds) photos.set(id, photoAsset(id));
    return {
      id: `chapter-${index + 1}`,
      index,
      photoIds,
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `The first walk 🐾 ${index + 1}`,
      dateLabel: "Spring 2016",
      blurb: "He arrived in a cardboard box lined with an old sweater. 李",
      places: [],
      heroPhotoId: photoIds[0]!,
      aiStatus: "done",
    };
  });
  const meta: BookMeta = {
    petName,
    birthYear: "2011",
    deathYear: "2024",
    coverPhotoId: "photo-0-0",
    designId,
  };
  return { meta, chapters, photos, pages: paginateBook(meta, chapters, photos) };
}

afterEach(() => assetStore.releaseAll());
afterAll(() => setFontLoader(offline));

describe("a print interior's photos", () => {
  beforeEach(() => setFontLoader(fromDisk));

  it("reports every photo it could not place, by page", async () => {
    const book = bookOf("Biscuit");
    // Half the originals still in this browser but unreadable (there is no
    // image decoder in a test), the other half gone altogether.
    for (const [id] of [...book.photos].filter((_, index) => index % 2 === 0)) {
      assetStore.putAsset(id, new File([new Uint8Array([1, 2, 3])], `${id}.jpg`, { type: "image/jpeg" }), new Blob());
    }
    const result = await renderInteriorPdf({ ...book, targetPpi: 72 });

    const pagesWithPhotos = book.pages.filter((page) => page.photoIds.length > 0).map((page) => page.pageNumber);
    const failedPages = [...new Set(result.failedPhotos.map((failed) => failed.pageNumber))];
    expect(failedPages.length).toBeGreaterThan(0);
    for (const page of failedPages) expect(pagesWithPhotos).toContain(page);
    expect(result.failedPhotos.every((failed) => book.photos.has(failed.photoId))).toBe(true);
    expect(result.failedPhotos.some((failed) => failed.fileName === `${failed.photoId}.jpg`)).toBe(true);
  });
});

describe("a print interior's type", () => {
  it("embeds every face it sets, in every design", async () => {
    setFontLoader(fromDisk);
    for (const designId of ["scrapbook", "classic", "modern", "vintage"] as const) {
      const book = bookOf("Biscuit", designId);
      const result = await renderInteriorPdf({ ...book, targetPpi: 72 });
      expect(result.fontsEmbedded).toBe(true);
      const embedding = fontEmbedding(await PDFDocument.load(result.bytes));
      expect(embedding.unembedded, designId).toEqual([]);
      expect(embedding.fonts.length).toBeGreaterThan(0);
    }
  });

  it("says so when it had to fall back to fonts it does not carry", async () => {
    setFontLoader(offline);
    const book = bookOf("Biscuit", "modern");
    const result = await renderInteriorPdf({ ...book, targetPpi: 72 });
    expect(result.fontsEmbedded).toBe(false);
    expect(fontEmbedding(await PDFDocument.load(result.bytes)).unembedded.length).toBeGreaterThan(0);
  });

  it("sets a name with an emoji on the locked page, in either kind of font", async () => {
    for (const loader of [fromDisk, offline]) {
      setFontLoader(loader);
      const book = bookOf("🐾 Mochi");
      await expect(
        renderInteriorPdf({
          ...book,
          targetPpi: 72,
          pageLimit: 3,
          frontCover: true,
          cropToTrim: true,
          lockedNotice: { hiddenPages: 10, hiddenChapters: 1 },
        }),
      ).resolves.toMatchObject({ pageCount: 5 });
    }
  });
});
