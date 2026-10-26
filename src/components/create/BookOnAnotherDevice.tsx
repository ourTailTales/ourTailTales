"use client";

import Link from "next/link";

import { possessivePetName } from "@/lib/book/pagination";

/**
 * Somebody has a book, and this browser does not have its photographs.
 *
 * The usual way here is the link in the welcome email, opened on a laptop
 * when the book was made on a phone. The photographs never leave the device a
 * book is made on, so there is nothing to open for editing here — and this
 * used to say nothing about that at all: the editor simply started empty, as
 * if the book had been lost.
 */
export function BookOnAnotherDevice({
  petName,
  signedIn,
  onStartNew,
}: {
  /** The book's pet, when we know which book it is. */
  petName: string | null;
  signedIn: boolean;
  onStartNew: () => void;
}) {
  const name = petName?.trim() ?? "";
  return (
    <section
      aria-labelledby="otherDeviceTitle"
      className="mx-auto mt-4 w-full max-w-3xl rounded-xl border border-periwinkle/30 bg-white px-4 py-4 text-sm text-page-ink shadow-sm sm:px-5"
    >
      <h2 id="otherDeviceTitle" className="font-semibold text-periwinkle-deep">
        {name ? `${possessivePetName(name)} book` : "Your book"} is on another
        device
      </h2>
      <p className="mt-1 leading-6 text-page-ink-soft">
        This book&rsquo;s photos are on the device you made it on &mdash; open
        this link there to edit or order the hardcover. Photos never leave the
        device a book is made on, so it can&rsquo;t be edited from here.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {signedIn ? (
          <Link
            href="/library"
            className="inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
          >
            Read it in your library
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex min-h-11 items-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
        >
          Start a new book here
        </button>
      </div>
    </section>
  );
}
