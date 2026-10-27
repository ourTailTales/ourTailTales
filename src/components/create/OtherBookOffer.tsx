"use client";

import { possessivePetName } from "@/lib/book/pagination";

/**
 * The address just given already has a book on this device.
 *
 * Giving it used to decide for the customer: the new book was saved over the
 * old one, photographs and all. Both are kept now, each under its own id, and
 * which one to carry on with is theirs to say.
 */
export function OtherBookOffer({
  email,
  petName,
  onOpen,
  onKeep,
}: {
  email: string;
  /** The other book's pet, as it was saved. */
  petName: string;
  onOpen: () => void;
  onKeep: () => void;
}) {
  const name = petName.trim();
  const theirs = name ? `${possessivePetName(name)} book` : "your other book";
  return (
    <section
      aria-labelledby="otherBookTitle"
      className="mx-auto mt-4 w-full max-w-3xl rounded-xl border border-periwinkle/30 bg-white px-4 py-4 text-sm text-page-ink shadow-sm sm:px-5"
    >
      <h2 id="otherBookTitle" className="font-semibold text-periwinkle-deep">
        There&rsquo;s already a book for {email} on this device
      </h2>
      <p className="mt-1 leading-6 text-page-ink-soft">
        {name ? `${possessivePetName(name)} book was` : "A book was"} made here
        with the same address. Open it, or keep going with this one. Both are
        kept.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
        >
          Open {theirs}
        </button>
        <button
          type="button"
          onClick={onKeep}
          className="inline-flex min-h-11 items-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
        >
          Keep this new one
        </button>
      </div>
    </section>
  );
}
