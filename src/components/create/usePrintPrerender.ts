"use client";

import { useEffect } from "react";

import { foregroundRenderRunning } from "@/lib/book/render-activity";
import type { PrintFilesInput } from "@/lib/order/print-files";
import { photoMapOf, useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { VideoMemoryPlacement } from "@/types/video-memory";

/** How long the book must be left alone before its print files are made. */
const QUIET_MS = 4_000;

// pdf-lib and the renderer stay out of the page until a book is printed.
const loadPrintFiles = () => import("@/lib/order/print-files");
let printFiles: Awaited<ReturnType<typeof loadPrintFiles>> | null = null;

/**
 * Whether this device should make the print files before it is asked to.
 *
 * Not where the browser says it is short of memory (`deviceMemory` under
 * 4 GB, Chromium only) or the customer has asked to save data: there the
 * files are made only when the order is placed, as they always were.
 */
function deviceCanPrerender(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4) return false;
  if (nav.connection?.saveData) return false;
  return true;
}

/**
 * Makes the hardcover's print files in the background while the book is
 * open to buy — the reveal, with its buy bar (`BuyBar`) — so that ordering
 * finds them made (`print-files.ts`).
 *
 * Starts once the book has been left alone for a few seconds, and only when
 * nothing else is rendering the book: not while the saved copy or the
 * emailed teaser is being made (those stop it if they start later), and not
 * while the book is being written or ordered. Any change to the book stops
 * the render under way, and it starts again once things are quiet.
 */
export function usePrintPrerender({
  enabled,
  placements,
}: {
  enabled: boolean;
  placements: VideoMemoryPlacement[];
}): void {
  useEffect(() => {
    if (!enabled || !deviceCanPrerender()) return;

    let timer: number | undefined;
    let stopped = false;

    const inputOf = (): PrintFilesInput | null => {
      const state = useOurTailTalesStore.getState();
      if (state.funnelState !== "editing" || state.pages.length === 0) return null;
      return {
        meta: state.meta,
        chapters: state.chapters,
        pages: state.pages,
        chapterCount: state.chapterCount,
        photos: photoMapOf(state.photos),
        placements,
        customCover: state.customCover,
      };
    };

    const waitForQuiet = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void begin(), QUIET_MS);
    };

    const begin = async (): Promise<void> => {
      const state = useOurTailTalesStore.getState();
      const busy =
        document.visibilityState !== "visible" ||
        foregroundRenderRunning() ||
        state.claim?.phase === "saving";
      if (busy) {
        waitForQuiet();
        return;
      }
      const input = inputOf();
      if (!input) return;
      printFiles ??= await loadPrintFiles();
      if (stopped) return;
      printFiles.prerenderPrintFiles(input);
    };

    const unsubscribe = useOurTailTalesStore.subscribe((state, previous) => {
      const bookChanged =
        state.meta !== previous.meta ||
        state.chapters !== previous.chapters ||
        state.pages !== previous.pages ||
        state.photos !== previous.photos ||
        state.chapterCount !== previous.chapterCount ||
        state.customCover !== previous.customCover;
      if (!bookChanged && state.funnelState === previous.funnelState && state.claim === previous.claim) return;
      if (bookChanged && printFiles) {
        // What is being made for the book as it was is of no use now.
        const input = inputOf();
        if (!input || !printFiles.printFilesKnown(input)) printFiles.cancelPrerender();
      }
      waitForQuiet();
    });

    waitForQuiet();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      unsubscribe();
      // Away from the reveal the book may be changed with nothing here to see
      // it, so a render still under way stops. Finished files are kept: the
      // order checks them against the book before it uses them.
      printFiles?.cancelPrerender({ keepFinished: true });
    };
  }, [enabled, placements]);
}
