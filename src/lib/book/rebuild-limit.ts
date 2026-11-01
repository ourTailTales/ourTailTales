/**
 * How often one book may be made again from its album.
 *
 * Making a book again writes every chapter afresh, one paid model call each.
 * The writing routes are already limited per visitor and per day on the
 * server (`lib/rate-limit`), which is what stops abuse, since anyone can call
 * them directly. This is the gentler limit in front of that: it keeps one
 * customer from remaking the same book over and over by accident, and it
 * says so in words instead of a failed chapter.
 *
 * Counted in this browser, per book, over a rolling day.
 */

export const MAX_REBUILDS_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_PREFIX = "ott:rebuilds:";

/** Rebuilds still allowed, given when the earlier ones happened. */
export function rebuildsLeft(times: readonly number[], now: number): number {
  const recent = times.filter((time) => now - time < DAY_MS && time <= now).length;
  return Math.max(0, MAX_REBUILDS_PER_DAY - recent);
}

/** When the oldest rebuild in the window stops counting, or null if none do. */
export function nextRebuildAt(times: readonly number[], now: number): number | null {
  const recent = times.filter((time) => now - time < DAY_MS && time <= now);
  if (recent.length < MAX_REBUILDS_PER_DAY) return null;
  return Math.min(...recent) + DAY_MS;
}

export function readRebuildTimes(bookId: string | null): number[] {
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + (bookId ?? "unsaved"));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === "number") : [];
  } catch {
    return [];
  }
}

export function recordRebuild(bookId: string | null, now = Date.now()): void {
  try {
    const kept = readRebuildTimes(bookId).filter((time) => now - time < DAY_MS);
    window.localStorage.setItem(KEY_PREFIX + (bookId ?? "unsaved"), JSON.stringify([...kept, now]));
  } catch {
    // Storage refused: the server's limits still apply.
  }
}
