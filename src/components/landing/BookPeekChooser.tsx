"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { ScrollBook } from "@/components/landing/ScrollBook";

const REDUCE = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const list = window.matchMedia(REDUCE);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * The scroll story (`ScrollBook`), or for anyone who asked for less motion
 * the book standing still (`still`). The page is served with the story,
 * which almost everyone gets; it is swapped after hydration only for those
 * who asked, and it is below the fold, so nothing they can see moves.
 */
export function BookPeekChooser({ still }: { still: ReactNode }) {
  const reduce = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
  return reduce ? still : <ScrollBook />;
}
