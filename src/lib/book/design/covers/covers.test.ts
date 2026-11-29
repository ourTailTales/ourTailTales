import { describe, expect, it } from "vitest";

import { coverPanels } from "@/lib/book/coverGeometry";
import { COVER_LAYOUTS } from "@/lib/book/coverLayouts";
import { coverContext, coverLetterings, designBackCover, designFrontCover, designSpine, editableFrontCover } from "@/lib/book/design/cover";
import { collagePhotos, dressFor } from "@/lib/book/design/covers";
import { subjectZone } from "@/lib/book/design/covers/parts";
import { FACES } from "@/lib/book/design/faces";
import { insidePage, ornamentPolygon, photoPolygon, polygonBounds, polygonsTouch, textPolygon } from "@/lib/book/design/geometry";
import { THEMES } from "@/lib/book/design/no-truncation.fixture";
import { DECOR_EDGE } from "@/lib/book/design/themes/decorate";
import type { OrnamentShape, PageDesign } from "@/lib/book/design/primitives";
import { contrastRatio, parseHex } from "@/lib/book/palette";
import type { BookMeta, Chapter, CoverLayoutId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { SceneId, ThemeId } from "@/types/theme";

/**
 * Every cover style in every theme: drawn by the design engine from the
 * theme's own dressing, its photographs safe from ornaments and cropped
 * about their subject, the name lettered as the owner chose, and the back
 * and spine in the front's style.
 */

const SCENES: SceneId[] = ["home", "beach", "mountains", "forest", "lake", "city"];

function photo(id: string, width: number, height: number): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 1,
    capturedAt: Date.UTC(2019, 5, 1),
    dateSource: "exif",
    width,
    height,
    orientation: width > height ? "landscape" : width < height ? "portrait" : "square",
    lat: null,
    lng: null,
    qualityScore: 0.8,
    dHash: "0",
    fingerprint: id,
    isDuplicate: false,
    usable: true,
    thumbUrl: `blob:${id}`,
  } as unknown as PhotoAsset;
}

function book(theme: ThemeId, layout: CoverLayoutId, extra: Partial<BookMeta> = {}) {
  const chapters: Chapter[] = SCENES.map((scene, index) => ({
    id: `c${index}`,
    index,
    photoIds: [`c${index}-a`, `c${index}-b`, `c${index}-c`],
    candidateIds: [],
    startAt: Date.UTC(2019, index, 3),
    endAt: Date.UTC(2019, index, 20),
    title: `Chapter ${index}`,
    dateLabel: "Summer 2019",
    blurb: "A good day.",
    places: [{ city: `Town ${index}`, region: "Oregon", country: "United States" }],
    heroPhotoId: `c${index}-a`,
    aiStatus: "done",
    scene,
  }));
  const photos = new Map<string, PhotoAsset>();
  photos.set("cover", photo("cover", 1067, 1600));
  chapters.forEach((chapter, index) => chapter.photoIds.forEach((id, n) => photos.set(id, photo(id, n % 2 ? 1200 : 1600, n % 2 ? 1600 : 1200 - index * 40))));
  // The cover photograph is also the first chapter's lead, which a collage must not repeat.
  chapters[0]!.heroPhotoId = "cover";
  chapters[0]!.photoIds.unshift("cover");
  const meta: BookMeta = { petName: "Biscuit", birthYear: "2014", deathYear: "", coverPhotoId: "cover", themeId: theme, coverLayoutId: layout, ...extra };
  return { meta, chapters, photos, context: coverContext({ meta, chapters, photos }) };
}

const ornamentsOf = (design: PageDesign) => design.over.filter((shape): shape is OrnamentShape => shape.kind === "ornament");

describe("every cover style, in every theme", () => {
  it("keeps every ornament off the photographs, and the pet's face clear on an edge-to-edge photograph", { timeout: 120000 }, () => {
    for (const theme of THEMES) {
      for (const memorial of [false, true]) {
        for (const layout of COVER_LAYOUTS) {
          const { context } = book(theme, layout.id, memorial ? { stillHere: false, deathYear: "2024" } : {});
          const front = designFrontCover(context);
          const where = `${theme} ${layout.id}${memorial ? " memorial" : ""}`;
          for (const shape of ornamentsOf(front)) {
            const polygon = ornamentPolygon(shape);
            // A wreath is round a photograph, not on it: it is drawn to leave the photograph clear.
            if (/wreath|ring/.test(shape.art)) continue;
            for (const print of front.prints) {
              const clear = print.edgeToEdge ? subjectZone(print) : photoPolygon(print);
              expect(polygonsTouch(polygon, clear), `${where}: ${shape.art} over a photograph`).toBe(false);
            }
            if (!shape.bleed) expect(insidePage(polygon, DECOR_EDGE - 0.02), `${where}: ${shape.art} off the board`).toBe(true);
            // A book of remembering wears no stickers.
            if (memorial) expect(shape.sticker ?? false, `${where}: ${shape.art}`).toBe(false);
          }
          // The clean themes wear no ornament at all.
          if (theme === "classic" || theme === "bold") {
            expect(ornamentsOf(front), where).toEqual([]);
            expect(front.prints.flatMap((print) => print.tapes), where).toEqual([]);
          }
        }
      }
    }
  });

  it("crops each photograph about its subject, by its real shape", () => {
    for (const theme of ["garden", "classic", "bold"] as const) {
      for (const layout of COVER_LAYOUTS) {
        const { context, photos } = book(theme, layout.id);
        for (const print of designFrontCover(context).prints) {
          const asset = photos.get(print.photoId!)!;
          expect(print.photoAspect, `${theme} ${layout.id}`).toBeCloseTo(asset.width / asset.height, 6);
          // Across the middle; a tall photograph a little above it, where a pet's head is.
          expect(print.focus?.x).toBe(0.5);
          expect(print.focus?.y).toBe(asset.height > asset.width ? 0.42 : 0.5);
        }
      }
    }
    // Where the book knows where the face is, that is where the crop goes.
    const { meta, chapters, photos } = book("garden", "full-photo");
    const known = coverContext({ meta, chapters, photos });
    known.focusOf = (id) => (id === "cover" ? { x: 0.3, y: 0.2 } : undefined);
    expect(designFrontCover(known).prints[0]!.focus).toEqual({ x: 0.3, y: 0.2 });
  });

  it("collects a collage from the chapters' lead photographs, never the cover photograph, never one twice", () => {
    const { context } = book("garden", "collage");
    const ids = collagePhotos(context);
    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(ids.length).toBeLessThanOrEqual(5);
    expect(ids).not.toContain("cover");
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.endsWith("-a")).toBe(true);
    for (const theme of THEMES) {
      const front = designFrontCover(book(theme, "collage").context);
      expect(front.prints.map((print) => print.photoId), theme).toEqual(ids.slice(0, front.prints.length));
    }
  });

  it("runs only the full photograph edge to edge", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const front = designFrontCover(book(theme, layout.id).context);
        const edge = front.prints.filter((print) => print.edgeToEdge);
        if (layout.id === "full-photo") expect(edge, theme).toHaveLength(1);
        else if (theme !== "bold") expect(edge, `${theme} ${layout.id}`).toEqual([]);
      }
    }
  });

  it("can be edited, the name first of all, and prints the edits it shows", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const { meta, chapters, photos, context } = book(theme, layout.id);
        const edited = editableFrontCover(context);
        const name = edited.elements.find((element) => element.id === "t:name");
        expect(name, `${theme} ${layout.id}`).toBeDefined();
        const moved = coverContext({ meta: { ...meta, pageEdits: { cover: { theme, elements: { "t:name": { dy: 0.01 } } } } }, chapters, photos });
        expect(designFrontCover(moved), `${theme} ${layout.id}`).toEqual(editableFrontCover(moved).design);
        expect(designFrontCover(moved), `${theme} ${layout.id}`).not.toEqual(designFrontCover(context));
      }
    }
  });

  it("letters the name in the theme's script or display face, as the owner chose", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        for (const lettering of ["script", "display"] as const) {
          const { context } = book(theme, layout.id, { coverLettering: lettering });
          const { faces, current } = coverLetterings(context);
          const name = designFrontCover(context).texts.find((block) => block.paragraphs.some((paragraph) => paragraph.text === "Biscuit"))!;
          expect(name.paragraphs[0]!.font, `${theme} ${layout.id} ${lettering}`).toBe(faces[lettering]);
          if (faces.script !== faces.display) expect(current).toBe(lettering);
        }
      }
    }
  });

  it("dresses the back and the spine in the front's style", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const { context } = book(theme, layout.id);
        const back = designBackCover(context);
        expect(back.texts.some((block) => block.paragraphs.some((paragraph) => /Town 1/i.test(paragraph.text))) || (back.arcs ?? []).some((arc) => /Town 1/i.test(arc.text)), `${theme} ${layout.id}`).toBe(true);
        const spine = designSpine(context);
        const { style } = dressFor(context, layout.id);
        expect(spine.face, `${theme} ${layout.id}`).toBe(style.fonts.display);
        expect(FACES[spine.fallback], `${theme} ${layout.id}`).toBeDefined();
        expect(spine.paper).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });
});

describe("the cover as it is bound", () => {
  const inch = 1 / 8.5;

  it("prints the spine on the back's own ground, its name legible on it", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const { context } = book(theme, layout.id);
        const spine = designSpine(context);
        const back = designBackCover(context);
        // Lulu: keep the spine the same colour as the rest of the cover; the folds can shift 0.125in.
        expect(spine.paper.toLowerCase(), `${theme} ${layout.id}`).toBe(back.paper.toLowerCase());
        const ground = parseHex(spine.paper)!;
        const ink = parseHex(spine.ink)!;
        expect(contrastRatio(ground, ink), `${theme} ${layout.id} ${spine.ink} on ${spine.paper}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("carries an edge-to-edge photograph onto the board's overhang, never onto the spine", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const { context } = book(theme, layout.id);
        for (const print of designFrontCover(context).prints) {
          if (!print.edgeToEdge || print.rotation) continue;
          const left = print.cx - print.w / 2;
          const right = print.cx + print.w / 2;
          const top = print.cy - print.h / 2;
          const bottom = print.cy + print.h / 2;
          const where = `${theme} ${layout.id}`;
          // The spine side (the front's left) stops at the fold.
          expect(left, where).toBeGreaterThanOrEqual(-1e-6);
          // Every other edge it reaches, it reaches a quarter inch past the trim.
          if (right > 1 - 1e-3) expect(right, where).toBeCloseTo(1 + 0.25 * inch, 6);
          if (top < 1e-3) expect(top, where).toBeCloseTo(-0.25 * inch, 6);
          if (bottom > 1 - 1e-3) expect(bottom, where).toBeCloseTo(1 + 0.25 * inch, 6);
        }
      }
    }
  });

  it("keeps the words on both boards 0.625in from the spine and half an inch from the other edges", () => {
    for (const theme of THEMES) {
      for (const layout of COVER_LAYOUTS) {
        const { context } = book(theme, layout.id);
        for (const [surface, design] of [["cover", designFrontCover(context)], ["back", designBackCover(context)]] as const) {
          for (const block of design.texts) {
            const polygon = textPolygon(block);
            if (!polygon) continue;
            const box = polygonBounds(polygon);
            const where = `${theme} ${layout.id} ${surface} "${block.paragraphs[0]?.text.slice(0, 20)}"`;
            if (surface === "cover") expect(box.minX, where).toBeGreaterThanOrEqual(0.625 * inch - 0.002);
            else expect(box.maxX, where).toBeLessThanOrEqual(1 - 0.625 * inch + 0.002);
          }
        }
      }
    }
  });

  it("keeps the spine's name an eighth of an inch from each fold", () => {
    const panels = coverPanels({ width: 1386, height: 738 });
    expect(panels.spine.safe.x - panels.spine.trim.x).toBeCloseTo(9, 6);
    expect(panels.spine.trim.x + panels.spine.trim.width - (panels.spine.safe.x + panels.spine.safe.width)).toBeCloseTo(9, 6);
  });
});
