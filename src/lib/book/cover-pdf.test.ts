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

/**
 * A book in Clean Classic, whose covers are the editor's styles exactly as
 * the owner set them. The scrapbook themes' own covers are tested below.
 */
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

  it("prints the covers that carry no photograph without one", async () => {
    // Nothing is in the asset store, so a photographic cover falls back to a
    // flat panel; the keepsake covers are finished as they are.
    for (const layout of COVER_LAYOUTS.filter((entry) => !entry.usesPhoto)) {
      const blob = await renderCoverPdf({ meta: meta(layout.id), dimensions: DIMENSIONS });
      expect(blob.size).toBeGreaterThan(1000);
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

/** The box a level line of text inks, by its glyphs' own outlines. */
function levelBox(line: Drawn): Rect {
  const ink = inkExtent(line.font, line.text, line.size);
  return {
    x: line.x,
    y: line.y - ink.below,
    width: line.font.widthOfTextAtSize(line.text, line.size),
    height: ink.above + ink.below,
  };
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
    // safe area is the half inch of an 8.5in board.
    const safe = 0.5 / 8.5;
    for (const themeId of ["classic", "bold", "garden", "seaside", "woodland"] as const) {
      const chapters = [{ ...CHAPTER, places: [{ city: "Cannon Beach", region: "Oregon" }] }];
      const back = designBackCover(coverContext({ meta: { ...meta("classic"), themeId }, chapters }));
      for (const text of [brand.name, brand.domain]) {
        const block = back.texts.find((entry) => entry.paragraphs.some((paragraph) => paragraph.text === text));
        expect(block, `${themeId} ${text}`).toBeDefined();
        const box = polygonBounds(textPolygon(block!)!);
        expect(box.minX).toBeGreaterThanOrEqual(safe);
        expect(box.maxX).toBeLessThanOrEqual(1 - safe);
        expect(box.maxY).toBeLessThanOrEqual(1 - safe);
        expect((box.minX + box.maxX) / 2).toBeCloseTo(0.5, 2);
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

  it("keeps the name inside the front's safe area wherever the editor puts it", async () => {
    const anchors = ["top-left", "top-center", "top-right", "middle-left", "middle-center", "middle-right", "bottom-left", "bottom-center", "bottom-right"] as const;
    // Every anchor, at the largest size, underlined, in the tallest face.
    const cases: Partial<BookMeta>[] = anchors.flatMap((coverNameAnchor) =>
      ["Biscuit", "Sir Reginald Fluffington"].map((petName) => ({
        petName,
        coverNameAnchor,
        coverFontId: "display" as const,
      })),
    );
    // Every face, at the two corners furthest from the middle.
    for (const coverFontId of ["cover", "display", "playfair", "caveat", "sans"] as const) {
      for (const coverNameAnchor of ["top-left", "bottom-right"] as const) {
        cases.push({ petName: "Ågot Sjöberg", coverNameAnchor, coverFontId, coverLayoutId: "keepsake" });
      }
    }
    for (const overrides of cases) {
      const { drawn } = await renderAndRecord({ coverNameSize: 10, coverNameUnderline: true, ...overrides });
      const name = drawn.find((line) => line.text === overrides.petName && line.angle === 0);
      expect(name, JSON.stringify(overrides)).toBeDefined();
      expectInside(levelBox(name!), PANELS.front.safe);
    }
  }, 60_000);

  it("places the name by the trim, as the editor does", async () => {
    // Middle-centre: the middle of the front's trim, not of the art beside it.
    const { drawn } = await renderAndRecord({ petName: "Biscuit", coverNameAnchor: "middle-center" });
    const name = drawn.find((line) => line.text === "Biscuit" && line.angle === 0)!;
    const box = levelBox(name);
    const trim = PANELS.front.trim;
    expect(box.x + box.width / 2).toBeCloseTo(trim.x + trim.width / 2, 3);
    expect(name.y).toBeCloseTo(trim.y + trim.height / 2 - name.size * 0.35, 3);
    // Left-anchored: 8% of the trim in from its left edge.
    const left = await renderAndRecord({ petName: "Biscuit", coverNameAnchor: "middle-left" });
    const leftName = left.drawn.find((line) => line.text === "Biscuit" && line.angle === 0)!;
    expect(leftName.x).toBeCloseTo(trim.x + 0.08 * trim.width, 3);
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

  it("says when a photographic cover has no photograph to print", async () => {
    const none = await renderAndRecord({ coverLayoutId: "classic", coverPhotoId: "gone" });
    expect(none.report.photoMissing).toBe(true);

    // In the store but unreadable (there is no image decoder in a test).
    assetStore.putAsset("broken", new File([new Uint8Array([1, 2, 3])], "broken.jpg", { type: "image/jpeg" }), new Blob());
    const broken = await renderAndRecord({ coverLayoutId: "portrait", coverPhotoId: "broken" });
    expect(broken.report.photoMissing).toBe(true);

    const keepsake = await renderAndRecord({ coverLayoutId: "keepsake", coverPhotoId: null });
    expect(keepsake.report.photoMissing).toBe(false);
  });

  it("embeds every font it uses", async () => {
    const { report } = await renderAndRecord({ petName: "Biscuit", coverFontId: "sans" });
    expect(report.fontsEmbedded).toBe(true);
    const pdf = await PDFDocument.load(new Uint8Array(await report.blob.arrayBuffer()));
    const embedding = fontEmbedding(pdf);
    expect(embedding.unembedded).toEqual([]);
    expect(embedding.fonts.length).toBeGreaterThan(2);
    // The name is bold unless the owner says otherwise, and only the faces
    // the cover sets are carried.
    expect(embedding.fonts.some((name) => name.includes("Inter-Bold"))).toBe(true);
    expect(embedding.fonts.some((name) => name.includes("Inter-Regular"))).toBe(false);
    expect(embedding.fonts.some((name) => name.includes("Arimo"))).toBe(true);
  });
});

describe("the front cover alone, on a preview's opening page", () => {
  it("lays the name out on the page's trim, like the wrap's front", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([630, 630]);
    const spy = vi.spyOn(PDFPage.prototype, "drawText");
    try {
      await drawFrontCoverPage(pdf, page, {
        meta: { ...meta("classic"), coverNameAnchor: "middle-center" },
      });
      // The name is the editor's on a Clean Classic book, so it is set where they put it.
      const [text, options] = spy.mock.calls.find(([drawnText]) => drawnText === "Biscuit")!;
      const width = options!.font!.widthOfTextAtSize(text, options!.size!);
      expect(options!.x! + width / 2).toBeCloseTo(315, 3);
      expect(options!.size).toBeCloseTo(90, 3);
    } finally {
      spy.mockRestore();
    }
  });
});
