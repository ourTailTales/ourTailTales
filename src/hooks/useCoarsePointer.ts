"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(hover: none) and (pointer: coarse)";

function subscribe(onChange: () => void): () => void {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * Whether this is a phone or a tablet: a finger, and nothing to hover with.
 *
 * Wording depends on it. "Drag them in anywhere on this page" and "choose a
 * whole folder" are instructions an iPhone cannot follow — there is no
 * dragging files onto Safari and no folders in Photos — and a customer told to
 * do something their phone cannot do assumes the site is broken, not the
 * sentence. Server-rendered as a desktop, which is the wording that is merely
 * redundant rather than wrong on a phone for the moment before hydration.
 */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/** Whether the visitor asked for less motion. Server-rendered as "yes", the safe side. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia("(prefers-reduced-motion: reduce)");
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
}
