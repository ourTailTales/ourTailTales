"use client";

import Image from "next/image";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Orn } from "@/components/landing/Orn";

/**
 * "Peek inside": a flip-through of one finished book.
 *
 * Nobody buys a photo book from a description of one. The old landing page
 * never showed an inside page, so the visitor had to imagine the product and
 * then hand over an email to find out whether they had imagined it right.
 * This is a row of real pages they can swipe through, each with a margin
 * note in handwriting saying what the page does.
 *
 * It is a plain scroll-snapping row, so it works by finger, trackpad, keyboard
 * and with scripting off. The arrow buttons are a convenience for a mouse.
 */
const PAGES = [
  {
    src: "/marketing/book/garden-cover.webp",
    alt: "Cover: a golden dog in an arched frame, peonies and a bow, and the name Biscuit in script.",
    note: "their face, their name, their years",
  },
  {
    src: "/marketing/book/garden-opener.webp",
    alt: "Chapter opener: Puppy Days on Hollyhock Lane, with a puppy photo in a flower wreath and a luggage tag naming the place and dates.",
    note: "every chapter opens on a place you went",
  },
  {
    src: "/marketing/book/garden-photos.webp",
    alt: "Photo page: two taped polaroids of the puppy with handwritten captions and a little journal card.",
    note: "your photos, tucked in like prints",
  },
  {
    src: "/marketing/book/garden-mornings.webp",
    alt: "Photo page: Slow Mornings, four photos of the grown-up dog at home with captions like porch patrol.",
    note: "captions that sound like you",
  },
  {
    src: "/marketing/book/garden-favorites.webp",
    alt: "A page of favourite things: an oval portrait surrounded by cards for favourite toy, treat, best friend and silliest habit.",
    note: "all their favourite things",
  },
] as const;

export function BookPeek() {
  const rowRef = useRef<HTMLUListElement>(null);

  const step = (direction: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    const item = row.querySelector("li");
    const distance = item ? item.getBoundingClientRect().width + 24 : row.clientWidth * 0.8;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: direction * distance, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <section aria-labelledby="peek-heading" className="relative w-full overflow-hidden py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="ott-eyebrow">Peek inside</p>
            <h2 id="peek-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
              Flip through Biscuit&rsquo;s book
            </h2>
            <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
              Every book is laid out like a hand-made scrapbook: real pages,
              ready to print. Yours will be all about your pet.
            </p>
          </div>
          <div className="hidden gap-3 sm:flex">
            <button type="button" onClick={() => step(-1)} className="ott-btn-soft size-12 p-0" aria-label="Previous page">
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button type="button" onClick={() => step(1)} className="ott-btn-soft size-12 p-0" aria-label="Next page">
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      </div>

      <ul
        ref={rowRef}
        // Focusable so the row can be scrolled with the arrow keys.
        tabIndex={0}
        aria-label="Sample pages from a finished book"
        className="mt-10 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-[max(1rem,calc((100vw-80rem)/2+2rem))] pb-8 pt-4 [scrollbar-width:none] focus-visible:outline-offset-[-3px] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {PAGES.map((page, i) => (
          <li
            key={page.src}
            className="relative w-[70vw] max-w-[25rem] shrink-0 snap-center sm:w-[22rem] lg:w-[25rem]"
          >
            <figure className={i % 2 ? "rotate-[1.2deg]" : "-rotate-[1.2deg]"}>
              <span
                aria-hidden
                className={`ott-tape left-1/2 top-[-0.7rem] -translate-x-1/2 ${["ott-tape--dots", "ott-tape--gingham", "ott-tape--stripes"][i % 3]} ${i % 2 ? "rotate-3" : "-rotate-3"}`}
                style={{ ["--tape" as string]: ["var(--color-blush)", "var(--color-sage)", "var(--color-lilac)", "var(--color-butter)", "var(--color-peach)"][i] }}
              />
              <div className="overflow-hidden rounded-[4px] bg-card shadow-book">
                <Image
                  src={page.src}
                  alt={page.alt}
                  width={880}
                  height={880}
                  sizes="(min-width: 1024px) 400px, (min-width: 640px) 352px, 70vw"
                  className="h-auto w-full"
                />
              </div>
              <figcaption className="ott-hand mt-4 flex items-center justify-center gap-2 text-center text-xl leading-tight text-ink-soft sm:text-[1.4rem]">
                <Orn name="forget-me-not" className="size-5 shrink-0" />
                {page.note}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>

      <p aria-hidden className="ott-hand -mt-2 mb-3 text-center text-xl text-rose sm:hidden">
        swipe to turn the page &rarr;
      </p>
      <p className="mx-auto max-w-7xl px-4 text-xs leading-5 text-ink-faint sm:px-8">
        Sample pages from our Garden Party design, shown with stand-in photos.
      </p>
    </section>
  );
}
