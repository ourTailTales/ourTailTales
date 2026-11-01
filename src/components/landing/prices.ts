import {
  BASE_CHAPTERS,
  BASE_PRICE,
  DIGITAL_PRICE as FLAT_DIGITAL_PRICE,
  chargedPrice,
  formatUsd,
} from "@/lib/pricing";

/**
 * The two prices the landing page quotes, under the names the page uses for
 * them. Both come straight from `src/lib/pricing.ts`, the one source of truth
 * that checkout charges from, so the page can never advertise a price the
 * checkout does not honour.
 */

/** The hardcover's starting list price: five chapters, with the PDF included. */
export const HARDCOVER_FROM: number = BASE_PRICE;

/**
 * The hardcover's starting price today, with any sale taken off. A function,
 * not a constant, so a sale ending is noticed on the next render.
 */
export const hardcoverFromNow = (): number => chargedPrice(BASE_CHAPTERS);

/** The digital PDF on its own: one flat price whatever the book's length. */
export const DIGITAL_PRICE: number = FLAT_DIGITAL_PRICE;

export const formatPrice = formatUsd;
