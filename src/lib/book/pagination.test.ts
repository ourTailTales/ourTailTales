import { describe, expect, it } from "vitest";

import {
  isCaptionLayout,
  isPhotoLayout,
  layoutNoteCount,
  layoutPhotoCount,
  layoutsForCount,
} from "@/lib/book/layouts";
import {
  addPhotosToPage,
  applyPageLayout,
  applyPageNote,
  chapterPageNotes,
  maxPhotosForPage,
  paginateBook,
  photoPageIndex,
  sparePhotos,
  withoutDedicationPages,
} from "@/lib/book/pagination";
import {
  MAX_STORY_PAGES_PER_CHAPTER,
  MIN_STORY_PAGES_PER_CHAPTER,
} from "@/lib/pricing";
import type { BookMeta, BookPage, Chapter } from "@/types/book";

describe("automatic book pagination", () => {
  it("creates a five-chapter, 54-page book with varied layouts and no QR data", () => {
    const chapters: Chapter[] = Array.from({ length: 5 }, (_, index) => ({
      id: `chapter-${index + 1}`,
      index,
      photoIds: Array.from(
        { length: 30 },
        (_unused, photo) => `photo-${index}-${photo}`,
      ),
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `Chapter ${index + 1}`,
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: `photo-${index}-0`,
      aiStatus: "idle",
    }));
    const meta: BookMeta = {
      petName: "Biscuit",
      birthYear: "",
      deathYear: "",
      coverPhotoId: "photo-0-0",
    };
    const orientations = new Map(
      chapters.flatMap((chapter) =>
        chapter.photoIds.map((id, index) => [
          id,
          { orientation: index % 3 === 0 ? ("portrait" as const) : ("landscape" as const) },
        ]),
      ),
    );

    const pages = paginateBook(meta, chapters, orientations);
    const photoLayouts = new Set(
      pages
        .filter((page) => page.kind === "photos" && page.layoutId)
        .map((page) => page.layoutId),
    );

    expect(pages).toHaveLength(53);
    expect(photoLayouts.size).toBeGreaterThan(1);
    expect(JSON.stringify(pages)).not.toContain("qr");
    expect(pages[1]?.kind).toBe("chapter-opener");
  });

  const oneChapter: Chapter[] = [
    {
      id: "chapter-1",
      index: 0,
      photoIds: ["a", "b", "c"],
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: "Chapter 1",
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: "a",
      aiStatus: "idle",
    },
  ];
  const baseMeta: BookMeta = {
    petName: "Biscuit",
    birthYear: "",
    deathYear: "",
    coverPhotoId: "a",
  };

  it("gives the book three fixed pages", () => {
    // One chapter of three photographs: the opener, a page for each of the
    // other two, and the book's own title, closing and imprint.
    const pages = paginateBook(baseMeta, oneChapter);
    expect(pages.map((page) => page.kind)).toEqual([
      "title",
      "chapter-opener",
      "photos",
      "photos",
      "closing",
      "imprint",
    ]);
    expect(pages.map((page) => page.pageNumber)).toEqual(
      Array.from({ length: 6 }, (_, index) => index + 1),
    );
  });

  it("drops a dedication page saved by an older book and renumbers", () => {
    const pages = paginateBook(baseMeta, oneChapter);
    // Shaped like a draft saved while the book still had a dedication page.
    const saved = [
      pages[0]!,
      {
        id: "page-dedication",
        kind: "dedication" as unknown as BookPage["kind"],
        pageNumber: 2,
        layoutId: null,
        photoIds: [],
      },
      ...pages.slice(1).map((page) => ({ ...page, pageNumber: page.pageNumber + 1 })),
    ];

    const cleaned = withoutDedicationPages(saved);
    expect(cleaned).toHaveLength(pages.length);
    expect(cleaned.map((page) => page.pageNumber)).toEqual(
      pages.map((page) => page.pageNumber),
    );
    expect(withoutDedicationPages(pages)).toBe(pages);
  });
});

describe("choosing a page's layout", () => {
  function chapter(photos: number, spares = 0): Chapter {
    const all = Array.from({ length: photos + spares }, (_, index) => `p${index}`);
    return {
      id: "chapter-1",
      index: 0,
      photoIds: all.slice(0, photos),
      candidateIds: all,
      startAt: null,
      endAt: null,
      title: "Chapter 1",
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: "p0",
      aiStatus: "done",
    };
  }
  const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: "p0" };
  const photoPages = (chapters: Chapter[]) =>
    paginateBook(meta, chapters).filter((page) => page.kind === "photos");

  it("gives a chosen page exactly the photos its layout holds", () => {
    const chosen = applyPageLayout(chapter(21), 1, "six-grid");
    const pages = photoPages([chosen]);
    expect(pages[1]!.layoutId).toBe("six-grid");
    expect(pages[1]!.photoIds).toHaveLength(6);
    // Every photograph the chapter has is still on a page, once.
    const placed = pages.flatMap((page) => page.photoIds);
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed.sort()).toEqual(chosen.photoIds.filter((id) => id !== "p0").sort());
  });

  it("keeps back photos for a chosen layout later in the chapter", () => {
    const chosen = applyPageLayout(chapter(10), 8, "five-mosaic");
    const pages = photoPages([chosen]);
    expect(pages.at(-1)!.photoIds).toHaveLength(5);
  });

  it("fills a bigger layout from the chapter's unused photos first", () => {
    const before = chapter(10, 8);
    const pagesBefore = photoPages([before]);
    const after = applyPageLayout(before, 2, "six-grid");
    const pages = photoPages([after]);

    expect(pages[2]!.layoutId).toBe("six-grid");
    expect(pages[2]!.photoIds).toHaveLength(6);
    // The other pages keep what they had.
    expect(pages[0]!.photoIds).toEqual(pagesBefore[0]!.photoIds);
    expect(pages[1]!.photoIds).toEqual(pagesBefore[1]!.photoIds);
    expect(after.photoIds.length).toBeGreaterThan(before.photoIds.length);
    expect(new Set(after.photoIds).size).toBe(after.photoIds.length);
  });

  it("takes the unused photos nearest in time to the page", () => {
    const all = Array.from({ length: 40 }, (_, index) => `p${index}`);
    const before: Chapter = { ...chapter(0), photoIds: all.filter((_, index) => index % 2 === 0), candidateIds: all };
    const pageBefore = photoPages([before])[7]!;
    const after = applyPageLayout(before, 7, "six-grid");
    const added = after.photoIds.filter((id) => !before.photoIds.includes(id));
    const lowest = Math.min(...pageBefore.photoIds.map((id) => Number(id.slice(1))));
    expect(added.length).toBeGreaterThan(0);
    for (const id of added) expect(Number(id.slice(1))).toBeGreaterThan(lowest - 6);
  });

  it("lets a smaller layout's extra photos flow onto the next pages", () => {
    const before = chapter(28);
    const after = applyPageLayout(before, 0, "full-bleed");
    const pages = photoPages([after]);
    expect(pages[0]!.layoutId).toBe("full-bleed");
    expect(pages[0]!.photoIds).toHaveLength(1);
    expect(pages.flatMap((page) => page.photoIds).sort()).toEqual(
      before.photoIds.filter((id) => id !== "p0").sort(),
    );
  });

  it("returns photos no page has room for to the unused pile", () => {
    let current = chapter(30);
    for (let page = 0; page < 9; page += 1) current = applyPageLayout(current, page, "full-bleed");
    expect(current.photoIds).toHaveLength(10);
    expect(sparePhotos(current)).toHaveLength(20);
    expect(photoPages([current]).every((page) => page.photoIds.length === 1)).toBe(true);
  });

  it("survives every other edit, and hands back to the book with null", () => {
    const chosen = applyPageLayout(chapter(20, 4), 3, "one-large-three-small");
    const renamed = { ...chosen, title: "A new title" };
    expect(photoPages([renamed])[3]!.layoutId).toBe("one-large-three-small");

    const auto = applyPageLayout(chosen, 3, null);
    expect(auto.pageLayouts).toBeUndefined();
  });

  it("knows how many photos a page could take", () => {
    const current = applyPageLayout(chapter(10, 3), 0, "four-grid");
    // 9 photos after the opener, plus 3 spares, less the 4 page 0 claims.
    expect(maxPhotosForPage(current, 1)).toBe(8);
    expect(maxPhotosForPage(current, 0)).toBe(12);
  });

  it("finds a page's place in its chapter, including on pages saved without it", () => {
    const pages = photoPages([chapter(20)]);
    expect(photoPageIndex(pages[4]!)).toBe(4);
    expect(photoPageIndex({ ...pages[4]!, chapterPageIndex: undefined })).toBe(4);
  });
});

describe("a book that does not look machine-made", () => {
  function fullBook(photosPerChapter = 28) {
    const chapters: Chapter[] = Array.from({ length: 5 }, (_, index) => ({
      id: `chapter-${index + 1}`,
      index,
      photoIds: Array.from({ length: photosPerChapter }, (_u, photo) => `p-${index}-${photo}`),
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: `Chapter ${index + 1}`,
      dateLabel: "Summer 2019",
      blurb: "",
      places: [],
      heroPhotoId: `p-${index}-0`,
      aiStatus: "done" as const,
    }));
    const meta: BookMeta = {
      petName: "Biscuit",
      birthYear: "",
      deathYear: "",
      coverPhotoId: "p-0-0",
    };
    const orientations = new Map(
      chapters.flatMap((chapter) =>
        chapter.photoIds.map((id, index) => [
          id,
          { orientation: index % 3 === 0 ? ("portrait" as const) : ("landscape" as const) },
        ]),
      ),
    );
    return { chapters, meta, pages: paginateBook(meta, chapters, orientations) };
  }

  it("deals many different layouts, some of them holding words", () => {
    const { pages } = fullBook();
    const photoPages = pages.filter((page) => page.kind === "photos");
    const layouts = photoPages.map((page) => page.layoutId!);

    expect(new Set(layouts).size).toBeGreaterThanOrEqual(8);
    expect(layouts.filter((id) => isCaptionLayout(id)).length).toBeGreaterThanOrEqual(5);
    // Varied page counts, including the occasional page-sized photograph.
    const counts = new Set(photoPages.map((page) => page.photoIds.length));
    expect(counts.size).toBeGreaterThanOrEqual(2);
  });

  it("still gives the free preview a mix, in its first few pages", () => {
    const { pages } = fullBook();
    // The teaser is the front of the book: nine interior pages.
    const teaser = pages.slice(0, 9).filter((page) => page.kind === "photos");
    expect(new Set(teaser.map((page) => page.layoutId)).size).toBe(teaser.length);
    expect(teaser.some((page) => isCaptionLayout(page.layoutId))).toBe(true);
  });

  it("makes a thin album a short book rather than an empty one", () => {
    // Twenty-five photographs, five chapters: five to a chapter, one on the
    // opener and four to place. Pages of one are given company, two at most,
    // so those four make two pages: a three-page chapter, not a ten-page
    // chapter with sheets of blank paper in it.
    const { pages } = fullBook(5);
    const photoPages = pages.filter((page) => page.kind === "photos");

    expect(photoPages).toHaveLength(5 * 2);
    for (const page of photoPages) {
      expect(page.photoIds.length).toBeGreaterThanOrEqual(1);
      expect(page.photoIds.length).toBeLessThanOrEqual(2);
    }
    // Nothing is left out: every photograph the chapters hold is on a page.
    const placed = new Set(pages.flatMap((page) => page.photoIds));
    expect(placed.size).toBe(5 * 5);
    // Five chapters of three pages, and the book's own three.
    expect(pages).toHaveLength(5 * 3 + 3);
  });

  it("keeps a chapter between three and ten pages", () => {
    for (const perChapter of [2, 3, 5, 12, 30, 60]) {
      const { pages } = fullBook(perChapter);
      const byChapter = new Map<string, number>();
      for (const page of pages) {
        if (!page.chapterId) continue;
        byChapter.set(page.chapterId, (byChapter.get(page.chapterId) ?? 0) + 1);
      }
      for (const length of byChapter.values()) {
        expect(length).toBeLessThanOrEqual(MAX_STORY_PAGES_PER_CHAPTER);
        // A chapter of two photographs cannot reach three pages, and is not
        // padded to it.
        if (perChapter >= MIN_STORY_PAGES_PER_CHAPTER) {
          expect(length).toBeGreaterThanOrEqual(MIN_STORY_PAGES_PER_CHAPTER);
        }
      }
    }
  });

  it("puts a photograph on every page it makes, at any album size", () => {
    for (const perChapter of [3, 5, 7, 9, 12, 19, 28, 45]) {
      const counts = fullBook(perChapter)
        .pages.filter((entry) => entry.kind === "photos")
        .map((entry) => entry.photoIds.length);

      expect(counts.every((count) => count > 0)).toBe(true);
      // A chapter with room to spare keeps its pages to two photographs at
      // most: company for a page of one, never a crowd. More than that only
      // appears once a chapter has more photographs than two to a page can
      // hold.
      const roomy = perChapter - 1 <= (MAX_STORY_PAGES_PER_CHAPTER - 1) * 2;
      if (roomy) expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    }
  });

  it("never repeats a layout twice running, and never leaves a page empty", () => {
    const { pages } = fullBook(22);
    const photoPages = pages.filter((page) => page.kind === "photos");
    for (const page of photoPages) {
      expect(page.photoIds.length).toBeGreaterThan(0);
      expect(isPhotoLayout(page.layoutId)).toBe(true);
      if (isPhotoLayout(page.layoutId)) {
        expect(page.photoIds).toHaveLength(layoutPhotoCount(page.layoutId));
      }
    }
    for (let index = 1; index < photoPages.length; index += 1) {
      expect(photoPages[index]!.layoutId).not.toBe(photoPages[index - 1]!.layoutId);
    }
  });

  it("places every photograph a chapter has", () => {
    for (const perChapter of [12, 19, 28, 34]) {
      const { chapters, pages } = fullBook(perChapter);
      const placed = new Set(pages.flatMap((page) => page.photoIds));
      for (const id of chapters[0]!.photoIds) expect(placed.has(id)).toBe(true);
    }
  });

  it("lays the same book out the same way every time", () => {
    expect(fullBook().pages).toEqual(fullBook().pages);
  });
});

describe("words written on a page", () => {
  const chapter: Chapter = {
    id: "chapter-1",
    index: 0,
    photoIds: Array.from({ length: 20 }, (_, index) => `p${index}`),
    candidateIds: [],
    startAt: null,
    endAt: null,
    title: "Chapter 1",
    dateLabel: "Summer 2019",
    blurb: "",
    places: [],
    heroPhotoId: "p0",
    aiStatus: "done",
  };
  const meta: BookMeta = {
    petName: "Biscuit",
    birthYear: "",
    deathYear: "",
    coverPhotoId: "p0",
  };

  it("carries the line the book wrote for a page onto that page", () => {
    // A plan covers the chapter, the way the model's own does: every
    // photograph after the opener is on one of its pages.
    const planned: Chapter = {
      ...chapter,
      photoIds: ["p0", "p1", "p2", "p3"],
      pagePlan: [
        { photos: ["p1", "p2"], caption: "Back at the lake by June" },
        { photos: ["p3"], caption: "The long slow middle of winter" },
      ],
    };
    const pages = paginateBook(meta, [planned]).filter((entry) => entry.kind === "photos");

    expect(pages[0]!.photoIds).toEqual(["p1", "p2"]);
    expect(pages[0]!.caption).toBe("Back at the lake by June");
    expect(pages[1]!.caption).toBe("The long slow middle of winter");
  });

  it("rides from the chapter onto the page it was written on", () => {
    const withLayout = applyPageLayout(chapter, 2, "caption-right-2");
    const written = applyPageNote(withLayout, 2, 0, "He met the water all at once.");
    const page = paginateBook(meta, [written]).filter((entry) => entry.kind === "photos")[2]!;

    expect(page.layoutId).toBe("caption-right-2");
    expect(page.notes).toEqual(["He met the water all at once.", null]);
    expect(layoutNoteCount(page.layoutId)).toBe(2);
  });

  it("clears a note that is emptied, and keeps the chapter tidy", () => {
    const written = applyPageNote(chapter, 1, 0, "Something.");
    expect(chapterPageNotes(written)[1]).toEqual(["Something."]);

    const cleared = applyPageNote(written, 1, 0, "   ");
    expect(cleared.pageNotes).toBeUndefined();
  });

  it("keeps a note off a page whose layout has nowhere to put it", () => {
    const written = applyPageNote(applyPageLayout(chapter, 0, "four-grid"), 0, 0, "Nowhere to go.");
    const page = paginateBook(meta, [written]).filter((entry) => entry.kind === "photos")[0]!;
    expect(page.layoutId).toBe("four-grid");
    expect(page.notes).toBeUndefined();
    // The words are not lost — they come back if the page takes a layout that holds them.
    expect(chapterPageNotes(written)[0]).toEqual(["Nowhere to go."]);
  });

  it("refuses a third note on a page", () => {
    const written = applyPageNote(chapter, 0, 2, "One too many.");
    expect(written.pageNotes).toBeUndefined();
  });
});

describe("the line printed on a page", () => {
  const photos = new Map(
    ["hero", "b1", "b2", "b3", "b4"].map((id) => [
      id,
      { orientation: "landscape" as const },
    ]),
  );
  const meta: BookMeta = {
    petName: "Jordi",
    birthYear: "",
    deathYear: "",
    coverPhotoId: "hero",
  };

  /** A chapter whose model-written plan gave each page its own line. */
  const chapterWith = (pageLayouts?: (string | null)[]): Chapter =>
    ({
      id: "c1",
      index: 0,
      photoIds: ["hero", "b1", "b2", "b3", "b4"],
      candidateIds: [],
      startAt: null,
      endAt: null,
      title: "Big Wide World",
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: "hero",
      aiStatus: "done",
      pagePlan: [
        { photos: ["b1", "b2"], caption: "The long slow middle of winter" },
        { photos: ["b3"], caption: "Right up close" },
        { photos: ["b4"], caption: "Back at the lake by June" },
      ],
      ...(pageLayouts ? { pageLayouts } : {}),
    }) as Chapter;

  const photoPages = (chapter: Chapter) =>
    paginateBook(meta, [chapter], photos).filter((page) => page.kind === "photos");

  it("is the line written for the photographs on it", () => {
    const pages = photoPages(chapterWith());
    expect(pages.map((page) => page.photoIds)).toEqual([["b1", "b2"], ["b3"], ["b4"]]);
    expect(pages.map((page) => page.caption)).toEqual([
      "The long slow middle of winter",
      "Right up close",
      "Back at the lake by June",
    ]);
  });

  it("follows its photographs when a chosen layout regroups them", () => {
    // Three to the first page, so the plan's first two pages are now one and
    // everything after shifts up. Indexed by position, page two would print
    // "Right up close" — the line written about b3, which is on page one now —
    // over a photograph it was never about.
    const threeUp = layoutsForCount(3)[0]!;
    const pages = photoPages(chapterWith([threeUp]));

    expect(pages.map((page) => page.photoIds)).toEqual([["b1", "b2", "b3"], ["b4"]]);
    expect(pages[0]?.caption).toBe("The long slow middle of winter");
    expect(pages[1]?.caption).toBe("Back at the lake by June");
    expect(pages.map((page) => page.caption)).not.toContain("Right up close");
  });

  it("keeps the model's own grouping, however it grouped them", () => {
    // The model grouped by what the photographs have in common, which is not
    // always the order they were taken in. Dealing the chapter out in order
    // and looking for a line afterwards printed "On the beach" over the two
    // in the kitchen — the failure the whole plan exists to prevent.
    const scattered = {
      ...chapterWith(),
      photoIds: ["hero", "b1", "b2", "b3", "b4"],
      pagePlan: [
        { photos: ["b1", "b4"], caption: "On the beach", captionFor: ["b1", "b4"] },
        { photos: ["b2", "b3"], caption: "In the kitchen", captionFor: ["b2", "b3"] },
      ],
    } as Chapter;

    const pages = photoPages(scattered);
    expect(pages.map((page) => page.photoIds)).toEqual([["b1", "b4"], ["b2", "b3"]]);
    expect(pages.map((page) => page.caption)).toEqual(["On the beach", "In the kitchen"]);
  });

  it("drops a line rather than print it over photographs it was not about", () => {
    const diluted = {
      ...chapterWith(),
      pagePlan: [
        { photos: ["b1"], caption: "Right up close", captionFor: ["b1"] },
        { photos: ["b2", "b3", "b4"] },
      ],
    } as Chapter;
    // A four-up on the first page swallows the other three photographs; the
    // line was about one of them and stays off the page.
    const fourUp = layoutsForCount(4)[0]!;
    const pages = photoPages({ ...diluted, pageLayouts: [fourUp] } as Chapter);
    expect(pages[0]!.photoIds).toHaveLength(4);
    expect(pages[0]!.caption).toBeUndefined();
  });

  it("never prints the same line twice", () => {
    const pages = photoPages(chapterWith([layoutsForCount(3)[0]!]));
    const lines = pages.map((page) => page.caption).filter(Boolean);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it("gives a page written about a photograph the writer saw room for its line", () => {
    // Only every other page is given room for words, and a line worth
    // reading losing that coin toss is the one case where it matters which.
    const marked = {
      ...chapterWith(),
      pagePlan: [
        { photos: ["b1"], caption: "Ears up, entirely sure of himself", spotlight: true },
        { photos: ["b2"], caption: "The long slow middle of winter" },
        { photos: ["b3"], caption: "Back at the lake by June" },
        { photos: ["b4"], caption: "Pretty even half asleep", spotlight: true },
      ],
    } as Chapter;

    const pages = photoPages(marked);
    const roomFor = (index: number): boolean => isCaptionLayout(pages[index]!.layoutId);

    expect(pages.map((page) => page.photoIds)).toEqual([["b1"], ["b2"], ["b3"], ["b4"]]);
    expect(roomFor(0)).toBe(true);
    expect(roomFor(3)).toBe(true);
  });
});

describe("adding photographs to the page you are looking at", () => {
  const chapterOf = (overrides: Partial<Chapter> = {}): Chapter =>
    ({
      id: "c1",
      index: 0,
      photoIds: ["hero", "a", "b"],
      candidateIds: ["hero", "a", "b"],
      startAt: null,
      endAt: null,
      title: "A chapter",
      dateLabel: "",
      blurb: "",
      places: [],
      heroPhotoId: "hero",
      aiStatus: "done",
      ...overrides,
    }) as Chapter;

  it("puts them on that page and grows its layout to fit", () => {
    const twoUp = layoutsForCount(2).find((id) => layoutNoteCount(id) === 0)!;
    const result = addPhotosToPage(
      chapterOf({ pageLayouts: [twoUp] }),
      0,
      ["new1"],
      { photoIds: ["a", "b"], layoutId: twoUp },
    );

    expect(result.placedHere).toBe(1);
    expect(result.overflow).toBe(0);
    expect(layoutPhotoCount(result.chapter.pageLayouts![0]!)).toBe(3);
    // Behind the photographs already on the page, not at the end of the book.
    expect(result.chapter.photoIds).toEqual(["hero", "a", "b", "new1"]);
  });

  it("keeps the page's words when it grows", () => {
    const captioned = layoutsForCount(2).find((id) => layoutNoteCount(id) > 0)!;
    const result = addPhotosToPage(
      chapterOf({ pageLayouts: [captioned] }),
      0,
      ["new1"],
      { photoIds: ["a", "b"], layoutId: captioned },
    );
    expect(layoutNoteCount(result.chapter.pageLayouts![0]!)).toBeGreaterThan(0);
    expect(layoutPhotoCount(result.chapter.pageLayouts![0]!)).toBe(3);
  });

  it("stops at six on a page of photographs alone", () => {
    const sixUp = layoutsForCount(6)[0]!;
    const full = ["a", "b", "c", "d", "e", "f"];
    const result = addPhotosToPage(
      chapterOf({ photoIds: ["hero", ...full], pageLayouts: [sixUp] }),
      0,
      ["new1", "new2"],
      { photoIds: full, layoutId: sixUp },
    );
    expect(result.placedHere).toBe(0);
    expect(result.overflow).toBe(2);
    // The page keeps the layout it had; the two go on to the next page, in
    // order, right behind it.
    expect(result.chapter.pageLayouts![0]).toBe(sixUp);
    expect(result.chapter.photoIds.slice(-2)).toEqual(["new1", "new2"]);
  });

  it("stops at four once the page has words on it", () => {
    const captioned = layoutsForCount(4).find((id) => layoutNoteCount(id) > 0)!;
    const four = ["a", "b", "c", "d"];
    const result = addPhotosToPage(
      chapterOf({ photoIds: ["hero", ...four], pageLayouts: [captioned] }),
      0,
      ["new1"],
      { photoIds: four, layoutId: captioned },
    );
    expect(result.placedHere).toBe(0);
    expect(result.overflow).toBe(1);
  });

  it("fills the room there is and overflows the rest", () => {
    const twoUp = layoutsForCount(2).find((id) => layoutNoteCount(id) === 0)!;
    const result = addPhotosToPage(
      chapterOf({ pageLayouts: [twoUp] }),
      0,
      ["n1", "n2", "n3", "n4", "n5", "n6"],
      { photoIds: ["a", "b"], layoutId: twoUp },
    );
    expect(result.placedHere).toBe(4);
    expect(result.overflow).toBe(2);
    expect(layoutPhotoCount(result.chapter.pageLayouts![0]!)).toBe(6);
  });

  it("makes them swappable, which an album photograph never was", () => {
    const result = addPhotosToPage(chapterOf(), 0, ["new1"], {
      photoIds: ["a", "b"],
      layoutId: null,
    });
    expect(result.chapter.candidateIds).toContain("new1");
  });

  it("ignores a photograph the chapter already has", () => {
    const result = addPhotosToPage(chapterOf(), 0, ["a"], {
      photoIds: ["a", "b"],
      layoutId: null,
    });
    expect(result.placedHere).toBe(0);
    expect(result.chapter).toEqual(chapterOf());
  });
});


describe("the words written for a page", () => {
  const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null };
  const chapterWith = (overrides: Partial<Chapter>): Chapter => ({
    id: "c1",
    index: 0,
    photoIds: ["hero", "a", "b", "c", "d", "e", "f"],
    candidateIds: [],
    startAt: null,
    endAt: null,
    title: "T",
    dateLabel: "",
    blurb: "",
    places: [],
    heroPhotoId: "hero",
    aiStatus: "done",
    ...overrides,
  });
  const photos = new Map<string, { orientation: "portrait" | "landscape" }>(
    ["hero", "a", "b", "c", "d", "e", "f"].map((id) => [id, { orientation: "landscape" }]),
  );
  const firstPage = (chapter: Chapter, lookup = photos): BookPage =>
    paginateBook(meta, [chapter], lookup).find((page) => page.kind === "photos")!;

  const plan = [
    { photos: ["a", "b"], caption: "Hat on, eyes on the treats", captionFor: ["a", "b"], notes: [{ photo: "b", text: "The decorations did not survive." }] },
    { photos: ["c", "d"] },
    { photos: ["e", "f"] },
  ];

  it("gives the second photograph of a pair its own written line, beside it", () => {
    const page = firstPage(chapterWith({ pagePlan: plan, pageLayouts: ["caption-right-2"] }));
    expect(page.photoIds).toEqual(["a", "b"]);
    expect(page.caption).toBe("Hat on, eyes on the treats");
    // The first slot is left to the caption, which the design prints there.
    expect(page.notes).toEqual([null, "The decorations did not survive."]);
    expect(page.aiNotes).toEqual([false, true]);
  });

  it("puts the owner's own words first, always", () => {
    const page = firstPage(
      chapterWith({ pagePlan: plan, pageLayouts: ["caption-right-2"], pageNotes: [[null, "Our tree, 2009."]] }),
    );
    expect(page.notes).toEqual([null, "Our tree, 2009."]);
    expect(page).not.toHaveProperty("aiNotes");
  });

  it("keeps each line beside its own photograph when the layout seats the pair the other way round", () => {
    // A portrait first and a landscape second: the caption layout's landscape
    // slots take the landscape first.
    const lookup = new Map(photos);
    lookup.set("a", { orientation: "portrait" });
    const page = firstPage(chapterWith({ pagePlan: plan, pageLayouts: ["caption-right-2"] }), lookup);
    expect(page.photoIds).toEqual(["b", "a"]);
    expect(page.notes).toEqual(["The decorations did not survive.", "Hat on, eyes on the treats"]);
  });

  it("prints no written line on a layout without room for words", () => {
    const page = firstPage(chapterWith({ pagePlan: plan, pageLayouts: ["two-horizontal"] }));
    expect(page).not.toHaveProperty("notes");
  });

  it("keeps room for words for the pages that have words to print", () => {
    const captioned = Array.from({ length: 6 }, (_, index) => ({
      photos: [["a", "b", "c", "d", "e", "f"][index]!],
      ...(index % 3 === 0 ? {} : { caption: `Line ${index}`, captionFor: [["a", "b", "c", "d", "e", "f"][index]!] }),
    }));
    const pages = paginateBook(meta, [chapterWith({ pagePlan: captioned })], photos).filter(
      (page) => page.kind === "photos",
    );
    const worded = pages.filter((page) => isCaptionLayout(page.layoutId));
    expect(worded.length).toBeGreaterThan(0);
    // Room for words is never kept on a page with nothing written for it.
    for (const page of worded) expect(page.caption).toBeTruthy();
  });
});

describe("the photograph on the closing page", () => {
  const chapterWith = (index: number, photoIds: string[], candidateIds = photoIds): Chapter => ({
    id: `chapter-${index + 1}`,
    index,
    photoIds,
    candidateIds,
    startAt: null,
    endAt: null,
    title: `Chapter ${index + 1}`,
    dateLabel: "",
    blurb: "",
    places: [],
    heroPhotoId: photoIds[0] ?? null,
    aiStatus: "idle",
  });
  const meta: BookMeta = { petName: "Felix", birthYear: "", deathYear: "", coverPhotoId: "a0" };
  const closing = (pages: BookPage[]) => pages.find((page) => page.kind === "closing")!.photoIds[0];
  const lastPhotoPage = (pages: BookPage[]) => pages.filter((page) => page.kind === "photos").at(-1)!.photoIds;

  it("is never the picture printed on the page before it", () => {
    const chapters = [chapterWith(0, ["a0", "a1", "a2", "a3"]), chapterWith(1, ["b0", "b1", "b2", "b3", "b4"])];
    const pages = paginateBook(meta, chapters);
    expect(lastPhotoPage(pages)).not.toContain(closing(pages));
    // Every photograph is in the book, so it is the last chapter's opener, pages back.
    expect(closing(pages)).toBe("b0");
  });

  it("is a photograph the book has not printed, when the last chapter has a good one to spare", () => {
    const hashes = ["0000000000000000", "ffffffffffffffff", "00000000ffffffff", "ffffffff00000000", "0f0f0f0f0f0f0f0f", "f0f0f0f0f0f0f0f0"];
    const ids = ["b0", "b1", "b2", "b3", "spare-soft", "spare"];
    const photos = new Map(ids.map((id, index) => [id, { orientation: "landscape" as const, dHash: hashes[index], qualityScore: id === "spare-soft" ? 0.2 : 0.8 }]));
    const chapters = [chapterWith(0, ["a0", "a1", "a2"]), chapterWith(1, ["b0", "b1", "b2", "b3"], ids)];
    expect(closing(paginateBook(meta, chapters, photos))).toBe("spare");
  });

  it("is still the owner's choice when they made one", () => {
    const chapters = [chapterWith(0, ["a0", "a1", "a2"]), chapterWith(1, ["b0", "b1", "b2"])];
    expect(closing(paginateBook({ ...meta, closingPhotoId: "b2" }, chapters))).toBe("b2");
  });
});
