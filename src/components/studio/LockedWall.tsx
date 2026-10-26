"use client";

import { BookHeart, Lock } from "lucide-react";

import { Blossom, HeartSticker, Sprig } from "@/components/create/Florals";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { DRAFT_TTL_DAYS } from "@/lib/drafts/expiry";
import { formatUsd } from "@/lib/pricing";

/**
 * What a signed-out reader meets where the free preview ends.
 *
 * The wall stays — an account is what lets the book live somewhere other
 * than one browser tab — but it used to be the worst-placed thing in the
 * product: a grey card under the filmstrip, off the bottom of a laptop screen,
 * offering one thing (an account) at the exact moment the customer most
 * wanted the other thing (the book). It now sits on the blurred page itself,
 * where their eyes already are, says warmly that the rest is written and
 * waiting, and puts the hardcover right beside the free way in. Ordering does
 * not need an account; reading the rest on screen does.
 */
export function LockedWall({
  petName,
  hiddenPages,
  hiddenChapters,
  onUnlock,
  onOrder,
  price,
  compact = false,
}: {
  petName: string;
  hiddenPages: number;
  hiddenChapters: number;
  onUnlock: () => void;
  /** Straight to the buy sheet, account or not. */
  onOrder?: () => void;
  /** The hardcover's price, said on the button. */
  price?: number;
  /** Laid over the page itself, where room is short. */
  compact?: boolean;
}) {
  const name = petName.trim();
  const chapters =
    hiddenChapters === 1 ? "1 more chapter" : `${hiddenChapters} more chapters`;
  const pages = hiddenPages === 1 ? "1 more page" : `${hiddenPages} more pages`;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[1.75rem] border border-(--ott-line) bg-(--ott-paper)/95 text-center shadow-[0_24px_60px_-30px_rgb(138_52_73/0.55)] backdrop-blur ${
        compact ? "p-4" : "p-6 sm:p-7"
      }`}
    >
      <Sprig className="absolute -left-2 -top-1 size-12 -scale-x-100 opacity-90" />
      <Blossom className="absolute -right-1 -top-1 size-9" />
      <HeartSticker className="absolute bottom-3 right-3 size-6 rotate-12 opacity-80" />

      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--ott-blush-wash) px-3 py-1 text-sm font-semibold text-(--ott-rose-deep)">
        <Lock aria-hidden className="size-3.5" />
        The rest is written and waiting
      </span>

      <h2
        className={`mx-auto mt-3 max-w-sm font-display leading-tight text-(--ott-ink) ${
          compact ? "text-xl" : "text-2xl sm:text-[1.7rem]"
        }`}
      >
        {name ? `There’s so much more of ${possessive(name)} story` : "There’s so much more to the story"}
      </h2>

      <p
        className={`mx-auto mt-2 max-w-sm leading-6 text-(--ott-ink-soft) ${
          compact ? "text-sm" : "text-base"
        }`}
      >
        {/* The photographs never leave this device, so this is the only place
            the book can be edited; the library keeps a copy to read. */}
        {chapters} and {pages}, already written. Make a free account to read every
        page and change anything you like.
      </p>

      <div
        className={`mt-4 flex flex-col gap-2.5 ${
          onOrder ? "sm:flex-row sm:justify-center" : ""
        }`}
      >
        <button
          type="button"
          onClick={onUnlock}
          className={`inline-flex min-h-12 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-(--ott-rose) px-5 text-base font-semibold text-white hover:bg-(--ott-rose-deep) ${styles.sticker}`}
        >
          Read the whole book
        </button>
        {onOrder ? (
          <button
            type="button"
            onClick={onOrder}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 border-(--ott-blush) bg-white px-5 text-base font-semibold text-(--ott-rose-deep) transition-colors hover:border-(--ott-rose)"
          >
            <BookHeart aria-hidden className="size-5" />
            {price !== undefined
              ? compact
                ? `Hardcover · ${formatUsd(price)}`
                : `Order the hardcover — ${formatUsd(price)}`
              : "Order the hardcover"}
          </button>
        ) : null}
      </div>

      <p className="mt-3 text-sm text-(--ott-ink-soft)">
        Free account, just a password. Your preview keeps for {DRAFT_TTL_DAYS} days.
      </p>
    </div>
  );
}
