import { describe, expect, it } from "vitest";

import { THEMES } from "@/components/landing/designs";
import { isThemeId } from "@/lib/book/design/theme";
import {
  START_PRESET_TTL_MS,
  createPath,
  hasStartPresetParams,
  isNewBook,
  parseStartPreset,
  presetPatch,
  stashStartPreset,
  takeStartPreset,
} from "@/lib/book/startPreset";
import type { BookMeta } from "@/types/book";

const params = (query: string) => new URLSearchParams(query);

/** sessionStorage, in memory. */
function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const emptyMeta: BookMeta = { petName: "", birthYear: "", deathYear: "", coverPhotoId: null };

describe("a link that presets a new book", () => {
  it("builds the create path with the design and the kind of pet", () => {
    expect(createPath()).toBe("/create");
    expect(createPath({ design: "meadow" })).toBe("/create?design=meadow");
    expect(createPath({ design: "cafe", species: "cat" })).toBe("/create?design=cafe&species=cat");
  });

  it("reads a known design and kind of pet, in any case", () => {
    expect(parseStartPreset(params("design=forgetmenot"))).toEqual({ design: "forgetmenot" });
    expect(parseStartPreset(params("design=%20Meadow%20&species=CAT"))).toEqual({ design: "meadow", species: "cat" });
    expect(parseStartPreset(params("species=dog"))).toEqual({ species: "dog" });
  });

  it("ignores values it does not know", () => {
    expect(parseStartPreset(params(""))).toBeNull();
    expect(parseStartPreset(params("design=scrapbook"))).toBeNull();
    expect(parseStartPreset(params("design=&species=rabbit"))).toBeNull();
    expect(parseStartPreset(params("design=__proto__&species=cat"))).toEqual({ species: "cat" });
    // Present but unusable still counts as something to take off the address.
    expect(hasStartPresetParams(params("design=nope"))).toBe(true);
    expect(hasStartPresetParams(params("email=a@b.co"))).toBe(false);
  });

  it("knows every design the landing pages show", () => {
    for (const theme of THEMES) expect(isThemeId(theme.id), theme.id).toBe(true);
  });

  it("counts only an empty, unsaved book as new", () => {
    expect(isNewBook({ photos: [], chapters: [], localDraftId: null })).toBe(true);
    expect(isNewBook({ photos: [{}], chapters: [], localDraftId: null })).toBe(false);
    expect(isNewBook({ photos: [], chapters: [{}], localDraftId: null })).toBe(false);
    expect(isNewBook({ photos: [], chapters: [], localDraftId: "book-1" })).toBe(false);
  });

  it("pins the design and the kind of pet on a book that has neither", () => {
    expect(presetPatch(emptyMeta, { design: "meadow", species: "cat" })).toEqual({ themeId: "meadow", species: "cat" });
  });

  it("never replaces a design or a kind of pet already chosen", () => {
    expect(presetPatch({ ...emptyMeta, themeId: "garden" }, { design: "meadow" })).toBeNull();
    expect(presetPatch({ ...emptyMeta, species: "rabbit" }, { species: "cat" })).toBeNull();
    expect(presetPatch({ ...emptyMeta, themeId: "garden" }, { design: "meadow", species: "cat" })).toEqual({ species: "cat" });
    // A book in one of the old designs has its look already.
    expect(presetPatch({ ...emptyMeta, designId: "vintage" }, { design: "meadow" })).toBeNull();
  });

  it("keeps the preset for the visit and hands it over once", () => {
    const storage = memoryStorage();
    stashStartPreset({ design: "dreams", species: "cat" }, 1_000, storage);
    expect(takeStartPreset(2_000, storage)).toEqual({ design: "dreams", species: "cat" });
    expect(takeStartPreset(3_000, storage)).toBeNull();
  });

  it("a newer link replaces the one kept before", () => {
    const storage = memoryStorage();
    stashStartPreset({ design: "dreams" }, 1_000, storage);
    stashStartPreset({ design: "treats" }, 2_000, storage);
    expect(takeStartPreset(3_000, storage)).toEqual({ design: "treats" });
  });

  it("drops a stale, tampered or unreadable preset", () => {
    const storage = memoryStorage();
    stashStartPreset({ design: "dreams" }, 0, storage);
    expect(takeStartPreset(START_PRESET_TTL_MS + 1, storage)).toBeNull();
    expect(storage.items.size).toBe(0);

    storage.setItem("ott.startPreset", JSON.stringify({ design: "nope", at: 5 }));
    expect(takeStartPreset(10, storage)).toBeNull();
    storage.setItem("ott.startPreset", "{not json");
    expect(takeStartPreset(10, storage)).toBeNull();
    storage.setItem("ott.startPreset", JSON.stringify({ design: "meadow" }));
    expect(takeStartPreset(10, storage)).toBeNull();
  });

  it("works without storage at all", () => {
    expect(() => stashStartPreset({ design: "meadow" }, 0, null)).not.toThrow();
    expect(takeStartPreset(0, null)).toBeNull();
    const refusing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(() => stashStartPreset({ design: "meadow" }, 0, refusing)).not.toThrow();
    expect(takeStartPreset(0, refusing)).toBeNull();
  });
});
