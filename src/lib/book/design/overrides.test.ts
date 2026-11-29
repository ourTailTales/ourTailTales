import { describe, expect, it } from "vitest";

import { THEME_OPTIONS, designBasePage, designPage, editablePage } from "@/lib/book/design";
import { coverContext, designFrontCover, editableBackCover, editableFrontCover } from "@/lib/book/design/cover";
import { FACES } from "@/lib/book/design/faces";
import { insidePage, ornamentPolygon, photoPlacement, polygonBounds, polygonsTouch, textPolygon } from "@/lib/book/design/geometry";
import {
  SAFE_EDGE,
  applyEdits,
  colorsOffered,
  facesOffered,
  identifyElements,
  stickerKit,
  type EditArgs,
  type PageElement,
} from "@/lib/book/design/overrides";
import { seededRandom, type DesignContext, type PageDesign } from "@/lib/book/design/primitives";
import { layoutTextBlock } from "@/lib/book/design/text";
import { BRAND_PALETTE } from "@/lib/book/palette";
import { paginateBook } from "@/lib/book/pagination";
import { addOrnament, setElementEdit } from "@/lib/book/page-edits";
import type { BookMeta, BookPage, Chapter, PageEdits } from "@/types/book";
import type { ThemeId } from "@/types/theme";

const THEMES: ThemeId[] = THEME_OPTIONS.map((option) => option.id);
const ORIENTATIONS = ["portrait", "landscape", "square"] as const;

function chapterAt(index: number): Chapter {
  return {
    id: `chapter-${index + 1}`,
    index,
    photoIds: Array.from({ length: 14 }, (_u, photo) => `p-${index}-${photo}`),
    candidateIds: Array.from({ length: 18 }, (_u, photo) => `p-${index}-${photo}`),
    startAt: Date.UTC(2019, (index * 3) % 12, 4),
    endAt: Date.UTC(2019, (index * 3) % 12, 28),
    title: `The summer we found the lake ${index + 1}`,
    dateLabel: "Summer 2019",
    blurb: "He met the water the way he met everything, all at once and with his whole body.",
    places: [{ city: "Portland", region: "Oregon", country: "United States" }],
    heroPhotoId: `p-${index}-0`,
    aiStatus: "done",
    scene: (["beach", "mountains", "home", "lake", "forest"] as const)[index % 5],
  };
}

function book(theme: ThemeId, extra: Partial<BookMeta> = {}) {
  const chapters = Array.from({ length: 5 }, (_, index) => chapterAt(index));
  const meta: BookMeta = { petName: "Biscuit", birthYear: "2011", deathYear: "", coverPhotoId: "p-0-0", themeId: theme, ...extra };
  const orientations = new Map(chapters.flatMap((chapter) => chapter.candidateIds.map((id, index) => [id, { orientation: ORIENTATIONS[index % 3] }])));
  const contextFor = (page: BookPage, metaOverride: BookMeta = meta, chaptersOverride: Chapter[] = chapters): DesignContext => ({
    meta: metaOverride,
    chapter: chaptersOverride.find((chapter) => chapter.id === page.chapterId),
    chapters: chaptersOverride,
    theme,
    orientationOf: (id) => orientations.get(id)?.orientation,
    aspectOf: (id) => [0.75, 1.5, 1][Number(id.split("-").at(-1)) % 3],
    captionOf: () => "June 2019",
    palette: BRAND_PALETTE,
  });
  const pages = paginateBook(meta, chapters, orientations);
  return { meta, chapters, pages, contextFor };
}

function argsFor(page: BookPage, context: DesignContext, theme: ThemeId): EditArgs {
  return { page, context, theme, space: "page" };
}

function element(elements: PageElement[], match: (element: PageElement) => boolean): PageElement {
  const found = elements.find(match);
  if (!found) throw new Error(`no element in ${elements.map((entry) => entry.id).join(", ")}`);
  return found;
}

const opener = (pages: BookPage[]) => pages.find((page) => page.kind === "chapter-opener")!;
const firstPhotoPage = (pages: BookPage[]) => pages.find((page) => page.kind === "photos")!;

describe("finding the elements on a page", () => {
  for (const theme of THEMES) {
    it(`gives every element of every page a unique, repeatable id in ${theme}`, () => {
      const { pages, contextFor } = book(theme);
      for (const page of pages.slice(0, 14)) {
        const context = contextFor(page);
        const base = designBasePage(page, context);
        const once = identifyElements(base, argsFor(page, context, theme)).map((entry) => entry.id);
        const twice = identifyElements(designBasePage(page, context), argsFor(page, context, theme)).map((entry) => entry.id);
        expect(once).toEqual(twice);
        expect(new Set(once).size).toBe(once.length);
        // Every block of words, photograph, ornament and doodle is something to select.
        expect(once.filter((id) => id.startsWith("p:")).length).toBe(base.prints.length);
        expect(once.filter((id) => id.startsWith("t:")).length).toBe(base.texts.length);
      }
    });
  }

  it("names the same words the same way in every theme, so they survive a change of look", () => {
    for (const theme of THEMES) {
      const { pages, contextFor } = book(theme);
      const page = opener(pages);
      const context = contextFor(page);
      const base = designBasePage(page, context);
      const elements = identifyElements(base, argsFor(page, context, theme));
      const ids = elements.map((entry) => entry.id);
      expect(ids, theme).toContain("t:title");
      // The story is its own block, or set in one with the title (Clean Bold).
      const title = base.texts[element(elements, (entry) => entry.id === "t:title").ref.index]!;
      const story = context.chapter!.blurb;
      expect(ids.includes("t:story") || title.paragraphs.some((paragraph) => paragraph.text === story), theme).toBe(true);
    }
  });
});

describe("applying edits", () => {
  const theme: ThemeId = "garden";
  const { meta, chapters, pages, contextFor } = book(theme);
  const page = opener(pages);
  const context = contextFor(page);
  const args = argsFor(page, context, theme);
  const base = designBasePage(page, context);
  const elements = identifyElements(base, args);
  const title = element(elements, (entry) => entry.id === "t:title");

  it("moves, grows and turns words, and draws the same thing on screen and in print", () => {
    const edits = setElementEdit(undefined, "t:title", { dx: 0.03, dy: -0.02, scale: 1.2, rotate: 4 }, theme);
    const edited = applyEdits(base, edits, args);
    const moved = element(edited.elements, (entry) => entry.id === "t:title");
    expect(moved.box.cx).toBeCloseTo(title.box.cx + edited.effective["t:title"]!.dx, 6);
    expect(moved.box.rotation).toBeCloseTo((title.box.rotation ?? 0) + 4, 6);
    expect(moved.box.w).toBeGreaterThan(title.box.w * 1.1);
    // The renderers' one entry point applies exactly this.
    const chapter = { ...chapters[0]!, openerEdits: edits };
    const viaBook = designPage(page, { ...context, chapter, chapters: [chapter, ...chapters.slice(1)] });
    expect(viaBook).toEqual(edited.design);
  });

  it("keeps words inside the print-safe area however far they are dragged", () => {
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1]]) {
      const edited = applyEdits(base, setElementEdit(undefined, "t:title", { dx, dy }, theme), args);
      const block = edited.design.texts[element(edited.elements, (entry) => entry.id === "t:title").ref.index]!;
      expect(insidePage(textPolygon(block)!, SAFE_EDGE.page - 1e-6)).toBe(true);
      expect(edited.problems.some((problem) => problem.kind === "kept-inside")).toBe(true);
    }
  });

  it("never sets words smaller than their face reads at", () => {
    for (const id of ["t:title", "t:story"]) {
      const edited = applyEdits(base, setElementEdit(undefined, id, { scale: 0.3 }, theme), args);
      for (const block of edited.design.texts) {
        for (const line of layoutTextBlock(block).lines) {
          expect(line.size).toBeGreaterThanOrEqual(FACES[line.font].minSize - 1e-6);
        }
      }
    }
  });

  it("changes words, face, colour and alignment", () => {
    const edits = setElementEdit(undefined, "t:title", { text: ["Lake days"], font: "lora", color: "#123456", align: "left" }, theme);
    const edited = applyEdits(base, edits, args);
    const block = edited.design.texts[element(edited.elements, (entry) => entry.id === "t:title").ref.index]!;
    expect(block.paragraphs[0]!.text).toBe("Lake days");
    expect(block.paragraphs.every((paragraph) => paragraph.font === "lora" && paragraph.color === "#123456" && paragraph.align === "left")).toBe(true);
  });

  it("takes words off the page with whatever they were written on", () => {
    const { pages: all, contextFor: forPage } = book("garden");
    const notePage = all.find((entry) => entry.kind === "photos" && (entry.layoutId ?? "").startsWith("caption"));
    if (!notePage) return;
    const noteContext = forPage(notePage);
    const noteArgs = argsFor(notePage, noteContext, "garden");
    const noteBase = designBasePage(notePage, noteContext);
    const note = identifyElements(noteBase, noteArgs).find((entry) => entry.kind === "text" && entry.followers.length > 0);
    if (!note) return;
    const edited = applyEdits(noteBase, setElementEdit(undefined, note.id, { hidden: true }, "garden"), noteArgs);
    expect(edited.hidden.map((entry) => entry.id)).toContain(note.id);
    expect(edited.elements.some((entry) => entry.id === note.id)).toBe(false);
    const layers = note.followers.filter((ref) => ref.layer === "under" || ref.layer === "over").length;
    expect(edited.design.under.length + edited.design.over.length).toBe(noteBase.under.length + noteBase.over.length - layers);
  });

  it("goes back to the design exactly when the edits are reset", () => {
    expect(applyEdits(base, undefined, args).design).toEqual(base);
    expect(designPage(page, context)).toEqual(base);
    void meta;
  });

  it("keeps only the words from edits made in another theme", () => {
    const edits: PageEdits = {
      theme: "seaside",
      elements: { "t:title": { dx: 0.1, font: "pacifico", text: ["Kept words"] } },
      added: [{ id: "x", art: stickerKit(context, theme).pieces[0]!.art, cx: 0.5, cy: 0.5, size: 0.1, rotation: 0 }],
    };
    const edited = applyEdits(base, edits, args);
    expect(edited.stale).toBe(true);
    const block = edited.design.texts[element(edited.elements, (entry) => entry.id === "t:title").ref.index]!;
    expect(block.paragraphs[0]!.text).toBe("Kept words");
    expect(block.paragraphs[0]!.font).not.toBe("pacifico");
    expect(block.x).toBeCloseTo(base.texts[title.ref.index]!.x, 9);
    expect(edited.design.over.length).toBe(base.over.length);
  });

  it("ignores edits for elements the page does not have", () => {
    const edited = applyEdits(base, { theme, elements: { "t:nothing": { dx: 0.2 }, "o:nope": { hidden: true } } }, args);
    expect(edited.design).toEqual(base);
  });
});

describe("stickers the owner adds", () => {
  it("offers a cat book the fish cookie and the balloon cat, and a dog book the bone and the balloon dog", () => {
    const { pages, contextFor } = book("treats");
    const context = contextFor(firstPhotoPage(pages));
    const offered = (species: string | undefined) =>
      stickerKit({ ...context, meta: { ...context.meta, species } }, "treats").pieces.map((piece) => piece.art);
    expect(offered("cat")).toEqual(expect.arrayContaining(["treats-fish-cookie", "treats-balloon-cat"]));
    expect(offered("cat")).not.toEqual(expect.arrayContaining(["treats-bone-cookie"]));
    expect(offered("cat")).not.toContain("treats-balloon-dog");
    expect(offered("Dog")).toEqual(expect.arrayContaining(["treats-bone-cookie", "treats-balloon-dog"]));
    expect(offered("Dog")).not.toContain("treats-fish-cookie");
    // A rabbit gets neither animal's pieces; a book that never said keeps the dog's.
    expect(offered("rabbit").filter((art) => /bone|fish|balloon-(dog|cat)/.test(art))).toEqual([]);
    expect(offered(undefined)).toEqual(offered("dog"));
  });

  for (const theme of THEMES) {
    it(`come from ${theme}'s own kit, in its colours, and stay on the page`, () => {
      const { pages, contextFor } = book(theme);
      const page = firstPhotoPage(pages);
      const context = contextFor(page);
      const kit = stickerKit(context, theme);
      expect(kit.pieces.length).toBeGreaterThan(0);
      const piece = kit.pieces[0]!;
      const edits = addOrnament(undefined, { id: "s1", art: piece.art, cx: 1.4, cy: -0.3, size: piece.size, rotation: 0, sticker: piece.sticker }, theme);
      const edited = applyEdits(designBasePage(page, context), edits, argsFor(page, context, theme));
      const added = element(edited.elements, (entry) => entry.id === "a:s1");
      const shape = edited.design.over[added.ref.index]!;
      expect(shape.kind).toBe("ornament");
      if (shape.kind !== "ornament") return;
      expect(shape.tint).toEqual(kit.tint);
      expect(insidePage(ornamentPolygon(shape), 0.04)).toBe(true);
    });
  }

  it("are kept off the pet's face when the design knows where it is", () => {
    const theme: ThemeId = "garden";
    const { pages, contextFor } = book(theme);
    const page = pages.find((entry) => entry.kind === "photos" && entry.layoutId === "single-framed") ?? firstPhotoPage(pages);
    const context: DesignContext = { ...contextFor(page), focusOf: () => ({ x: 0.5, y: 0.4 }) };
    const base = designBasePage(page, context);
    const print = base.prints[0]!;
    expect(print.focus).toBeDefined();
    const placed = photoPlacement(print);
    const face = { x: print.cx - print.w / 2 + placed.x + 0.5 * placed.w, y: print.cy - print.h / 2 + placed.y + 0.4 * placed.h };
    const art = stickerKit(context, theme).pieces[0]!.art;
    const edited = applyEdits(base, addOrnament(undefined, { id: "s", art, cx: face.x, cy: face.y, size: 0.08, rotation: 0 }, theme), argsFor(page, context, theme));
    const sticker = edited.design.over[element(edited.elements, (entry) => entry.id === "a:s").ref.index]!;
    expect(sticker.kind === "ornament" && Math.hypot(sticker.cx - face.x, sticker.cy - face.y)).toBeGreaterThan(0.04);
    expect(edited.problems.some((problem) => problem.kind === "off-face")).toBe(true);
  });
});

describe("photographs", () => {
  const theme: ThemeId = "classic";
  const { pages, contextFor } = book(theme);
  const page = firstPhotoPage(pages);
  const context = contextFor(page);
  const args = argsFor(page, context, theme);
  const base = designBasePage(page, context);

  it("are cropped round the point the owner chose, and zoomed", () => {
    const photoId = base.prints[0]!.photoId!;
    const edited = applyEdits(base, setElementEdit(undefined, "p:0", { focus: { x: 0.2, y: 0.8 }, zoom: 2, photoId }, theme), args);
    const print = edited.design.prints[0]!;
    const placed = photoPlacement(print);
    expect(placed.whole).toBe(true);
    expect(print.zoom).toBe(2);
    expect(placed.w).toBeGreaterThan((print.w - print.side * 2) * 1.9);
  });

  it("forget a crop made for a photograph that is no longer in the frame", () => {
    const edited = applyEdits(base, setElementEdit(undefined, "p:0", { focus: { x: 0.2, y: 0.8 }, zoom: 2, photoId: "someone-else" }, theme), args);
    expect(edited.design.prints[0]!.zoom).toBeUndefined();
  });

  it("say so when one is moved over another", () => {
    if (base.prints.length < 2) return;
    const [a, b] = base.prints;
    const edited = applyEdits(base, setElementEdit(undefined, "p:0", { dx: b!.cx - a!.cx, dy: b!.cy - a!.cy }, theme), args);
    expect(edited.problems.some((problem) => problem.kind === "photos-overlap" && problem.severity === "warn")).toBe(true);
  });
});

describe("words moved onto a photograph", () => {
  it("are reported, not quietly printed", () => {
    const theme: ThemeId = "bold";
    const { pages, contextFor } = book(theme);
    const page = opener(pages);
    const context = contextFor(page);
    const args = argsFor(page, context, theme);
    const base = designBasePage(page, context);
    const elements = identifyElements(base, args);
    const title = element(elements, (entry) => entry.id === "t:title");
    const photo = element(elements, (entry) => entry.kind === "photo");
    const edited = applyEdits(base, setElementEdit(undefined, "t:title", { dx: photo.box.cx - title.box.cx, dy: photo.box.cy - title.box.cy }, theme), args);
    expect(edited.problems.some((problem) => problem.kind === "words-over-photo")).toBe(true);
  });
});

describe("the covers", () => {
  it("let the owner set a scrapbook cover's name like any other words", () => {
    const { meta, chapters } = book("garden");
    const context = coverContext({ meta, chapters });
    const front = editableFrontCover(context)!;
    const name = element(front.elements, (entry) => entry.id === "t:name");
    const edits = setElementEdit(undefined, "t:name", { dy: 0.05, font: "pacifico", scale: 1.1 }, "garden");
    const withEdits = { ...meta, pageEdits: { cover: edits } };
    const moved = coverContext({ meta: withEdits, chapters });
    const edited = editableFrontCover(moved)!;
    const after = element(edited.elements, (entry) => entry.id === "t:name");
    expect(after.box.cy).toBeGreaterThan(name.box.cy);
    expect(designFrontCover(moved)).toEqual(edited.design);
    const block = edited.design.texts[after.ref.index]!;
    expect(block.paragraphs[0]!.font).toBe("pacifico");
    expect(insidePage(textPolygon(block)!, SAFE_EDGE.cover - 1e-6) || !insidePage(textPolygon(front.design.texts[name.ref.index]!)!, SAFE_EDGE.cover)).toBe(true);
  });

  it("let the owner change the back cover's words", () => {
    for (const theme of ["garden", "classic"] as ThemeId[]) {
      const { meta, chapters } = book(theme);
      const back = editableBackCover(coverContext({ meta, chapters }));
      const closing = element(back.elements, (entry) => entry.role === "closing");
      const edits = setElementEdit(undefined, closing.id, { text: ["Good dog, always."] }, theme);
      const edited = editableBackCover(coverContext({ meta: { ...meta, pageEdits: { back: edits } }, chapters }));
      expect(edited.design.texts.some((block) => block.paragraphs.some((paragraph) => paragraph.text === "Good dog, always."))).toBe(true);
    }
  });
});

describe("any edit on any page, in any theme", () => {
  it("prints inside the trim, legibly, without failing", { timeout: 120000 }, () => {
    for (const theme of THEMES) {
      const { pages, contextFor } = book(theme);
      const random = seededRandom(theme);
      for (const page of [...pages.slice(0, 12), ...pages.slice(-2)]) {
        const context = contextFor(page);
        const args = argsFor(page, context, theme);
        const base: PageDesign = designBasePage(page, context);
        const elements = identifyElements(base, args);
        let edits: PageEdits | undefined;
        for (const entry of elements) {
          edits = setElementEdit(
            edits,
            entry.id,
            { dx: (random() - 0.5) * 1.5, dy: (random() - 0.5) * 1.5, scale: 0.2 + random() * 3, rotate: (random() - 0.5) * 90 },
            theme,
          );
        }
        const edited = applyEdits(base, edits, args);
        expect(editablePage(page, { ...context, meta: context.meta })).toBeDefined();
        for (const entry of edited.elements) {
          if (entry.kind !== "text") continue;
          const block = edited.design.texts[entry.ref.index]!;
          const polygon = textPolygon(block);
          if (!polygon) continue;
          const was = textPolygon(base.texts[entry.origin!.index]!);
          const wasInside = !was || insidePage(was, SAFE_EDGE.page);
          if (wasInside) expect(insidePage(polygon, SAFE_EDGE.page - 1e-6), `${theme} ${page.id} ${entry.id}`).toBe(true);
          for (const line of layoutTextBlock(block).lines) {
            expect(line.size, `${theme} ${page.id} ${entry.id}`).toBeGreaterThanOrEqual(FACES[line.font].minSize - 1e-6);
          }
        }
        for (const entry of edited.elements) {
          if (entry.kind !== "photo") continue;
          const bounds = polygonBounds(entry.polygon);
          expect(bounds.minX).toBeGreaterThanOrEqual(-1e-6);
          expect(bounds.maxX).toBeLessThanOrEqual(1 + 1e-6);
        }
        void polygonsTouch;
      }
    }
  });
});

describe("the menus", () => {
  it("offer the theme's faces and inks, and the page's own", () => {
    const { pages, contextFor } = book("woodland");
    const page = opener(pages);
    const context = contextFor(page);
    const base = designBasePage(page, context);
    const faces = facesOffered(base, context, "woodland");
    for (const block of base.texts) for (const paragraph of block.paragraphs) expect(faces).toContain(paragraph.font);
    expect(faces.length).toBeLessThanOrEqual(12);
    const colors = colorsOffered(base, context, "woodland");
    expect(colors.length).toBeGreaterThan(2);
    expect(colors.every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
  });
});

describe("words retyped longer than the design planned", () => {
  // What the owner can type into a label that comes from no field (a date, a
  // place): up to 600 characters (`editor/actions.ts`). Measured before this
  // was fixed: a 60-character date on a Tropical photo page ran to 624pt of
  // a 630pt page, past the 621pt trim, with nothing said.
  const LONG = "We walked all the way down to the harbour and back before breakfast";
  const LONGER = `${LONG}, and then we did it all again after lunch because it was such a lovely day`;

  /** Inside the safe line, or no further out than the design put this group's words. */
  function placed(edited: ReturnType<typeof applyEdits>, base: PageDesign, args: EditArgs, id: string) {
    const now = element(edited.elements, (entry) => entry.id === id);
    const before = identifyElements(base, args).find((entry) => entry.id === id)!;
    const safe = SAFE_EDGE[args.space];
    const was = polygonBounds(before.polygon);
    const is = polygonBounds(now.polygon);
    const tolerance = 0.002;
    const inside =
      is.minX >= Math.min(safe, was.minX) - tolerance &&
      is.minY >= Math.min(safe, was.minY) - tolerance &&
      is.maxX <= Math.max(1 - safe, was.maxX) + tolerance &&
      is.maxY <= Math.max(1 - safe, was.maxY) + tolerance;
    const said = edited.problems.some(
      (problem) => problem.id === id && problem.severity === "warn" && (problem.kind === "past-trim" || problem.kind === "words-cut"),
    );
    return { inside, said, is };
  }

  for (const theme of THEMES) {
    it(`are kept inside the page, or warned about, on every page of ${theme}`, () => {
      const { pages, contextFor } = book(theme);
      let checked = 0;
      for (const page of pages.slice(0, 14)) {
        const context = contextFor(page);
        const args = argsFor(page, context, theme);
        const base = designBasePage(page, context);
        for (const entry of identifyElements(base, args)) {
          if (entry.kind !== "text") continue;
          const block = base.texts[entry.ref.index]!;
          for (const words of [LONG, LONGER]) {
            const edits = setElementEdit(undefined, entry.id, { text: block.paragraphs.map(() => words) }, theme);
            const edited = applyEdits(base, edits, args);
            const result = placed(edited, base, args, entry.id);
            // Either it fits where it prints safely, or the order will ask first.
            expect(result.inside || result.said, `${theme} page ${page.pageNumber} ${entry.id}`).toBe(true);
            // And never off the paper altogether without a word.
            if (!result.said) {
              expect(result.is.minX, `${theme} ${entry.id}`).toBeGreaterThanOrEqual(0);
              expect(result.is.maxX, `${theme} ${entry.id}`).toBeLessThanOrEqual(1);
            }
            checked += 1;
          }
        }
      }
      expect(checked).toBeGreaterThan(10);
    });

    it(`are kept inside the cover, or warned about, in ${theme}`, () => {
      const { meta, chapters } = book(theme);
      for (const surface of ["cover", "back"] as const) {
        const context = coverContext({ meta, chapters });
        const plain = surface === "cover" ? editableFrontCover(context) : editableBackCover(context);
        for (const entry of plain.elements) {
          if (entry.kind !== "text") continue;
          const edits = setElementEdit(undefined, entry.id, { text: [LONGER, LONGER, LONGER] }, theme);
          const edited = coverContext({ meta: { ...meta, pageEdits: { [surface]: edits } }, chapters });
          const page = surface === "cover" ? editableFrontCover(edited) : editableBackCover(edited);
          const now = element(page.elements, (candidate) => candidate.id === entry.id);
          const is = polygonBounds(now.polygon);
          const was = polygonBounds(entry.polygon);
          const safe = SAFE_EDGE.cover;
          const inside =
            is.minX >= Math.min(safe, was.minX) - 0.002 &&
            is.minY >= Math.min(safe, was.minY) - 0.002 &&
            is.maxX <= Math.max(1 - safe, was.maxX) + 0.002 &&
            is.maxY <= Math.max(1 - safe, was.maxY) + 0.002;
          const said = page.problems.some((problem) => problem.id === entry.id && problem.severity === "warn");
          expect(inside || said, `${theme} ${surface} ${entry.id}`).toBe(true);
        }
      }
    });
  }

  it("moves the Tropical photo-page date back inside the trim", () => {
    const theme: ThemeId = "tropical";
    const { pages, contextFor } = book(theme);
    for (const page of pages.filter((candidate) => candidate.kind === "photos").slice(0, 6)) {
      const context = contextFor(page);
      const args = argsFor(page, context, theme);
      const base = designBasePage(page, context);
      const date = identifyElements(base, args).find((entry) => entry.id.startsWith("t:date"));
      if (!date) continue;
      const edited = applyEdits(base, setElementEdit(undefined, date.id, { text: [LONG] }, theme), args);
      const result = placed(edited, base, args, date.id);
      expect(result.inside || result.said).toBe(true);
      // 630pt page, trim at 9pt from each edge.
      expect(result.is.maxX * 630).toBeLessThan(621);
    }
  });
});

describe("stickers on a page made room for the binding", () => {
  const theme: ThemeId = "lake";
  const { pages, contextFor } = book(theme);
  const page = firstPhotoPage(pages);
  const context = contextFor(page);

  it("stay on the photograph they were put on when the book grows into a gutter", () => {
    const flat = { ...page, gutter: 0 };
    const bound = { ...page, gutter: 0.5 };
    const photoAt = (target: BookPage) => {
      const base = designBasePage(target, context);
      const photo = identifyElements(base, argsFor(target, context, theme)).find((entry) => entry.kind === "photo")!;
      return photo.box;
    };
    const before = photoAt(flat);
    // Put on the photograph's top corner while the book was short.
    const corner = { cx: before.cx + before.w * 0.4, cy: before.cy - before.h * 0.4 };
    const edits = addOrnament(undefined, { id: "s1", art: "heart", ...corner, size: 0.05, rotation: 0, sticker: true }, theme);
    const after = photoAt(bound);
    const drawn = applyEdits(designBasePage(bound, context), edits, argsFor(bound, context, theme));
    const sticker = element(drawn.elements, (entry) => entry.id === "a:s1");
    // Where the corner of the photograph is now, give or take the photograph's own move.
    const ratio = after.w / before.w;
    expect(sticker.box.cx).toBeCloseTo(after.cx + (corner.cx - before.cx) * ratio, 2);
    expect(Math.abs(sticker.box.cy - corner.cy)).toBeLessThan(0.02);
    // The editor carries on from where it is drawn.
    expect(drawn.effective["a:s1"]?.scale).toBeCloseTo(drawn.contentScale, 6);
  });

  it("stay exactly where they were put on the page as it is drawn now", () => {
    const bound = { ...page, gutter: 0.5 };
    const args = argsFor(bound, context, theme);
    const base = designBasePage(bound, context);
    const scale = applyEdits(base, undefined, args).contentScale;
    expect(scale).toBeLessThan(1);
    const edits = addOrnament(undefined, { id: "s2", art: "heart", cx: 0.5, cy: 0.5, size: 0.05, rotation: 0, sticker: true, placedScale: scale }, theme);
    const drawn = applyEdits(base, edits, args);
    const sticker = element(drawn.elements, (entry) => entry.id === "a:s2");
    expect(sticker.box.cx).toBeCloseTo(0.5, 6);
    expect(drawn.effective["a:s2"]).toMatchObject({ dx: 0, dy: 0, scale: 1 });
  });
});
