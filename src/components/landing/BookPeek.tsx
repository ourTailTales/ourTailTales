import { BookPeekChooser } from "@/components/landing/BookPeekChooser";
import { Orn } from "@/components/landing/Orn";
import { PeekBook } from "@/components/landing/PeekBook";

/**
 * "Peek inside": Biscuit's whole book.
 *
 * Nobody buys a photo book from a description of one. The old landing page
 * never showed an inside page, and the row of flat pages that replaced it
 * still read as pictures of a book. This is the book, a hardcover held up in
 * the air, told by the scroll (`ScrollBook`): photos and scrapbook bits fly
 * into it in a pour of golden light, it shuts, the camera moves in, it opens
 * again and the scroll turns its pages, each with a margin note in
 * handwriting saying what it does, until it closes and the page moves on.
 *
 * Anyone who asked for less motion gets the same book standing still,
 * turned by its buttons (`PeekBook`), in the section below.
 */
export function BookPeek() {
  return (
    <BookPeekChooser
      still={
        <section aria-labelledby="peek-heading" className="relative w-full overflow-x-clip py-16 sm:py-24">
          {/* A soft pool of light for the book to float in. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-[18%] -z-10 mx-auto h-[70%] max-w-5xl rounded-full bg-[radial-gradient(closest-side,rgb(244_199_195/0.55),rgb(242_210_126/0.16)_55%,transparent)]"
          />
          <Orn name="posy-wide" className="pointer-events-none absolute -left-20 top-[38%] hidden w-64 -rotate-[24deg] lg:block" />
          <Orn name="posy" className="pointer-events-none absolute -right-16 bottom-[16%] hidden w-60 rotate-[160deg] lg:block" />

          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="ott-eyebrow">Peek inside</p>
              <h2 id="peek-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
                Flip through Biscuit&rsquo;s book
              </h2>
              <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
                Every book is laid out like a hand-made scrapbook: real pages,
                ready to print. Yours will be all about your pet.
              </p>
            </div>

            <div className="mt-12 sm:mt-16">
              <PeekBook />
            </div>

            <p className="mt-8 text-center text-xs leading-5 text-ink-faint">
              Sample pages from our Garden Party design, shown with stand-in photos.
            </p>
          </div>
        </section>
      }
    />
  );
}
