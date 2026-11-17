import {
  BASE_CHAPTERS,
  DIGITAL_PRICE,
  EXTRA_COPY_DISCOUNT,
  formatUsd,
} from "@/lib/pricing";

/**
 * The offer, in words: "Love it first".
 *
 * What `pricing.ts` is for numbers, this is for the promise. Every place that
 * states the offer (the pricing cards, the hero, the FAQ) reads it from here,
 * so the page can never promise two different things. Numbers come from
 * `pricing.ts`; nothing here sets a price.
 *
 * Copy rules for everything in this file: write ourTailTales exactly, no
 * dashes used as pauses, short plain sentences, no countdowns, and never say
 * or suggest that videos go in the book.
 */

/** The promise's name. */
export const OFFER_NAME = "Love it first";

/** The promise, in one line. */
export const OFFER_PROMISE =
  "Read their whole book before you pay. If it arrives damaged or misprinted, we reprint it free.";

/** The payoff and the promise together, short enough for the hero. */
export const OFFER_HERO_LINE = "Read their whole book free. Pay only if you love it.";

/** What it asks of the customer: almost nothing. */
export const OFFER_EFFORT_LINE = "Drop in the whole album. No sorting, no writing.";

/** What they end up with. */
export const OFFER_DREAM_LINE = "Their whole life, in a book you can hold.";

/** How long the free preview takes. */
export const OFFER_PREVIEW_TIME = "Your preview is ready in minutes.";

/** How long after delivery a damaged or misprinted book is reprinted free. */
export const REPRINT_WINDOW_DAYS = 30;

/**
 * Business days from ordering to the door, for the cheapest delivery option,
 * printing included.
 *
 * SOURCE: a read-only quote from the Lulu SANDBOX `/shipping-options/`
 * endpoint on 2 November 2026 (no order placed), for this book's pod package
 * at 54 and 124 interior pages, one copy, to Austin TX, New York NY, Los
 * Angeles CA and Chicago IL. Checkout shows these same `total_days_min` and
 * `total_days_max` figures as "About {min}–{max} business days, including
 * printing" (`api/lulu/quote`, `ShippingStep`).
 *
 * The cheapest option, and the one checkout selects first, is MAIL ("Economy
 * mail"): 10 to 13 business days (10 to 12 to California). Faster options
 * were GROUND_HD and PRIORITY_MAIL at 8 to 11, EXPEDITED at 5 to 8. Page
 * count made no difference. The range quoted here is the slowest default so
 * the promise holds for every address; re-check it against production Lulu
 * quotes, which can differ from the sandbox.
 *
 * CHECKED against production on 17 November 2026: Lulu's public pricing
 * calculator (lulu.com/pricing), same pod package, one copy, destination US
 * (country only, no street address), gave MAIL as 11 to 13 days. The upper
 * bound the promise rests on holds; the lower one is a day later there than
 * in the sandbox's California quote, which "about" covers.
 */
export const DELIVERY_BUSINESS_DAYS = { min: 10, max: 13 } as const;

/**
 * Of those days, how many the printer takes before the book leaves it.
 *
 * SOURCE: Lulu's stated production time of 3 to 5 business days, with
 * hardcovers at the long end (lulu.com/create, blog.lulu.com/fast-book-printing).
 * The rest of `DELIVERY_BUSINESS_DAYS` is the carrier's, which is how the
 * product's structured data splits the delivery time Google asks for.
 */
export const PRINT_BUSINESS_DAYS = { min: 3, max: 5 } as const;

/**
 * What the cheapest delivery costs, in US dollars, for one hardcover to
 * anywhere in the United States, before any sales tax.
 *
 * SOURCE: Lulu's public pricing calculator (lulu.com/pricing, its
 * `dispatcherShippingMethods` quote) on 17 November 2026, for this book's pod
 * package (0850X0850.FC.PRE.CW.080CW444.MXX), one copy, destination US: "Mail"
 * at $5.69, the same at 54 and 124 interior pages. Checkout charges Lulu's own
 * shipping figure unchanged (`customerShippingPrice`), so this is the lowest
 * a customer pays. Faster options started at $13.74. Re-check it if Lulu
 * changes its rates; it is only quoted in the structured data.
 */
export const SHIPPING_FROM_USD = 5.69;

/** "At your door in about 10 to 13 business days" */
export const DELIVERY_LINE = `At your door in about ${DELIVERY_BUSINESS_DAYS.min} to ${DELIVERY_BUSINESS_DAYS.max} business days`;

const EXTRA_COPY_PERCENT = Math.round(EXTRA_COPY_DISCOUNT * 100);

/**
 * Everything a hardcover comes with, in the order it is listed.
 *
 * The hardcover's length is stated in chapters, not pages: a chapter runs
 * three to ten pages depending on its photos (`pricing.ts`), so a page count
 * would not be true of every book.
 */
export const VALUE_STACK: readonly string[] = [
  `The hardcover: 8.5 inch square, ${BASE_CHAPTERS} chapters and up`,
  `The digital PDF, free with every hardcover (worth ${formatUsd(DIGITAL_PRICE)})`,
  "Unlimited edits before print: titles, words, photo order, cover and design",
  "A phone wallpaper and a square cover image to share",
  `${EXTRA_COPY_PERCENT}% off every extra copy`,
];

/** The FAQ's answer to "When will it arrive?" */
export const FAQ_WHEN_WILL_IT_ARRIVE =
  `${OFFER_PREVIEW_TIME} Once you order the hardcover, it is printed for you and arrives in about ${DELIVERY_BUSINESS_DAYS.min} to ${DELIVERY_BUSINESS_DAYS.max} business days with standard shipping. Faster shipping is offered at checkout. We ship within the United States only.`;

/** The FAQ's answer to "What if I don't love it?" */
export const FAQ_WHAT_IF_I_DONT_LOVE_IT =
  `You read every page before you pay, so you only order once you love it. Until then, change anything you like, as many times as you like: titles, words, photo order, the cover and the design. If your book arrives damaged or misprinted, email us within ${REPRINT_WINDOW_DAYS} days of delivery with a photo and we reprint it free.`;
