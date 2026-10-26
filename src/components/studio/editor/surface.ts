"use client";

import { create } from "zustand";

import { designBasePage, designContext } from "@/lib/book/design";
import { baseBackCover, baseFrontCover, coverContext, editArgs } from "@/lib/book/design/cover";
import { applyEdits, pageEditsOf, type EditArgs, type EditedPage, type EditSpace, type PageElement } from "@/lib/book/design/overrides";
import type { DesignContext, PageDesign } from "@/lib/book/design/primitives";
import { BLEED_INCHES, PAGE_INCHES, TRIM_INCHES } from "@/lib/book/layouts";
import { readEdits, targetFor, type EditTarget } from "@/lib/book/page-edits";
import type { StudioSlide } from "@/lib/book/studio";
import type { BookMeta, BookPage, Chapter, PageEdits } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { ThemeId } from "@/types/theme";

/**
 * One page as the editor sees it: where its edits are kept, the design its
 * theme drew, and the page with the owner's edits on it (`design/overrides`).
 * Built from the same data the page itself is drawn from, so what the editor
 * selects is exactly what is on the page.
 */
export type EditSurface = {
  slideKey: string;
  target: EditTarget;
  space: EditSpace;
  context: DesignContext;
  theme: ThemeId;
  args: EditArgs;
  /** The page as its theme drew it. */
  base: PageDesign;
  edits: PageEdits | undefined;
  edited: EditedPage;
  page: BookPage | null;
  chapter: Chapter | undefined;
};

export function buildSurface(
  slide: StudioSlide,
  meta: BookMeta,
  chapters: Chapter[],
  photos: Map<string, PhotoAsset>,
): EditSurface | null {
  const page = slide.page;
  if (page) {
    const target = targetFor(page);
    if (!target) return null;
    const chapter = chapters.find((entry) => entry.id === page.chapterId);
    const context = designContext({ meta, chapter, chapters, photos });
    const theme = context.theme!;
    const base = designBasePage(page, context);
    const args: EditArgs = { page, context, theme, space: "page" };
    const edits = pageEditsOf(page, context);
    return { slideKey: slide.key, target, space: "page", context, theme, args, base, edits, edited: applyEdits(base, edits, args), page, chapter };
  }
  const surface = slide.surface === "back" ? "back" : "cover";
  const context = coverContext({ meta, chapters, photos });
  const base = surface === "back" ? baseBackCover(context) : baseFrontCover(context);
  // A cover in one of the editor's own styles is set from the cover panel, not here.
  if (!base) return null;
  const args = editArgs(surface, context);
  const target: EditTarget = { kind: "book", key: surface };
  const edits = readEdits(target, meta, chapters);
  return { slideKey: slide.key, target, space: "cover", context, theme: args.theme, args, base, edits, edited: applyEdits(base, edits, args), page: null, chapter: undefined };
}

/** The page with some other edits on it: what a drag in progress looks like. */
export function previewOf(surface: EditSurface, edits: PageEdits | undefined): EditedPage {
  return applyEdits(surface.base, edits, surface.args);
}

/* ------------------------------ where things are on screen ------------------------------ */

/**
 * The square the reader sees is the trim, not the design's own square: an
 * interior page is laid out on its bleed, a cover board on its trim.
 */
export function frameOf(space: EditSpace): { offset: number; scale: number } {
  return space === "page"
    ? { offset: BLEED_INCHES / PAGE_INCHES, scale: PAGE_INCHES / TRIM_INCHES }
    : { offset: 0, scale: 1 };
}

/** A design coordinate as a share (0..1) of the square on screen. */
export function toView(value: number, space: EditSpace): number {
  const { offset, scale } = frameOf(space);
  return (value - offset) * scale;
}

/** A share of the square on screen as a design coordinate. */
export function fromView(value: number, space: EditSpace): number {
  const { offset, scale } = frameOf(space);
  return value / scale + offset;
}

/** A length in the design as a share of the square on screen. */
export function sizeToView(value: number, space: EditSpace): number {
  return value * frameOf(space).scale;
}

/** An element's box on screen, in percent of the page square. */
export function viewBox(element: Pick<PageElement, "box">, space: EditSpace): { left: number; top: number; width: number; height: number; rotation: number } {
  const { box } = element;
  return {
    left: toView(box.cx, space) * 100,
    top: toView(box.cy, space) * 100,
    width: sizeToView(box.w, space) * 100,
    height: sizeToView(box.h, space) * 100,
    rotation: box.rotation ?? 0,
  };
}

/** How far up and down the page an element reaches on screen, in percent, turned and all. */
export function viewExtent(element: Pick<PageElement, "polygon">, space: EditSpace): { top: number; bottom: number; left: number; right: number } {
  const ys = element.polygon.map((point) => toView(point[1], space) * 100);
  const xs = element.polygon.map((point) => toView(point[0], space) * 100);
  return { top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs), right: Math.max(...xs) };
}

/* ------------------------------ what is selected ------------------------------ */

export type EditorPanel = "none" | "words" | "font" | "color" | "adjust" | "stickers" | "removed";

type EditorState = {
  /** Which page the selection is on: a selection never outlives turning the page. */
  slideKey: string | null;
  selected: string | null;
  panel: EditorPanel;
  /** A drag, resize, turn or pinch is in progress: the toolbar keeps out of the way. */
  gesture: boolean;
  /** What a screen reader hears after an action. */
  announcement: string;
  select: (slideKey: string, id: string | null) => void;
  setPanel: (panel: EditorPanel) => void;
  setGesture: (gesture: boolean) => void;
  announce: (message: string) => void;
  clear: () => void;
};

export const useEditor = create<EditorState>((set) => ({
  slideKey: null,
  selected: null,
  panel: "none",
  gesture: false,
  announcement: "",
  select: (slideKey, id) =>
    set((state) => ({
      slideKey,
      selected: id,
      panel: state.selected === id && state.slideKey === slideKey ? state.panel : state.panel === "stickers" ? "stickers" : "none",
    })),
  setPanel: (panel) => set({ panel }),
  setGesture: (gesture) => set({ gesture }),
  announce: (announcement) => set({ announcement }),
  clear: () => set({ selected: null, panel: "none", gesture: false }),
}));

/** The selected element on this surface, if it is still on the page. */
export function selectedElement(surface: EditSurface | null, slideKey: string | null, id: string | null): PageElement | null {
  if (!surface || !id || slideKey !== surface.slideKey) return null;
  return surface.edited.elements.find((element) => element.id === id) ?? null;
}
