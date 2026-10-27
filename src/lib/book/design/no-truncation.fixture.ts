import { THEME_OPTIONS } from "@/lib/book/design";
import { FACES } from "@/lib/book/design/faces";
import { boxPolygon, insidePage, ornamentPolygon, photoPolygon, polygonsTouch, textPolygon } from "@/lib/book/design/geometry";
import type { OrnamentShape, PageDesign, Rotated } from "@/lib/book/design/primitives";
import { layoutTextBlock, letters } from "@/lib/book/design/text";
import { SAFE } from "@/lib/book/layouts";
import type { DesignContext } from "@/lib/book/design/primitives";
import { PHOTO_LAYOUTS, isCaptionLayout } from "@/lib/book/layouts";
import { BRAND_PALETTE } from "@/lib/book/palette";
import { paginateBook } from "@/lib/book/pagination";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { SceneId, ThemeId } from "@/types/theme";

/**
 * The longest words the book allows, and a book made of them, for the tests
 * that hold every theme to them (`no-truncation.test.ts`,
 * `no-truncation-lengths.test.ts`).
 */

export const WORST = {
  title: "Thunderstorms, Sprinklers and Muddy Footpaths",
  blurb:
    "Thunderstorms rattled the windows through midsummer, so Biscuit supervised every delivery, inspected the sprinklers and patrolled the hedges twice daily. Afternoons belonged to riverbanks and picnics, and evenings ended with muddy paws, enormous yawns and very important naps beside everybody.",
  dateLabel: "September 2021 – February 2022",
  place: { city: "Saint-Jean-sur-Richelieu", region: "Newfoundland and Labrador", country: "Canada" },
  caption: "Investigating the neighbourhood sprinklers before breakfast, thoroughly soaked and extraordinarily pleased about it all",
  note:
    "Supervising the vegetable garden from the warmest flagstone on the terrace, ears pricked for squirrels, completely unbothered by the sprinklers and absolutely certain that every tomato plant belonged to the household dog",
  closing: "Every muddy footpath, every thunderstorm and every afternoon nap was better with you there",
  petName: "Princess Buttercup Wigglesworth of the Sunny Meadow Cottages",
} as const;

export const THEMES: ThemeId[] = THEME_OPTIONS.map((option) => option.id);
const SCENES: SceneId[] = ["home", "beach", "mountains", "snow", "lake", "desert", "city", "forest"];
export const ORIENTATIONS = ["portrait", "landscape", "square"] as const;

function chapterAt(index: number): Chapter {
  return {
    id: `chapter-${index + 1}`,
    index,
    photoIds: Array.from({ length: 22 }, (_u, photo) => `p-${index}-${photo}`),
    candidateIds: [],
    startAt: Date.UTC(2021, 8, 4),
    endAt: Date.UTC(2022, 1, 20),
    title: WORST.title,
    dateLabel: WORST.dateLabel,
    blurb: WORST.blurb,
    places: [WORST.place],
    heroPhotoId: `p-${index}-0`,
    aiStatus: "done",
    scene: SCENES[index % SCENES.length]!,
  };
}

export function worstBook(theme: ThemeId, memorial: boolean) {
  const chapters = SCENES.map((_scene, index) => chapterAt(index));
  const meta: BookMeta = {
    petName: WORST.petName,
    birthYear: "2011",
    deathYear: memorial ? "2024" : "",
    coverPhotoId: "p-0-0",
    themeId: theme,
    closingLine: WORST.closing,
    ...(memorial ? { stillHere: false } : {}),
  };
  const orientations = new Map(
    chapters.flatMap((chapter) => chapter.photoIds.map((id, index) => [id, { orientation: ORIENTATIONS[index % 3] }])),
  );
  const contextFor = (page: BookPage): DesignContext => ({
    meta,
    chapter: chapters.find((chapter) => chapter.id === page.chapterId),
    chapters,
    orientationOf: (id) => orientations.get(id)?.orientation,
    captionOf: () => "September 2021",
    palette: BRAND_PALETTE,
  });
  const pages = paginateBook(meta, chapters, orientations);
  // Every layout, with the longest caption and notes it can be given, on
  // pages that put the flowers in each corner in turn.
  for (const layout of PHOTO_LAYOUTS) {
    for (const chapterIndex of [0, 1]) {
      for (const pageNumber of [3, 4, 5, 6]) {
        pages.push({
          id: `worst-${layout.id}-${chapterIndex}-${pageNumber}`,
          kind: "photos",
          pageNumber,
          layoutId: layout.id,
          photoIds: Array.from({ length: layout.photoCount }, (_, index) => `p-${chapterIndex}-${index + 1}`),
          chapterId: `chapter-${chapterIndex + 1}`,
          chapterIndex,
          caption: WORST.caption,
          ...(isCaptionLayout(layout.id) ? { notes: Array.from({ length: layout.noteCount }, () => WORST.note) } : {}),
        });
      }
    }
  }
  return { meta, chapters, pages, contextFor };
}


const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** Whatever is wrong with the words on a page: cut, dropped, overflowing, or covered. */
export function problemsIn(design: PageDesign, label: string, expected: readonly string[], safe = SAFE): string[] {
  const problems: string[] = [];
  const laid = design.texts.map((block) => ({ block, laid: layoutTextBlock(block) }));
  for (const { block, laid: out } of laid) {
    const wanted = flat(block.paragraphs.map((paragraph) => (paragraph.uppercase ? paragraph.text.toUpperCase() : paragraph.text)).join(" "));
    const got = flat(out.lines.map((line) => line.text).join(" "));
    if (out.cut || letters(got) !== letters(wanted)) problems.push(`${label}: "${wanted.slice(0, 40)}…" printed as "${got.slice(-40)}"`);
    for (const line of out.lines) {
      if (line.textWidth > line.width + 0.5) problems.push(`${label}: "${line.text.slice(0, 30)}" runs ${(line.textWidth - line.width).toFixed(1)}pt past its block`);
      if (line.size < FACES[line.font].minSize - 1e-6) problems.push(`${label}: "${line.text.slice(0, 30)}" set at ${line.size}pt in ${line.font}`);
      // Fitted by the design, not squeezed by the engine: no smaller than the
      // design's own smallest (or, for a note filling its card, three points
      // under its size, as it always could be), never much under its size.
      const paragraph = block.paragraphs[line.paragraph]!;
      const least = paragraph.shrinkTo !== undefined ? Math.min(paragraph.size, paragraph.shrinkTo) : (paragraph.fill ? Math.max(6, paragraph.size - 3) : paragraph.size * 0.88);
      if (line.size < least - 1e-6) problems.push(`${label}: "${line.text.slice(0, 30)}" squeezed to ${line.size}pt from ${paragraph.size}pt`);
    }
    if (out.used > out.height + 0.5) problems.push(`${label}: "${wanted.slice(0, 30)}" stands ${(out.used - out.height).toFixed(1)}pt taller than its block`);
    const polygon = textPolygon(block);
    if (polygon && !insidePage(polygon, safe)) problems.push(`${label}: "${wanted.slice(0, 30)}" outside the safe area`);
  }
  // Words round a ring read too, and never run round into each other.
  for (const arc of design.arcs ?? []) {
    if (arc.size < FACES[arc.font].minSize - 1e-6) problems.push(`${label}: "${arc.text.slice(0, 30)}" set round its ring at ${arc.size.toFixed(1)}pt`);
  }
  // A word broken after its hyphen is one word again.
  const joined = (lines: string[]) => lines.join("\n").replace(/-\n/g, "-").replace(/\n/g, " ");
  const words = flat([...laid.map(({ laid: out }) => joined(out.lines.map((line) => line.text))), ...(design.arcs ?? []).map((arc) => arc.text)].join(" ")).toLowerCase();
  for (const text of expected) {
    for (const word of text.toLowerCase().split(/\s+/)) {
      if (!words.includes(word)) {
        problems.push(`${label}: "${word}" of "${text.slice(0, 30)}…" is not on the page`);
        break;
      }
    }
  }
  // Clear of the photographs and of every ornament laid over the page.
  const photos = design.prints.map((print) => photoPolygon(print));
  const ornaments = design.over
    .filter((shape): shape is OrnamentShape => shape.kind === "ornament" && !/wreath|postmark|trail-sign/.test(shape.art))
    .map((shape) => ({ art: shape.art, polygon: ornamentPolygon(shape) }));
  const cards = design.over
    .filter((shape) => (shape.kind === "path" || shape.kind === "rect") && shape.fill && (shape.opacity ?? 1) >= 0.9)
    .map((shape) => boxPolygon(shape as Rotated));
  for (const { block } of laid) {
    const polygon = textPolygon(block);
    if (!polygon) continue;
    const name = flat(block.paragraphs[0]?.text ?? "").slice(0, 24);
    // Words on a card laid over a photograph (a full-photo cover's band) are on the card, not the photograph.
    const onCard = cards.some((card) => polygon.every(([x, y]) => insidePolygon(card, x, y)));
    if (!onCard && photos.some((photo) => polygonsTouch(polygon, photo))) problems.push(`${label}: "${name}" over a photograph`);
    for (const ornament of ornaments) if (polygonsTouch(polygon, ornament.polygon)) problems.push(`${label}: ${ornament.art} over "${name}"`);
  }
  return problems;
}


/** Whether a point is inside a convex outline, either way round. */
function insidePolygon(polygon: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let sign = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const [ax, ay] = polygon[index]!;
    const [bx, by] = polygon[(index + 1) % polygon.length]!;
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(cross) < 1e-12) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}
