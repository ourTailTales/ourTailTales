import type { Chapter, PlaceLabel } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The words a chapter is called by while the book is being made: "Summer 2021
 * · Cannon Beach".
 *
 * These are for the screens around the book, not for the book itself — the
 * book's own date line is the writer's (`Chapter.dateLabel`). A season reads
 * as a time of somebody's life in a way "2021" does not, and the place is the
 * part of a chapter people recognise first, so the label leads with those.
 */

const SEASONS = ["Winter", "Spring", "Summer", "Autumn"] as const;

/** Northern-hemisphere seasons by month: Dec–Feb winter, and so on. */
function seasonOf(date: Date): (typeof SEASONS)[number] {
  return SEASONS[Math.floor(((date.getMonth() + 1) % 12) / 3)]!;
}

/** The year a season belongs to: December counts towards the winter that follows it. */
function seasonYear(date: Date): number {
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
}

/**
 * "Summer 2021" for a chapter inside one season, "Spring–Summer 2021" across
 * two in one year, and "2019–2021" for anything longer. Empty when the
 * photographs never said when they were taken.
 */
export function seasonLabel(startAt: number | null, endAt: number | null): string {
  if (startAt === null) return "";
  const start = new Date(startAt);
  const end = new Date(endAt ?? startAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";

  const startSeason = seasonOf(start);
  const endSeason = seasonOf(end);
  const startYear = seasonYear(start);
  const endYear = seasonYear(end);
  const days = (end.getTime() - start.getTime()) / 86_400_000;

  if (startYear === endYear && startSeason === endSeason && days < 120) {
    return `${startSeason} ${startYear}`;
  }
  if (startYear === endYear && days < 250) {
    return `${startSeason}–${endSeason} ${startYear}`;
  }
  const first = start.getFullYear();
  const last = end.getFullYear();
  return first === last ? `${first}` : `${first}–${last}`;
}

/** The place a chapter mostly happened, as a person would say it. */
export function placeName(places: PlaceLabel[] | undefined): string {
  const first = places?.find((place) => place.city || place.region || place.country);
  if (!first) return "";
  return first.city ?? first.region ?? first.country ?? "";
}

/** "Summer 2021 · Cannon Beach", or whichever half is known. */
export function chapterPileLabel(chapter: Pick<Chapter, "startAt" | "endAt" | "places">): string {
  return [seasonLabel(chapter.startAt, chapter.endAt), placeName(chapter.places)]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The first sentence of a chapter's story, for the line that slides in under
 * its pile. Held to a length a phone can show in two lines.
 */
export function openingLine(blurb: string, max = 110): string {
  const text = blurb.trim().replace(/\s+/g, " ");
  if (!text) return "";
  const sentence = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trimEnd()}…`;
}

/** "Biscuit's", or "Charles'" — the possessive the flow's headings use. */
export function possessive(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "your pet’s";
  return /s$/i.test(trimmed) ? `${trimmed}’` : `${trimmed}’s`;
}

/**
 * What was read but will not go in the book, as words: "3 near-duplicates and
 * 31 too small or blurry to print". Null when nothing was set aside.
 *
 * Without it the counter simply came up short: forty photographs added, "16
 * more" asked for, and nothing to say where the others had gone. An album of
 * thumbnails saved from a chat said nothing at all.
 */
export function setAsideLabel(photos: readonly Pick<PhotoAsset, "isDuplicate" | "usable">[]): string | null {
  const duplicates = photos.filter((photo) => photo.isDuplicate).length;
  const tooWeak = photos.filter((photo) => !photo.usable).length;
  const parts = [
    duplicates > 0 ? `${duplicates} near-duplicate${duplicates === 1 ? "" : "s"}` : null,
    tooWeak > 0 ? `${tooWeak} too small or blurry to print` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" and ") : null;
}
