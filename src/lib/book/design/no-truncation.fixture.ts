import { THEME_OPTIONS } from "@/lib/book/design";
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

