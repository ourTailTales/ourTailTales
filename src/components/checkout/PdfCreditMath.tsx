import { BookHeart, Equal, FileHeart, Minus } from "lucide-react";

import { formatUsd } from "@/lib/pricing";

/**
 * The PDF credit as a sum you can see: the hardcover, minus the PDF, equals
 * what is left to pay.
 *
 * Said in words ("your $14.99 counts toward the hardcover") the credit is easy
 * to miss and hard to believe. Laid out as three boxes with a minus and an
 * equals between them, it reads at a glance, and the last box is the number
 * that matters. Used where the hardcover is being weighed: on the PDF option
 * (what it would come to later), on the bought book's page, and at checkout.
 */
export function PdfCreditMath({
  hardcover,
  credit,
  hardcoverLabel,
  creditLabel = "Your PDF",
  resultLabel = "You pay",
  caption,
  compact = false,
}: {
  /** The first copy of the hardcover, sale included. */
  hardcover: number;
  /** What the PDF takes off. */
  credit: number;
  hardcoverLabel?: string;
  creditLabel?: string;
  resultLabel?: string;
  /** One line under the sum, for when the credit runs out. */
  caption?: string;
  /** Smaller type, for inside a price card. */
  compact?: boolean;
}) {
  // Short labels when compact: at 360px each box is about 70px wide, and an
  // uppercase "HARDCOVER" with its icon did not fit.
  const bookLabel = hardcoverLabel ?? "Hardcover";
  const taken = Math.min(credit, hardcover);
  const left = Math.round((hardcover - taken) * 100) / 100;
  const amount = compact ? "text-[0.95rem]" : "text-base sm:text-xl";
  const label = compact ? "text-[0.7rem]" : "text-xs";
  const icon = compact ? "size-3.5" : "size-4";

  return (
    <figure
      className="m-0"
      aria-label={`${bookLabel} ${formatUsd(hardcover)}, minus ${creditLabel.toLowerCase()} ${formatUsd(taken)}, equals ${formatUsd(left)}`}
    >
      <div
        aria-hidden
        className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-1 rounded-2xl border border-dashed border-line bg-white ${compact ? "p-1.5 sm:gap-1.5 sm:p-2" : "p-2.5 sm:gap-2 sm:p-3"}`}
      >
        <div className="flex min-w-0 flex-col items-center justify-center rounded-xl bg-blush-wash px-1 py-2 text-center">
          <span className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-ink-soft ${label}`}>
            <BookHeart className={`${icon} shrink-0 text-rose`} />
            {hardcoverLabel ? (
              bookLabel
            ) : compact ? (
              "Book"
            ) : (
              <>
                <span className="sm:hidden">Book</span>
                <span className="hidden sm:inline">Hardcover</span>
              </>
            )}
          </span>
          <span className={`mt-0.5 whitespace-nowrap font-display font-bold text-ink ${amount}`}>{formatUsd(hardcover)}</span>
        </div>

        <Operator compact={compact}>
          <Minus className="size-3.5" strokeWidth={3} />
        </Operator>

        <div className="flex min-w-0 flex-col items-center justify-center rounded-xl bg-sage-wash px-1 py-2 text-center">
          <span className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-ink-soft ${label}`}>
            <FileHeart className={`${icon} shrink-0 text-sage-deep`} />
            {creditLabel}
          </span>
          {/* The minus is the operator beside it; one here as well wrapped onto a line of its own. */}
          <span className={`mt-0.5 whitespace-nowrap font-display font-bold text-sage-deep ${amount}`}>
            {formatUsd(taken)}
          </span>
        </div>

        <Operator compact={compact}>
          <Equal className="size-3.5" strokeWidth={3} />
        </Operator>

        <div className="flex min-w-0 flex-col items-center justify-center rounded-xl bg-rose px-1 py-2 text-center text-white shadow-[0_6px_16px_-8px_rgb(184_63_98/0.8)]">
          <span className={`font-semibold uppercase tracking-wide text-white ${label}`}>{resultLabel}</span>
          <span className={`mt-0.5 whitespace-nowrap font-display font-bold ${amount}`}>{formatUsd(left)}</span>
        </div>
      </div>
      {caption ? (
        <figcaption className={`mt-1.5 text-center leading-5 text-ink-soft ${compact ? "text-xs" : "text-sm"}`}>
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

function Operator({ children, compact }: { children: React.ReactNode; compact: boolean }) {
  return (
    <span className="flex items-center justify-center">
      <span
        className={`flex items-center justify-center rounded-full bg-ink text-white ${compact ? "size-5" : "size-6"}`}
      >
        {children}
      </span>
    </span>
  );
}

/** "December 1", for "counts until December 1". */
export function creditDeadline(expiresAt: string): string {
  return new Date(expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "America/Chicago",
  });
}
