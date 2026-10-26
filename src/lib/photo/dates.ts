import type { PhotoAsset } from "@/types/photo";

/**
 * Which of a photograph's dates may be put into words.
 *
 * Every photograph has a `capturedAt` the album can sort by, but only the
 * date the camera wrote (`dateSource: "exif"`) says when it was taken. The
 * other one is the file's own `lastModified`: for a photograph that was
 * copied, downloaded, exported or sent over a chat app, that is the day it
 * was copied, and an album of a dog's whole life came out as "October 2026"
 * on every page.
 *
 * So the rule, applied everywhere a date reaches words: a file's date may
 * order photographs and group them into chapters, and that is all. It is
 * never printed, never sent to the writer as a date, and never used to name
 * a season or a year.
 */

type Dated = Pick<PhotoAsset, "capturedAt" | "dateSource">;

/** When the camera says the photograph was taken, or null when it does not. */
export function cameraDate(photo: Dated | null | undefined): number | null {
  if (!photo || photo.dateSource !== "exif") return null;
  const at = photo.capturedAt;
  return typeof at === "number" && Number.isFinite(at) ? at : null;
}

/**
 * When a group of photographs (a chapter) was taken, from the camera's dates
 * only — or null when they are not known.
 *
 * A group mostly without the camera's dates is treated as undated: a chapter
 * of thirty copied files and two dated ones is not "from" the two, and a
 * label made from them would speak for photographs it knows nothing about.
 * Exactly half is enough.
 */
export function knownDates(
  photos: readonly (Dated | null | undefined)[],
): { startAt: number; endAt: number } | null {
  const dates = photos.map(cameraDate).filter((at): at is number => at !== null);
  if (dates.length === 0 || dates.length * 2 < photos.length) return null;
  return { startAt: Math.min(...dates), endAt: Math.max(...dates) };
}
