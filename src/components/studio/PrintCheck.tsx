"use client";

import { useRef } from "react";
import { X } from "lucide-react";

import { useDialogA11y } from "@/lib/a11y/useDialog";

/**
 * What checking the print files found, before anybody is sent to pay.
 *
 * `problem` is a book that cannot go to the printer as it is — a photograph
 * missing from this browser, a font that would not embed — and nothing has
 * been ordered. `soft` is a book that can, with a few photographs smaller
 * than print wants; that is the customer's call, so it is asked, not decided.
 *
 * Both used to be invisible. The print render found low-resolution pages and
 * wrote them to the console, and the customer learned which ones when the
 * hardcover arrived.
 */
export type PrintCheckState =
  | { kind: "problem"; message: string; pages: number[] }
  | { kind: "soft"; pages: number[] }
  /**
   * Pages the owner rearranged by hand where something still looks worth a
   * second look — words moved over a photograph, a sticker over words (see
   * `lib/book/edit-check`). Theirs to decide, like `soft`.
   */
  | { kind: "layout"; pages: number[]; messages: string[] };

/** How many pages are offered as buttons before the rest are summed up. */
const PAGES_LISTED = 12;

export function PrintCheck({
  check,
  onGoToPage,
  onContinue,
  onClose,
}: {
  check: PrintCheckState;
  /** Print page number: the cover is 0, the first interior page is 1. */
  onGoToPage: (page: number) => void;
  /** Order anyway. Only for `soft`. */
  onContinue: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useDialogA11y(dialogRef, { onClose, initialFocusRef: primaryRef });

  const pages = [...new Set(check.pages)].sort((a, b) => a - b);
  const listed = pages.slice(0, PAGES_LISTED);
  const more = pages.length - listed.length;
  const named = describePages(pages);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="printCheckTitle"
      aria-describedby="printCheckBody"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink/40 backdrop-blur-sm"
      />

      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-book">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
        >
          <X aria-hidden className="size-5" />
        </button>

        <h2 id="printCheckTitle" className="pr-10 font-display text-2xl text-ink">
          {check.kind === "problem"
            ? "Your book can’t be printed yet"
            : check.kind === "layout"
              ? pages.length === 1
                ? "One page you changed is worth a look"
                : "A few pages you changed are worth a look"
              : pages.length === 1
              ? "One page may print soft"
              : "A few pages may print soft"}
        </h2>

        <div id="printCheckBody" className="mt-2 space-y-2 text-sm leading-6 text-ink-soft">
          {check.kind === "problem" ? (
            // Written for the customer where it was found, pages and all.
            <p>{check.message}</p>
          ) : check.kind === "layout" ? (
            <>
              <p>
                On {named}, something you moved or added now sits where it
                may be hard to see in print:
              </p>
              <ul className="list-disc pl-5">
                {[...new Set(check.messages)].slice(0, 4).map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
              <p>It prints exactly as it looks. Change it, or order it as it is.</p>
            </>
          ) : (
            <p>
              The photos on {named} are smaller than a printed page wants, so
              they may look a little soft in the hardcover. They look fine on
              screen and in the PDF. You can swap them for sharper ones, or
              order it as it is.
            </p>
          )}
        </div>

        {listed.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Pages to look at">
            {listed.map((page) => (
              <li key={page}>
                <button
                  type="button"
                  onClick={() => onGoToPage(page)}
                  className="inline-flex min-h-11 items-center rounded-full border border-page-line bg-white px-4 text-sm font-semibold text-page-ink hover:border-periwinkle"
                >
                  {page === 0 ? "The cover" : `Page ${page}`}
                </button>
              </li>
            ))}
            {more > 0 ? (
              <li className="self-center text-xs text-ink-faint">and {more} more</li>
            ) : null}
          </ul>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
          {check.kind === "soft" || check.kind === "layout" ? (
            <>
              <button
                ref={primaryRef}
                type="button"
                onClick={onContinue}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
              >
                Order it as it is
              </button>
              <button
                type="button"
                onClick={() => onGoToPage(pages[0] ?? 0)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
              >
                Go back and change them
              </button>
            </>
          ) : (
            <button
              ref={primaryRef}
              type="button"
              onClick={() => (pages.length > 0 ? onGoToPage(pages[0]) : onClose())}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
            >
              {pages.length > 0 ? "Go and fix it" : "Back to the book"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** "page 4", "pages 4 and 9", "the cover and pages 4, 9 and 12". */
export function describePages(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const cover = sorted.includes(0);
  const interior = sorted.filter((page) => page > 0);
  const joined = (items: string[]): string =>
    items.length <= 1
      ? (items[0] ?? "")
      : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
  const shown = interior.slice(0, PAGES_LISTED);
  const rest = interior.length - shown.length;
  const numbers = shown.map(String);
  if (rest > 0) numbers.push(`${rest} more`);
  const interiorText =
    interior.length === 0
      ? ""
      : `${interior.length === 1 ? "page" : "pages"} ${joined(numbers)}`;
  if (cover && interiorText) return `the cover and ${interiorText}`;
  if (cover) return "the cover";
  return interiorText || "some pages";
}
