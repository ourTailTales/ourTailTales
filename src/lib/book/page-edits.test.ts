import { beforeEach, describe, expect, it } from "vitest";

import {
  addPhotoPage,
  applyPageLayout,
  canAddPhotoPage,
  movePhotoPage,
  paginateBook,
  photoPageCount,
  PHOTO_PAGES_PER_CHAPTER,
  removePhotoPage,
} from "@/lib/book/pagination";
import {
  addOrnament,
  cleanEdits,
  editedPageCount,
  keepWordsOnly,
  readEdits,
  setElementEdit,
  targetFor,
  textSourceFor,
  writeEdits,
  type EditTarget,
} from "@/lib/book/page-edits";
import { luluInteriorPages, orderedInteriorPages } from "@/lib/pricing";
import { canRedo, canUndo, clearEditHistory, installEditHistory, redo, undo } from "@/store/editHistory";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, Chapter, PageEdits } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

function chapter(index: number, photos = 14, spares = 6): Chapter {
  const ids = Array.from({ length: photos + spares }, (_, at) => `c${index}-p${at}`);
  return {
    id: `c${index}`,
    index,
    photoIds: ids.slice(0, photos),
    candidateIds: ids,
    startAt: Date.UTC(2020, index, 1),
    endAt: Date.UTC(2020, index, 20),
    title: `Chapter ${index}`,
    dateLabel: "Spring 2020",
    blurb: "A story.",
    places: [],
    heroPhotoId: ids[0]!,
    aiStatus: "done",
  };
}

function photo(id: string, at: number): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 1,
    capturedAt: Date.UTC(2020, 0, 1) + at * 3_600_000,
    dateSource: "exif",
    width: 3000,
    height: 2000,
    orientation: "landscape",
    qualityScore: 0.9,
    dHash: "0".repeat(16),
    fingerprint: id,
    isDuplicate: false,
    usable: true,
    thumbUrl: "",
  } as PhotoAsset;
}

const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: "c0-p0", themeId: "garden" };
const edits: PageEdits = {
  theme: "garden",
  elements: { "t:title": { dx: 0.05, scale: 1.2, font: "lora", text: ["Kept"] }, "o:heart": { hidden: true } },
  added: [{ id: "s", art: "heart", cx: 0.5, cy: 0.5, size: 0.1, rotation: 0 }],
};

describe("where a page's edits are kept", () => {
  const chapters = [chapter(0), chapter(1)];
  const targets: EditTarget[] = [
    { kind: "book", key: "title" },
    { kind: "book", key: "back" },
    { kind: "opener", chapterId: "c1" },
    { kind: "photos", chapterId: "c0", pageIndex: 2 },
  ];

  it("writes and reads them back for every kind of page, touching nothing else", () => {
    for (const target of targets) {
      const written = writeEdits(target, meta, chapters, edits);
      expect(readEdits(target, written.meta, written.chapters)).toEqual(edits);
      if (target.kind === "book") expect(written.chapters).toBe(chapters);
      else expect(written.meta).toBe(meta);
      const cleared = writeEdits(target, written.meta, written.chapters, undefined);
      expect(readEdits(target, cleared.meta, cleared.chapters)).toBeUndefined();
      expect(cleared.meta.pageEdits).toBeUndefined();
      expect(cleared.chapters.every((entry) => entry.pageEdits === undefined && entry.openerEdits === undefined)).toBe(true);
    }
  });

  it("finds the target of every page the book prints", () => {
    const pages = paginateBook(meta, chapters);
    for (const page of pages) expect(targetFor(page), page.id).not.toBeNull();
    expect(targetFor(null, "back")).toEqual({ kind: "book", key: "back" });
  });

  it("merges a change into an element, drops what is put back, and keeps only words from another theme", () => {
    let next = setElementEdit(undefined, "t:title", { dx: 0.1 }, "garden");
    next = setElementEdit(next, "t:title", { font: "lora", dx: undefined }, "garden");
    expect(next?.elements?.["t:title"]).toEqual({ font: "lora" });
    expect(setElementEdit(next, "t:title", null, "garden")).toBeUndefined();
    // Edited again in a new theme: the old theme's layout is set aside, its words kept.
    const moved = setElementEdit(edits, "t:story", { dy: 0.02 }, "seaside");
    expect(moved?.theme).toBe("seaside");
    expect(moved?.elements?.["t:title"]).toEqual({ text: ["Kept"] });
    expect(moved?.added).toBeUndefined();
    expect(keepWordsOnly(edits)).toEqual({ theme: "garden", elements: { "t:title": { text: ["Kept"] } } });
    expect(cleanEdits({ elements: { a: {} }, added: [] })).toBeUndefined();
  });

  it("knows which words are the book's own, so editing them on the page edits them everywhere", () => {
    const book = { meta, chapter: chapters[0]!, closingLine: "Always part of the story." };
    expect(textSourceFor("title", { index: 1, text: "Chapter 0" }, book)).toEqual({ kind: "chapter", field: "title" });
    expect(textSourceFor("title", { index: 2, text: "A story." }, book)).toEqual({ kind: "chapter", field: "blurb" });
    expect(textSourceFor("note-1", { index: 0, text: "anything" }, book)).toEqual({ kind: "note", slot: 1 });
    expect(textSourceFor("closing", { index: 0, text: "“Always part of the story.”" }, book)).toEqual({ kind: "meta", field: "closingLine" });
    expect(textSourceFor("number", { index: 0, text: "Chapter One" }, book)).toBeNull();
  });
});

describe("whole photo pages", () => {
  it("move with their photographs, layout, words and edits", () => {
    const base = chapter(0);
    const pagesBefore = paginateBook(meta, [base]).filter((page) => page.kind === "photos");
    const withMore = { ...base, pageNotes: [["first note"], null, ["third note"]], pageEdits: [edits, null, null] };
    const moved = movePhotoPage(withMore, 0, 2);
    const pagesAfter = paginateBook(meta, [moved]).filter((page) => page.kind === "photos");
    expect(pagesAfter[2]!.photoIds).toEqual(pagesBefore[0]!.photoIds);
    expect(pagesAfter[0]!.photoIds).toEqual(pagesBefore[1]!.photoIds);
    expect(moved.pageEdits?.[2]).toEqual(edits);
    expect(moved.pageNotes?.[2]).toEqual(["first note"]);
    expect(moved.pageNotes?.[1]).toEqual(["third note"]);
    expect(pagesAfter.length).toBe(pagesBefore.length);
  });

  it("can be taken out, down to the chapter's least, their photographs staying the chapter's", () => {
    let current: Chapter = { ...chapter(0), pageEdits: [null, edits] };
    const before = photoPageCount(current);
    const leaving = paginateBook(meta, [current]).filter((page) => page.kind === "photos")[0]!.photoIds;
    current = removePhotoPage(current, 0);
    expect(photoPageCount(current)).toBe(before - 1);
    expect(current.pageEdits?.[0]).toEqual(edits);
    for (const id of leaving) {
      expect(current.photoIds).not.toContain(id);
      expect(current.candidateIds).toContain(id);
    }
    while (photoPageCount(current) > 2) current = removePhotoPage(current, 0);
    expect(removePhotoPage(current, 0)).toBe(current);
  });

  it("can be added from the chapter's unused photographs, never past what a chapter is priced to hold", () => {
    let current = chapter(0, 6, 30);
    const start = photoPageCount(current);
    current = addPhotoPage(current, 0);
    expect(photoPageCount(current)).toBe(start + 1);
    while (canAddPhotoPage(current)) current = addPhotoPage(current, photoPageCount(current) - 1);
    expect(photoPageCount(current)).toBe(PHOTO_PAGES_PER_CHAPTER);
    expect(addPhotoPage(current, 0)).toBe(current);
    // A book of chapters at their longest still prints no more pages than were priced.
    const chapters = Array.from({ length: 5 }, (_, index) => {
      let entry = chapter(index, 6, 40);
      while (canAddPhotoPage(entry)) entry = addPhotoPage(entry, 0);
      return entry;
    });
    const pages = paginateBook(meta, chapters);
    expect(pages.length).toBeLessThanOrEqual(luluInteriorPages(5));
    expect(orderedInteriorPages(pages.length, 5)).toBeGreaterThanOrEqual(pages.length);
  });

  it("start from their new design when given a new layout, keeping their words", () => {
    const base = { ...chapter(0), pageEdits: [edits] };
    const changed = applyPageLayout(base, 0, "single-framed");
    expect(changed.pageEdits?.[0]).toEqual({ theme: "garden", elements: { "t:title": { text: ["Kept"] } } });
  });
});

describe("the closing photo", () => {
  it("is the owner's choice while the book has it, the last photo of the last chapter otherwise", () => {
    const chapters = [chapter(0)];
    const photos = new Map(chapters[0]!.candidateIds.map((id, at) => [id, { orientation: "landscape" as const, capturedAt: at }]));
    const closing = (book: BookMeta) => paginateBook(book, chapters, photos).find((page) => page.kind === "closing")!.photoIds[0];
    expect(closing(meta)).toBe(chapters[0]!.photoIds.at(-1));
    expect(closing({ ...meta, closingPhotoId: "c0-p3" })).toBe("c0-p3");
    expect(closing({ ...meta, closingPhotoId: "gone" })).toBe(chapters[0]!.photoIds.at(-1));
  });
});

describe("the store", () => {
  const store = () => useOurTailTalesStore.getState();
  const chapters = Array.from({ length: 6 }, (_, index) => chapter(index));
  const photos = chapters.flatMap((entry) => entry.candidateIds).map(photo);

  beforeEach(() => {
    installEditHistory();
    useOurTailTalesStore.setState({
      funnelState: "editing",
      meta,
      chapters,
      chapterCount: 6,
      photos,
      pages: paginateBook(meta, chapters),
      editsNotice: null,
      localDraftId: "book",
    });
    clearEditHistory();
  });

  it("edits a page, and undoes and redoes it", () => {
    const target: EditTarget = { kind: "opener", chapterId: "c2" };
    store().editPage(target, (current, theme) => setElementEdit(current, "t:title", { dx: 0.1 }, theme));
    expect(readEdits(target, store().meta, store().chapters)?.elements?.["t:title"]).toEqual({ dx: 0.1 });
    expect(canUndo()).toBe(true);
    undo();
    expect(readEdits(target, store().meta, store().chapters)).toBeUndefined();
    expect(canRedo()).toBe(true);
    redo();
    expect(readEdits(target, store().meta, store().chapters)?.elements?.["t:title"]).toEqual({ dx: 0.1 });
  });

  it("resets a page, and the whole book", () => {
    store().editPage({ kind: "book", key: "title" }, (current, theme) => addOrnament(current, { id: "a", art: "heart", cx: 0.5, cy: 0.5, size: 0.1, rotation: 0 }, theme));
    store().editPage({ kind: "photos", chapterId: "c1", pageIndex: 1 }, (current, theme) => setElementEdit(current, "p:0", { scale: 1.1 }, theme));
    expect(editedPageCount(store().meta, store().chapters)).toBe(2);
    store().resetPageEdits({ kind: "book", key: "title" });
    expect(editedPageCount(store().meta, store().chapters)).toBe(1);
    store().resetAllEdits();
    expect(editedPageCount(store().meta, store().chapters)).toBe(0);
  });

  it("keeps the owner's words through a change of look, resets the rest, and says so", () => {
    const target: EditTarget = { kind: "opener", chapterId: "c0" };
    store().editPage(target, () => edits);
    store().setTheme("garden");
    expect(store().editsNotice).toBeNull();
    store().setTheme("seaside");
    expect(readEdits(target, store().meta, store().chapters)).toEqual({ theme: "garden", elements: { "t:title": { text: ["Kept"] } } });
    expect(store().editsNotice).toMatch(/words are kept/);
    undo();
    expect(store().meta.themeId).toBe("garden");
    expect(readEdits(target, store().meta, store().chapters)).toEqual(edits);
  });

  it("reorders chapters, and deletes one, bringing the price down but never below five", () => {
    store().reorderChapter("c0", 3);
    expect(store().chapters.map((entry) => entry.id)).toEqual(["c1", "c2", "c3", "c0", "c4", "c5"]);
    expect(store().chapters.map((entry) => entry.index)).toEqual([0, 1, 2, 3, 4, 5]);
    store().deleteChapter("c3");
    expect(store().chapters).toHaveLength(5);
    expect(store().chapterCount).toBe(5);
    store().deleteChapter("c4");
    expect(store().chapters).toHaveLength(5);
    expect(store().pages.filter((page) => page.kind === "chapter-opener")).toHaveLength(5);
  });

  it("moves, adds and deletes photo pages", () => {
    const count = () => store().pages.filter((page) => page.chapterId === "c1" && page.kind === "photos").length;
    const before = count();
    store().addPhotoPage("c1", 0);
    expect(count()).toBe(before + 1);
    expect(store().revealPageId).toBe(store().pages.find((page) => page.chapterId === "c1" && page.chapterPageIndex === 1)?.id);
    store().deletePhotoPage("c1", 1);
    expect(count()).toBe(before);
    const first = store().pages.find((page) => page.chapterId === "c1" && page.chapterPageIndex === 0)!.photoIds;
    store().movePhotoPage("c1", 0, 1);
    expect(store().pages.find((page) => page.chapterId === "c1" && page.chapterPageIndex === 1)!.photoIds).toEqual(first);
  });

  it("does not record what happens outside the editor", () => {
    useOurTailTalesStore.setState({ funnelState: "ai_generating" });
    store().setMeta({ petName: "Rex" });
    useOurTailTalesStore.setState({ funnelState: "editing" });
    expect(canUndo()).toBe(false);
  });
});
