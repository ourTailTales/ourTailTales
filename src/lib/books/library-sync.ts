import type { BookMeta, BookPage, Chapter } from "@/types/book";

/**
 * Keeping the account's library copy of a book in step with the book.
 *
 * The library copy (`book_projects`) used to be written once, when the book
 * was first saved to the account, and never again: every later edit, and a
 * book made again from more photos, stayed in this browser while the library
 * kept showing the first version. Refreshing it means rendering the whole
 * book again, which is slow, so it happens once the editing has settled
 * (`SYNC_IDLE_MS`) and never more than once every `SYNC_MIN_GAP_MS`.
 *
 * What was last sent is remembered per book, by a fingerprint of its words,
 * pages and settings, in this browser's storage. That way opening a book
 * syncs nothing, while edits made in a visit that ended before they were
 * sent are still noticed the next time the book is opened.
 */

/** How long the book has to sit unchanged before it is sent. */
export const SYNC_IDLE_MS = 60_000;
/** The least time between two sends of the same book. */
export const SYNC_MIN_GAP_MS = 120_000;

const KEY_PREFIX = "ott:library-synced:";

type BookContent = { meta: BookMeta; chapters: Chapter[]; pages: BookPage[] };

/**
 * A short, stable summary of what the library copy would show.
 *
 * FNV-1a over the JSON. Not cryptographic and not meant to be: it only has
 * to tell "the same book" from "a changed book".
 */
export function bookFingerprint(book: BookContent): string {
  const text = JSON.stringify([book.meta, book.chapters, book.pages]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}

export function readSyncedFingerprint(bookId: string): string | null {
  try {
    return window.localStorage.getItem(KEY_PREFIX + bookId);
  } catch {
    return null;
  }
}

export function writeSyncedFingerprint(bookId: string, fingerprint: string): void {
  try {
    window.localStorage.setItem(KEY_PREFIX + bookId, fingerprint);
  } catch {
    // Storage refused (private window, full disk). The next visit sends the
    // book once more than it needed to, which is harmless.
  }
}

/**
 * When to send the book next, in milliseconds from `now`, or null for never.
 *
 * `synced` null means this browser has never recorded a send for the book:
 * a book saved to the account before this existed, or one whose record was
 * cleared. It is taken to be in step rather than sent again on sight.
 */
export function nextSyncDelay(args: {
  fingerprint: string;
  synced: string | null;
  lastSentAt: number | null;
  now: number;
}): number | null {
  const { fingerprint, synced, lastSentAt, now } = args;
  if (synced === null || synced === fingerprint) return null;
  const gap = lastSentAt === null ? 0 : SYNC_MIN_GAP_MS - (now - lastSentAt);
  return Math.max(SYNC_IDLE_MS, gap);
}
