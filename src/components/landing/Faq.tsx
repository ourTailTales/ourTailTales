import { Plus } from "lucide-react";

import { CtaButton } from "@/components/landing/CtaButton";
import { Orn } from "@/components/landing/Orn";
import { DIGITAL_PRICE, formatPrice } from "@/components/landing/prices";
import { TEASER_PAGE_COUNT } from "@/lib/book/teaser";
import { DRAFT_TTL_DAYS } from "@/lib/drafts/expiry";
import {
  BASE_PRICE,
  BASE_CHAPTERS,
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  PDF_CREDIT_DAYS,
  chargedPrice,
  launchSaleActive,
  CHAPTER_TIERS,
  EXTRA_COPY_DISCOUNT,
  MIN_PHOTOS_FOR_BOOK,
  MAX_STORY_PAGES_PER_CHAPTER,
  MIN_STORY_PAGES_PER_CHAPTER,
  PHOTOS_PER_CHAPTER_TARGET,
  formatUsd,
} from "@/lib/pricing";
import {
  VIDEO_MEMORIES_PER_PACK,
  VIDEO_MEMORY_PACK_PRICE_CENTS,
} from "@/lib/video-memory/config";
import { videoMemoriesEnabled } from "@/lib/video-memory/flag";

const EXTRA_COPY_PERCENT = Math.round(EXTRA_COPY_DISCOUNT * 100);

/** "$4.99 each for chapters 6 to 12 and $3.99 each for chapters 13 to 50". */
const extraChapterRates = CHAPTER_TIERS.filter((tier) => tier.ratePerChapter > 0)
  .map(
    (tier) =>
      `${formatUsd(tier.ratePerChapter)} each for chapters ${tier.fromChapter} to ${tier.toChapter}`,
  )
  .join(" and ");

/** "During our launch sale, every hardcover is 25% off until November 30, so it starts at $52.49." */
const saleNote = () =>
  launchSaleActive()
    ? ` During our ${LAUNCH_SALE.name.toLowerCase()}, every hardcover is ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}, so it starts at ${formatUsd(chargedPrice(BASE_CHAPTERS))}.`
    : "";

/**
 * The questions the page shows. Video Memory copy only appears while
 * `VIDEO_MEMORIES_ENABLED` is on. Exported so the home page's FAQPage
 * structured data lists exactly the questions that render.
 */
export const buildFaqs = (videoMemories: boolean) => [
  {
    question: "Where do my photos go?",
    answer:
      `Your original photos are read on your own device. Small previews of them are sent to us to write the story. Your preview link works for ${DRAFT_TTL_DAYS} days. A free account saves the book to your library. The full print files are uploaded when you order.`,
  },
  {
    question: "Is it just for dogs?",
    answer:
      "Not at all. Cats and dogs are who we make the most books for, and it works for any pet with a camera roll full of them: rabbits, horses, birds and the rest. Tap Other, tell us what kind of animal they are, and their story is written about them.",
  },
  {
    question: "How many photos do I need?",
    answer:
      `At least ${MIN_PHOTOS_FOR_BOOK} usable ${videoMemories ? "photos or videos" : "photos"} for the hardcover. Each chapter uses ${PHOTOS_PER_CHAPTER_TARGET.min} to ${PHOTOS_PER_CHAPTER_TARGET.max} photos, so a larger album can fill more chapters without repeating images.`,
  },
  {
    question: "What does the book cost?",
    answer:
      `${formatUsd(BASE_PRICE)} covers the hardcover and its first ${BASE_CHAPTERS} chapters. Extra chapters are ${extraChapterRates}.${saleNote()} Every chapter runs ${MIN_STORY_PAGES_PER_CHAPTER} to ${MAX_STORY_PAGES_PER_CHAPTER} pages. Shipping is added at checkout, and we ship within the United States. Extra copies of the same book are ${EXTRA_COPY_PERCENT}% off, and the digital PDF comes free with the hardcover. The digital PDF on its own is ${formatPrice(DIGITAL_PRICE)}, and if you order the hardcover of the same book within ${PDF_CREDIT_DAYS} days, what you paid for the PDF comes off.${
        videoMemories
          ? ` Optional Video Memories come in packs of ${VIDEO_MEMORIES_PER_PACK} QR-linked videos for ${formatUsd(VIDEO_MEMORY_PACK_PRICE_CENTS / 100)}.`
          : ""
      }`,
  },
  {
    question: "Can I edit the story?",
    answer:
      "Yes. After we draft the chapters from your album, you can change titles, opening words, photo order, and the cover photo before you order.",
  },
  ...(videoMemories
    ? [
        {
          question: "What is a Video Memory?",
          answer:
            "A short video you place in the book. In print it appears as a page with a QR code so you can watch that moment again from your phone.",
        },
      ]
    : []),
  {
    question: "What if my book arrives damaged or misprinted?",
    answer:
      "Email us within 30 days of delivery with a photo. We reprint it and send a new copy at no cost. You can read the whole book before you order, so the reprint covers printing and shipping damage, not changes to the story.",
  },
  {
    question: "Can I get a free version before I pay anything?",
    answer:
      `Yes. Tap “Make their book”, add your photos, and we build a free preview of the story in minutes. The first ${TEASER_PAGE_COUNT} pages are free. The whole book opens with a free account. No credit card needed. Only order the hardcover once you have read it and love it.`,
  },
] as const;

/**
 * Questions, answered, as a stack of index cards. Native `<details>`, so each
 * one opens with a tap, a click or the keyboard, and still works with
 * scripting off.
 */
export function Faq() {
  const faqs = buildFaqs(videoMemoriesEnabled());
  return (
    <section aria-labelledby="faq-heading" className="relative w-full overflow-x-clip bg-lilac-wash/50">
      <div aria-hidden className="ott-scallop-edge text-[rgb(241_235_248/0.5)]" />
      <Orn name="posy" className="pointer-events-none absolute -right-16 -top-6 hidden w-64 rotate-[200deg] lg:block" />
      <div className="relative mx-auto max-w-3xl px-4 py-16 sm:px-8 sm:py-24">
        <div className="text-center">
          <p className="ott-eyebrow">Good questions</p>
          <h2 id="faq-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Questions, answered
          </h2>
          <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
            The short version of how their photos become a book you can hold.
          </p>
        </div>

        <div className="mt-10 grid gap-3.5">
          {faqs.map((faq, i) => (
            <details
              key={faq.question}
              style={{ ["--i" as string]: Math.min(i, 6) }}
              className="ott-reveal group rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgb(59_42_49/0.06)] transition-shadow open:shadow-lift"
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
              <p className="px-5 pb-5 text-base leading-7 text-ink-soft sm:px-6">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * The last word on the page: the line the brand has always opened with, now
 * used to close, under a garland, with the button one more time.
 */
export function FinalCta({ href }: { href?: string } = {}) {
  return (
    <section aria-labelledby="final-heading" className="relative w-full overflow-hidden">
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-16 text-center sm:px-8 sm:pb-28 sm:pt-20">
        <Orn name="garland" className="ott-reveal ott-reveal--bloom mx-auto h-auto w-full max-w-xl" />
        <h2 id="final-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-6 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-5xl sm:leading-tight">
          Their story is still in your camera roll.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-ink-soft">
          Let&rsquo;s get it out and onto paper, where it belongs.
        </p>
        <div className="mt-8 flex justify-center">
          <CtaButton className="w-full sm:w-auto" href={href} />
        </div>
      </div>
    </section>
  );
}
