import { describe, expect, it } from "vitest";

import {
  DESIGNS,
  THEME_OPTIONS,
  designContext,
  designPage,
  resolveDesign,
  resolveTheme,
  sceneOf,
  suggestTheme,
  withDesign,
  withTheme,
} from "@/lib/book/design";
import { coverContext, designBackCover, designFrontCover } from "@/lib/book/design/cover";
import { FACES } from "@/lib/book/design/faces";
import {
  arcPolygon,
  insidePage,
  ornamentPolygon,
  photoPolygon,
  polygonBounds,
  polygonsTouch,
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
const THEMES: ThemeId[] = ["garden", "seaside", "woodland", "classic", "bold"];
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
  return shape.art.startsWith("wreath");
}

function overOrnaments(design: PageDesign): OrnamentShape[] {
  return design.over.filter((shape): shape is OrnamentShape => shape.kind === "ornament" && !isFrame(shape));
}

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
  const decorated: ThemeId[] = ["garden", "seaside", "woodland"];

  it("never cover a photograph or a word", () => {
    for (const theme of decorated) {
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
    }
  });

  it("stay inside the decorative edge unless they are meant to run off it", () => {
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
          // The wreath's leaves start ~210 units out on its 600 box.
          const inner = (wreath.size * 210) / 600;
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
    const { pages, contextFor } = book("garden", { stillHere: false });
    for (const page of everyPage(pages).filter((entry) => entry.kind === "photos")) {
      for (const shape of overOrnaments(designPage(page, contextFor(page)))) {
        expect(shape.sticker ?? false, `${page.id} ${shape.art}`).toBe(false);
      }
    }
  });
});

describe("covers", () => {
  it("wear the theme in the scrapbook themes and the editor's style otherwise", () => {
    for (const theme of THEMES) {
      const { meta, chapters } = book(theme);
      const context = coverContext({ meta, chapters });
      const front = designFrontCover(context);
      expect(Boolean(front), theme).toBe(theme === "garden" || theme === "seaside" || theme === "woodland");
      if (front) {
        expect(wordsOf(front)).toMatch(/Biscuit/);
        expect(front.prints[0]?.photoId).toBe("p-0-0");
      }
      expect(designFrontCover(coverContext({ meta: { ...meta, coverLayoutId: "portrait" }, chapters }))).toBeNull();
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

  it("offers five, named for the picker", () => {
    expect(THEME_OPTIONS.map((option) => option.name)).toEqual([
      "Garden Party",
      "Seaside Summer",
      "Cozy Woodland",
      "Clean Classic",
      "Clean Bold",
    ]);
    for (const option of THEME_OPTIONS) expect(option.swatches.length).toBeGreaterThan(2);
  });

  it("lets the owner's choice win, then the water, then the woods, then the pet", () => {
    const beach = [chapterAt(0, "beach"), chapterAt(1, "lake"), chapterAt(2, "home")];
    const hills = [chapterAt(0, "mountains"), chapterAt(1, "forest"), chapterAt(2, "beach")];
    expect(resolveTheme({ ...meta, themeId: "classic" }, beach)).toBe("classic");
    expect(resolveTheme(meta, beach)).toBe("seaside");
    expect(resolveTheme(meta, hills)).toBe("woodland");
    expect(resolveTheme(meta, [chapterAt(0, "home"), chapterAt(1, "city")])).toBe("garden");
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
    expect(suggestTheme(meta, [chapterAt(0, "snow"), chapterAt(1, "mountains")]).reason).toMatch(/2 of 2 chapters are in the mountains/);
    expect(suggestTheme(meta, []).id).toBe("garden");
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
