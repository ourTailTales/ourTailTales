import { afterEach, describe, expect, it } from "vitest";

import {
  DECORATED_THEMES,
  DESIGNS,
  SUGGESTION_RULES,
  THEME_GROUPS,
  THEME_OPTIONS,
  placeSignals,
  sceneRule,
  designContext,
  designPage,
  resolveDesign,
  resolveTheme,
  sceneOf,
  suggestTheme,
  withDesign,
  withTheme,
} from "@/lib/book/design";
import { COVER_LAYOUTS } from "@/lib/book/coverLayouts";
import { coverContext, designBackCover, designFrontCover } from "@/lib/book/design/cover";
import { IMPRINT_SHARE_LINE, pagePlaceName } from "@/lib/book/design/common";
import { FACES } from "@/lib/book/design/faces";
import {
  arcPolygon,
  insidePage,
  ornamentPolygon,
  photoPolygon,
  polygonBounds,
  polygonsTouch,
  printPolygon,
  textPolygon,
} from "@/lib/book/design/geometry";
import {
  numberWord,
  photoCaption,
  photoWindow,
  romanNumeral,
  rotatedHalfExtents,
  seededRandom,
  type DesignContext,
  type OrnamentShape,
  type PageDesign,
} from "@/lib/book/design/primitives";
import { layoutTextBlock } from "@/lib/book/design/text";
import { seasonOfChapter } from "@/lib/book/design/theme";
import { DECOR_EDGE } from "@/lib/book/design/themes/decorate";
import { PHOTO_LAYOUTS, SAFE, isCaptionLayout, layoutRegions } from "@/lib/book/layouts";
import { BRAND_PALETTE } from "@/lib/book/palette";
import { paginateBook } from "@/lib/book/pagination";
import { describeSeasons, seasonOfMonth } from "@/lib/geo";
import type { BookMeta, BookPage, Chapter, DesignId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { SceneId, ThemeId } from "@/types/theme";

const ORIENTATIONS = ["portrait", "landscape", "square"] as const;
const THEMES: ThemeId[] = THEME_OPTIONS.map((option) => option.id);
const DECORATED = DECORATED_THEMES;
const SCENES: SceneId[] = ["beach", "mountains", "home", "lake", "forest", "city", "snow", "park", "desert", "mixed"];

function chapterAt(index: number, scene?: SceneId, city = "Portland"): Chapter {
  return {
    id: `chapter-${index + 1}`,
    index,
    photoIds: Array.from({ length: 22 }, (_u, photo) => `p-${index}-${photo}`),
    candidateIds: [],
    startAt: Date.UTC(2019, (index * 3) % 12, 4),
    endAt: Date.UTC(2019, (index * 3) % 12, 28),
    title: `The summer we found the lake, chapter ${index + 1}`,
    dateLabel: "Summer 2019",
    blurb:
      "He met the water the way he met everything, all at once and with his whole body. By August he had a favourite rock and an opinion about every duck on the far shore.",
    places: [{ city, region: "Oregon", country: "United States" }],
    heroPhotoId: `p-${index}-0`,
    aiStatus: "done",
    ...(scene ? { scene } : {}),
  };
}

function book(theme: ThemeId = "garden", extra: Partial<BookMeta> = {}) {
  const chapters: Chapter[] = SCENES.slice(0, 5).map((scene, index) => chapterAt(index, scene));
  const meta: BookMeta = {
    petName: "Biscuit",
    birthYear: "2011",
    deathYear: "2024",
    coverPhotoId: "p-0-0",
    themeId: theme,
    ...extra,
  };
  const orientations = new Map(
    chapters.flatMap((chapter) =>
      chapter.photoIds.map((id, index) => [id, { orientation: ORIENTATIONS[index % 3] }]),
    ),
  );
  const contextFor = (page: BookPage, override: Partial<DesignContext> = {}): DesignContext => ({
    meta,
    chapter: chapters.find((chapter) => chapter.id === page.chapterId),
    chapters,
    orientationOf: (id) => orientations.get(id)?.orientation,
    captionOf: () => "June 2019",
    palette: BRAND_PALETTE,
    ...override,
  });
  return { meta, chapters, pages: paginateBook(meta, chapters, orientations), contextFor };
}

/** A photo page in `layout`, filled with as many photos as it holds. */
function photoPage(layout: (typeof PHOTO_LAYOUTS)[number], chapterIndex = 0): BookPage {
  return {
    id: `page-test-${layout.id}-${chapterIndex}`,
    kind: "photos",
    pageNumber: 3,
    layoutId: layout.id,
    photoIds: Array.from({ length: layout.photoCount }, (_, index) => `p-${chapterIndex}-${index + 1}`),
    chapterId: `chapter-${chapterIndex + 1}`,
    chapterIndex,
  };
}

/** Every page kind and every layout, in every chapter's scene. */
function everyPage(pages: BookPage[]): BookPage[] {
  const fixed = pages.filter((page) => page.kind !== "photos");
  const layouts = [0, 1, 2].flatMap((chapter) => PHOTO_LAYOUTS.map((layout) => photoPage(layout, chapter)));
  return [...fixed, ...layouts];
}

function wordsOf(design: PageDesign): string {
  return [
    ...design.texts.flatMap((block) => layoutTextBlock(block).lines.map((line) => line.text)),
    ...(design.arcs ?? []).map((arc) => arc.text),
  ].join(" ");
}

/** Wreaths ring a photograph by design; they are checked on their own below. */
function isFrame(shape: OrnamentShape): boolean {
  return /wreath/.test(shape.art);
}

function overOrnaments(design: PageDesign): OrnamentShape[] {
  return design.over.filter((shape): shape is OrnamentShape => shape.kind === "ornament" && !isFrame(shape));
}

// Every test here is synchronous work, and fifteen themes of it run for well
// over a minute. Hand the worker's event loop back between tests, so it can
// answer the runner; otherwise vitest's RPC times out ("onTaskUpdate").
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe("every theme", () => {
  for (const theme of THEMES) {
    describe(theme, () => {
      it("draws every page kind and every layout, the same every time", () => {
        const { pages, contextFor } = book(theme);
        const kinds = new Set(pages.map((page) => page.kind));
        expect([...kinds].sort()).toEqual(["chapter-opener", "closing", "imprint", "photos", "title"]);
        for (const page of everyPage(pages)) {
          const first = designPage(page, contextFor(page));
          expect(first).toEqual(designPage(page, contextFor(page)));
          if (page.kind === "photos") {
            expect(first.prints.map((print) => print.photoId)).toEqual(page.photoIds);
            for (const print of first.prints) {
              const window = photoWindow(print);
              expect(window.w).toBeGreaterThan(0.05);
              expect(window.h).toBeGreaterThan(0.05);
            }
          }
        }
      });

      it("keeps prints on the page and apart from one another", () => {
        const { contextFor } = book(theme);
        for (const layout of PHOTO_LAYOUTS) {
          const page = photoPage(layout);
          const prints = designPage(page, contextFor(page)).prints;
          for (const print of prints) {
            const { hw, hh } = rotatedHalfExtents(print);
            expect(print.cx - hw).toBeGreaterThanOrEqual(-1e-9);
            expect(print.cx + hw).toBeLessThanOrEqual(1 + 1e-9);
            expect(print.cy - hh).toBeGreaterThanOrEqual(-1e-9);
            expect(print.cy + hh).toBeLessThanOrEqual(1 + 1e-9);
          }
          const centres = new Set(prints.map((print) => `${print.cx.toFixed(3)},${print.cy.toFixed(3)}`));
          expect(centres.size).toBe(prints.length);
        }
      });

      it("keeps every word half an inch inside the trim", () => {
        const { pages, contextFor } = book(theme);
        for (const page of everyPage(pages)) {
          const design = designPage(page, contextFor(page));
          for (const block of design.texts) {
            const polygon = textPolygon(block);
            if (polygon) expect(insidePage(polygon, SAFE), `${page.id}: ${block.paragraphs[0]?.text}`).toBe(true);
          }
          for (const arc of design.arcs ?? []) {
            expect(insidePage(arcPolygon(arc), SAFE - 0.012), `${page.id}: ${arc.text}`).toBe(true);
          }
        }
      });

      it("keeps a written note inside the card it is written on", () => {
        const { contextFor } = book(theme);
        const note =
          "He met the water the way he met everything, all at once and with his whole body. " +
          "By August he had a favourite rock and an opinion about every duck on the far shore, " +
          "and no walk ever got past either of them.";
        for (const layout of PHOTO_LAYOUTS.filter((spec) => spec.noteCount > 0)) {
          const page = { ...photoPage(layout), notes: Array.from({ length: layout.noteCount }, () => note) };
          const design = designPage(page, contextFor(page));
          expect(wordsOf(design)).toMatch(/He met the water/);
          for (const block of design.texts) {
            const laid = layoutTextBlock(block);
            for (const line of laid.lines) expect(line.textWidth).toBeLessThanOrEqual(laid.width + 1e-6);
            expect(laid.used).toBeLessThanOrEqual(laid.height + 1e-6);
          }
        }
      });

      it("writes the book's own words on its fixed pages, the place on its openers", () => {
        const { pages, contextFor } = book(theme);
        const words = (kind: BookPage["kind"]) => {
          const page = pages.find((entry) => entry.kind === kind)!;
          return wordsOf(designPage(page, contextFor(page)));
        };
        expect(words("title")).toMatch(/Biscuit/);
        expect(words("chapter-opener")).toMatch(/summer we found the lake/i);
        expect(words("chapter-opener")).toMatch(/Portland/i);
        expect(words("chapter-opener")).toMatch(/Summer 2019/i);
        expect(words("closing")).toMatch(/Always part of the story/i);
        expect(words("imprint")).toMatch(/Biscuit's own photographs/);
      });

      it("says where to share the book on the imprint, on one line inside the page", () => {
        const { pages, contextFor } = book(theme);
        const imprint = pages.find((entry) => entry.kind === "imprint")!;
        // The imprint is the book's last page, so the line adds no page.
        expect(pages.at(-1)).toBe(imprint);
        const design = designPage(imprint, contextFor(imprint));
        const block = design.texts.find((text) =>
          text.paragraphs.some((paragraph) => paragraph.text === IMPRINT_SHARE_LINE),
        );
        expect(block, "the share line").toBeDefined();
        expect(IMPRINT_SHARE_LINE).toBe("Made with ourTailTales. Show us yours: @officialourtailtales");
        const { lines } = layoutTextBlock(block!);
        expect(lines).toHaveLength(1);
        expect(block!.y + block!.h).toBeLessThan(1 - SAFE);
      });

      it("never sets a face smaller than it reads at", () => {
        const { pages, contextFor } = book(theme);
        for (const page of everyPage(pages)) {
          const design = designPage(page, contextFor(page));
          for (const block of design.texts) {
            for (const line of layoutTextBlock(block).lines) {
              expect(line.size, `${page.id} ${line.font} "${line.text}"`).toBeGreaterThanOrEqual(FACES[line.font].minSize - 1e-6);
            }
          }
        }
      });
    });
  }
});

describe("ornaments", () => {
  const decorated: readonly ThemeId[] = DECORATED;

  for (const theme of decorated) {
    it(`never cover a photograph or a word in ${theme}`, () => {
      for (const memorial of [false, true]) {
        const { pages, contextFor } = book(theme, memorial ? { stillHere: false } : {});
        for (const page of everyPage(pages)) {
          const design = designPage(page, contextFor(page));
          const photos = design.prints.map((print) => photoPolygon(print));
          const words = design.texts.map((block) => textPolygon(block)).filter((polygon) => polygon !== null);
          for (const shape of overOrnaments(design)) {
            const ink = ornamentPolygon(shape);
            for (const photo of photos) expect(polygonsTouch(ink, photo), `${theme} ${page.id} ${shape.art} over a photo`).toBe(false);
            // A postmark's rings and a trail sign carry their own words, set over them.
            if (/postmark|trail-sign/.test(shape.art)) continue;
            for (const word of words) expect(polygonsTouch(ink, word), `${theme} ${page.id} ${shape.art} over words`).toBe(false);
          }
        }
      }
    });
  }

  it("stay inside the decorative edge unless they are meant to run off it", { timeout: 60000 }, () => {
    for (const theme of decorated) {
      const { pages, contextFor } = book(theme);
      for (const page of everyPage(pages)) {
        const design = designPage(page, contextFor(page));
        for (const shape of overOrnaments(design)) {
          if (shape.bleed) continue;
          expect(insidePage(ornamentPolygon(shape), DECOR_EDGE), `${theme} ${page.id} ${shape.art}`).toBe(true);
        }
      }
    }
  });

  it("ring an opener's photograph without touching it", () => {
    for (const theme of decorated) {
      const { pages, contextFor } = book(theme);
      for (const page of pages.filter((entry) => entry.kind === "chapter-opener")) {
        const design = designPage(page, contextFor(page));
        for (const wreath of design.over.filter((shape): shape is OrnamentShape => shape.kind === "ornament" && isFrame(shape))) {
          // The wreath's leaves start ~210 units out on its 600 box (a pine wreath's boughs ~175).
          const inner = (wreath.size * (/winter/.test(wreath.art) ? 175 : 210)) / 600;
          for (const print of design.prints) {
            const { minX, maxX } = polygonBounds(photoPolygon(print));
            expect((maxX - minX) / 2).toBeLessThanOrEqual(inner + 1e-6);
          }
          // Its outer reach (the seaside shells) stays off the words too.
          const ring = ornamentPolygon(wreath);
          for (const block of design.texts) {
            const words = textPolygon(block);
            if (words) expect(polygonsTouch(ring, words), `${theme} ${page.id} wreath over "${block.paragraphs[0]?.text}"`).toBe(false);
          }
        }
      }
    }
  });

  it("decorate every page of photographs, two to six at a time", () => {
    for (const theme of decorated) {
      const { contextFor } = book(theme);
      for (const layout of PHOTO_LAYOUTS) {
        const page = photoPage(layout, 1);
        const count = overOrnaments(designPage(page, contextFor(page))).length;
        expect(count, `${theme} ${layout.id}`).toBeGreaterThanOrEqual(2);
        expect(count, `${theme} ${layout.id}`).toBeLessThanOrEqual(6);
      }
    }
  });

  it("bring each chapter's place into the book's theme", () => {
    const { contextFor } = book("garden");
    const arts = (chapter: number) =>
      new Set(
        PHOTO_LAYOUTS.flatMap((layout) => {
          const page = photoPage(layout, chapter);
          return overOrnaments(designPage(page, contextFor(page))).map((shape) => shape.art);
        }),
      );
    // Chapter 1 is at the beach, chapter 2 in the mountains.
    expect([...arts(0)].some((art) => /scallop|starfish|shells|auger|sand-dollar|sea-grass/.test(art))).toBe(true);
    expect([...arts(1)].some((art) => /pine|fern/.test(art))).toBe(true);
  });

  it("keep a memorial book gentle: no stickers on its pages", () => {
    for (const theme of decorated) {
      const { pages, contextFor } = book(theme, { stillHere: false });
      for (const page of everyPage(pages).filter((entry) => entry.kind === "photos")) {
        for (const shape of overOrnaments(designPage(page, contextFor(page)))) {
          expect(shape.sticker ?? false, `${theme} ${page.id} ${shape.art}`).toBe(false);
        }
      }
    }
  });
});

/** What a page is made of, as a set of short descriptions: its background, its ornaments and roughly where, its frames and tape. */
function signature(design: PageDesign): Set<string> {
  const where = (cx: number, cy: number) => `${cx < 0.5 ? "l" : "r"}${cy < 0.5 ? "t" : "b"}`;
  const out = new Set<string>();
  for (const shape of design.under) {
    if (shape.kind === "ornament") out.add(`under:${shape.art}`);
    else if (shape.kind === "path") out.add(`under:path:${shape.pattern?.id ?? shape.fill ?? ""}:${where(shape.cx, shape.cy)}`);
    else if (shape.kind === "gradient") out.add(`under:sky:${shape.from}`);
    else out.add(`under:${shape.kind}`);
  }
  for (const shape of design.over) if (shape.kind === "ornament") out.add(`over:${shape.art}:${where(shape.cx, shape.cy)}`);
  for (const print of design.prints) {
    out.add(`print:${print.shape ?? "rect"}:${where(print.cx, print.cy)}`);
    for (const tape of print.tapes) out.add(`tape:${tape.pattern?.id}:${tape.color}`);
  }
  return out;
}

function similarity(a: Set<string>, b: Set<string>): number {
  const shared = [...a].filter((entry) => b.has(entry)).length;
  return shared / Math.max(1, new Set([...a, ...b]).size);
}

describe("variety", () => {
  for (const theme of DECORATED) {
    it(`never prints two pages of photographs alike in ${theme}`, () => {
      const { pages, contextFor } = book(theme);
      const photoPages = pages.filter((page) => page.kind === "photos");
      expect(photoPages.length).toBeGreaterThan(10);
      for (let i = 1; i < pages.length; i += 1) {
        const before = pages[i - 1]!;
        const page = pages[i]!;
        if (before.kind !== "photos" || page.kind !== "photos") continue;
        const a = designPage(before, contextFor(before));
        const b = designPage(page, contextFor(page));
        const close = similarity(signature(a), signature(b));
        expect(close, `${theme} ${before.id} → ${page.id}: ${[...signature(b)].join(" ")}`).toBeLessThan(0.6);
        // Never on the same background twice running.
        const backgroundOf = (design: PageDesign) => [...signature(design)].filter((entry) => entry.startsWith("under:")).sort().join("|");
        expect(backgroundOf(a), `${theme} ${page.id} background`).not.toBe(backgroundOf(b));
      }
    });
  }

  it("cuts frames to the photograph's own shape", () => {
    const { contextFor } = book("garden");
    const single = PHOTO_LAYOUTS.find((layout) => layout.id === "single-framed")!;
    for (const [aspect, tall] of [[0.7, true], [1.5, false]] as const) {
      const page = { ...photoPage(single), pageNumber: 4 };
      const print = designPage(page, { ...contextFor(page), aspectOf: () => aspect }).prints[0]!;
      const window = photoWindow(print);
      expect(window.h > window.w, `aspect ${aspect}`).toBe(tall);
      // Cropped by no more than a sixth either way.
      expect(Math.abs(Math.log(window.w / window.h / aspect))).toBeLessThan(Math.log(1 / 0.84) + 1e-6);
    }
  });

  it("mixes frame shapes through a book", { timeout: 30000 }, () => {
    for (const theme of DECORATED) {
      const { pages, contextFor } = book(theme);
      const shapes = new Set(pages.flatMap((page) => designPage(page, contextFor(page)).prints.map((print) => print.shape ?? "rect")));
      expect(shapes.size, `${theme}: ${[...shapes].join(", ")}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("decoration that makes sense", () => {
  const artsOf = (theme: ThemeId, chapter: Chapter) => {
    const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null, themeId: theme };
    const arts = new Set<string>();
    for (const layout of PHOTO_LAYOUTS) {
      for (const pageNumber of [3, 4, 5, 6]) {
        const page: BookPage = { ...photoPage(layout, 0), id: `p-${layout.id}-${pageNumber}`, pageNumber, chapterId: chapter.id };
        const design = designPage(page, {
          meta,
          chapter,
          chapters: [chapter],
          orientationOf: () => "landscape",
          captionOf: () => "July 2019",
          palette: BRAND_PALETTE,
        });
        for (const shape of [...design.over, ...design.under]) if (shape.kind === "ornament") arts.add(shape.art);
      }
    }
    return [...arts];
  };
  const july = (scene: SceneId) => ({ ...chapterAt(0, scene), dateLabel: "July 2019", startAt: Date.UTC(2019, 6, 1), endAt: Date.UTC(2019, 6, 30) });

  it("keeps shells off the mountains", { timeout: 60000 }, () => {
    for (const theme of DECORATED) expect(artsOf(theme, july("mountains")).filter((art) => /scallop|starfish|shells|auger|sand-dollar|sea-grass|sailboat|gulls/.test(art)), theme).toEqual([]);
  });

  it("keeps snow out of July unless the chapter is in the snow", { timeout: 60000 }, () => {
    for (const theme of DECORATED) {
      expect(artsOf(theme, july("home")).filter((art) => /flake|snowfall|sled|winter-pine|drift/.test(art)), theme).toEqual([]);
    }
    expect(artsOf("winter", july("snow")).some((art) => /flake|sled|winter-pine/.test(art))).toBe(true);
  });

  it("keeps cacti out of forests and autumn leaves out of spring", { timeout: 60000 }, () => {
    for (const theme of DECORATED) expect(artsOf(theme, july("forest")).filter((art) => /cactus|desert-pear|saguaro|barrel/.test(art)), theme).toEqual([]);
    const spring = { ...chapterAt(0, "forest"), dateLabel: "Spring 2019" };
    expect(artsOf("woodland", spring).filter((art) => /maple|fallen-leaves|oak|aspen/.test(art))).toEqual([]);
  });

  it("uses each theme's own drawings of its home ground", { timeout: 60000 }, () => {
    expect(artsOf("meadow", july("park")).some((art) => art.startsWith("meadow-"))).toBe(true);
    expect(artsOf("cafe", july("city")).some((art) => /cafe-(lights|lamp|bicycle|ticket|croissant)/.test(art))).toBe(true);
    expect(artsOf("desert", july("desert")).some((art) => /desert-(foot|saguaro|barrel|road-sign)/.test(art))).toBe(true);
  });
});

describe("covers", () => {
  it("are drawn in every style by the theme, with the cover photograph on them", () => {
    for (const theme of THEMES) {
      const { meta, chapters } = book(theme);
      for (const layout of COVER_LAYOUTS) {
        const front = designFrontCover(coverContext({ meta: { ...meta, coverLayoutId: layout.id }, chapters }));
        expect(wordsOf(front), `${theme} ${layout.id}`).toMatch(/Biscuit/);
        expect(front.prints.length, `${theme} ${layout.id}`).toBeGreaterThan(0);
        if (layout.id !== "collage") expect(front.prints[0]?.photoId, `${theme} ${layout.id}`).toBe("p-0-0");
      }
    }
  });

  it("collect the places they've been on the back", () => {
    for (const theme of THEMES) {
      const { meta } = book(theme);
      const chapters = [chapterAt(0, "beach", "Cannon Beach"), chapterAt(1, "mountains", "Mount Hood"), chapterAt(2, "beach", "Cannon Beach")];
      const back = designBackCover(coverContext({ meta, chapters }));
      const words = wordsOf(back);
      expect(words, theme).toMatch(/CANNON BEACH|Cannon Beach/);
      expect(words, theme).toMatch(/MOUNT HOOD|Mount Hood/);
      expect(words.match(/CANNON BEACH|Cannon Beach/g)?.length, theme).toBe(1);
      for (const block of back.texts) {
        const polygon = textPolygon(block);
        if (polygon) expect(insidePage(polygon, 0.0588), `${theme}: ${block.paragraphs[0]?.text}`).toBe(true);
      }
    }
  });
});

describe("choosing a theme", () => {
  const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null };

  it("offers fifteen, named and grouped for the picker", () => {
    expect(THEME_OPTIONS.map((option) => option.name)).toEqual([
      "Garden Party",
      "Wildflower Meadow",
      "Cozy Winter",
      "Forget-Me-Not",
      "Sweet Dreams",
      "Sweet Treats",
      "Seaside Summer",
      "Lake Days",
      "Tropical Getaway",
      "Cozy Woodland",
      "Café in the City",
      "Desert Bloom",
      "Road Trip",
      "Clean Classic",
      "Clean Bold",
    ]);
    expect(THEME_OPTIONS.filter((option) => option.group === "personality").map((option) => option.id)).toEqual(["dreams", "treats"]);
    for (const option of THEME_OPTIONS) {
      expect(option.swatches.length).toBeGreaterThan(2);
      expect(option.blurb.length).toBeLessThan(90);
      expect(THEME_GROUPS.map((group) => group.id)).toContain(option.group);
    }
    expect(THEME_OPTIONS.filter((option) => option.group === "simple").map((option) => option.id)).toEqual(["classic", "bold"]);
    expect([...DECORATED_THEMES].sort()).toEqual(THEME_OPTIONS.filter((option) => option.group !== "simple").map((option) => option.id).sort());
  });

  it("lets the owner's choice win, then where the chapters happened, then the pet", () => {
    const beach = [chapterAt(0, "beach"), chapterAt(1, "lake"), chapterAt(2, "home")];
    const hills = [chapterAt(0, "mountains"), chapterAt(1, "forest"), chapterAt(2, "beach")];
    expect(resolveTheme({ ...meta, themeId: "classic" }, beach)).toBe("classic");
    expect(resolveTheme({ ...meta, themeId: "desert" }, beach)).toBe("desert");
    expect(resolveTheme(meta, beach)).toBe("seaside");
    expect(resolveTheme(meta, hills)).toBe("woodland");
    expect(resolveTheme(meta, [chapterAt(0, "snow"), chapterAt(1, "snow"), chapterAt(2, "home")])).toBe("winter");
    expect(resolveTheme(meta, [chapterAt(0, "city"), chapterAt(1, "home"), chapterAt(2, "city")])).toBe("cafe");
    expect(resolveTheme(meta, [chapterAt(0, "desert"), chapterAt(1, "desert"), chapterAt(2, "beach")])).toBe("desert");
    expect(resolveTheme(meta, [chapterAt(0, "park"), chapterAt(1, "countryside"), chapterAt(2, "home")])).toBe("meadow");
    expect(resolveTheme(meta, [chapterAt(0, "home"), chapterAt(1, "garden"), chapterAt(2, "mixed")])).toBe("garden");
    expect(resolveTheme(meta, [])).toBe("garden");
    const vibe = {
      ...meta,
      petProfile: { appearance: "", accessories: [], motifs: [], palettes: [], vibe: { personality: "adventurous" as const, energy: "lively" as const, suggestedTheme: "woodland" as const } },
    };
    expect(resolveTheme(vibe, [chapterAt(0, "home")])).toBe("woodland");
    expect(resolveTheme({ ...vibe, petProfile: { ...vibe.petProfile, vibe: { ...vibe.petProfile.vibe, suggestedTheme: "bold" as const } } }, [])).toBe("garden");
  });

  it("says why it suggests what it does", () => {
    const beach = [chapterAt(0, "beach"), chapterAt(1, "beach"), chapterAt(2, "home")];
    expect(suggestTheme(meta, beach)).toEqual({ id: "seaside", reason: "2 of 3 chapters are by the water" });
    // Snowy summits are still the hills: the woods win a tie with the snow.
    expect(suggestTheme(meta, [chapterAt(0, "snow"), chapterAt(1, "mountains")])).toEqual({ id: "woodland", reason: "1 of 2 chapters are in the mountains or the woods" });
    expect(suggestTheme(meta, [chapterAt(0, "snow"), chapterAt(1, "snow"), chapterAt(2, "mountains")]).reason).toBe("2 of 3 chapters are in the snow");
    expect(suggestTheme(meta, [chapterAt(0, "city"), chapterAt(1, "city")]).reason).toBe("2 of 2 chapters are in the city");
    expect(suggestTheme(meta, [chapterAt(0, "desert")]).reason).toBe("1 of 1 chapter is in the desert");
    expect(suggestTheme(meta, [chapterAt(0, "park"), chapterAt(1, "countryside")]).reason).toBe("2 of 2 chapters are in parks and open country");
    expect(suggestTheme(meta, []).id).toBe("garden");
  });

  it("names any kind of animal in its reason, with the right article", () => {
    const withVibe = (species: string, personality: "adventurous" | "sweet"): BookMeta => ({
      ...meta,
      species,
      petProfile: { appearance: "", accessories: [], motifs: [], palettes: [], vibe: { personality, energy: "lively", suggestedTheme: "woodland" } },
    });
    expect(suggestTheme(withVibe("cat", "adventurous"), []).reason).toBe("It suits an adventurous cat");
    expect(suggestTheme(withVibe("Bearded Dragon", "sweet"), []).reason).toBe("It suits a sweet bearded dragon");
    expect(suggestTheme(withVibe("  ", "sweet"), []).reason).toBe("It suits a sweet pet");
  });

  it("starts a book for a pet who has died in Forget-Me-Not, unless its places speak much louder", () => {
    const gone: BookMeta = { ...meta, stillHere: false };
    const mixed = [chapterAt(0, "beach"), chapterAt(1, "home"), chapterAt(2, "park")];
    expect(suggestTheme(gone, mixed)).toEqual({ id: "forgetmenot", reason: "A gentle look for remembering Biscuit" });
    expect(suggestTheme(gone, []).id).toBe("forgetmenot");
    // Half the book by the water is not enough to leave Forget-Me-Not…
    expect(suggestTheme(gone, [chapterAt(0, "beach"), chapterAt(1, "home")]).id).toBe("forgetmenot");
    // …two thirds and more is.
    expect(suggestTheme(gone, [chapterAt(0, "beach"), chapterAt(1, "lake"), chapterAt(2, "home")])).toEqual({ id: "seaside", reason: "2 of 3 chapters are by the water" });
    expect(suggestTheme(gone, [chapterAt(0, "snow")]).id).toBe("forgetmenot");
    // A living pet never gets it unasked.
    expect(suggestTheme(meta, mixed).id).not.toBe("forgetmenot");
  });

  it("reads lake and beach apart, counts the places and notices the tropics", () => {
    const at = (index: number, scene: SceneId, city: string, country = "United States") => ({ ...chapterAt(index, scene, city), places: [{ city, region: "", country }] });
    const signals = placeSignals([
      at(0, "beach", "Cannon Beach"),
      at(1, "lake", "Lake Tahoe"),
      at(2, "beach", "Kaanapali", "Hawaii"),
      at(3, "beach", "Cannon Beach"),
      at(4, "city", "Seattle"),
    ]);
    expect(signals.total).toBe(5);
    expect(signals.scenes.beach).toBe(3);
    expect(signals.scenes.lake).toBe(1);
    expect(signals.places).toBe(4);
    expect(signals.tropicalBeaches).toBe(1);
    // By latitude too, when the photographs carry one.
    expect(placeSignals([at(0, "beach", "Somewhere")], { latitudeOf: () => 9.5 }).tropicalBeaches).toBe(1);
    expect(placeSignals([at(0, "beach", "Somewhere")], { latitudeOf: () => 45.5 }).tropicalBeaches).toBe(0);
    // A later theme plugs in a rule of its own: here, a road trip of many places.
    const roadTrip = {
      id: "desert" as const,
      claim: (s: ReturnType<typeof placeSignals>) => (s.places >= 4 ? { count: s.places, reason: `${s.places} places in ${s.total} chapters`, strong: true } : null),
    };
    expect(suggestTheme(meta, [at(0, "home", "A"), at(1, "home", "B"), at(2, "home", "C"), at(3, "home", "D")], { rules: [roadTrip, ...SUGGESTION_RULES] })).toEqual({ id: "desert", reason: "4 places in 4 chapters" });
    const lakeOnly = sceneRule("woodland", ["lake"], "on a lake");
    expect(suggestTheme(meta, [at(0, "lake", "Tahoe"), at(1, "home", "Home")], { rules: [lakeOnly] }).reason).toBe("1 of 2 chapters are on a lake");
  });

  it("sends lakes to Lake Days, tropical beaches to Tropical Getaway and a book of many places on a road trip", () => {
    const at = (index: number, scene: SceneId, city: string, country = "United States") => ({ ...chapterAt(index, scene, city), places: [{ city, region: "", country }] });
    expect(suggestTheme(meta, [at(0, "lake", "Lake Tahoe"), at(1, "lake", "Clear Lake"), at(2, "home", "Home")])).toEqual({ id: "lake", reason: "2 of 3 chapters are at the lake or the river" });
    // Lakes and beaches in equal measure stay by the sea.
    expect(suggestTheme(meta, [at(0, "lake", "Lake Tahoe"), at(1, "beach", "Cannon Beach"), at(2, "home", "Home")]).id).toBe("seaside");
    expect(suggestTheme(meta, [at(0, "beach", "Kaanapali", "Hawaii"), at(1, "beach", "Poipu", "Kauai"), at(2, "home", "Home")])).toEqual({
      id: "tropical",
      reason: "2 of 3 chapters are somewhere sunny and tropical",
    });
    // One warm holiday does not make a book of trails tropical.
    expect(suggestTheme(meta, [at(0, "mountains", "Mount Hood"), at(1, "forest", "Olympic"), at(2, "beach", "Kaanapali", "Hawaii")]).id).toBe("woodland");
    const trip = [at(0, "beach", "Big Sur"), at(1, "mountains", "Yosemite"), at(2, "city", "Portland"), at(3, "desert", "Moab"), at(4, "park", "Boise")];
    expect(suggestTheme(meta, trip)).toEqual({ id: "roadtrip", reason: "5 different places, one very good traveller" });
    // Never the open road for a book of remembering.
    expect(suggestTheme({ ...meta, stillHere: false }, trip).id).toBe("forgetmenot");
  });

  it("suits a sleepy pet to Sweet Dreams and a zoomy one to Sweet Treats, never Treats in memory", () => {
    const withVibe = (personality: "cozy" | "playful" | "gentle" | "goofy" | "regal", energy: "calm" | "lively", suggestedTheme?: "garden" | "woodland") => ({
      ...meta,
      species: "dog",
      petProfile: { appearance: "", accessories: [], motifs: [], palettes: [], vibe: { personality, energy, ...(suggestedTheme ? { suggestedTheme } : {}) } },
    });
    const home = [chapterAt(0, "home"), chapterAt(1, "home")];
    expect(suggestTheme(withVibe("cozy", "calm"), home)).toEqual({ id: "dreams", reason: "Made for a calm, cuddly dog" });
    expect(suggestTheme(withVibe("gentle", "calm", "garden"), home).id).toBe("dreams");
    expect(suggestTheme(withVibe("playful", "lively"), home)).toEqual({ id: "treats", reason: "Made for a playful, happy dog" });
    expect(suggestTheme(withVibe("goofy", "lively"), home).id).toBe("treats");
    expect(suggestTheme(withVibe("regal", "calm"), home).id).toBe("garden");
    // The AI's own pick still wins over the mood, and the places over both.
    expect(suggestTheme(withVibe("playful", "lively", "woodland"), home).id).toBe("woodland");
    expect(suggestTheme(withVibe("playful", "lively"), [chapterAt(0, "snow"), chapterAt(1, "snow")]).id).toBe("winter");
    expect(suggestTheme({ ...withVibe("playful", "lively"), stillHere: false }, home).id).toBe("forgetmenot");
  });

  it("keeps the old designs' books looking as they did", () => {
    expect(resolveTheme({ ...meta, designId: "classic" }, [])).toBe("classic");
    expect(resolveTheme({ ...meta, designId: "modern" }, [])).toBe("bold");
    expect(resolveTheme({ ...meta, designId: "vintage" }, [])).toBe("garden");
    expect(resolveTheme({ ...meta, designId: "scrapbook" }, [chapterAt(0, "beach")])).toBe("seaside");
    expect(resolveTheme({ ...meta, designId: "modern", themeId: "woodland" }, [])).toBe("woodland");
  });

  it("switches theme without moving a photograph", () => {
    const { meta: base, chapters } = book("garden");
    const again = paginateBook(withTheme(base, "bold"), chapters);
    expect(again.map((page) => page.photoIds)).toEqual(paginateBook(base, chapters).map((page) => page.photoIds));
    expect(withTheme(base, "garden")).toBe(base);
    expect(withTheme(base, "seaside").themeId).toBe("seaside");
  });

  it("still answers the old design API", () => {
    expect(DESIGNS.map((design) => design.id)).toEqual(["scrapbook", "classic", "modern"]);
    expect(resolveDesign({}).id).toBe("scrapbook");
    expect(resolveDesign({ designId: "nonsense" as DesignId }).id).toBe("scrapbook");
    expect(resolveDesign({ designId: "vintage" }).id).toBe("scrapbook");
    expect(resolveDesign({ themeId: "bold" }).id).toBe("modern");
    // The teaser asks for the scrapbook: a Seaside book stays Seaside, a Clean Classic one does not.
    expect(withDesign({ ...meta, themeId: "seaside" }, "scrapbook").themeId).toBe("seaside");
    expect(withDesign({ ...meta, themeId: "classic" }, "scrapbook").themeId).toBeUndefined();
    const { pages, contextFor } = book("garden");
    const page = pages.find((entry) => entry.kind === "photos" && entry.photoIds.length >= 2)!;
    const looks = DESIGNS.map((design) =>
      JSON.stringify(design.designPage(page, { ...contextFor(page), meta: withDesign(contextFor(page).meta, design.id), theme: undefined }).prints),
    );
    expect(new Set(looks).size).toBe(DESIGNS.length);
  });

  it("reads a chapter's scene from the owner, the AI, then its place names", () => {
    const base = chapterAt(0);
    const at = (city: string, region = "") => sceneOf({ ...base, places: [{ city, region }] });
    expect(sceneOf({ ...base, scene: "city", sceneOverride: "garden" })).toBe("garden");
    expect(sceneOf({ ...base, scene: "city" })).toBe("city");
    expect(at("Cannon Beach")).toBe("beach");
    expect(at("Monterey Bay")).toBe("beach");
    expect(at("Kauai Island")).toBe("beach");
    expect(at("Lake Tahoe")).toBe("lake");
    expect(at("Multnomah Falls")).toBe("lake");
    expect(at("Mount Hood")).toBe("mountains");
    expect(at("Mt Rainier")).toBe("mountains");
    expect(at("Grand Canyon")).toBe("mountains");
    expect(at("Yellowstone National Park")).toBe("forest");
    expect(at("Muir Woods")).toBe("forest");
    expect(at("Laurelhurst Park")).toBe("park");
    expect(at("Whistler")).toBe("snow");
    expect(at("Portland", "Oregon")).toBe("mixed");
    expect(sceneOf({ ...base, places: [] })).toBe("mixed");
  });
});

describe("seasons", () => {
  it("turn round south of the equator", () => {
    expect(seasonOfMonth(6)).toBe("summer");
    expect(seasonOfMonth(6, 45.5)).toBe("summer");
    expect(seasonOfMonth(6, -33.9)).toBe("winter");
    expect(seasonOfMonth(0, -33.9)).toBe("summer");
    expect(seasonOfMonth(3, -33.9)).toBe("autumn");
    expect(seasonOfMonth(9, -33.9)).toBe("spring");
    const july = [Date.UTC(2020, 6, 4), Date.UTC(2020, 6, 18)];
    expect(describeSeasons(july)).toEqual(["summer (100% of photos)"]);
    expect(describeSeasons(july, -33.9)).toEqual(["winter (100% of photos)"]);
  });

  it("come from the chapter's own words first, then its dates and hemisphere", () => {
    const chapter = { ...chapterAt(0), dateLabel: "July 2020", startAt: Date.UTC(2020, 6, 1), endAt: Date.UTC(2020, 6, 30) };
    expect(seasonOfChapter(chapter)).toBe("summer");
    expect(seasonOfChapter(chapter, -37.8)).toBe("winter");
    expect(seasonOfChapter({ ...chapter, dateLabel: "Autumn in Melbourne" }, -37.8)).toBe("autumn");
    expect(seasonOfChapter({ ...chapter, dateLabel: "", startAt: null, endAt: null })).toBeNull();
  });

  it("know the hemisphere from the photographs' latitude", () => {
    const meta: BookMeta = { petName: "Biscuit", birthYear: "", deathYear: "", coverPhotoId: null };
    const chapter = { ...chapterAt(0), photoIds: ["a", "b"], dateLabel: "", startAt: Date.UTC(2020, 6, 1), endAt: Date.UTC(2020, 6, 30) };
    const photo = (id: string, lat: number) => [id, { id, lat, orientation: "landscape" } as PhotoAsset] as const;
    const south = designContext({ meta, chapter, chapters: [chapter], photos: new Map([photo("a", -33.8), photo("b", -34)]) });
    expect(south.latitude).toBeCloseTo(-33.9);
    expect(seasonOfChapter(chapter, south.latitude)).toBe("winter");
  });
});

describe("seededRandom", () => {
  it("repeats for a seed and differs between seeds", () => {
    const a = seededRandom("page-1");
    const b = seededRandom("page-1");
    const c = seededRandom("page-2");
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
  });
});

describe("words", () => {
  it("names the month and year a photo was taken", () => {
    expect(photoCaption(Date.UTC(2019, 5, 15))).toBe("June 2019");
    expect(photoCaption(null)).toBeNull();
  });

  it("spells chapter numbers", () => {
    expect(numberWord(1)).toBe("One");
    expect(numberWord(14)).toBe("Fourteen");
    expect(numberWord(23)).toBe("Twenty-Three");
    expect(numberWord(50)).toBe("Fifty");
    expect(romanNumeral(4)).toBe("IV");
    expect(romanNumeral(49)).toBe("XLIX");
  });
});

describe("layouts that hold words", () => {
  it("keeps room for one note per photo, never more than two", () => {
    for (const spec of PHOTO_LAYOUTS) {
      expect(spec.noteCount).toBeLessThanOrEqual(2);
      if (spec.noteCount > 0) {
        expect(spec.notesAt).toBeTruthy();
        expect(spec.noteCount).toBe(spec.photoCount === 2 ? 2 : 1);
        expect(spec.photoCount).toBeLessThanOrEqual(4);
      }
    }
    const captioned = PHOTO_LAYOUTS.filter((spec) => spec.noteCount > 0);
    expect(captioned).toHaveLength(12);
    expect(new Set(captioned.map((spec) => spec.notesAt))).toEqual(new Set(["right", "left", "below"]));
    expect(PHOTO_LAYOUTS.every((spec) => spec.photoCount > 0)).toBe(true);
  });

  it("never lays a note over a photograph", () => {
    const frame = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
    for (const spec of PHOTO_LAYOUTS.filter((entry) => entry.noteCount > 0)) {
      const { photos, texts } = layoutRegions(spec.id, frame, { gutter: 0.02 });
      expect(photos).toHaveLength(spec.photoCount);
      expect(texts).toHaveLength(spec.noteCount);
      for (const photo of photos) {
        for (const text of texts) {
          const apart =
            photo.x + photo.w <= text.x + 1e-9 ||
            text.x + text.w <= photo.x + 1e-9 ||
            photo.y + photo.h <= text.y + 1e-9 ||
            text.y + text.h <= photo.y + 1e-9;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it("prints the line written for the page under the owner's own words", () => {
    for (const theme of THEMES) {
      const { contextFor } = book(theme);
      const spec = PHOTO_LAYOUTS.find((entry) => entry.id === "caption-right-1")!;
      const written = (page: BookPage): string => wordsOf(designPage(page, contextFor(page)));
      const base = photoPage(spec);
      expect(written({ ...base, caption: "Back at the lake by June" })).toMatch(/Back at the lake by June/);
      const own = written({ ...base, caption: "Back at the lake by June", notes: ["He swam in anything."] });
      expect(own).toMatch(/He swam in anything/);
      expect(own).not.toMatch(/Back at the lake/);
      expect(written(base)).toMatch(/June 2019/);
      expect(isCaptionLayout(base.layoutId)).toBe(true);
    }
  });
});

describe("the book's own last line", () => {
  const SHORT = "First to every door, still";
  const LONG = "Thank you for every walk, every muddy paw and every warm evening by the fire, Biscuit";
  const flat = (design: PageDesign) => wordsOf(design).replace(/\s+/g, " ");

  for (const theme of THEMES) {
    it(`prints it on ${theme}'s closing page and back cover, long or short, clear of everything`, { timeout: 30000 }, () => {
      for (const line of [SHORT, LONG]) {
        const { pages, contextFor, meta, chapters } = book(theme, { closingLine: `  ${line} ` });
        const page = pages.find((entry) => entry.kind === "closing")!;
        const design = designPage(page, contextFor(page));
        expect(flat(design), theme).toContain(line);
        expect(flat(design)).not.toMatch(/Always part of the story/);
        const prints = design.prints.map((print) => printPolygon(print));
        const ornaments = design.over.filter((shape): shape is OrnamentShape => shape.kind === "ornament").map((shape) => ornamentPolygon(shape));
        for (const block of design.texts) {
          const polygon = textPolygon(block);
          if (!polygon) continue;
          expect(insidePage(polygon, SAFE), `${theme}: ${block.paragraphs[0]?.text}`).toBe(true);
          for (const other of [...prints, ...ornaments]) expect(polygonsTouch(polygon, other, 0), `${theme} ${line.length}`).toBe(false);
        }
        for (const lines of design.texts.map((block) => layoutTextBlock(block).lines)) {
          for (const entry of lines) expect(entry.size).toBeGreaterThanOrEqual(FACES[entry.font].minSize - 1e-6);
        }
        // The back cover, with places on it and without.
        for (const back of [designBackCover(coverContext({ meta, chapters })), designBackCover(coverContext({ meta, chapters: [] }))]) {
          expect(flat(back), theme).toContain(line);
          const start = line.split(" ").slice(0, 2).join(" ");
          const own = back.texts.find((block) => layoutTextBlock(block).lines.map((entry) => entry.text).join(" ").includes(start))!;
          expect(own, theme).toBeTruthy();
          const mine = textPolygon(own)!;
          for (const other of back.texts) {
            const polygon = other === own ? null : textPolygon(other);
            if (polygon) expect(polygonsTouch(mine, polygon, 0), theme).toBe(false);
          }
          for (const arc of back.arcs ?? []) expect(polygonsTouch(arcPolygon(arc), mine, 0), theme).toBe(false);
        }
      }
      // Without one, the standing line.
      const { pages, contextFor } = book(theme);
      const page = pages.find((entry) => entry.kind === "closing")!;
      expect(flat(designPage(page, contextFor(page)))).toMatch(/Always part of the story/);
    });
  }

  it("keeps a full back cover's postmarks above the line", () => {
    for (const theme of DECORATED) {
      const { meta } = book(theme, { closingLine: "Thank you for every walk, every muddy paw and every warm evening by the fire" });
      const chapters = Array.from({ length: 9 }, (_, index) => chapterAt(index, "beach", `Town ${index + 1}`));
      const back = designBackCover(coverContext({ meta, chapters }));
      const line = back.texts.find((block) => block.paragraphs[0]?.text.startsWith("Thank you"))!;
      for (const arc of back.arcs ?? []) expect(polygonsTouch(arcPolygon(arc), textPolygon(line)!, 0), theme).toBe(false);
    }
  });
});

describe("captions on pages of photographs alone", () => {
  const CAPTION = "Asleep in the sun by the back door, exactly where he always is";
  const photoOnly = PHOTO_LAYOUTS.filter((spec) => !isCaptionLayout(spec.id));

  for (const theme of THEMES) {
    it(`prints the page's line in ${theme}, with its date, clear of the photographs`, { timeout: 30000 }, () => {
      const { contextFor } = book(theme);
      for (const spec of photoOnly) {
        for (const chapter of [0, 1]) {
          const base = { ...photoPage(spec, chapter), pageNumber: 4 + chapter * 3 };
          const design = designPage({ ...base, caption: CAPTION }, contextFor(base));
          const words = wordsOf(design).replace(/\s+/g, " ");
          expect(words, `${theme} ${spec.id}`).toContain(CAPTION);
          const dated = /june 2019/i.test(words) || design.prints.some((print) => print.caption === "June 2019");
          expect(dated, `${theme} ${spec.id}`).toBe(true);
          expect(design.prints.map((print) => print.photoId)).toEqual(base.photoIds);
          const prints = design.prints.map((print) => printPolygon(print));
          for (const block of design.texts) {
            const polygon = textPolygon(block);
            if (!polygon) continue;
            expect(insidePage(polygon, SAFE), `${theme} ${spec.id}`).toBe(true);
            for (const print of prints) expect(polygonsTouch(polygon, print, 0), `${theme} ${spec.id}`).toBe(false);
          }
          // An empty caption still prints just the date.
          const plain = designPage({ ...base, caption: "  " }, contextFor(base));
          expect(wordsOf(plain)).not.toContain("Asleep");
          if (DECORATED.includes(theme)) {
            expect(/june 2019/i.test(wordsOf(plain)) || plain.prints.some((print) => print.caption === "June 2019"), `${theme} ${spec.id} ${chapter}`).toBe(true);
          }
        }
      }
    });
  }
});

describe("a line for each photograph of a pair", () => {
  const FIRST = "Nose deep in the tide pool";
  const SECOND = "Then fast asleep on the warm sand";
  const pairs = PHOTO_LAYOUTS.filter((spec) => isCaptionLayout(spec.id) && spec.photoCount === 2);

  it("sets each line beside its own photograph, in every theme", () => {
    expect(pairs.length).toBe(3);
    for (const theme of THEMES) {
      const { contextFor } = book(theme);
      for (const spec of pairs) {
        for (const chapter of [0, 1, 2]) {
          const base = photoPage(spec, chapter);
          const page = { ...base, caption: "A line about the pair", notes: [FIRST, SECOND], aiNotes: [true, true] };
          const design = designPage(page, contextFor(page));
          const centreOf = (text: string) => {
            const block = design.texts.find((entry) => layoutTextBlock(entry).lines.map((line) => line.text).join(" ").includes(text.split(" ")[0]!))!;
            expect(block, `${theme} ${spec.id} ${text}`).toBeTruthy();
            return { x: block.x + block.w / 2, y: block.y + block.h / 2 };
          };
          const near = (at: { x: number; y: number }, index: number) => Math.hypot(at.x - design.prints[index]!.cx, at.y - design.prints[index]!.cy);
          const first = centreOf(FIRST);
          const second = centreOf(SECOND);
          expect(near(first, 0), `${theme} ${spec.id}`).toBeLessThan(near(first, 1));
          expect(near(second, 1), `${theme} ${spec.id}`).toBeLessThan(near(second, 0));
          expect(wordsOf(design)).not.toMatch(/A line about the pair/);
        }
      }
    }
  });
});

describe("word wrap", () => {
  it("never leaves one word alone on a paragraph's last line", async () => {
    const { wrap } = await import("./text");
    const text =
      "Midsummer meant endless miles from the passenger seat and long walks through tall grass. Biscuit claimed every dashboard view and open field across the county, turning ordinary drives into the main event of the season.";
    for (const width of [200, 240, 280, 320, 360]) {
      const lines = wrap(text, "serif", 9, width);
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.at(-1)).toContain(" ");
      expect(lines.join(" ")).toBe(text);
    }
  });
});

describe("the place printed under a page's photographs", () => {
  const photo = (id: string, lat: number, lng: number) =>
    [id, { id, fileName: id, fileSize: 1, capturedAt: null, dateSource: "unknown", lat, lng, width: 4, height: 3, orientation: "landscape", qualityScore: 1, dHash: "0", fingerprint: id, isDuplicate: false, usable: true, thumbUrl: "" }] as const;
  const photos = new Map([photo("moab", 38.58, -109.54), photo("billings", 45.78, -108.49), photo("nowhere", 41, -100)]);
  const trip: Chapter = {
    ...chapterAt(0),
    photoIds: ["moab", "billings", "nowhere"],
    places: [
      { city: "Flagstaff", region: "Arizona", lat: 35.2, lng: -111.65 },
      { city: "Moab", region: "Utah", lat: 38.57, lng: -109.55 },
      { city: "Billings", region: "Montana", lat: 45.78, lng: -108.5 },
    ],
  };
  const meta: BookMeta = { petName: "Felix", birthYear: "", deathYear: "", coverPhotoId: null };
  const at = (chapter: Chapter, id: string) =>
    pagePlaceName({ photoIds: [id] }, designContext({ meta, chapter, chapters: [chapter], photos }));

  it("is the stop the page's own photograph was taken at, on a road trip", () => {
    expect(at(trip, "moab")).toBe("Moab");
    expect(at(trip, "billings")).toBe("Billings");
  });

  it("is left off rather than guessed", () => {
    // Far from every place the chapter names.
    expect(at(trip, "nowhere")).toBeNull();
    // Places saved before they knew where they were: which one is not known.
    const old = { ...trip, places: trip.places.map(({ city, region }) => ({ city, region })) };
    expect(at(old, "moab")).toBeNull();
  });

  it("is the chapter's one place on every page of a chapter in one place", () => {
    expect(at({ ...trip, places: [{ city: "Portland", region: "Oregon" }] }, "nowhere")).toBe("Portland");
  });
});

describe("Clean Classic's caption pages", () => {
  it("keep a landscape photograph's own shape in the tall slot beside the words", () => {
    const chapter = { ...chapterAt(0), photoIds: ["wide"] };
    const meta: BookMeta = { petName: "Felix", birthYear: "", deathYear: "", coverPhotoId: null, themeId: "classic" };
    const wide = { id: "wide", fileName: "w", fileSize: 1, capturedAt: null, dateSource: "unknown" as const, width: 2048, height: 1536, orientation: "landscape" as const, qualityScore: 1, dHash: "0", fingerprint: "w", isDuplicate: false, usable: true, thumbUrl: "" };
    const context = designContext({ meta, chapter, chapters: [chapter], photos: new Map([["wide", wide]]) });
    for (const layoutId of ["caption-right-1", "caption-left-1"] as const) {
      const page: BookPage = { id: "p", kind: "photos", pageNumber: 3, layoutId, photoIds: ["wide"], chapterId: chapter.id, chapterIndex: 0, chapterPageIndex: 0, caption: "Nose first into the snowbank" };
      const [print] = designPage(page, context).prints;
      expect(print!.w / print!.h).toBeCloseTo(4 / 3, 1);
    }
  });
});
