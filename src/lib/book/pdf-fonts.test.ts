import fs from "node:fs";
import path from "node:path";

import * as fontkit from "fontkit";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FONT_COVERAGE } from "@/lib/book/font-coverage";
import { paginateBook } from "@/lib/book/pagination";
import { pdfPageCount } from "@/lib/book/pdf-pages";
import {
  FONT_FILES,
  bookFontsAvailable,
  coverNameFont,
  drawable,
  loadBookFonts,
  setFontLoader,
} from "@/lib/book/pdf-fonts";
import { unprintableCharacters } from "@/lib/book/printable-text";
import { renderTeaserPdf } from "@/lib/book/sample-pdf";
import { TEASER_PDF_MAX_PAGES } from "@/lib/book/teaser";
import type { BookMeta, Chapter } from "@/types/book";

const FONT_DIR = path.join(process.cwd(), "public", "fonts");

describe("the book's embedded fonts", () => {
  beforeAll(() => {
    setFontLoader(async (file) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, file))));
  });
  afterAll(() => {
    setFontLoader(async () => {
      throw new Error("no fonts in tests by default");
    });
  });

  it("embeds the real faces, not the standard-font stand-ins", async () => {
    const pdf = await PDFDocument.create();
    const fonts = await loadBookFonts(pdf, ["hand", "serif", "serifBold", "serifItalic"]);
    expect(fonts.embedded).toBe(true);

    // The words that lost letters to ligatures: "The", "first", "left".
    const page = pdf.addPage([400, 400]);
    for (const font of [fonts.hand, fonts.serif, fonts.serifBold, fonts.serifItalic]) {
      page.drawText("The first left shoe — Émile’s “café”", { x: 10, y: 200, font, size: 14 });
      expect(font.widthOfTextAtSize("The", 14)).toBeGreaterThan(font.widthOfTextAtSize("Te", 14));
    }
    const bytes = await pdf.save();
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("renders a whole teaser with them", async () => {
    const chapters: Chapter[] = Array.from({ length: 5 }, (_, index) => ({
      id: `chapter-${index + 1}`,
      index,
      photoIds: Array.from({ length: 20 }, (_u, photo) => `photo-${index}-${photo}`),
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `The first chapter 🐾 ${index + 1}`,
      dateLabel: "Spring 2016",
      blurb: "He arrived in a cardboard box lined with an old sweater.",
      places: [],
      heroPhotoId: `photo-${index}-0`,
      aiStatus: "done",
    }));
    const meta: BookMeta = {
      petName: "Biscuit",
      birthYear: "2015",
      deathYear: "2024",
      coverPhotoId: "photo-0-0",
    };
    const blob = await renderTeaserPdf({
      pages: paginateBook(meta, chapters),
      chapters,
      meta,
      photos: new Map(),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });
    expect(await pdfPageCount(new Uint8Array(await blob.arrayBuffer()))).toBe(
      TEASER_PDF_MAX_PAGES,
    );
  });
});

describe("characters the faces do not have", () => {
  beforeAll(() => {
    setFontLoader(async (file) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, file))));
  });

  it("are left out by an embedded face rather than printed as a box", async () => {
    const pdf = await PDFDocument.create();
    const fonts = await loadBookFonts(pdf, ["serif", "hand", "sans", "inter", "merienda"]);
    expect(fonts.embedded).toBe(true);
    for (const font of [fonts.serif, fonts.hand, fonts.sans, fonts.inter, fonts.merienda]) {
      expect(drawable(font, "Biscuit 🐾")).toBe("Biscuit");
      expect(drawable(font, "Mochi 李")).toBe("Mochi");
      expect(drawable(font, "Mochi 🐾 Pip")).toBe("Mochi Pip");
      expect(drawable(font, "•  •  •")).toBe("•  •  •");
      expect(drawable(font, "Émile’s “café”")).toBe("Émile’s “café”");
    }
  });

  it("names the cover's Inter as Inter and the book's sans as Arimo", async () => {
    const pdf = await PDFDocument.create();
    const fonts = await loadBookFonts(pdf, ["inter", "interBold", "sans", "sansBold"]);
    expect(coverNameFont("sans", fonts, false).name).toMatch(/Inter-Regular/);
    expect(coverNameFont("sans", fonts, true).name).toMatch(/Inter-Bold/);
    expect(fonts.sans.name).toMatch(/Arimo-Regular/);
    expect(fonts.sansBold.name).toMatch(/Arimo-Bold/);
  });

  it("can all be fetched before a print render starts", async () => {
    expect(await bookFontsAvailable()).toBe(true);
    setFontLoader(async () => {
      throw new Error("offline");
    });
    expect(await bookFontsAvailable()).toBe(false);
    setFontLoader(async (file) => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, file))));
  });

  it("are reported to the editor without loading a font", () => {
    expect(unprintableCharacters("Biscuit")).toEqual([]);
    expect(unprintableCharacters("Émile’s “café” — Łódź")).toEqual([]);
    expect(unprintableCharacters("Mochi 🐾 李 🐾")).toEqual(["🐾", "李"]);
    // A whole emoji, joiners and all, counts as the one character it shows as.
    expect(unprintableCharacters("👩‍👧 Pip")).toEqual(["👩‍👧"]);
    expect(unprintableCharacters("Line one\nLine two\t")).toEqual([]);
    // Cyrillic is in Cormorant and Inter but not in Merienda.
    expect(unprintableCharacters("Шарик", [FONT_FILES.serif, FONT_FILES.inter])).toEqual([]);
    expect(unprintableCharacters("Шарик", [FONT_FILES.merienda])).not.toEqual([]);
  });

  it("embed only the faces a book asks for", async () => {
    const pdf = await PDFDocument.create();
    const fonts = await loadBookFonts(pdf, ["lora"]);
    const page = pdf.addPage([200, 200]);
    page.drawText("Biscuit", { x: 10, y: 100, font: fonts.face("lora"), size: 12 });
    const saved = await PDFDocument.load(await pdf.save());
    const { fontEmbedding } = await import("@/lib/book/pdf-embedded-fonts");
    const embedding = fontEmbedding(saved);
    expect(embedding.fonts).toHaveLength(1);
    expect(embedding.fonts[0]).toMatch(/Lora-Regular/);
    expect(embedding.unembedded).toEqual([]);
    expect(() => fonts.face("pacifico")).toThrow(/before it was loaded/);
  });

  it("are listed from the font files themselves", () => {
    // `font-coverage.ts` is generated; this fails when a font file changes
    // and the table was not generated again.
    for (const file of Object.values(FONT_FILES)) {
      const face = fontkit.create(fs.readFileSync(path.join(FONT_DIR, file))) as fontkit.Font;
      const ranges = FONT_COVERAGE[file];
      const listed = new Set<number>();
      for (let index = 0; index < ranges.length; index += 2) {
        for (let codePoint = ranges[index]!; codePoint <= ranges[index + 1]!; codePoint += 1) {
          listed.add(codePoint);
        }
      }
      const actual = face.characterSet.filter(
        (codePoint) => codePoint > 0x1f && face.hasGlyphForCodePoint(codePoint),
      );
      expect(listed.size, file).toBe(new Set(actual).size);
      for (const codePoint of actual) expect(listed.has(codePoint), `${file} U+${codePoint.toString(16)}`).toBe(true);
    }
  });
});

describe("drawable", () => {
  it("drops what a standard font cannot encode instead of throwing", async () => {
    const pdf = await PDFDocument.create();
    setFontLoader(async () => {
      throw new Error("offline");
    });
    const fonts = await loadBookFonts(pdf, ["serif"]);
    expect(fonts.embedded).toBe(false);
    expect(drawable(fonts.serif, "Biscuit 🐾")).toBe("Biscuit");
  });
});
