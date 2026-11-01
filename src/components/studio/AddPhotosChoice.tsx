"use client";

import { ImagePlus, RefreshCw, X } from "lucide-react";
import { useRef, useState } from "react";

import { possessive } from "@/components/create/labels";
import { useDialogA11y } from "@/lib/a11y/useDialog";
import { MAX_REBUILDS_PER_DAY } from "@/lib/book/rebuild-limit";

/**
 * Photographs arriving at a book that is already made, and what to do with
 * them.
 *
 * Dropping them used to start reading them at once and put them in the album,
 * which is not where anybody looking at a finished book expects them to go:
 * the book itself did not change, and nothing said why. So nothing starts
 * until the owner picks — keep the book and put the new photos in the album
 * for placing by hand, or make the whole book again with them in it.
 *
 * Making it again throws away every edit, so that one is asked twice, and the
 * second step says exactly what goes and offers the way out first.
 */
export function AddPhotosChoice({
  count,
  petName,
  onAddToAlbum,
  onRebuild,
  onCancel,
  rebuildsLeft,
  nextRebuildAt,
}: {
  /** How many photographs (and videos) are waiting to be added. */
  count: number;
  petName: string;
  /** Keep the book as it is; the photos join the album. */
  onAddToAlbum: () => void;
  /** Make the whole book again from every photo, new and old. Edits are lost. */
  onRebuild: () => void;
  onCancel: () => void;
  /** How many more times the book may be made again today (`lib/book/rebuild-limit`). */
  rebuildsLeft: number;
  /** When one more becomes available, once none are left. */
  nextRebuildAt: number | null;
}) {
  const [step, setStep] = useState<"choose" | "confirm">("choose");
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { onClose: onCancel });

  const name = petName.trim();
  const book = name ? `${possessive(name)} book` : "your book";
  const photos = `${count.toLocaleString()} new photo${count === 1 ? "" : "s"}`;
  const canRebuild = rebuildsLeft > 0;
  const freesUp =
    nextRebuildAt === null
      ? "tomorrow"
      : `at ${new Date(nextRebuildAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${
          new Date(nextRebuildAt).toDateString() === new Date().toDateString() ? "" : " tomorrow"
        }`;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="addPhotosTitle"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Pointer-only dismissal. The Close button and Escape cover keyboard
          and screen-reader users. */}
      <div
        aria-hidden="true"
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-ink/40 backdrop-blur-sm"
      />

      <div className="relative w-full max-w-lg rounded-2xl border border-page-line bg-white p-6 shadow-book">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close without adding them"
          className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-full text-page-ink-soft hover:bg-ink/5 hover:text-page-ink"
        >
          <X aria-hidden className="size-5" />
        </button>

        {step === "choose" ? (
          <>
            <h2 id="addPhotosTitle" className="pr-10 font-display text-2xl text-page-ink">
              {photos} ready to add
            </h2>
            <p className="mt-2 text-sm leading-6 text-page-ink-soft">
              {name ? `${possessive(name)}` : "Your"} book is already made. How
              should these go in?
            </p>

            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={onAddToAlbum}
                className="flex items-start gap-3 rounded-xl border-2 border-periwinkle bg-periwinkle-wash/40 p-4 text-left transition-colors hover:bg-periwinkle-wash/70"
              >
                <ImagePlus aria-hidden className="mt-0.5 size-5 shrink-0 text-periwinkle-deep" />
                <span>
                  <span className="block text-base font-semibold text-page-ink">
                    Add them to the album
                  </span>
                  <span className="mt-0.5 block text-sm leading-6 text-page-ink-soft">
                    The book and your edits stay exactly as they are. The new
                    photos wait at the front of the photo picker, marked New,
                    ready to place.
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStep("confirm")}
                disabled={!canRebuild}
                aria-describedby={canRebuild ? undefined : "rebuildLimitNote"}
                className="flex items-start gap-3 rounded-xl border border-page-line bg-white p-4 text-left transition-colors enabled:hover:border-periwinkle disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw aria-hidden className="mt-0.5 size-5 shrink-0 text-page-ink-soft" />
                <span>
                  <span className="block text-base font-semibold text-page-ink">
                    Make the book again with them
                  </span>
                  <span className="mt-0.5 block text-sm leading-6 text-page-ink-soft">
                    Every photo, old and new, is sorted into fresh chapters and
                    the story is written again. This erases your edits.
                  </span>
                  {canRebuild ? null : (
                    <span id="rebuildLimitNote" className="mt-1.5 block text-sm font-medium text-periwinkle-deep">
                      It&rsquo;s been made again {MAX_REBUILDS_PER_DAY} times today, the
                      most a day allows. You can make it again {freesUp}.
                    </span>
                  )}
                </span>
              </button>
            </div>

            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-11 items-center text-sm text-page-ink-faint underline decoration-page-line underline-offset-4 hover:text-periwinkle-deep"
              >
                Don&rsquo;t add them
              </button>
            </div>
          </>
        ) : (
          <div role="alert">
            <h2 id="addPhotosTitle" className="pr-10 font-display text-2xl text-page-ink">
              Make {book} again?
            </h2>
            <p className="mt-2 text-sm leading-6 text-page-ink">
              We&rsquo;ll add the {photos} and write a brand new book from the
              whole album. <strong>Every edit you&rsquo;ve made will be erased</strong>{" "}
              &mdash; changed words, layouts, photos you placed or swapped, the
              cover, colours and look, and any cover you uploaded. This cannot
              be undone.
            </p>
            <p className="mt-2 text-sm leading-6 text-page-ink-soft">
              {name ? `${possessive(name)} name` : "Their name"} and what you
              told us at the start are kept, and so is the book&rsquo;s length.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setStep("choose")}
                className="inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white hover:bg-periwinkle-deep"
              >
                Keep my edits
              </button>
              <button
                type="button"
                onClick={onRebuild}
                className="inline-flex min-h-11 items-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
              >
                Erase edits and make it again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
