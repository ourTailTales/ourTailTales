import type { CSSProperties, ReactNode } from "react";
import { BookHeart, FileHeart, HandHeart, LockKeyhole, RefreshCcw, Truck, BookOpenCheck } from "lucide-react";

import { CtaButton } from "@/components/landing/CtaButton";
import { Orn } from "@/components/landing/Orn";
import { DIGITAL_PRICE, HARDCOVER_FROM, formatPrice, hardcoverFromNow } from "@/components/landing/prices";
import {
  DELIVERY_LINE,
  OFFER_NAME,
  OFFER_PROMISE,
  REPRINT_WINDOW_DAYS,
  VALUE_STACK,
} from "@/lib/offer";
import {
  BASE_CHAPTERS,
  CHAPTER_TIERS,
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  PDF_CREDIT_DAYS,
  formatUsd,
} from "@/lib/pricing";

/**
 * "$4.99 each, $3.99 after chapter 12": every paid band's real rate, so the
 * line never quotes only the cheapest one.
 */
const extraChapterRates = CHAPTER_TIERS.filter((tier) => tier.ratePerChapter > 0)
  .map((tier, index) =>
    index === 0
      ? `${formatUsd(tier.ratePerChapter)} each`
      : `${formatUsd(tier.ratePerChapter)} after chapter ${tier.fromChapter - 1}`,
  )
  .join(", ");

/**
 * Pricing, plainly, and the promises that make paying feel safe.
 *
 * The old page quoted one price beside a long feature list and asked for an
 * email three more times. A visitor deciding whether to start wants two
 * answers before anything else: "what will this cost me?" and "what if it
 * goes wrong?" So this is three cards (free to make, the hardcover, the PDF)
 * and four short promises, then the same button as the top of the page.
 * Every number comes from `src/lib/pricing.ts` (see `prices.ts`), and the
 * hardcover's promise, what comes with it and when it arrives come from
 * `src/lib/offer.ts`.
 */
export function ProductListing() {
  const hardcoverNow = hardcoverFromNow();
  const onSale = hardcoverNow < HARDCOVER_FROM;
  return (
    <section aria-labelledby="pricing-heading" className="relative w-full ott-paper-dots">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow ott-reveal">Pricing, plainly</p>
          <h2 id="pricing-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Make it free. Love it, then keep it.
          </h2>
          <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
            You read the whole book before you pay anything, and you only pay
            for the version you want to keep.
          </p>
        </div>

        <ul className="mt-12 grid items-stretch gap-6 md:grid-cols-[1fr_1.15fr_1fr] md:gap-5 lg:gap-7">
          <PriceCard
            icon={<HandHeart aria-hidden className="size-6" />}
            iconWash="var(--color-sage-wash)"
            name="Make & read"
            price="Free"
            note="no card needed"
            points={[
              "Your whole book, written and laid out",
              "Read every page before you decide",
              "Saved to your free account",
            ]}
          />
          <PriceCard
            featured
            icon={<BookHeart aria-hidden className="size-6" />}
            iconWash="var(--color-blush-wash)"
            name="Hardcover keepsake"
            price={formatPrice(hardcoverNow)}
            wasPrice={onSale ? formatPrice(HARDCOVER_FROM) : undefined}
            pricePrefix="from"
            badge={onSale ? `${LAUNCH_SALE.name}: ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}` : undefined}
            delivery={DELIVERY_LINE}
            promise={{ name: OFFER_NAME, line: OFFER_PROMISE }}
            points={VALUE_STACK}
            footnote={`${BASE_CHAPTERS} chapters included. Longer story? Extra chapters ${extraChapterRates}. Shipping is added at checkout.`}
          />
          <PriceCard
            icon={<FileHeart aria-hidden className="size-6" />}
            iconWash="var(--color-lilac-wash)"
            name="Digital PDF"
            price={formatPrice(DIGITAL_PRICE)}
            note="no printing, no shipping"
            points={[
              "The whole book, without the watermark",
              "Keep it, share it, print pages at home",
              `Counts toward the hardcover for ${PDF_CREDIT_DAYS} days`,
            ]}
          />
        </ul>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Our promises">
          <Promise icon={<LockKeyhole aria-hidden className="size-5" />} title="Your photos stay yours">
            Your full-size photos stay on your device until you order.
          </Promise>
          <Promise icon={<BookOpenCheck aria-hidden className="size-5" />} title="Read it all first">
            Every page is yours to read and change before you pay.
          </Promise>
          <Promise icon={<RefreshCcw aria-hidden className="size-5" />} title="Free reprint">
            If it arrives damaged or misprinted, we reprint it free within {REPRINT_WINDOW_DAYS} days.
          </Promise>
          <Promise icon={<Truck aria-hidden className="size-5" />} title="Ships in the US">
            Printed to order and sent to your door, anywhere in the United States.
          </Promise>
        </ul>

        <div className="mt-12 flex justify-center">
          <CtaButton className="w-full sm:w-auto" />
        </div>
      </div>
    </section>
  );
}

function PriceCard({
  icon,
  iconWash,
  name,
  price,
  wasPrice,
  pricePrefix,
  badge,
  note,
  delivery,
  promise,
  points,
  footnote,
  featured = false,
}: {
  icon: ReactNode;
  iconWash: string;
  name: string;
  price: string;
  /** The list price, struck through, while a sale is on. */
  wasPrice?: string;
  pricePrefix?: string;
  /** A short line above the price, for a sale. */
  badge?: string;
  note?: string;
  /** When it arrives, shown beside the price. */
  delivery?: string;
  /** The offer's promise, shown straight under the price. */
  promise?: { name: string; line: string };
  points: readonly string[];
  /** A small line under the points, for the fine print. */
  footnote?: string;
  featured?: boolean;
}) {
  return (
    <li
      className={`ott-card relative flex flex-col p-6 sm:p-7 ${
        featured ? "border-2 border-blush md:-my-3 md:py-9" : ""
      }`}
    >
      {featured ? (
        <>
          <span aria-hidden className="ott-tape ott-tape--dots -top-3 left-1/2 w-28 -translate-x-1/2 rotate-[-3deg]" style={{ "--tape": "var(--color-peony)" } as CSSProperties} />
          <Orn name="posy-wide" className="pointer-events-none absolute -right-10 -top-12 w-32 rotate-[25deg]" />
        </>
      ) : null}
      <span
        className="flex size-12 items-center justify-center rounded-full text-rose-deep"
        style={{ backgroundColor: iconWash }}
      >
        {icon}
      </span>
      <h3 className="mt-4 font-display text-xl font-bold text-ink">{name}</h3>
      {badge ? (
        <p className="mt-2 w-fit rounded-full bg-blush-wash px-3 py-1 text-sm font-semibold text-rose-deep">
          {badge}
        </p>
      ) : null}
      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-ink">
        {pricePrefix ? <span className="text-sm font-semibold text-ink-soft">{pricePrefix}</span> : null}
        {wasPrice ? (
          <s className="font-display text-2xl text-ink-faint decoration-rose decoration-2">{wasPrice}</s>
        ) : null}
        <span className="font-display text-4xl font-bold tracking-tight">{price}</span>
      </p>
      {delivery ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-soft">
          <Truck aria-hidden className="size-4 shrink-0 text-sage-deep" />
          {delivery}
        </p>
      ) : null}
      {promise ? (
        <div className="mt-3 rounded-2xl border border-blush bg-blush-wash/70 px-4 py-3">
          <p className="flex items-center gap-1.5 font-display text-lg font-bold text-rose-deep">
            <BookOpenCheck aria-hidden className="size-5 shrink-0" />
            {promise.name}
          </p>
          <p className="mt-1 text-[0.95rem] leading-6 text-ink">{promise.line}</p>
        </div>
      ) : null}
      {note ? <p className="ott-hand mt-1 text-xl text-rose">{note}</p> : null}
      <ul className="mt-5 grid gap-2.5 border-t border-dashed border-line pt-5">
        {points.map((point) => (
          <li key={point} className="flex gap-2.5 text-[0.95rem] leading-6 text-ink-soft">
            <Orn name="forget-me-not" className="mt-1 size-4 shrink-0" />
            {point}
          </li>
        ))}
      </ul>
      {footnote ? <p className="mt-4 text-sm leading-6 text-ink-faint">{footnote}</p> : null}
    </li>
  );
}

function Promise({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5 rounded-2xl border border-line bg-card/90 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sage-wash text-sage-deep">
        {icon}
      </span>
      <div>
        <p className="font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-sm leading-6 text-ink-soft">{children}</p>
      </div>
    </li>
  );
}
