import { isThemeId, themeSettled } from "@/lib/book/design/theme";
import type { BookMeta } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * A book started from a link that already says how it should look.
 *
 * The search pages' buttons open `/create?design=meadow` (and, on the pages
 * for one kind of pet, `&species=cat`), so a visitor who fell for Wildflower
 * Meadow on the cat memorial page finds it already chosen. The design is
 * pinned as the owner's own pick, the same state as choosing it in the
 * ThemePicker, so the book's suggestion never replaces it.
 *
 * Only a new book takes it. The link is read on arrival and kept for the
 * visit (`stashStartPreset`), because the book it is for does not exist yet:
 * the restore runs first, and the visitor may be shown a book they already
 * had. It is applied once, the first time the editor holds a new, empty book
 * (`isNewBook`), and then forgotten (`takeStartPreset`). A book being resumed
 * (a draft, a library book, `?book=`) is never touched.
 */

export const DESIGN_PARAM = "design";
export const SPECIES_PARAM = "species";

/** The kinds of pet the start card has a sticker for. */
export type PresetSpecies = "dog" | "cat";

export type StartPreset = { design?: ThemeId; species?: PresetSpecies };

/** How long a preset is kept for a book not yet started: one visit, not the next one. */
export const START_PRESET_TTL_MS = 2 * 60 * 60 * 1000;

const STASH_KEY = "ott.startPreset";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The create page, with the design (and the kind of pet) a new book starts in. */
export function createPath(preset: StartPreset = {}): string {
  const query = new URLSearchParams();
  if (preset.design) query.set(DESIGN_PARAM, preset.design);
  if (preset.species) query.set(SPECIES_PARAM, preset.species);
  const search = query.toString();
  return search ? `/create?${search}` : "/create";
}

function parseDesign(value: unknown): ThemeId | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim().toLowerCase();
  return isThemeId(id) ? id : undefined;
}

function parseSpecies(value: unknown): PresetSpecies | undefined {
  if (typeof value !== "string") return undefined;
  const kind = value.trim().toLowerCase();
  return kind === "dog" || kind === "cat" ? kind : undefined;
}

/** What a link asks a new book to start with. Unknown values are ignored; nothing usable is null. */
export function parseStartPreset(params: { get(name: string): string | null }): StartPreset | null {
  const design = parseDesign(params.get(DESIGN_PARAM));
  const species = parseSpecies(params.get(SPECIES_PARAM));
  if (!design && !species) return null;
  return { ...(design ? { design } : {}), ...(species ? { species } : {}) };
}

/** Whether the link carries a preset at all, valid or not, so it can be taken off the address. */
export function hasStartPresetParams(params: { has(name: string): boolean }): boolean {
  return params.has(DESIGN_PARAM) || params.has(SPECIES_PARAM);
}

/** A book with nothing in it yet: no photographs, no chapters, never saved. */
export function isNewBook(book: {
  photos: readonly unknown[];
  chapters: readonly unknown[];
  localDraftId: string | null;
}): boolean {
  return book.photos.length === 0 && book.chapters.length === 0 && !book.localDraftId;
}

/**
 * What the preset changes on a new book: the design unless one is already
 * chosen, and the kind of pet unless one is already given. Null when it
 * changes nothing.
 */
export function presetPatch(
  meta: Pick<BookMeta, "themeId" | "designId" | "species">,
  preset: StartPreset,
): { themeId?: ThemeId; species?: PresetSpecies } | null {
  const patch: { themeId?: ThemeId; species?: PresetSpecies } = {};
  if (preset.design && !themeSettled(meta)) patch.themeId = preset.design;
  if (preset.species && !meta.species?.trim()) patch.species = preset.species;
  return patch.themeId || patch.species ? patch : null;
}

function sessionStore(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Keeps the preset for the new book this visit starts. Replaces any kept before. */
export function stashStartPreset(
  preset: StartPreset,
  now = Date.now(),
  storage: StorageLike | null = sessionStore(),
): void {
  try {
    storage?.setItem(STASH_KEY, JSON.stringify({ ...preset, at: now }));
  } catch {
    // A full or blocked store only means the design is not preselected.
  }
}

/** The kept preset, once: it is forgotten as it is read. Stale or malformed is null. */
export function takeStartPreset(
  now = Date.now(),
  storage: StorageLike | null = sessionStore(),
): StartPreset | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(STASH_KEY) ?? null;
    if (raw !== null) storage?.removeItem(STASH_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let kept: unknown;
  try {
    kept = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!kept || typeof kept !== "object") return null;
  const { design, species, at } = kept as Record<string, unknown>;
  if (typeof at !== "number" || now - at > START_PRESET_TTL_MS || at > now + 60_000) return null;
  const preset: StartPreset = {};
  const id = parseDesign(design);
  const kind = parseSpecies(species);
  if (id) preset.design = id;
  if (kind) preset.species = kind;
  return preset.design || preset.species ? preset : null;
}
