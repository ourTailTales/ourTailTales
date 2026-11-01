import Link from "next/link";

import { BrandMark } from "@/components/BrandMark";
import { InstagramLink } from "@/components/InstagramLink";
import { brand } from "@/lib/brand";
import { LANDING_PAGES } from "@/lib/seo/landingPages";

const linkClass =
  "inline-flex min-h-11 items-center underline decoration-line decoration-2 underline-offset-4 transition-colors hover:text-rose-deep hover:decoration-blush";

/**
 * The foot of the page, on a blush band rather than the old dark navy: the
 * last thing on the page should feel like the back cover of the same book,
 * not like a different, colder site.
 */
export function Footer() {
  return (
    <footer className="relative bg-blush-wash">
      <div aria-hidden className="ott-scallop-edge text-blush-wash" />
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <BrandMark href="/" size="sm" />
          <p className="ott-hand mt-1 text-xl text-ink-soft">{brand.line}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-soft">
            Follow the pets we make books for:
            <InstagramLink className={`${linkClass} gap-1.5 font-medium`} />
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:items-end">
          {/* The pages for each kind of book, so every page links to them. */}
          <nav
            aria-label="Books we make"
            className="flex flex-wrap gap-x-5 text-sm font-medium text-ink-soft sm:justify-end"
          >
            {LANDING_PAGES.map((page) => (
              <Link key={page.slug} href={`/${page.slug}`} className={linkClass}>
                {page.label}
              </Link>
            ))}
          </nav>
          <nav
            aria-label="Footer"
            className="flex flex-wrap gap-x-5 text-sm font-medium text-ink-soft"
          >
            <Link href="/library" className={linkClass}>
              Your books
            </Link>
            <Link href="/privacy" className={linkClass}>
              Privacy Policy
            </Link>
            <Link href="/terms" className={linkClass}>
              Terms of Service
            </Link>
          </nav>
          <p className="text-xs leading-5 text-ink-faint">
            &copy; {brand.name} &middot; {brand.domain} &middot; made with love for pets and their people
          </p>
        </div>
      </div>
    </footer>
  );
}
