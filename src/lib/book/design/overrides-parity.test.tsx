import { readFile } from "node:fs/promises";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { PageDesign } from "@/lib/book/design/primitives";

/**
 * An edited page on screen and in print.
 *
 * Both renderers draw one `PageDesign`, and the owner's edits are applied to
 * it before either sees it (`overrides.ts`). So the question is whether the
 * design the print file is handed for an edited page is the very design the
 * screen draws, and whether the screen places the edited words where that
 * design says — the pixel-level parity of the two renderers for any design
 * is the renderers' own business, checked in the review harness.
 */

const drawn: PageDesign[] = [];
vi.mock("@/lib/book/design-pdf", async (original) => {
  const actual = await original<typeof import("@/lib/book/design-pdf")>();
  return {
    ...actual,
    drawDesign: vi.fn(async (...args: Parameters<typeof actual.drawDesign>) => {
      drawn.push(args[1]);
      return actual.drawDesign(...args);
    }),
  };
});
vi.mock("@/lib/posthog-client", () => ({ postHogHeaders: () => ({}) }));

const { PageCanvas, CoverCanvas } = await import("@/components/book-viewer/PageCanvas");
const { designContext, designPage, editablePage } = await import("@/lib/book/design");
const { coverContext, designBackCover } = await import("@/lib/book/design/cover");
const { layoutTextBlock } = await import("@/lib/book/design/text");
const { renderInteriorPdf } = await import("@/lib/book/interior-pdf");
const { renderCoverPdfWithReport } = await import("@/lib/book/cover-pdf");
const { paginateBook } = await import("@/lib/book/pagination");
const { setFontLoader } = await import("@/lib/book/pdf-fonts");
const { addOrnament, setElementEdit } = await import("@/lib/book/page-edits");
const { stickerKit } = await import("@/lib/book/design/overrides");
import type { BookMeta, Chapter } from "@/types/book";

beforeAll(() => {
  setFontLoader(async (file) => new Uint8Array(await readFile(path.join(process.cwd(), "public", "fonts", file))));
});

function chapter(index: number): Chapter {
  return {
    id: `c${index}`,
    index,
    photoIds: Array.from({ length: 8 }, (_, at) => `c${index}-p${at}`),
    candidateIds: [],
    startAt: Date.UTC(2020, index * 2, 1),
    endAt: Date.UTC(2020, index * 2, 20),
    title: `The lake, part ${index + 1}`,
    dateLabel: "Spring 2020",
    blurb: "He met the water the way he met everything, all at once.",
    places: [{ city: "Portland", region: "Oregon", country: "United States" }],
    heroPhotoId: `c${index}-p0`,
    aiStatus: "done",
    scene: "lake",
  };
}

/** `pt()` as `DesignView` writes a length. */
const cqw = (points: number) => `${((points / 630) * 100).toFixed(4)}cqw`;

describe("an edited page", () => {
  for (const theme of ["garden", "classic"] as const) {
    it(`is the same design on screen and in the print file (${theme})`, async () => {
      const base: BookMeta = { petName: "Biscuit", birthYear: "2014", deathYear: "", coverPhotoId: null, themeId: theme };
      const plain = Array.from({ length: 5 }, (_, index) => chapter(index));
      const opener = paginateBook(base, plain).find((page) => page.kind === "chapter-opener")!;
      const context = designContext({ meta: base, chapter: plain[0], chapters: plain, photos: new Map() });
      const kit = stickerKit(context, theme);
      let edits = setElementEdit(undefined, "t:title", { dx: 0.04, dy: 0.03, rotate: -6, scale: 1.15, font: "lora", color: "#123456", text: [null, "Lake days"] }, theme);
      edits = addOrnament(edits, { id: "s1", art: kit.pieces[0]!.art, cx: 0.8, cy: 0.85, size: 0.1, rotation: 12 }, theme);
      const chapters = [{ ...plain[0]!, openerEdits: edits }, ...plain.slice(1)];
      const meta: BookMeta = { ...base, pageEdits: { closing: setElementEdit(undefined, "t:closing", { dy: -0.05, font: "lora" }, theme) } };
      const pages = paginateBook(meta, chapters);

      // The screen: the page as the editor and the reader draw it.
      const onScreen = designPage(opener, designContext({ meta, chapter: chapters[0], chapters, photos: new Map() }));
      const edited = editablePage(opener, designContext({ meta, chapter: chapters[0], chapters, photos: new Map() }));
      expect(onScreen).toEqual(edited.design);
      expect(onScreen).not.toEqual(designPage(opener, designContext({ meta: base, chapter: plain[0], chapters: plain, photos: new Map() })));
      const markup = renderToStaticMarkup(<PageCanvas page={opener} meta={meta} chapters={chapters} photos={new Map()} trimmed={false} />);
      const title = edited.elements.find((element) => element.id === "t:title")!;
      const laid = layoutTextBlock(onScreen.texts[title.ref.index]!);
      expect(markup).toContain("Lake days");
      expect(markup).toContain(`left:${cqw(laid.left)}`);
      expect(markup).toContain(`top:${cqw(laid.top)}`);
      expect(markup).toContain(`rotate(${laid.rotation}deg)`);

      // The print file: handed exactly that design for that page.
      drawn.length = 0;
      const result = await renderInteriorPdf({ pages, chapters, meta, photos: new Map(), targetPpi: 72 });
      expect(result.fontsEmbedded).toBe(true);
      expect(drawn[opener.pageNumber - 1]).toEqual(onScreen);
      const closing = pages.find((page) => page.kind === "closing")!;
      expect(drawn[closing.pageNumber - 1]).toEqual(designPage(closing, designContext({ meta, chapter: undefined, chapters, photos: new Map() })));
    });
  }

  it("is the same back cover on screen and in print", async () => {
    const plain = Array.from({ length: 5 }, (_, index) => chapter(index));
    const base: BookMeta = { petName: "Biscuit", birthYear: "2014", deathYear: "", coverPhotoId: null, themeId: "garden" };
    const meta: BookMeta = { ...base, pageEdits: { back: setElementEdit(undefined, "t:closing", { text: ["Good dog, always."], dy: 0.04 }, "garden") } };
    const onScreen = designBackCover(coverContext({ meta, chapters: plain }));
    const markup = renderToStaticMarkup(<CoverCanvas meta={meta} photos={[]} chapters={plain} surface="back" />);
    expect(markup).toContain("Good dog, always.");
    drawn.length = 0;
    await renderCoverPdfWithReport({ meta, dimensions: { width: 1332, height: 666 }, targetPpi: 72, chapters: plain });
    expect(drawn.some((design) => JSON.stringify(design) === JSON.stringify(onScreen))).toBe(true);
  });
});
