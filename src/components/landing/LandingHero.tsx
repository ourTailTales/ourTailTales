import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { CtaButton } from "@/components/landing/CtaButton";
import { Orn } from "@/components/landing/Orn";
import { SiteHeader } from "@/components/SiteHeader";
import { OFFER_HERO_LINE } from "@/lib/offer";
import { LAUNCH_SALE, LAUNCH_SALE_PERCENT, launchSaleActive } from "@/lib/pricing";

/**
 * The first screen: the promise, the product, and one button.
 *
 * It used to be a dark navy photo with an email field, so the first thing a
 * visitor saw was a form and the second was a book they could not see inside.
 * The people this is for are buying a keepsake of somebody they love; they
 * decide with their eyes. So the fold now holds the actual pages, the actual
 * flowers, and a single "Make their book" that asks for nothing.
 *
 * On a phone the words and the button come first, and the open book follows
 * close enough that the top of it already shows above the fold.
 */
export function LandingHero() {
  // The free book is the offer, and the line above the button says so
  // (`OFFER_HERO_LINE`), so these only add what it leaves out; the sale,
  // while it runs, is the reason to print it now.
  const promises = [
    "No card needed",
    ...(launchSaleActive()
      ? [`Hardcovers ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}`]
      : []),
    "Ready in minutes",
  ];
  return (
    <section
      aria-labelledby="hero-heading"
      // `LandingMotion` writes how far it has scrolled here, for the layers' depth.
      data-hero
      className="relative isolate overflow-hidden pt-[env(safe-area-inset-top)]"
    >
      <HeroWashes />

      <div className="relative mx-auto w-full max-w-7xl px-4 pt-3 sm:px-8 sm:pt-5">
        <SiteHeader
          right={
            <Link href="/library" className="ott-btn-soft px-4 text-sm">
              Your books
            </Link>
          }
        />

        <div className="grid items-center gap-x-10 gap-y-12 pb-16 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] lg:pb-24 lg:pt-14">
          <div className="relative z-10 min-w-0">
            {/* The page's one heading, in the pill: it says what the product
                is in the words people search for. The big line under it is
                the promise, styled as the headline but not a heading. */}
            <h1
              id="hero-heading"
              className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-line bg-card/85 py-1.5 pl-2 pr-4 text-sm font-semibold text-ink-soft shadow-sm"
            >
              <Orn name="heart" className="size-6" />
              A pet memory book made from your photos
            </h1>

            <p
              className="mt-5 text-balance font-display text-[2.4rem] font-bold leading-[1.14] tracking-tight text-ink sm:text-[3.4rem] lg:text-[4rem] lg:leading-[1.1]"
            >
              <Words from={0}>Their whole</Words>{" "}
              {/* The comma stays with "life": on its own after the
                  underlined block, a wide window wrapped the line before it
                  and started the next with ", in a book". */}
              <span className="whitespace-nowrap">
                <span className="relative inline-block text-rose">
                  <Words from={2}>sweet life</Words>
                  <Swash className="ott-swash absolute -bottom-2 left-0 h-3.5 w-full text-blush sm:-bottom-3 sm:h-4" />
                </span>
                <Words from={4}>,</Words>
              </span>{" "}
              <Words from={5}>in a book you can hold.</Words>
            </p>

            <p className="animate-fade-up-delay-2 mt-6 max-w-xl text-pretty text-lg leading-8 text-ink-soft sm:text-xl sm:leading-9">
              Drop in your dog&rsquo;s or cat&rsquo;s photos. We sort them into
              chapters by the times and places of their life, write their
              story, and print it as a hardcover keepsake.
            </p>

            <p className="animate-fade-up-delay-2 mt-4 max-w-xl text-pretty font-display text-xl font-bold leading-8 text-rose-deep sm:text-2xl">
              {OFFER_HERO_LINE}
            </p>

            <div className="animate-fade-up-delay-3 mt-8 flex flex-col items-stretch gap-4 sm:items-start">
              <CtaButton className="w-full sm:w-auto" />
              <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm font-medium text-ink-soft sm:justify-start">
                {promises.map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <HeroBook />
        </div>
      </div>
    </section>
  );
}

/**
 * An open book (a chapter opener and the page after it) with its cover propped
 * against it, a bouquet, a bow and a sticker, like a scrapbook page someone has
 * just finished. Real renders of the Garden Party design, so what is promised
 * here is what is printed.
 */
function HeroBook() {
  return (
    <div className="relative mx-auto aspect-[1/0.86] w-full max-w-[22rem] sm:max-w-[34rem] lg:max-w-none">
      {/* Cover, propped at the back right, nearest the reader: it drifts most. */}
      <div className="ott-depth absolute right-[-1%] top-[1%] z-20 w-[36%]" style={{ "--depth": -0.12 } as CSSProperties}>
      <div className="ott-prop">
      <div
        className="ott-float-slow"
        style={{ "--r": "7deg" } as CSSProperties}
      >
        <span aria-hidden className="ott-tape ott-tape--gingham left-1/2 top-[-6%] w-[46%] -translate-x-1/2 rotate-[-4deg]" style={{ "--tape": "var(--color-sage)" } as CSSProperties} />
        <div className="rounded-[4px] bg-card p-[4%] shadow-book">
          <Image
            src="/marketing/book/garden-cover.webp"
            alt="The cover of a Garden Party book: a golden dog in an arched photo frame, framed by watercolour peonies, with the name Biscuit in script."
            width={880}
            height={880}
            sizes="(min-width: 1024px) 210px, 36vw"
            preload
            className="h-auto w-full rounded-[2px]"
          />
        </div>
      </div>
      </div>
      </div>

      {/* The open spread, laid down as the page opens. */}
      <div className="ott-depth absolute inset-x-[1%] top-[20%] z-10" style={{ "--depth": -0.05 } as CSSProperties}>
      <div className="ott-lay">
      <div className="-rotate-2">
        {/* Page edges under the spread, so it reads as a thick book. */}
        <div aria-hidden className="absolute inset-x-[1.5%] -bottom-[2.4%] h-full rounded-[6px] bg-[#f3e7df] shadow-lift" />
        <div aria-hidden className="absolute inset-x-[0.75%] -bottom-[1.2%] h-full rounded-[6px] bg-[#faf1ea]" />
        <div className="relative flex overflow-hidden rounded-[6px] bg-card shadow-book">
          <div className="relative w-1/2">
            <Image
              src="/marketing/book/garden-opener.webp"
              alt="Chapter One, Puppy Days on Hollyhock Lane: a round photo of a golden puppy in a flower wreath, with a luggage tag naming the place."
              width={880}
              height={880}
              sizes="(min-width: 1024px) 300px, 47vw"
              preload
              className="h-auto w-full"
            />
            <span aria-hidden className="absolute inset-y-0 right-0 w-[14%] bg-gradient-to-l from-[rgb(59_42_49/0.18)] to-transparent" />
          </div>
          <div className="relative w-1/2">
            <Image
              src="/marketing/book/garden-photos.webp"
              alt="The next page: two taped polaroids of the puppy, a handwritten journal card, and pressed flowers."
              width={880}
              height={880}
              sizes="(min-width: 1024px) 300px, 47vw"
              preload
              className="h-auto w-full"
            />
            <span aria-hidden className="absolute inset-y-0 left-0 w-[10%] bg-gradient-to-r from-[rgb(59_42_49/0.14)] to-transparent" />
          </div>
        </div>
      </div>
      </div>
      </div>

      {/* Decoration. */}
      <Bloom i={0} depth={-0.18} className="absolute -bottom-[10%] -left-[12%] z-20 w-[44%]">
        <Orn name="posy" className="w-full rotate-[-8deg]" />
      </Bloom>
      <Bloom i={1} depth={-0.22} className="absolute left-[6%] top-[3%] z-20 w-[11%]">
        <Orn name="butterfly" className="ott-float w-full" style={{ "--r": "-14deg" } as CSSProperties} />
      </Bloom>
      <Bloom i={2} depth={-0.08} className="absolute left-[38%] top-[13.5%] z-20 w-[16%]">
        <Orn name="bow" className="w-full rotate-[-6deg]" />
      </Bloom>
      <Bloom i={3} depth={-0.14} className="absolute bottom-[12%] right-[3%] z-20 w-[10%]">
        <Orn name="heart" className="w-full rotate-12" />
      </Bloom>
      <Bloom i={4} depth={0.04} className="absolute right-[38%] top-[4%] z-0 w-[6%]">
        <Orn name="sparkle" className="w-full" />
      </Bloom>
      <Bloom i={5} depth={0.06} className="absolute bottom-[4%] right-[24%] z-0 w-[4%]">
        <Orn name="sparkle-rose" className="w-full" />
      </Bloom>

      <p aria-hidden className="ott-hand absolute -bottom-[4%] right-[8%] z-20 rotate-[-3deg] text-xl text-rose sm:text-2xl">
        chapter one, page eleven ♡
      </p>
    </div>
  );
}

/**
 * Words that rise into place one after another as the page opens, each a
 * span of its own (`ott-word`); `from` is the first word's place in the line.
 * Read as the plain words they are.
 */
function Words({ children, from }: { children: string; from: number }) {
  return (
    <>
      {children.split(/(\s+)/).map((part, at) =>
        /^\s+$/.test(part) ? (
          part
        ) : (
          <span key={at} className="ott-word" style={{ "--w": from + at / 2 } as CSSProperties}>
            {part}
          </span>
        ),
      )}
    </>
  );
}

/** A flower or a sticker on the hero, opening out after the book lands, and drifting with the scroll. */
function Bloom({ i, depth, className, children }: { i: number; depth: number; className: string; children: ReactNode }) {
  return (
    <div className={`ott-depth ${className}`} style={{ "--depth": depth } as CSSProperties}>
      <div className="ott-bloom-in" style={{ "--i": i } as CSSProperties}>
        {children}
      </div>
    </div>
  );
}

/** Soft watercolour washes behind the hero, in place of the old dark photo. */
function HeroWashes() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
      <div className="absolute -right-40 -top-40 size-[44rem] rounded-full bg-[radial-gradient(closest-side,rgb(244_199_195/0.7),rgb(244_199_195/0.25)_60%,transparent)]" />
      <div className="absolute -left-48 top-[38%] size-[36rem] rounded-full bg-[radial-gradient(closest-side,rgb(180_200_166/0.38),transparent)]" />
      <div className="absolute left-[30%] -top-32 size-[26rem] rounded-full bg-[radial-gradient(closest-side,rgb(242_210_126/0.28),transparent)]" />
      <div className="absolute -bottom-40 right-[20%] size-[30rem] rounded-full bg-[radial-gradient(closest-side,rgb(185_163_218/0.22),transparent)]" />
    </div>
  );
}

/** A hand-drawn underline under the words that matter. */
function Swash({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 16" preserveAspectRatio="none" className={className}>
      <path
        d="M3 11 C48 3 112 2 197 8 M14 14 C70 9 130 8 186 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0 text-sage-deep">
      <path d="M4 10.5 L8.2 14.5 L16 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
