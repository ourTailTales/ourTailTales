"use client";

import { useSyncExternalStore } from "react";

import { useOurTailTalesStore, type OurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter } from "@/types/book";

/**
 * Undo and redo for the editor, for as long as the tab is open.
 *
 * Every change the owner makes to the book while it is open for editing is a
 * new book object (`meta`, `chapters`, `pages`) in the store, so the history
 * is those objects, kept by reference: cheap, and it covers every edit the
 * editor has — a moved title, a swapped photograph, a deleted page, a new
 * look — without any of them having to know about it.
 *
 * Changes that arrive together (a word typed, a slider dragged) are one step:
 * anything within `GROUP_MS` of the last change is folded into it. Nothing is
 * recorded outside the editor — writing chapters, restoring a draft — and
 * switching to another book starts a new history.
 */

type Snapshot = {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  chapterCount: number;
};

const LIMIT = 80;
const GROUP_MS = 600;

let past: Snapshot[] = [];
let future: Snapshot[] = [];
let lastAt = 0;
let applying = false;
let installed = false;
const listeners = new Set<() => void>();
let version = 0;

function snapshotOf(state: OurTailTalesStore): Snapshot {
  return { meta: state.meta, chapters: state.chapters, pages: state.pages, chapterCount: state.chapterCount };
}

function changed(a: OurTailTalesStore, b: OurTailTalesStore): boolean {
  return a.meta !== b.meta || a.chapters !== b.chapters || a.pages !== b.pages || a.chapterCount !== b.chapterCount;
}

/**
 * What a change touched: which of the book's fields, which chapters. Only a
 * run of changes to the same thing — letters typed into one title — is
 * folded into one step; a title typed and then a new look are two.
 */
let lastWhat = "";
function signature(state: OurTailTalesStore, previous: OurTailTalesStore): string {
  const meta =
    state.meta === previous.meta
      ? []
      : Object.keys({ ...state.meta, ...previous.meta }).filter(
          (key) => state.meta[key as keyof BookMeta] !== previous.meta[key as keyof BookMeta],
        );
  const chapters =
    state.chapters === previous.chapters
      ? []
      : state.chapters.filter((chapter, index) => chapter !== previous.chapters[index]).map((chapter) => chapter.id);
  return `${meta.sort().join(",")}|${chapters.join(",")}|${state.chapters.length}|${state.chapterCount}`;
}

function emit(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/** Starts recording. Safe to call more than once. */
export function installEditHistory(now: () => number = Date.now): void {
  if (installed) return;
  installed = true;
  useOurTailTalesStore.subscribe((state, previous) => {
    if (applying) return;
    // Another book, or the album being changed underneath the book: a fresh start.
    if (state.localDraftId !== previous.localDraftId || state.photos.length < previous.photos.length) {
      clearEditHistory();
      return;
    }
    if (state.funnelState !== "editing" || previous.funnelState !== "editing") {
      if (state.funnelState !== previous.funnelState && state.funnelState !== "exporting" && previous.funnelState !== "exporting") {
        clearEditHistory();
      }
      return;
    }
    if (!changed(state, previous)) return;
    const at = now();
    const what = signature(state, previous);
    if (at - lastAt > GROUP_MS || what !== lastWhat || past.length === 0) {
      past.push(snapshotOf(previous));
      if (past.length > LIMIT) past.shift();
    }
    lastAt = at;
    lastWhat = what;
    future = [];
    emit();
  });
}

function restore(snapshot: Snapshot): void {
  applying = true;
  try {
    useOurTailTalesStore.setState({
      meta: snapshot.meta,
      chapters: snapshot.chapters,
      pages: snapshot.pages,
      chapterCount: snapshot.chapterCount,
    });
  } finally {
    applying = false;
  }
  lastAt = 0;
  emit();
}

export function undo(): boolean {
  const snapshot = past.pop();
  if (!snapshot) return false;
  future.push(snapshotOf(useOurTailTalesStore.getState()));
  restore(snapshot);
  return true;
}

export function redo(): boolean {
  const snapshot = future.pop();
  if (!snapshot) return false;
  past.push(snapshotOf(useOurTailTalesStore.getState()));
  restore(snapshot);
  return true;
}

/** Ends the current step, so the next change is a step of its own. */
export function breakEditGroup(): void {
  lastAt = 0;
}

export function clearEditHistory(): void {
  if (past.length === 0 && future.length === 0) return;
  past = [];
  future = [];
  lastAt = 0;
  emit();
}

export function canUndo(): boolean {
  return past.length > 0;
}

export function canRedo(): boolean {
  return future.length > 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether there is anything to undo or redo, kept current. */
export function useEditHistory(): { canUndo: boolean; canRedo: boolean } {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { canUndo: past.length > 0, canRedo: future.length > 0 };
}
