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
  // Without WebGL2 the 3D book cannot be drawn: the still one instead.
  const reduce = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCE).matches || !canDraw3D(),
    () => false,
  );
  return reduce ? still : <ScrollBook fallback={still} />;
}

let webgl: boolean | null = null;
/** Whether this browser can draw the 3D book (WebGL2), asked once. */
function canDraw3D(): boolean {
  if (webgl === null) {
    try {
      webgl = Boolean(document.createElement("canvas").getContext("webgl2"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
