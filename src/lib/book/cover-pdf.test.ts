import { readFile } from "node:fs/promises";
import path from "node:path";

import { PDFDocument, PDFPage, type PDFFont } from "pdf-lib";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { COVER_LAYOUTS } from "@/lib/book/coverLayouts";
import { coverPanels, type Rect } from "@/lib/book/coverGeometry";
import {
  drawFrontCoverPage,
  previewKeptNote,
  renderCoverPdf,
  renderCoverPdfWithReport,
} from "@/lib/book/cover-pdf";
import { coverContext, designBackCover, designFrontCover } from "@/lib/book/design/cover";
import { polygonBounds, textPolygon } from "@/lib/book/design/geometry";
import { coverSafeBounds } from "@/lib/book/design/overrides";
import { fontEmbedding } from "@/lib/book/pdf-embedded-fonts";
import { drawable, inkExtent, setFontLoader } from "@/lib/book/pdf-fonts";
import { brand } from "@/lib/brand";
import * as assetStore from "@/lib/photo/assetStore";
import type { BookMeta, Chapter, CoverLayoutId } from "@/types/book";

const CHAPTER: Chapter = {
  id: "c1",
  index: 0,
  photoIds: [],
  candidateIds: [],
  startAt: Date.UTC(2019, 6, 1),
  endAt: Date.UTC(2019, 6, 20),
  title: "Salt and sand",
  dateLabel: "Summer 2019",
  blurb: "",
  places: [],
  heroPhotoId: null,
  aiStatus: "done",
};

const DIMENSIONS = { width: 1300, height: 640 };

/** A book in Clean Classic, in one of the cover styles; tests set another theme where they need one. */
function meta(coverLayoutId: CoverLayoutId): BookMeta {
  return {
    petName: "Biscuit",
    birthYear: "2011",
    deathYear: "2024",
    coverPhotoId: null,
    coverLayoutId,
    themeId: "classic",
  };
}

beforeAll(() => {
  setFontLoader(async (file) =>
    new Uint8Array(await readFile(path.join(process.cwd(), "public", "fonts", file))),
  );
});

describe("printing a cover", () => {
  it("renders every style at exactly the size the printer asked for", async () => {
    for (const layout of COVER_LAYOUTS) {
      const blob = await renderCoverPdf({ meta: meta(layout.id), dimensions: DIMENSIONS });
      const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));

      expect(pdf.getPageCount()).toBe(1);
      const size = pdf.getPage(0).getSize();
      expect(Math.round(size.width)).toBe(DIMENSIONS.width);
      expect(Math.round(size.height)).toBe(DIMENSIONS.height);
    }
  });

  it("draws every style in the theme's own design, on screen and on paper alike", async () => {
    for (const themeId of ["garden", "classic"] as const) {
      for (const layout of COVER_LAYOUTS) {
        const context = coverContext({ meta: { ...meta(layout.id), themeId } });
        const front = designFrontCover(context);
        expect(front.texts.some((block) => block.paragraphs.some((paragraph) => paragraph.text === "Biscuit")), `${themeId} ${layout.id}`).toBe(true);
        const blob = await renderCoverPdf({ meta: { ...meta(layout.id), themeId }, dimensions: DIMENSIONS });
        expect(blob.size).toBeGreaterThan(1000);
      }
    }
  });
});

describe("the note on a free preview's cover", () => {
  const note = previewKeptNote(new Date("2026-10-24T01:00:00Z"));

  it("says when the preview is kept until and how to keep the book", () => {
    expect(note).toBe(
      "We keep this preview until October 24, 2026. A free account saves your book to your library at ourtailtales.com.",
    );
  });

  it("is a calm line, not a warning", () => {
    expect(note).not.toMatch(/EXPIRES/i);
    expect(note).not.toContain("!");
    expect(note).not.toContain("\u2014");
  });
});

/* ------------------------- where things land on the sheet ------------------------ */

/** Two 8.5in boards, wrap and bleed either side, and a half-inch spine. */
const SHEET = { width: 19.25 * 72, height: 10.25 * 72 };
const PANELS = coverPanels(SHEET);

type Drawn = { text: string; x: number; y: number; size: number; font: PDFFont; angle: number };

/** Renders a cover and returns every line of text it drew, where and how. */
async function renderAndRecord(
  overrides: Partial<BookMeta>,
  dimensions = SHEET,
): Promise<{ drawn: Drawn[]; report: Awaited<ReturnType<typeof renderCoverPdfWithReport>> }> {
  const spy = vi.spyOn(PDFPage.prototype, "drawText");
  try {
    const report = await renderCoverPdfWithReport({
      meta: { ...meta("classic"), ...overrides },
      dimensions,
      targetPpi: 72,
    });
    const drawn = spy.mock.calls.map(([text, options]) => ({
      text,
      x: options!.x!,
      y: options!.y!,
      size: options!.size!,
      font: options!.font!,
      angle: options!.rotate ? (options!.rotate as { angle: number }).angle : 0,
    }));
    return { drawn, report };
  } finally {
    spy.mockRestore();
  }
}

/** The same for a line turned a quarter clockwise: it runs down from (x, y), tops to the right. */
function spineBox(line: Drawn): Rect {
  const ink = inkExtent(line.font, line.text, line.size);
  const length = line.font.widthOfTextAtSize(line.text, line.size);
  return { x: line.x - ink.below, y: line.y - length, width: ink.above + ink.below, height: length };
}

function expectInside(box: Rect, area: Rect): void {
  const slack = 0.01;
  expect(box.x).toBeGreaterThanOrEqual(area.x - slack);
  expect(box.y).toBeGreaterThanOrEqual(area.y - slack);
  expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width + slack);
  expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height + slack);
}

describe("the printed wrap", () => {
  afterEach(() => assetStore.releaseAll());

  it("sets the spine on the spine, reading top to bottom, inside its safe area", async () => {
    const { drawn } = await renderAndRecord({ petName: "Biscuit" });
    const spine = drawn.filter((line) => line.angle !== 0);
    expect(spine).toHaveLength(1);
    expect(spine[0]!.angle).toBe(-90);
    expectInside(spineBox(spine[0]!), PANELS.spine.safe);
    // Centred along the spine, too.
    const box = spineBox(spine[0]!);
    expect(box.y + box.height / 2).toBeCloseTo(SHEET.height / 2, 3);
  });

  it("steps a long name down to fit the spine's length, and leaves off one that cannot fit", async () => {
    const long =
      "Sir Reginald Bartholomew Fluffington-Wigglesworth the Third of Upper Puddleby-on-the-Marsh, Good Boy";
    const { drawn } = await renderAndRecord({ petName: long });
    const spine = drawn.find((line) => line.angle !== 0)!;
    expect(spine.size).toBeLessThan(13);
    expectInside(spineBox(spine), PANELS.spine.safe);

    const absurd = await renderAndRecord({ petName: "Fluffington ".repeat(30) });
    expect(absurd.drawn.filter((line) => line.angle !== 0)).toHaveLength(0);
  });

  it("prints no spine text on a spine too thin for it", async () => {
    const { drawn } = await renderAndRecord({ petName: "Biscuit" }, { width: 17.25 * 72 + 0.2 * 72, height: SHEET.height });
    expect(drawn.filter((line) => line.angle !== 0)).toHaveLength(0);
  });

  it("keeps the colophon centred on the back and inside its safe area", async () => {
    // The back is a design laid on the back's trim (0..1 of it), so its
    // safe area is the half inch of an 8.5in board, and Lulu's 0.625in on
    // the spine side (its right).
    const safe = 0.5 / 8.5;
    const board = coverSafeBounds("back");
    for (const themeId of ["classic", "bold", "garden", "seaside", "woodland"] as const) {
      const chapters = [{ ...CHAPTER, places: [{ city: "Cannon Beach", region: "Oregon" }] }];
      const back = designBackCover(coverContext({ meta: { ...meta("classic"), themeId }, chapters }));
      for (const text of [brand.name, brand.domain]) {
        const block = back.texts.find((entry) => entry.paragraphs.some((paragraph) => paragraph.text === text));
        expect(block, `${themeId} ${text}`).toBeDefined();
        const box = polygonBounds(textPolygon(block!)!);
        expect(box.minX).toBeGreaterThanOrEqual(safe);
        expect(box.maxX).toBeLessThanOrEqual(board.maxX);
        expect(box.maxY).toBeLessThanOrEqual(1 - safe);
        // Centred in the board's safe area, which is a sixteenth of an inch
        // further from the spine than the trim's middle.
        expect((box.minX + box.maxX) / 2).toBeCloseTo((board.minX + board.maxX) / 2, 2);
      }
      const { drawn } = await renderAndRecord({ themeId });
      expect(drawn.some((entry) => entry.text === brand.name), themeId).toBe(true);
    }
  });

  it("wears its theme on the front of a scrapbook-theme book, the name inside the safe area", async () => {
    for (const themeId of ["garden", "seaside", "woodland"] as const) {
      const context = coverContext({ meta: { ...meta("classic"), themeId, petName: "Sir Reginald Fluffington" } });
      const front = designFrontCover(context)!;
      expect(front, themeId).toBeTruthy();
      const name = front.texts.find((block) => block.paragraphs.some((paragraph) => paragraph.text === "Sir Reginald Fluffington"))!;
      const box = polygonBounds(textPolygon(name)!);
      const safe = 0.5 / 8.5;
      expect(box.minX).toBeGreaterThanOrEqual(safe);
      expect(box.maxX).toBeLessThanOrEqual(1 - safe);
      const { report } = await renderAndRecord({ themeId, petName: "Biscuit" });
      expect(report.fontsEmbedded).toBe(true);
    }
  });

  it("leaves out what the faces cannot draw instead of printing boxes", async () => {
    const { drawn } = await renderAndRecord({ petName: "Mochi 🐾 李", coverLayoutId: "monogram" });
    expect(drawn.length).toBeGreaterThan(0);
    for (const line of drawn) {
      expect(line.text).not.toMatch(/🐾|李/u);
      expect(drawable(line.font, line.text)).toBe(line.text);
    }
    expect(drawn.some((line) => line.text === "Mochi")).toBe(true);
  });

  it("says when a cover has no photograph to print", async () => {
    const none = await renderAndRecord({ coverLayoutId: "classic", coverPhotoId: "gone" });
    expect(none.report.photoMissing).toBe(true);

    // In the store but unreadable (there is no image decoder in a test).
    assetStore.putAsset("broken", new File([new Uint8Array([1, 2, 3])], "broken.jpg", { type: "image/jpeg" }), new Blob());
    const broken = await renderAndRecord({ coverLayoutId: "portrait", coverPhotoId: "broken" });
    expect(broken.report.photoMissing).toBe(true);

    // A collage's photographs come from the chapters: one of them missing is a missing photograph too.
    const chapters = [0, 1, 2, 3].map((index) => ({ ...CHAPTER, id: `c${index}`, index, photoIds: [`p${index}`], heroPhotoId: `p${index}` }));
    const collage = await renderCoverPdfWithReport({ meta: { ...meta("collage"), coverPhotoId: "broken" }, dimensions: SHEET, targetPpi: 72, chapters });
    expect(collage.photoMissing).toBe(true);
  });

  it("embeds every font it uses, and only those", async () => {
    for (const [themeId, coverLayoutId] of [["garden", "full-photo"], ["classic", "monogram"], ["bold", "portrait"], ["seaside", "collage"]] as const) {
      const { report } = await renderAndRecord({ petName: "Biscuit", themeId, coverLayoutId });
      expect(report.fontsEmbedded, themeId).toBe(true);
      const pdf = await PDFDocument.load(new Uint8Array(await report.blob.arrayBuffer()));
      const embedding = fontEmbedding(pdf);
      expect(embedding.unembedded, themeId).toEqual([]);
      expect(embedding.fonts.length, themeId).toBeGreaterThan(1);
      // The old cover editor's Inter is no longer set on any cover.
      expect(embedding.fonts.some((name) => name.includes("Inter")), themeId).toBe(false);
    }
  });
});

describe("the front cover alone, on a preview's opening page", () => {
  it("draws the same design the wrap's front does", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([630, 630]);
    const spy = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      await drawFrontCoverPage(pdf, page, { meta: { ...meta("monogram"), themeId: "garden" } });
      const drawn = spy.mock.calls.map(([text]) => text);
      expect(drawn).toContain("Biscuit");
      // Garden Party's monogram letters the initial in its script.
      expect(drawn).toContain("B");
    } finally {
      spy.mockRestore();
    }
  });
});
