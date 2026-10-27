"use client";

import { ChevronUp, Loader2 } from "lucide-react";
import { createPortal } from "react-dom";

import { friendlyStep, useHardcoverOffer } from "@/components/create/BuySheet";
import { usePrintPrerender } from "@/components/create/usePrintPrerender";
import styles from "@/components/create/warm.module.css";
import { track } from "@/lib/analytics";
import { formatUsd } from "@/lib/pricing";

/**
 * The way to buy, pinned under the book while it is being looked through.
 *
 * The full buy sheet waits for the last page now, so somebody turning pages
 * is never more than one tap from ordering, and never has a price list pushed
 * up over the book they are reading. "Order" is the sheet's own hardcover
 * button — the same `onBuyHardcover`, the same event — and "See options" is
 * the sheet itself, for the PDF, a longer book and the shipping note.
 *
 * This is also what makes the print files ahead (`usePrintPrerender`): it is
 * on screen for as long as the book is open to buy, which the sheet no longer
 * is. While the order is being got ready it says so in place of the price.
 *
 * Above the iPhone's home indicator, and the page under it leaves room for it
 * (`BUY_BAR_ROOM`) so the end of the sheet is never hidden behind it.
 *
 * Put on `<body>` rather than where it is used: the reveal arrives inside an
 * animated wrapper whose transform would make "fixed" mean fixed to that
 * wrapper, and the bar scrolled away with the book. Being outside the flow's
 * section, it carries the warm colours (`styles.warm`) itself.
 */
export function BuyBar({
  onBuyHardcover,
  onSeeOptions,
}: {
  onBuyHardcover: () => void;
  onSeeOptions: () => void;
}) {
  const { summary, chapterCount, placements, preparing, memoriesReady, exportMessage } =
    useHardcoverOffer();
  usePrintPrerender({ enabled: memoriesReady, placements });
  const price = formatUsd(summary.subtotal);
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="region"
      aria-label="Order the book"
      className={`book-editor-field ${styles.warm} fixed inset-x-0 bottom-0 z-40 border-t border-(--ott-line) bg-(--ott-paper)/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgb(138_52_73/0.5)] backdrop-blur-sm`}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          {preparing ? (
            <p role="status" className="flex items-center gap-2 text-sm font-semibold leading-5 text-(--ott-ink)">
              <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-(--ott-rose)" />
              <span className="truncate">{friendlyStep(exportMessage)}</span>
            </p>
          ) : (
            <p className="truncate font-display text-lg leading-6 text-(--ott-ink)">
              Hardcover <span aria-hidden>&middot;</span> {price}
            </p>
          )}
          <button
            type="button"
            onClick={onSeeOptions}
            className="inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-(--ott-ink-soft) underline decoration-(--ott-line) underline-offset-4 hover:text-(--ott-rose-deep)"
          >
            {memoriesReady ? "See options" : "A video is still being prepared"}
            <ChevronUp aria-hidden className="size-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            track("buy_option_chosen", { option: "hardcover", chapters: chapterCount, from: "bar" });
            onBuyHardcover();
          }}
          disabled={preparing || !memoriesReady}
          aria-label={`Order the hardcover, ${price}`}
          className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-(--ott-rose) px-7 text-base font-semibold text-white transition-colors hover:enabled:bg-(--ott-rose-deep) disabled:opacity-70 ${styles.sticker}`}
        >
          {preparing ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          Order
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Room left under the page for the bar, so nothing ends up behind it. */
export const BUY_BAR_ROOM = "pb-28";
