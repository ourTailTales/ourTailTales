import { CtaButton } from "@/components/landing/CtaButton";
import { ReelPlayer } from "@/components/landing/ReelPlayer";
import { MIN_PHOTOS_FOR_BOOK } from "@/lib/pricing";

/**
 * "See it in action": a twenty-second film of the app on a phone. Photos go
 * in, the book comes together, the pages turn, and it ends on "Start with a
 * free preview".
 *
 * The rest of the page shows the finished book. This shows how little the
 * visitor has to do to get one, which is the question left after the hero.
 * A server component, so its buttons follow the launch lock like every other
 * `CtaButton`; the film itself is `ReelPlayer`.
 */
export function ReelSection() {
  return (
    <section aria-labelledby="reel-heading" className="relative w-full overflow-hidden pb-14 pt-2 sm:pb-20 sm:pt-8">
      {/* On a phone: the heading, then the film, then the steps and the
          button, so the film is not a screen of text away. Side by side on
          a wide screen. */}
      <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-8 px-4 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-xl text-center md:self-end md:text-left">
          <p className="ott-eyebrow ott-reveal">See it in action</p>
          <h2 id="reel-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            From your camera roll to their book, in minutes
          </h2>
          <p style={{ ["--i" as string]: 2 }} className="ott-reveal mt-3 hidden text-pretty text-base leading-7 text-ink-soft sm:block sm:text-lg">
            Pick their photos and type their name. We sort them into chapters,
            write the words and lay out every page. Then you read it, change
            anything you like, and order it when you love it.
          </p>
        </div>

        <div className="ott-reveal md:col-start-2 md:row-span-2 md:row-start-1" style={{ ["--i" as string]: 2 }}>
          <ReelPlayer />
        </div>

        <div className="max-w-xl md:self-start">
          <ol className="mx-auto grid max-w-sm gap-2.5 text-left text-base text-ink md:mx-0">
            {[
              `Choose ${MIN_PHOTOS_FOR_BOOK} or more of their photos`,
              "Read the whole book, free",
              "Order the hardcover or the PDF",
            ].map((line, i) => (
              <li key={line} className="ott-reveal flex items-center gap-3" style={{ ["--i" as string]: i + 3 }}>
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-white font-display text-sm font-bold text-ink shadow-lift"
                  style={{ backgroundColor: ["var(--color-blush)", "var(--color-butter)", "var(--color-sage)"][i] }}
                >
                  {i + 1}
                </span>
                {line}
              </li>
            ))}
          </ol>
          <div className="mt-8 flex justify-center md:justify-start">
            <CtaButton className="w-full sm:w-auto" />
          </div>
        </div>
      </div>
    </section>
  );
}
