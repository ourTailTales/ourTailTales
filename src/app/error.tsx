"use client";

import { useEffect } from "react";
import Link from "next/link";

import { PaperCard, PaperFrame } from "@/components/landing/PaperFrame";

/**
 * Route-segment error boundary.
 *
 * Someone reaching this has usually just handed us a photo album of a pet that
 * has died. The default framework error page is the wrong thing to show them,
 * so this says what is true, promises nothing about their photos it cannot
 * keep, and offers the one action that helps.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surfaces in Vercel logs and PostHog's exception autocapture.
    console.error("[ourTailTales] Unhandled error", error);
  }, [error]);

  return (
    <PaperFrame width="medium">
      <PaperCard className="mt-10 p-8 text-center sm:p-10" tape="var(--color-lilac)">
        <h1 className="text-balance font-display text-3xl font-bold text-ink">
          Something went wrong on our side
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-7 text-ink-soft">
          Not your fault. Trying again usually works.
        </p>
        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button type="button" onClick={reset} className="ott-btn">
            Try again
          </button>
          <Link href="/" className="ott-btn-soft min-h-12 px-6">
            Back to the start
          </Link>
        </div>
        {error.digest && (
          <p className="mt-6 text-sm text-ink-faint">
            If you write to us, this code helps us find it: {error.digest}
          </p>
        )}
      </PaperCard>
    </PaperFrame>
  );
}
