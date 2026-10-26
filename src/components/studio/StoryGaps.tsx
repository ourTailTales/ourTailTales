"use client";

import type { StoryProgress } from "@/store/useOurTailTalesStore";

/**
 * Said on the book itself when some of its chapters were not written.
 *
 * The only place a failed chapter used to say so was the chapter panel in the
 * editor's tools, which a signed-out reader never sees — their side of the
 * screen says "Sign up to edit". So an AI outage handed them a book whose
 * chapters had dates and no words, with nothing to say why and no way to try
 * again. This sits above the book for everybody, signed in or not, and the
 * button on it writes only the chapters that are missing.
 */
export function MissingChaptersNotice({
  progress,
  onRetry,
  onKeep,
}: {
  progress: StoryProgress;
  onRetry: () => void;
  /**
   * Offered while the emailed copy is being held back for the missing
   * chapters. Choosing it sends the book as it stands.
   */
  onKeep?: () => void;
}) {
  const { missing, total, stopped } = progress;
  if (missing === 0) return null;

  const heading =
    missing === 1
      ? `1 of ${total} chapters isn’t written yet`
      : `${missing} of ${total} chapters aren’t written yet`;
  const why =
    stopped === missing
      ? "You stopped before we got to them."
      : (progress.reason ?? "We couldn’t reach our writer for them.");

  return (
    <section
      role="status"
      aria-labelledby="missingChaptersTitle"
      className="mx-auto mb-5 w-full max-w-3xl rounded-xl border border-pink/40 border-l-4 border-l-pink bg-white px-4 py-4 text-sm text-page-ink shadow-sm sm:px-5"
    >
      <h2 id="missingChaptersTitle" className="font-semibold text-pink-deep">
        {heading}
      </h2>
      <p className="mt-1 leading-6 text-page-ink-soft">
        {why} Everything else is here, and nothing is lost: those chapters keep
        their photos and can be written now.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
        >
          Write the missing chapters
        </button>
        {onKeep ? (
          <button
            type="button"
            onClick={onKeep}
            className="inline-flex min-h-11 items-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
          >
            Keep the book as it is
          </button>
        ) : null}
      </div>
      {onKeep ? (
        <p className="mt-2 text-xs leading-5 text-page-ink-faint">
          We&rsquo;ll email your first pages once these are written, or as they
          are if you&rsquo;d rather keep it this way.
        </p>
      ) : null}
    </section>
  );
}

/**
 * Not a book: no chapter was written at all.
 *
 * Opening it anyway is what used to happen — a cover, a run of dated pages
 * with nothing on them, an event saying a book had been made and an email
 * carrying the first ten empty pages to the customer's inbox. This says what
 * went wrong in words they can act on, and the button tries again.
 */
export function StoryNotWritten({
  progress,
  petName,
  onRetry,
}: {
  progress: StoryProgress;
  petName: string;
  onRetry: () => void;
}) {
  const name = petName.trim();
  const stoppedAll = progress.stopped === progress.missing && progress.missing > 0;

  return (
    <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-4 text-center">
      <h1 className="font-display text-2xl text-page-ink">
        {stoppedAll
          ? "Nothing is written yet"
          : "We couldn’t write the story right now"}
      </h1>
      <p role="alert" className="max-w-md text-sm leading-6 text-page-ink-soft">
        {stoppedAll
          ? "You stopped before the first chapter was finished."
          : (progress.reason ?? "Our writer could not be reached.")}{" "}
        {name ? `${name}’s photos` : "Your photos"} and chapters are safe on
        this device. Nothing has been sent anywhere.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 inline-flex min-h-12 items-center rounded-xl bg-periwinkle px-6 text-base font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
      >
        {stoppedAll ? "Write the story" : "Try again"}
      </button>
      {stoppedAll ? null : (
        <p className="max-w-sm text-xs leading-5 text-page-ink-faint">
          If it happens again, give it a minute. It is usually our side, not
          your connection.
        </p>
      )}
    </div>
  );
}
