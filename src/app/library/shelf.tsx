import Link from "next/link";
import { Plus } from "lucide-react";

import { CoverImage } from "./CoverImage";

/**
 * The parts of the library page that show before the books do.
 *
 * Shared by `loading.tsx`, which paints the moment "Your books" is clicked,
 * and by the page itself while its list streams in, so the page does not jump
 * when the real books replace the placeholders.
 */

export function LibraryHeading({
  email,
  newBookHref,
}: {
  email?: string;
  newBookHref: string;
}) {
  return (
    <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="ott-eyebrow">Your library</p>
        <h1 className="mt-1.5 font-display text-3xl font-bold text-ink sm:text-4xl">
          Your books
        </h1>
        <p className="mt-1.5 min-h-5 text-sm text-ink-soft">
          {email ? `Signed in as ${email}` : null}
        </p>
      </div>
      <Link href={newBookHref} className="ott-btn">
        <Plus aria-hidden className="size-4" />
        Make a book
      </Link>
    </div>
  );
}

export function ShelfGrid({ children }: { children: React.ReactNode }) {
  return <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>;
}

/** A print still being fetched: the same card, with a spinner where the cover goes. */
export function ShelfSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ShelfGrid>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} aria-hidden>
          <div
            className={`ott-print flex h-full flex-col ${index % 2 ? "rotate-1" : "-rotate-1"}`}
          >
            <CoverImage src={null} />
            <div className="flex flex-1 flex-col gap-2 px-1.5 pt-3">
              <div className="h-5 w-2/3 animate-pulse rounded bg-line" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-line/70" />
            </div>
          </div>
        </li>
      ))}
      <li className="sr-only" role="status">
        Loading your books
      </li>
    </ShelfGrid>
  );
}
