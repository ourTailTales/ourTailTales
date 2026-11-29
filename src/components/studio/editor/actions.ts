"use client";

import { useEditor, type EditSurface } from "@/components/studio/editor/surface";
import { track } from "@/lib/analytics";
import { closingLineOf } from "@/lib/book/design/common";
import { boxPolygon, polygonsTouch } from "@/lib/book/design/geometry";
import { paragraphLabel, type EditedPage, type KitPiece, type PageElement } from "@/lib/book/design/overrides";
import {
  addOrnament,
  newAddedId,
  removeAdded,
  setElementEdit,
  textSourceFor,
  updateAdded,
  type TextSource,
} from "@/lib/book/page-edits";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { ElementEdit, PageEdits } from "@/types/book";

/**
 * What the editor's controls do to the book: each one a single change to
 * the store, so each is one step of undo.
 */

const store = () => useOurTailTalesStore.getState();

/** The move, size and turn an element is drawn with now. */
export function geometryOf(surface: EditSurface, element: PageElement): { dx: number; dy: number; scale: number; rotate: number } {
  const effective = surface.edited.effective[element.id];
  const edit = surface.edits?.elements?.[element.id];
  return {
    dx: effective?.dx ?? edit?.dx ?? 0,
    dy: effective?.dy ?? edit?.dy ?? 0,
    scale: effective?.scale ?? edit?.scale ?? 1,
    rotate: effective?.rotate ?? edit?.rotate ?? 0,
  };
}

/** A drag, stretch, turn or reframe, written once, as it was drawn. */
export function commitGeometry(surface: EditSurface, id: string, result: EditedPage, transient: PageEdits | undefined): void {
  const effective = result.effective[id];
  if (id.startsWith("a:")) {
    const record = transient?.added?.find((entry) => `a:${entry.id}` === id);
    if (!record) return;
    const fixed = {
      cx: record.cx + (effective?.dx ?? 0),
      cy: record.cy + (effective?.dy ?? 0),
      size: record.size * (effective?.scale ?? 1),
      rotation: record.rotation,
      // Where it is on the page as drawn now (`AddedOrnament.placedScale`).
      placedScale: result.contentScale,
    };
    store().editPage(surface.target, (edits, theme) => updateAdded(edits, record.id, fixed, theme));
    track("element_edited", { kind: "sticker", how: "gesture" });
    return;
  }
  const edit = transient?.elements?.[id];
  if (edit?.focus || edit?.zoom) {
    store().editPage(surface.target, (edits, theme) =>
      setElementEdit(edits, id, { focus: edit.focus, zoom: edit.zoom, photoId: edit.photoId }, theme),
    );
    track("element_edited", { kind: "photo", how: "crop" });
    return;
  }
  const patch = effective ?? { dx: edit?.dx, dy: edit?.dy, scale: edit?.scale, rotate: edit?.rotate };
  store().editPage(surface.target, (edits, theme) => setElementEdit(edits, id, patch, theme));
  track("element_edited", { kind: id.slice(0, 1), how: "gesture" });
}

/** Moved, grown or turned by a step: the arrow keys, and the toolbar's buttons. */
export function adjustElement(
  surface: EditSurface,
  element: PageElement,
  change: { dx?: number; dy?: number; factor?: number; turn?: number },
): void {
  const { dx = 0, dy = 0, factor = 1, turn = 0 } = change;
  if (element.added) {
    const record = surface.edits?.added?.find((entry) => `a:${entry.id}` === element.id);
    if (!record) return;
    store().editPage(surface.target, (edits, theme) =>
      updateAdded(
        edits,
        record.id,
        {
          cx: element.box.cx + dx,
          cy: element.box.cy + dy,
          size: Math.min(0.9, Math.max(0.02, element.box.w * factor)),
          rotation: record.rotation + turn,
          placedScale: surface.edited.contentScale,
        },
        theme,
      ),
    );
    return;
  }
  const now = geometryOf(surface, element);
  store().editPage(surface.target, (edits, theme) =>
    setElementEdit(edits, element.id, { dx: now.dx + dx, dy: now.dy + dy, scale: now.scale * factor, rotate: now.rotate + turn }, theme),
  );
}

/** A photograph's crop, zoomed. */
export function zoomPhoto(surface: EditSurface, element: PageElement, zoom: number): void {
  const print = surface.edited.design.prints[element.ref.index];
  if (!print?.photoId) return;
  const focus = print.focus ?? { x: 0.5, y: 0.5 };
  store().editPage(surface.target, (edits, theme) =>
    setElementEdit(edits, element.id, { focus, zoom: Math.min(4, Math.max(1, zoom)), photoId: print.photoId }, theme),
  );
}

export function resetCrop(surface: EditSurface, element: PageElement): void {
  store().editPage(surface.target, (edits, theme) =>
    setElementEdit(edits, element.id, { focus: undefined, zoom: undefined, photoId: undefined }, theme),
  );
}

/** An element's look as the theme drew it, wherever it was moved: its words stay. */
export function resetElement(surface: EditSurface, element: PageElement): void {
  if (element.added) return;
  const words = surface.edits?.elements?.[element.id]?.text;
  store().editPage(surface.target, (edits, theme) => setElementEdit(edits, element.id, words ? { ...wipe(), text: words } : null, theme));
  useEditor.getState().announce(`${element.label} is back as the design had it.`);
  track("element_edited", { kind: element.kind, how: "reset" });
}

function wipe(): Partial<ElementEdit> {
  return { dx: undefined, dy: undefined, scale: undefined, rotate: undefined, hidden: undefined, font: undefined, color: undefined, align: undefined, focus: undefined, zoom: undefined, photoId: undefined };
}

/** Off the page: a photograph back to the album, a sticker the owner added gone, anything else hidden. */
export function removeElement(surface: EditSurface, element: PageElement): void {
  const editor = useEditor.getState();
  if (element.kind === "photo") {
    const page = surface.page;
    if (!element.photoId || !page?.chapterId || (page.kind !== "photos" && page.kind !== "chapter-opener")) {
      editor.announce("This photo can be swapped but not taken off this page.");
      return;
    }
    store().removePhotoFromPage(page.chapterId, element.photoId);
    track("photo_removed_from_page", { page: page.kind });
  } else if (element.added) {
    store().editPage(surface.target, (edits, theme) => removeAdded(edits, element.id.slice(2), theme));
  } else {
    store().editPage(surface.target, (edits, theme) => setElementEdit(edits, element.id, { hidden: true }, theme));
  }
  editor.select(surface.slideKey, null);
  editor.announce(`${element.label} removed. Undo puts it back.`);
  track("element_edited", { kind: element.kind, how: "remove" });
}

/** Something taken off the page, put back where it was. */
export function restoreElement(surface: EditSurface, id: string): void {
  store().editPage(surface.target, (edits, theme) => setElementEdit(edits, id, { hidden: undefined }, theme));
}

/** The words' face, colour or alignment. */
export function styleWords(surface: EditSurface, element: PageElement, patch: Pick<ElementEdit, "font" | "color" | "align">): void {
  store().editPage(surface.target, (edits, theme) => setElementEdit(edits, element.id, patch, theme));
  track("element_edited", { kind: "text", how: Object.keys(patch)[0] ?? "style" });
}

/** Where a paragraph's words come from, and what they say now. */
export function paragraphsOf(
  surface: EditSurface,
  element: PageElement,
): { index: number; text: string; source: TextSource | null; uppercase: boolean; label: string | null }[] {
  const index = element.origin?.index ?? element.ref.index;
  const block = surface.base.texts[index];
  if (!block) return [];
  const meta = store().meta;
  const edit = surface.edits?.elements?.[element.id];
  return block.paragraphs.map((paragraph, at) => {
    const source = textSourceFor(element.role, { index: at, text: paragraph.text }, { meta, chapter: surface.chapter, closingLine: closingLineOf(meta) });
    const own = edit?.text?.[at];
    return {
      index: at,
      text: typeof own === "string" ? own : source?.kind === "note" ? (surface.page?.notes?.[source.slot] ?? paragraph.text) : paragraph.text,
      source,
      uppercase: Boolean(paragraph.uppercase),
      label: paragraphLabel(paragraph.text, surface.args),
    };
  });
}

/** New words for one paragraph: written where the book keeps them, or kept on the page. */
export function setWords(surface: EditSurface, element: PageElement, paragraph: { index: number; source: TextSource | null }, text: string): void {
  const state = store();
  const source = paragraph.source;
  if (source?.kind === "chapter" && surface.chapter) {
    const limit = source.field === "blurb" ? 1200 : source.field === "title" ? 90 : 60;
    state.updateChapterText(surface.chapter.id, { [source.field]: text.slice(0, limit) });
    return;
  }
  if (source?.kind === "note" && surface.target.kind === "photos") {
    state.setPageNote(surface.target.chapterId, surface.target.pageIndex, source.slot, text);
    return;
  }
  if (source?.kind === "meta") {
    state.setMeta(source.field === "petName" ? { petName: text.slice(0, 60) } : { closingLine: text.slice(0, 160) });
    return;
  }
  state.editPage(surface.target, (edits, theme) => {
    const current = edits?.elements?.[element.id]?.text ?? [];
    const next = [...current];
    while (next.length <= paragraph.index) next.push(null);
    next[paragraph.index] = text.slice(0, 600);
    return setElementEdit(edits, element.id, { text: next }, theme);
  });
}

/**
 * A sticker from the theme's kit, put somewhere it covers nothing — or, on
 * a full page, in the middle — and selected, ready to move.
 */
export function addSticker(surface: EditSurface, piece: KitPiece): string {
  const blocks = surface.edited.elements.filter((element) => !element.bleed).map((element) => element.polygon);
  const size = piece.size;
  let spot = { cx: 0.5, cy: 0.5 };
  search: for (const cy of [0.18, 0.82, 0.5, 0.3, 0.7]) {
    for (const cx of [0.2, 0.8, 0.5, 0.35, 0.65]) {
      const footprint = boxPolygon({ cx, cy, w: size, h: size, rotation: 0 });
      if (!blocks.some((polygon) => polygonsTouch(footprint, polygon, 0.01))) {
        spot = { cx, cy };
        break search;
      }
    }
  }
  const id = newAddedId();
  store().editPage(surface.target, (edits, theme) =>
    addOrnament(
      edits,
      {
        id,
        art: piece.art,
        ...spot,
        size,
        rotation: 0,
        ...(piece.sticker ? { sticker: true } : {}),
        placedScale: surface.edited.contentScale,
      },
      theme,
    ),
  );
  useEditor.getState().select(surface.slideKey, `a:${id}`);
  useEditor.getState().announce(`${piece.label} added. Drag it where you want it.`);
  track("sticker_added", { art: piece.art });
  return `a:${id}`;
}

/** The page back to its design. */
export function resetPage(surface: EditSurface): void {
  store().resetPageEdits(surface.target);
  useEditor.getState().clear();
  useEditor.getState().announce("This page is back to its design.");
  track("page_edits_reset", { scope: "page" });
}
