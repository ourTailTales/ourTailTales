import { DIGITAL_PRICE, PDF_CREDIT_DAYS, pdfCreditAmount } from "@/lib/pricing";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A PDF credit a book can still use: how much, and until when. */
export type PdfCredit = {
  /** In dollars, before it is held to the price of the book it comes off. */
  amount: number;
  /** ISO time after which it no longer counts. */
  expiresAt: string;
};

/**
 * Whether a bought PDF still counts toward the hardcover, from what is known
 * about it. Kept apart from the lookups so the rule can be tested on its own.
 *
 * - The PDF was bought on its own. A PDF that came free with a hardcover is
 *   recorded the same way on the draft, and is not a credit.
 * - It was bought within `PDF_CREDIT_DAYS`.
 * - No paid hardcover of this book has used the credit already.
 */
export function pdfCreditRule(args: {
  purchasedAt: string | null;
  paidCents: number | null;
  cameWithHardcover: boolean;
  alreadyUsed: boolean;
  now?: number;
}): PdfCredit | null {
  if (!args.purchasedAt || args.cameWithHardcover || args.alreadyUsed) return null;
  const bought = Date.parse(args.purchasedAt);
  if (!Number.isFinite(bought)) return null;
  const expires = bought + PDF_CREDIT_DAYS * DAY_MS;
  if ((args.now ?? Date.now()) >= expires) return null;
  const paid = (args.paidCents ?? 0) / 100;
  const amount = pdfCreditAmount(paid, DIGITAL_PRICE);
  if (amount <= 0) return null;
  return { amount, expiresAt: new Date(expires).toISOString() };
}
