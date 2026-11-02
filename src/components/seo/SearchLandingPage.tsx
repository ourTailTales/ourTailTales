import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, BookHeart, ChevronRight, Plus } from "lucide-react";

import { SiteHeader } from "@/components/SiteHeader";
import { CtaButton } from "@/components/landing/CtaButton";
import { FinalCta } from "@/components/landing/Faq";
import { FloralSprite } from "@/components/landing/Florals";
import { Footer } from "@/components/landing/Footer";
import { Orn } from "@/components/landing/Orn";
import { designById, designPage, designPageAlt } from "@/components/landing/designs";
import { HARDCOVER_FROM, formatPrice, hardcoverFromNow } from "@/components/landing/prices";
import { TEASER_PAGE_COUNT } from "@/lib/book/teaser";
import {
  BASE_CHAPTERS,
  EXTRA_COPY_DISCOUNT,
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  launchSaleActive,
} from "@/lib/pricing";
import {
  LANDING_PAGES,
  designStartPath,
  startPath,
  type LandingFaq,
  type LandingPage,
} from "@/lib/seo/landingPages";

/**
 * The one template behind every page in `src/lib/seo/landingPages.ts`: the
 * pages people reach from a search for a dog memorial book, a cat photo
 * book, a pet loss gift, and so on.
 *
 * It is the landing page's own paper, washes, flowers, buttons and footer,
 * in the order a searcher's questions come up: is this the thing I searched
 * for, what does it look like, how does it work, what does it cost, and the
 * questions particular to this kind of book. Server-rendered and static; the
 * only script on it is what the shared header and footer already carry.
 */

/** The price question every page answers, quoted from `src/lib/pricing.ts` when the page is built. */
export function priceFaq(): LandingFaq {
  const sale = launchSaleActive()
    ? ` During our ${LAUNCH_SALE.name.toLowerCase()}, every hardcover is ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}, so it starts at ${formatPrice(hardcoverFromNow())}.`
    : "";
  return {
    question: "How much does the hardcover cost?",
    answer: `${formatPrice(HARDCOVER_FROM)} covers the hardcover and its first ${BASE_CHAPTERS} chapters, with the digital PDF included.${sale} Longer stories can add chapters. Making the book and reading the preview are free. Shipping is added at checkout, and we ship within the United States.`,
  };
}

/** The questions a page shows and lists in its structured data: its own, then the price. */
export function pageFaqs(page: LandingPage): LandingFaq[] {
  return [...page.faqs, priceFaq()];
}

export function SearchLandingPage({ page }: { page: LandingPage }) {
  const faqs = pageFaqs(page);
  const [lead, ...rest] = page.intro;
  // Every "Make their book" button starts the book in the design this page leads with.
  const start = startPath(page);
  return (
    // `main-content` is where the skip link points.
    <main id="main-content" className="relative w-full flex-1 overflow-x-clip">
      {/* The flowers every section draws from. Once per page. */}
      <FloralSprite />

      <section aria-labelledby="page-heading" className="relative isolate overflow-hidden pt-[env(safe-area-inset-top)]">
        <Washes />
        <div className="relative mx-auto w-full max-w-7xl px-4 pt-3 sm:px-8 sm:pt-5">
          <SiteHeader
            right={
              <Link href="/library" className="ott-btn-soft px-4 text-sm">
                Your books
              </Link>
            }
          />
          <Breadcrumb label={page.label} />

          <div className="grid items-center gap-x-12 gap-y-12 pb-14 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:pb-20">
            <div className="relative z-10 min-w-0">
              <p className="ott-eyebrow">{page.eyebrow}</p>
              <h1
                id="page-heading"
                className="mt-3 text-balance font-display text-[2.2rem] font-bold leading-[1.15] tracking-tight text-ink sm:text-[3rem] lg:text-[3.4rem] lg:leading-[1.12]"
              >
                {page.h1}
              </h1>
              <p className="mt-6 max-w-xl text-pretty text-lg leading-8 text-ink-soft sm:text-xl sm:leading-9">{lead}</p>
              <div className="mt-8 flex flex-col items-stretch gap-3 sm:items-start">
                <CtaButton className="w-full sm:w-auto" href={start} />
                <PriceLine />
              </div>
            </div>
            <HeroBook />
          </div>
        </div>
      </section>

      {rest.length ? (
        <section aria-label="About this book" className="relative w-full">
          <div className="mx-auto max-w-2xl space-y-5 px-4 pb-6 text-pretty text-lg leading-8 text-ink-soft sm:px-8">
            {rest.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
      ) : null}

      <Designs page={page} />
      <Steps start={start} />
      <Price />
      <Questions faqs={faqs} />
      <MorePages current={page.slug} />
      <FinalCta href={start} />
      <Footer />
    </main>
  );
}

function Breadcrumb({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mt-3 text-sm font-medium text-ink-soft">
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link href="/" className="underline decoration-line decoration-2 underline-offset-4 hover:text-rose-deep hover:decoration-blush">
            Home
          </Link>
        </li>
        <li aria-hidden>
          <ChevronRight className="size-4 text-ink-faint" />
        </li>
        <li aria-current="page" className="text-ink">
          {label}
        </li>
      </ol>
    </nav>
  );
}

/** "Free to make and read. Hardcover from $52.49 (list $69.99)", from the same helpers as the pricing section. */
function PriceLine() {
  const now = hardcoverFromNow();
  const onSale = now < HARDCOVER_FROM;
  return (
    <p className="text-sm font-medium text-ink-soft">
      Free to make and read. Hardcover from{" "}
      {onSale ? (
        <>
          <s className="text-ink-faint decoration-rose">{formatPrice(HARDCOVER_FROM)}</s>{" "}
        </>
      ) : null}
      <strong className="text-ink">{formatPrice(now)}</strong>
      {onSale ? `, ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}` : ""}.
    </p>
  );
}

/** The printed book on a bedside table: a real photograph of a real hardcover. */
function HeroBook() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem] sm:max-w-[28rem] lg:max-w-none">
      <div className="relative -rotate-2 overflow-hidden rounded-xl border-[6px] border-card shadow-book">
        <Image
          src="/marketing/hardcover-on-dresser.webp"
          alt="A printed hardcover pet book standing on a bedside table, with a small dog named Gracie on the cover."
          width={900}
          height={900}
          sizes="(min-width: 1024px) 480px, 90vw"
          preload
          className="aspect-square h-auto w-full object-cover"
        />
      </div>
      <span aria-hidden className="ott-tape ott-tape--gingham -top-3 left-1/2 w-[30%] -translate-x-1/2 rotate-[-4deg]" style={{ "--tape": "var(--color-sage)" } as CSSProperties} />
      <Orn name="posy" className="pointer-events-none absolute -bottom-[10%] -left-[10%] w-[38%] rotate-[-8deg]" />
      <Orn name="butterfly" className="pointer-events-none absolute -right-[4%] -top-[6%] w-[14%] rotate-12" />
    </div>
  );
}

function Washes() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
      <div className="absolute -right-40 -top-40 size-[44rem] rounded-full bg-[radial-gradient(closest-side,rgb(244_199_195/0.7),rgb(244_199_195/0.25)_60%,transparent)]" />
      <div className="absolute -left-48 top-[38%] size-[36rem] rounded-full bg-[radial-gradient(closest-side,rgb(180_200_166/0.38),transparent)]" />
      <div className="absolute left-[30%] -top-32 size-[26rem] rounded-full bg-[radial-gradient(closest-side,rgb(242_210_126/0.28),transparent)]" />
    </div>
  );
}

/**
 * Each design the page is about: its chapter opener and the photo page after
 * it, who it suits, and (where there is more than one to choose from) a link
 * that starts a book in it.
 */
function Designs({ page }: { page: LandingPage }) {
  const designs = page.designs.map(designById);
  const all = page.slug === "designs";
  const samples = page.samples ?? "dog";
  const ownLinks = designs.length > 1;
  return (
    <section aria-labelledby="designs-heading" className="relative w-full py-14 sm:py-20">
      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow">{all ? "All fifteen" : designs.length > 1 ? "The designs" : "The design"}</p>
          <h2 id="designs-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            {page.designsHeading}
          </h2>
        </div>

        <div className="mt-10 grid gap-8 sm:gap-10">
          {designs.map((design) => (
            <section
              key={design.id}
              id={design.id}
              aria-labelledby={`design-${design.id}`}
              className="scroll-mt-6 rounded-[2rem] p-4 sm:p-8"
              style={{ backgroundColor: design.wash }}
            >
              <div className="grid grid-cols-2 gap-3 sm:gap-5">
                {(["opener", "photos"] as const).map((which, i) => (
                  <div
                    key={which}
                    className={`overflow-hidden rounded-[4px] bg-card shadow-book ${i ? "rotate-[1.5deg]" : "-rotate-[1.5deg]"}`}
                  >
                    <Image
                      src={designPage(design.id, which, samples)}
                      alt={designPageAlt(design, which, samples)}
                      width={880}
                      height={880}
                      sizes="(min-width: 1152px) 520px, 46vw"
                      className="h-auto w-full"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-6 text-center sm:mt-8">
                <h3 id={`design-${design.id}`} className="font-display text-xl font-bold text-ink sm:text-2xl">
                  {design.name}
                </h3>
                <p className="ott-hand mt-1 text-2xl text-rose sm:text-[1.75rem]">{design.forWho}</p>
                <p className="mx-auto mt-1 max-w-lg text-base leading-7 text-ink-soft">{design.blurb}</p>
                {ownLinks ? (
                  <p className="mt-4">
                    <Link
                      href={designStartPath(page, design.id)}
                      className="ott-btn-soft px-4 text-sm"
                    >
                      Start with {design.name}
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </p>
                ) : null}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-6 text-center text-sm leading-6 text-ink-faint">{page.designsNote}</p>
        {all ? null : (
          <p className="mt-3 text-center">
            <Link href="/designs" className="font-semibold text-rose-deep underline decoration-blush decoration-2 underline-offset-4 hover:decoration-rose">
              See all 15 designs
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: "Drop in their photos",
    body: "From your phone or computer. Any album, any order, blurry favorites welcome.",
    badge: "var(--color-blush)",
  },
  {
    title: "We sort them into chapters",
    body: "By the times and places of their life, and we write their story, one chapter at a time.",
    badge: "var(--color-butter)",
  },
  {
    title: "Read your free preview",
    body: `The first ${TEASER_PAGE_COUNT} pages are free, no card needed. Change any words, photos or the design.`,
    badge: "var(--color-lilac)",
  },
  {
    title: "Order the hardcover",
    body: "An 8.5 × 8.5 inch hardcover, printed to order and sent to your door in the United States.",
    badge: "var(--color-sage)",
  },
] as const;

function Steps({ start }: { start: string }) {
  return (
    <section aria-labelledby="steps-heading" className="relative w-full bg-blush-wash/60">
      <div aria-hidden className="ott-scallop-edge text-[rgb(251_234_230/0.6)]" />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow">How it works</p>
          <h2 id="steps-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            From your camera roll to their book
          </h2>
        </div>
        <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col items-center text-center">
              <span
                aria-hidden
                className="flex size-11 items-center justify-center rounded-full border-[3px] border-white font-display text-lg font-bold text-ink shadow-lift"
                style={{ backgroundColor: step.badge }}
              >
                {i + 1}
              </span>
              <h3 className="mt-4 text-balance font-display text-xl font-bold leading-snug text-ink">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-2 max-w-[18rem] text-pretty text-base leading-7 text-ink-soft">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex justify-center">
          <CtaButton className="w-full sm:w-auto" href={start} />
        </div>
      </div>
    </section>
  );
}

/** The hardcover's price and what it includes, from the same helpers the home page's pricing uses. */
function Price() {
  const now = hardcoverFromNow();
  const onSale = now < HARDCOVER_FROM;
  const points = [
    "8.5 × 8.5 in hardcover, matte cover",
    `${BASE_CHAPTERS} chapters included, more if their story needs them`,
    "The digital PDF, included free",
    `Extra copies for family, ${Math.round(EXTRA_COPY_DISCOUNT * 100)}% off`,
    "Ships within the United States, shipping added at checkout",
    "Free reprint if it arrives damaged or misprinted",
  ];
  return (
    <section aria-labelledby="price-heading" className="relative w-full ott-paper-dots">
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-8 sm:py-20">
        <div className="text-center">
          <p className="ott-eyebrow">Pricing, plainly</p>
          <h2 id="price-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Free to make. Love it, then keep it.
          </h2>
        </div>
        <div className="ott-card relative mt-10 flex flex-col p-6 sm:p-8">
          <span aria-hidden className="ott-tape ott-tape--dots -top-3 left-1/2 w-28 -translate-x-1/2 rotate-[-3deg]" style={{ "--tape": "var(--color-peony)" } as CSSProperties} />
          <span className="flex size-12 items-center justify-center rounded-full bg-blush-wash text-rose-deep">
            <BookHeart aria-hidden className="size-6" />
          </span>
          <h3 className="mt-4 font-display text-xl font-bold text-ink">Hardcover keepsake</h3>
          {onSale ? (
            <p className="mt-2 w-fit rounded-full bg-blush-wash px-3 py-1 text-sm font-semibold text-rose-deep">
              {LAUNCH_SALE.name}: {LAUNCH_SALE_PERCENT}% off until {LAUNCH_SALE.lastDayLabel}
            </p>
          ) : null}
          <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-ink">
            <span className="text-sm font-semibold text-ink-soft">from</span>
            {onSale ? (
              <s className="font-display text-2xl text-ink-faint decoration-rose decoration-2">{formatPrice(HARDCOVER_FROM)}</s>
            ) : null}
            <span className="font-display text-4xl font-bold tracking-tight">{formatPrice(now)}</span>
          </p>
          <p className="ott-hand mt-1 text-xl text-rose">read every page free before you pay</p>
          <ul className="mt-5 grid gap-2.5 border-t border-dashed border-line pt-5">
            {points.map((point) => (
              <li key={point} className="flex gap-2.5 text-[0.95rem] leading-6 text-ink-soft">
                <Orn name="forget-me-not" className="mt-1 size-4 shrink-0" />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** The page's questions, as the home page shows its own: native `<details>`, so they open without script. */
function Questions({ faqs }: { faqs: readonly LandingFaq[] }) {
  return (
    <section aria-labelledby="faq-heading" className="relative w-full overflow-x-clip bg-lilac-wash/50">
      <div aria-hidden className="ott-scallop-edge text-[rgb(241_235_248/0.5)]" />
      <div className="relative mx-auto max-w-3xl px-4 py-14 sm:px-8 sm:py-20">
        <div className="text-center">
          <p className="ott-eyebrow">Good questions</p>
          <h2 id="faq-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Questions, answered
          </h2>
        </div>
        <div className="mt-10 grid gap-3.5">
          {faqs.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgb(59_42_49/0.06)] transition-shadow open:shadow-lift"
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left font-display text-lg font-bold text-ink marker:content-none sm:px-6 [&::-webkit-details-marker]:hidden">
                <span>{faq.question}</span>
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blush-wash text-rose-deep transition-transform group-open:rotate-45"
                >
                  <Plus className="size-4" strokeWidth={2.6} />
                </span>
              </summary>
              <p className="px-5 pb-5 text-base leading-7 text-ink-soft sm:px-6">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The other pages of this kind, so each one leads to the rest. */
function MorePages({ current }: { current: string }) {
  const others = LANDING_PAGES.filter((page) => page.slug !== current);
  return (
    <nav aria-labelledby="more-heading" className="relative w-full">
      <div className="mx-auto max-w-4xl px-4 pt-14 text-center sm:px-8">
        <h2 id="more-heading" className="font-display text-2xl font-bold text-ink">
          More books we make
        </h2>
        <ul className="mt-5 flex flex-wrap justify-center gap-2.5">
          {others.map((page) => (
            <li key={page.slug}>
              <Link href={`/${page.slug}`} className="ott-btn-soft px-4 text-sm">
                {page.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
