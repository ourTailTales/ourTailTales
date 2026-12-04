import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  memoryIndexedDb,
  memoryLocks,
  type MemoryIndexedDb,
} from "@/lib/drafts/memory-indexeddb.test-helper";
import type { OurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

// The analytics client starts itself against `window` on import; nothing
// here is about analytics.
vi.mock("@/lib/posthog-client", () => ({ postHogHeaders: () => ({}) }));

/*
 * Each test loads its own copy of the module (and of the asset store it
 * reads photographs from), because the module keeps which book is on screen
 * in module state — exactly as one browser tab does. Loading it twice in one
 * test is two tabs.
 */
type Tab = {
  local: typeof import("@/lib/drafts/local");
  assets: typeof import("@/lib/photo/assetStore");
  client: typeof import("@/lib/video-memory/client");
};

async function openTab(): Promise<Tab> {
  vi.resetModules();
  const [local, assets, client] = await Promise.all([
    import("@/lib/drafts/local"),
    import("@/lib/photo/assetStore"),
    import("@/lib/video-memory/client"),
  ]);
  return { local, assets, client };
}

function installLocalStorage(): Map<string, string> {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  });
  return data;
}

function photo(id: string): PhotoAsset {
  return {
    id,
    fileName: `${id}.jpg`,
    fileSize: 100,
    capturedAt: 1_600_000_000_000,
    dateSource: "exif",
    width: 3000,
    height: 2000,
    orientation: "landscape",
    qualityScore: 0.9,
    dHash: "0".repeat(16),
    fingerprint: id,
    isDuplicate: false,
    usable: true,
    thumbUrl: "",
  };
}

function chapter(id: string, photoIds: string[]): Chapter {
  return {
    id,
    index: 0,
    title: `Chapter ${id}`,
    dateLabel: "2020",
    blurb: "",
    photoIds,
    candidateIds: photoIds,
    heroPhotoId: photoIds[0] ?? null,
    aiStatus: "done",
  } as unknown as Chapter;
}

/** Enough of the store for a save: a pet, its photographs, one chapter. */
function book(
  tab: Tab,
  options: {
    petName: string;
    email: string | null;
    photoIds: string[];
    localDraftId?: string | null;
  },
): OurTailTalesStore {
  for (const id of options.photoIds) {
    tab.assets.putAsset(
      id,
      new File([`original ${id}`], `${id}.jpg`, { type: "image/jpeg" }),
      new Blob([`thumb ${id}`], { type: "image/webp" }),
    );
  }
  return {
    funnelState: "editing",
    photos: options.photoIds.map(photo),
    albumVideos: [],
    progress: { processed: 0, total: 0, phase: "done", failed: 0, startedAt: 0 },
    meta: { petName: options.petName, birthYear: "", deathYear: "", coverPhotoId: null },
    chapterCount: 5,
    chapters: [chapter(`${options.petName}-1`, options.photoIds)],
    pages: [] as BookPage[],
    leadEmail: options.email,
    customCover: null,
    originalBook: null,
    bookExpiresAt: null,
    bookUrl: null,
    claimedAt: null,
    localDraftId: options.localDraftId ?? null,
  } as unknown as OurTailTalesStore;
}

/** A record exactly as the app wrote it before books had keys of their own. */
function addressKeyedRecord(key: string, localDraftId: string, petName: string, photoIds: string[]) {
  return {
    key,
    version: 1,
    localDraftId,
    savedAt: 1_000,
    funnelState: "editing",
    progress: { processed: 0, total: 0, phase: "done", failed: 0, startedAt: 0 },
    meta: { petName, birthYear: "", deathYear: "", coverPhotoId: null },
    chapterCount: 5,
    chapters: [chapter(`${petName}-1`, photoIds)],
    pages: [],
    leadEmail: key.startsWith("email:") ? key.slice(6) : null,
    photos: photoIds.map((id) => {
      const { thumbUrl: _thumbUrl, ...rest } = photo(id);
      void _thumbUrl;
      return rest;
    }),
    videos: [],
  };
}

function photoFile(draftKey: string, id: string) {
  return {
    key: `${draftKey}|${id}`,
    draftKey,
    id,
    file: new File([`original ${id}`], `${id}.jpg`, { type: "image/jpeg" }),
    thumbBlob: new Blob([`thumb ${id}`], { type: "image/webp" }),
  };
}

let idb: MemoryIndexedDb;
let storage: Map<string, string>;

beforeEach(() => {
  idb = memoryIndexedDb();
  vi.stubGlobal("indexedDB", idb.factory);
  vi.stubGlobal("navigator", { locks: memoryLocks() });
  storage = installLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("two books under one address", () => {
  it("keeps the first book, photographs and all, when a second is saved", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const first = await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["a1", "a2"] }),
    );

    // "Create another book": a fresh editor with no address, which is then
    // given the same one.
    expect(await tab.local.restoreLocalDraft(null)).toBeNull();
    const second = await tab.local.persistLocalDraft(
      book(tab, { petName: "Mia", email: "owner@example.com", photoIds: ["b1"] }),
    );

    expect(first?.localDraftId).toBeTruthy();
    expect(second?.localDraftId).toBeTruthy();
    expect(second?.localDraftId).not.toBe(first?.localDraftId);

    const records = idb.rows("drafts");
    expect(records.map((record) => (record.meta as { petName: string }).petName).sort()).toEqual([
      "Mia",
      "Rex",
    ]);
    const files = idb.rows("photos").map((row) => row.id).sort();
    expect(files).toEqual(["a1", "a2", "b1"]);
  });

  it("opens the one worked on last, or the one asked for by id", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const rex = await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["a1"] }),
    );
    await tab.local.restoreLocalDraft(null);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await tab.local.persistLocalDraft(
      book(tab, { petName: "Mia", email: "owner@example.com", photoIds: ["b1"] }),
    );

    const latest = await tab.local.restoreLocalDraft("Owner@Example.com");
    expect(latest?.meta.petName).toBe("Mia");

    const asked = await tab.local.restoreLocalDraft("owner@example.com", rex!.localDraftId);
    expect(asked?.meta.petName).toBe("Rex");
    expect(asked?.photos.map((entry) => entry.id)).toEqual(["a1"]);

    // And it is offered as the other book while Mia is on screen.
    const mia = await tab.local.restoreLocalDraft("owner@example.com");
    const other = await tab.local.findOtherLocalBook("owner@example.com", mia!.localDraftId);
    expect(other?.petName).toBe("Rex");
  });

  it("never hands one address's book to another", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "alice@example.com", photoIds: ["a1"] }),
    );
    expect(await tab.local.restoreLocalDraft("bob@example.com")).toBeNull();
    expect(await tab.local.findOtherLocalBook("bob@example.com", null)).toBeNull();
  });
});

describe("books saved before books had keys of their own", () => {
  it("moves an address-keyed book to its own key without touching its photographs", async () => {
    const tab = await openTab();
    // Opening once creates the stores, as the old version of the app did.
    await tab.local.restoreLocalDraft("nobody@example.com");
    idb.seed("drafts", addressKeyedRecord("email:owner@example.com", "old-book", "Rex", ["p1", "p2"]));
    idb.seed("photos", photoFile("email:owner@example.com", "p1"));
    idb.seed("photos", photoFile("email:owner@example.com", "p2"));
    storage.set(
      "ourtailtales.draft:email:owner@example.com",
      JSON.stringify({ draftId: "server-draft", secret: "s" }),
    );

    const restored = await tab.local.restoreLocalDraft("owner@example.com");
    expect(restored?.localDraftId).toBe("old-book");
    expect(restored?.photos.map((entry) => entry.id)).toEqual(["p1", "p2"]);

    const [record] = idb.rows("drafts");
    expect(record.key).toBe("book:old-book");
    expect(record.emailKey).toBe("email:owner@example.com");
    expect(record.photoKey).toBe("email:owner@example.com");
    expect(idb.rows("photos")).toHaveLength(2);

    // Its server draft went with it, and the address has none left over for
    // the next book to pick up.
    expect(storage.get("ourtailtales.draft:book:old-book")).toContain("server-draft");
    expect(storage.has("ourtailtales.draft:email:owner@example.com")).toBe(false);
    expect(tab.client.loadStoredDraft("owner@example.com")).toEqual({
      draftId: "server-draft",
      secret: "s",
    });
  });

  it("still opens a book whose move was refused, and moves it on its next save", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft("nobody@example.com");
    idb.seed("drafts", addressKeyedRecord("anon", "anon-book", "Pip", ["p1"]));
    idb.seed("photos", photoFile("anon", "p1"));

    idb.failNextWrites(1);
    const restored = await tab.local.restoreLocalDraft(null);
    expect(restored?.meta.petName).toBe("Pip");
    // Refused: everything is exactly where it was.
    expect(idb.rows("drafts").map((record) => record.key)).toEqual(["anon"]);
    expect(idb.rows("photos")).toHaveLength(1);

    const state = book(tab, {
      petName: "Pip",
      email: null,
      photoIds: [],
      localDraftId: "anon-book",
    });
    // The photographs on screen are the ones restored, already in the asset store.
    const saved = await tab.local.persistLocalDraft({
      ...state,
      photos: restored!.photos,
    } as OurTailTalesStore);
    expect(saved?.localDraftId).toBe("anon-book");
    expect(idb.rows("drafts").map((record) => record.key)).toEqual(["book:anon-book"]);
    expect(idb.rows("photos").map((row) => row.key)).toEqual(["anon|p1"]);
  });

  it("does not lose a book when the database refuses every write", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft("nobody@example.com");
    idb.seed("drafts", addressKeyedRecord("email:owner@example.com", "kept", "Rex", ["p1"]));
    idb.seed("photos", photoFile("email:owner@example.com", "p1"));

    idb.failNextWrites(10);
    const restored = await tab.local.restoreLocalDraft("owner@example.com");
    expect(restored?.meta.petName).toBe("Rex");
    await expect(
      tab.local.persistLocalDraft({
        ...book(tab, { petName: "Rex", email: "owner@example.com", photoIds: [] }),
        photos: restored!.photos,
        localDraftId: "kept",
      } as OurTailTalesStore),
    ).rejects.toThrow();
    expect(idb.rows("drafts")).toHaveLength(1);
    expect(idb.rows("photos")).toHaveLength(1);
  });
});

describe("saves that arrive for a book no longer on screen", () => {
  it("drops a save asked for before a different address was opened", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "alice@example.com", photoIds: ["a1"] }),
    );

    // Bob arrives while Alice's last edit is still queued behind his restore.
    const restoring = tab.local.restoreLocalDraft("bob@example.com");
    const late = tab.local.persistLocalDraft(
      book(tab, { petName: "Rex renamed", email: "alice@example.com", photoIds: ["a1"] }),
    );
    expect(await restoring).toBeNull();
    expect(await late).toBeNull();

    const records = idb.rows("drafts");
    expect(records).toHaveLength(1);
    expect((records[0].meta as { petName: string }).petName).toBe("Rex");
  });

  it("drops a save asked for before the book was started over", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const state = book(tab, { petName: "Rex", email: null, photoIds: ["a1"] });
    await tab.local.persistLocalDraft(state);
    const late = tab.local.persistLocalDraft(state);
    await tab.local.clearLocalDraft();
    expect(await late).toBeNull();
    expect(idb.rows("drafts")).toHaveLength(0);
    expect(idb.rows("photos")).toHaveLength(0);
  });
});

describe("one tab writes a book", () => {
  it("refuses saves from a second tab and leaves the first tab's photographs alone", async () => {
    const first = await openTab();
    await first.local.restoreLocalDraft(null);
    const saved = await first.local.persistLocalDraft(
      book(first, { petName: "Rex", email: "owner@example.com", photoIds: ["a1", "a2"] }),
    );

    const second = await openTab();
    const told: string[] = [];
    second.local.onBookOwnershipChange((id, status) => told.push(`${id}:${status}`));
    const restored = await second.local.restoreLocalDraft("owner@example.com");
    expect(restored?.localDraftId).toBe(saved!.localDraftId);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(told).toEqual([`${saved!.localDraftId}:elsewhere`]);
    expect(second.local.bookOwnership(saved!.localDraftId)).toBe("elsewhere");

    // The second tab holds only one of the photographs. Its save used to
    // delete the other from the disk.
    await expect(
      second.local.persistLocalDraft({
        ...book(second, { petName: "Rex", email: "owner@example.com", photoIds: ["a1"] }),
        localDraftId: saved!.localDraftId,
      } as OurTailTalesStore),
    ).rejects.toBeInstanceOf(second.local.BookOpenElsewhereError);
    await second.local.clearLocalDraft();

    expect(idb.rows("drafts")).toHaveLength(1);
    expect(idb.rows("photos").map((row) => row.id).sort()).toEqual(["a1", "a2"]);
  });
});

describe("pickBookRecord", () => {
  it("prefers the book asked for, then the latest, and only for that address", async () => {
    const { local } = await openTab();
    const records = [
      { key: "book:1", localDraftId: "1", savedAt: 10, emailKey: "email:a@x.com", version: 1 as const },
      { key: "book:2", localDraftId: "2", savedAt: 30, emailKey: "email:a@x.com", version: 1 as const },
      { key: "email:a@x.com", localDraftId: "3", savedAt: 20, version: 1 as const },
      { key: "book:4", localDraftId: "4", savedAt: 99, emailKey: "email:b@x.com", version: 1 as const },
    ];
    expect(local.pickBookRecord(records, "email:a@x.com")?.localDraftId).toBe("2");
    expect(local.pickBookRecord(records, "email:a@x.com", "3")?.localDraftId).toBe("3");
    // Somebody else's id falls back to this address's own latest.
    expect(local.pickBookRecord(records, "email:a@x.com", "4")?.localDraftId).toBe("2");
    expect(local.pickBookRecord(records, "anon")).toBeNull();
  });
});

describe("localBookEmail", () => {
  it("names the address a book is filed under, from its id alone", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const state = book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["a1"] });
    await tab.local.persistLocalDraft(state);
    const id = tab.local.getLocalDraftId()!;

    const again = await openTab();
    expect(await again.local.localBookEmail(id)).toBe("owner@example.com");
    expect(await again.local.localBookEmail("not-on-this-device")).toBeUndefined();
    // And opened under that address, the book asked for is the one found.
    expect((await again.local.restoreLocalDraft("owner@example.com", id))?.meta.petName).toBe("Rex");
    expect(await again.local.restoreLocalDraft(null, id)).toBeNull();
  });
});

describe("the owner's page edits", () => {
  it("are saved with the book and come back exactly, through the browser's store and through JSON", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const state = book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["a1", "a2"] });
    const edits = {
      theme: "garden" as const,
      elements: {
        "t:title": { dx: 0.02, dy: -0.01, scale: 1.2, rotate: 4, font: "lora", color: "#123456", align: "left" as const, text: ["Lake days", null] },
        "o:heart": { hidden: true },
        "p:0": { focus: { x: 0.3, y: 0.7 }, zoom: 1.6, photoId: "a1" },
      },
      added: [{ id: "s1", art: "heart", cx: 0.4, cy: 0.6, size: 0.08, rotation: 12, sticker: true }],
    };
    state.meta = {
      ...state.meta,
      closingPhotoId: "a2",
      closingLine: "Good dog.",
      pageEdits: { cover: edits, back: { theme: "garden", elements: { "t:closing": { text: ["Always ours."] } } } },
    };
    state.chapters = [{ ...state.chapters[0]!, openerEdits: edits, pageEdits: [null, edits] }];
    await tab.local.persistLocalDraft(state);

    const again = await openTab();
    const restored = await again.local.restoreLocalDraft("owner@example.com");
    expect(restored?.meta.pageEdits).toEqual(state.meta.pageEdits);
    expect(restored?.meta.closingPhotoId).toBe("a2");
    expect(restored?.chapters[0]?.openerEdits).toEqual(edits);
    expect(restored?.chapters[0]?.pageEdits).toEqual([null, edits]);
    // What the account's copy of the book is sent as.
    expect(JSON.parse(JSON.stringify({ meta: state.meta, chapters: state.chapters }))).toEqual({
      meta: state.meta,
      chapters: state.chapters,
    });
  });
});

describe("a browser that will not store files (Safari's Private Browsing)", () => {
  const ids = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];

  it("saves the book anyway, and a reload brings back every photograph as it was", async () => {
    idb.refuseBlobs();
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const pdf = new Blob(["%PDF preview"], { type: "application/pdf" });

    const saved = await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ids }),
      pdf,
    );

    expect(saved?.localDraftId).toBeTruthy();
    expect(saved?.missingPhotos).toBe(0);
    expect(idb.rows("drafts")).toHaveLength(1);
    expect(idb.rows("photos").map((row) => row.id).sort()).toEqual(ids);

    const again = await openTab();
    const restored = await again.local.restoreLocalDraft("owner@example.com");
    expect(restored?.meta.petName).toBe("Rex");
    expect(restored?.missingPhotos).toBe(0);
    expect(restored?.photos.map((entry) => entry.id).sort()).toEqual(ids);
    const file = again.assets.getFile("p3")!;
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("p3.jpg");
    expect(file.type).toBe("image/jpeg");
    expect(await file.text()).toBe("original p3");
    expect(await again.assets.getThumbBlob("p3")!.text()).toBe("thumb p3");
    expect(await restored!.previewPdf!.text()).toBe("%PDF preview");
    expect(await again.local.getLocalPreviewPdf()!.text()).toBe("%PDF preview");
  });

  it("keeps saving every edit after the first refusal", async () => {
    idb.refuseBlobs();
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    const state = book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ids.slice(0, 2) });
    const first = await tab.local.persistLocalDraft(state);

    const edited = await tab.local.persistLocalDraft({
      ...state,
      meta: { ...state.meta, petName: "Rexy" },
      localDraftId: first!.localDraftId,
    } as OurTailTalesStore);

    expect(edited?.localDraftId).toBe(first?.localDraftId);
    const records = idb.rows("drafts");
    expect(records).toHaveLength(1);
    expect((records[0]!.meta as { petName: string }).petName).toBe("Rexy");
    expect(idb.rows("photos")).toHaveLength(2);
  });

  it("still stores the files themselves in a browser that takes them", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    await tab.local.persistLocalDraft(
      book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["p1"] }),
    );
    expect(idb.rows("photos")[0]!.file).toBeInstanceOf(File);
  });

  it("still fails, and says so, when the refusal is about something else", async () => {
    const tab = await openTab();
    await tab.local.restoreLocalDraft(null);
    idb.failNextWrites(10);
    await expect(
      tab.local.persistLocalDraft(
        book(tab, { petName: "Rex", email: "owner@example.com", photoIds: ["p1"] }),
      ),
    ).rejects.toThrow();
    expect(idb.rows("drafts")).toHaveLength(0);
  });
});
