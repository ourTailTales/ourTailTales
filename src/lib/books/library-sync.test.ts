import { describe, expect, it } from "vitest";

import {
  SYNC_IDLE_MS,
  SYNC_MIN_GAP_MS,
  bookFingerprint,
  nextSyncDelay,
} from "@/lib/books/library-sync";
import type { BookMeta, Chapter } from "@/types/book";

const meta: BookMeta = { petName: "Maple", birthYear: "", deathYear: "", coverPhotoId: "p1" };
const chapter = { id: "chapter-1", title: "Starting Out Small" } as Chapter;

describe("the library copy's fingerprint", () => {
  it("is the same for the same book", () => {
    const book = { meta, chapters: [chapter], pages: [] };
    expect(bookFingerprint(book)).toBe(bookFingerprint(structuredClone(book)));
  });

  it("changes with a word, a setting or a page", () => {
    const base = bookFingerprint({ meta, chapters: [chapter], pages: [] });
    expect(bookFingerprint({ meta, chapters: [{ ...chapter, title: "Starting Out Big" }], pages: [] })).not.toBe(base);
    expect(bookFingerprint({ meta: { ...meta, paletteIndex: 1 }, chapters: [chapter], pages: [] })).not.toBe(base);
  });
});

describe("when the library copy is sent", () => {
  const now = 1_000_000_000;

  it("never for a book the library already has", () => {
    expect(nextSyncDelay({ fingerprint: "a", synced: "a", lastSentAt: null, now })).toBeNull();
  });

  it("never for a book this browser has no record for", () => {
    expect(nextSyncDelay({ fingerprint: "a", synced: null, lastSentAt: null, now })).toBeNull();
  });

  it("once the editing has settled", () => {
    expect(nextSyncDelay({ fingerprint: "b", synced: "a", lastSentAt: null, now })).toBe(SYNC_IDLE_MS);
  });

  it("not sooner than the gap after the last send", () => {
    const lastSentAt = now - 10_000;
    expect(nextSyncDelay({ fingerprint: "b", synced: "a", lastSentAt, now })).toBe(SYNC_MIN_GAP_MS - 10_000);
  });
});
