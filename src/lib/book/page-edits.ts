import type {
  AddedOrnament,
  BookMeta,
  BookPage,
  BookPageKey,
  Chapter,
  ElementEdit,
  PageEdits,
} from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * Where the owner's edits to a page are kept, and the small, pure changes the
 * editor makes to them.
 *
 * The pages that belong to the whole book — title, closing, imprint, the two
 * cover boards — keep theirs on the book (`BookMeta.pageEdits`). A chapter's
 * pages keep theirs on the chapter, the photo pages by page beside
 * `pageLayouts` and `pageNotes`, because pages are rebuilt from chapters on
 * every change and anything written on a page has to live on its chapter to
 * survive that. How the edits are drawn is `lib/book/design/overrides`.
 */

/** Which page a set of edits belongs to. */
export type EditTarget =
  | { kind: "book"; key: BookPageKey }
  | { kind: "opener"; chapterId: string }
  | { kind: "photos"; chapterId: string; pageIndex: number };

/** The target for an interior page, or for one of the cover's boards. */
export function targetFor(page: BookPage | null, surface: "cover" | "back" = "cover"): EditTarget | null {
  if (!page) return { kind: "book", key: surface };
  switch (page.kind) {
    case "title":
    case "closing":
    case "imprint":
      return { kind: "book", key: page.kind };
    case "chapter-opener":
      return page.chapterId ? { kind: "opener", chapterId: page.chapterId } : null;
    case "photos": {
      if (!page.chapterId) return null;
      const index = page.chapterPageIndex ?? Number(/-(\d+)$/.exec(page.id)?.[1] ?? NaN);
      return Number.isInteger(index) ? { kind: "photos", chapterId: page.chapterId, pageIndex: index } : null;
    }
    default:
      return null;
  }
}

export function sameTarget(a: EditTarget | null, b: EditTarget | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function readEdits(target: EditTarget, meta: BookMeta, chapters: readonly Chapter[]): PageEdits | undefined {
  if (target.kind === "book") return meta.pageEdits?.[target.key];
  const chapter = chapters.find((entry) => entry.id === target.chapterId);
  if (!chapter) return undefined;
  if (target.kind === "opener") return chapter.openerEdits;
  return chapter.pageEdits?.[target.pageIndex] ?? undefined;
}

/** The book with one page's edits replaced. Only what changed is a new object. */
export function writeEdits(
  target: EditTarget,
  meta: BookMeta,
  chapters: Chapter[],
  next: PageEdits | undefined,
): { meta: BookMeta; chapters: Chapter[] } {
  const value = cleanEdits(next);
  if (target.kind === "book") {
    const all = { ...(meta.pageEdits ?? {}) };
    if (value) all[target.key] = value;
    else delete all[target.key];
    const nextMeta = { ...meta };
    if (Object.keys(all).length > 0) nextMeta.pageEdits = all;
    else delete nextMeta.pageEdits;
    return { meta: nextMeta, chapters };
  }
  return {
    meta,
    chapters: chapters.map((chapter) => {
      if (chapter.id !== target.chapterId) return chapter;
      if (target.kind === "opener") {
        const nextChapter = { ...chapter };
        if (value) nextChapter.openerEdits = value;
        else delete nextChapter.openerEdits;
        return nextChapter;
      }
      const list = [...(chapter.pageEdits ?? [])];
      while (list.length <= target.pageIndex) list.push(null);
      list[target.pageIndex] = value ?? null;
      return withPageEditsList(chapter, list);
    }),
  };
}

/** A chapter with its photo pages' edits set, trailing empties dropped. */
export function withPageEditsList(chapter: Chapter, list: readonly (PageEdits | null | undefined)[]): Chapter {
  const kept = list.map((entry) => cleanEdits(entry ?? undefined) ?? null);
  while (kept.length > 0 && kept.at(-1) === null) kept.pop();
  const next = { ...chapter };
  if (kept.length > 0) next.pageEdits = kept;
  else delete next.pageEdits;
  return next;
}

/** Edits with nothing empty left in them, or undefined when there is nothing at all. */
export function cleanEdits(edits: PageEdits | undefined): PageEdits | undefined {
  if (!edits) return undefined;
  const elements: Record<string, ElementEdit> = {};
  for (const [id, edit] of Object.entries(edits.elements ?? {})) {
    const clean = cleanElementEdit(edit);
    if (clean) elements[id] = clean;
  }
  const added = (edits.added ?? []).filter(Boolean);
  if (Object.keys(elements).length === 0 && added.length === 0) return undefined;
  return {
    ...(edits.theme ? { theme: edits.theme } : {}),
    ...(Object.keys(elements).length > 0 ? { elements } : {}),
    ...(added.length > 0 ? { added } : {}),
  };
}

function cleanElementEdit(edit: ElementEdit | undefined): ElementEdit | undefined {
  if (!edit) return undefined;
  const out: ElementEdit = {};
  if (edit.dx && Math.abs(edit.dx) > 1e-6) out.dx = round(edit.dx);
  if (edit.dy && Math.abs(edit.dy) > 1e-6) out.dy = round(edit.dy);
  if (edit.scale && Math.abs(edit.scale - 1) > 1e-4) out.scale = round(edit.scale);
  if (edit.rotate && Math.abs(edit.rotate) > 0.05) out.rotate = Math.round(edit.rotate * 10) / 10;
  if (edit.hidden) out.hidden = true;
  if (edit.text && edit.text.some((text) => typeof text === "string")) out.text = edit.text.map((text) => (typeof text === "string" ? text : null));
  if (edit.font) out.font = edit.font;
  if (edit.color) out.color = edit.color;
  if (edit.align) out.align = edit.align;
  if (edit.focus) out.focus = { x: round(edit.focus.x), y: round(edit.focus.y) };
  if (edit.zoom && edit.zoom > 1.001) out.zoom = round(edit.zoom);
  if (edit.photoId && (out.focus || out.zoom)) out.photoId = edit.photoId;
  return Object.keys(out).length > 0 ? out : undefined;
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Edits brought into the theme being edited in: made in another theme, only
 * their words come along (`PageEdits.theme`).
 */
function inTheme(edits: PageEdits | undefined, theme: ThemeId): PageEdits {
  if (!edits) return { theme };
  if (edits.theme && edits.theme !== theme) return { ...(keepWordsOnly(edits) ?? {}), theme };
  return { ...edits, theme };
}

/**
 * One element's edit changed: `patch` merged over what it had, a field set to
 * undefined taken away, and `null` putting the element back as designed.
 */
export function setElementEdit(
  edits: PageEdits | undefined,
  id: string,
  patch: Partial<ElementEdit> | null,
  theme: ThemeId,
): PageEdits | undefined {
  const base = inTheme(edits, theme);
  const elements = { ...(base.elements ?? {}) };
  if (patch === null) delete elements[id];
  else {
    const merged: ElementEdit = { ...(elements[id] ?? {}) };
    for (const [field, value] of Object.entries(patch) as [keyof ElementEdit, unknown][]) {
      if (value === undefined) delete merged[field];
      else (merged as Record<string, unknown>)[field] = value;
    }
    elements[id] = merged;
  }
  return cleanEdits({ ...base, elements });
}

export function addOrnament(edits: PageEdits | undefined, added: AddedOrnament, theme: ThemeId): PageEdits | undefined {
  const base = inTheme(edits, theme);
  return cleanEdits({ ...base, added: [...(base.added ?? []), added] });
}

export function updateAdded(
  edits: PageEdits | undefined,
  id: string,
  patch: Partial<Omit<AddedOrnament, "id">>,
  theme: ThemeId,
): PageEdits | undefined {
  const base = inTheme(edits, theme);
  return cleanEdits({
    ...base,
    added: (base.added ?? []).map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
  });
}

export function removeAdded(edits: PageEdits | undefined, id: string, theme: ThemeId): PageEdits | undefined {
  const base = inTheme(edits, theme);
  return cleanEdits({ ...base, added: (base.added ?? []).filter((entry) => entry.id !== id) });
}

/** Only the words the owner wrote: what survives a change of theme or of layout. */
export function keepWordsOnly(edits: PageEdits | undefined): PageEdits | undefined {
  if (!edits) return undefined;
  const elements: Record<string, ElementEdit> = {};
  for (const [id, edit] of Object.entries(edits.elements ?? {})) {
    if (edit?.text?.some((text) => typeof text === "string")) elements[id] = { text: edit.text };
  }
  return cleanEdits({ ...(edits.theme ? { theme: edits.theme } : {}), elements });
}

/** Every page's edits in the book, through `change`. Returns the same objects where nothing changed. */
export function mapAllEdits(
  meta: BookMeta,
  chapters: Chapter[],
  change: (edits: PageEdits) => PageEdits | undefined,
): { meta: BookMeta; chapters: Chapter[]; changed: boolean } {
  let changed = false;
  const run = (edits: PageEdits | null | undefined): PageEdits | undefined => {
    if (!edits) return undefined;
    const next = cleanEdits(change(edits));
    if (JSON.stringify(next) !== JSON.stringify(cleanEdits(edits))) changed = true;
    return next;
  };

  let nextMeta = meta;
  if (meta.pageEdits) {
    const all: Partial<Record<BookPageKey, PageEdits>> = {};
    for (const [key, edits] of Object.entries(meta.pageEdits) as [BookPageKey, PageEdits][]) {
      const next = run(edits);
      if (next) all[key] = next;
    }
    nextMeta = { ...meta };
    if (Object.keys(all).length > 0) nextMeta.pageEdits = all;
    else delete nextMeta.pageEdits;
  }
  const nextChapters = chapters.map((chapter) => {
    if (!chapter.openerEdits && !chapter.pageEdits) return chapter;
    let next = { ...chapter };
    const opener = run(chapter.openerEdits);
    if (opener) next.openerEdits = opener;
    else delete next.openerEdits;
    next = withPageEditsList(next, (chapter.pageEdits ?? []).map((entry) => run(entry)));
    return next;
  });
  return changed ? { meta: nextMeta, chapters: nextChapters, changed } : { meta, chapters, changed };
}

/** How many pages carry edits of any kind. */
export function editedPageCount(meta: BookMeta, chapters: readonly Chapter[]): number {
  let count = Object.values(meta.pageEdits ?? {}).filter((edits) => cleanEdits(edits)).length;
  for (const chapter of chapters) {
    if (cleanEdits(chapter.openerEdits)) count += 1;
    count += (chapter.pageEdits ?? []).filter((edits) => cleanEdits(edits ?? undefined)).length;
  }
  return count;
}

/** Whether any page's layout edits (positions, faces, stickers — anything but words) were made in another theme. */
export function hasLayoutEditsOutside(meta: BookMeta, chapters: readonly Chapter[], theme: ThemeId): boolean {
  const all: (PageEdits | null | undefined)[] = [
    ...Object.values(meta.pageEdits ?? {}),
    ...chapters.flatMap((chapter) => [chapter.openerEdits, ...(chapter.pageEdits ?? [])]),
  ];
  return all.some((edits) => {
    if (!edits?.theme || edits.theme === theme) return false;
    return JSON.stringify(cleanEdits(edits)) !== JSON.stringify(keepWordsOnly(edits));
  });
}

/** A short id for a sticker the owner adds. */
export function newAddedId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------ where words come from ------------------------------ */

/**
 * Where a paragraph's words are kept, when they are the book's own rather
 * than the page's: a chapter's title, story or date line, a page's note, the
 * closing line, the pet's name. Changing those words changes them there, so
 * the inspector, the page and every other page that prints them agree.
 * Anything else the owner rewrites is kept on the page (`ElementEdit.text`).
 */
export type TextSource =
  | { kind: "chapter"; field: "title" | "blurb" | "dateLabel" }
  | { kind: "note"; slot: number }
  | { kind: "meta"; field: "closingLine" | "petName" };

function same(a: string | null | undefined, b: string | null | undefined): boolean {
  const clean = (text: string) => text.toLowerCase().replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
  return Boolean(a && b) && clean(a!) === clean(b!);
}

export function textSourceFor(
  role: string,
  paragraph: { index: number; text: string },
  book: { meta: BookMeta; chapter?: Chapter; closingLine: string },
): TextSource | null {
  const { meta, chapter } = book;
  const note = /^note-(\d)$/.exec(role);
  if (note && paragraph.index === 0) return { kind: "note", slot: Number(note[1]) };
  // A theme may set a chapter's date, title and story as one block, so each
  // paragraph is matched on its own.
  if (chapter && same(paragraph.text, chapter.title)) return { kind: "chapter", field: "title" };
  if (chapter && same(paragraph.text, chapter.blurb)) return { kind: "chapter", field: "blurb" };
  if (chapter && same(paragraph.text, chapter.dateLabel)) return { kind: "chapter", field: "dateLabel" };
  if (same(paragraph.text, book.closingLine)) return { kind: "meta", field: "closingLine" };
  if (role === "name" && same(paragraph.text, meta.petName)) return { kind: "meta", field: "petName" };
  return null;
}
