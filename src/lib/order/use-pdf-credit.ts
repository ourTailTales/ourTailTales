"use client";

import { useEffect, useState } from "react";

import type { PdfCredit } from "@/lib/order/pdf-credit-rule";

/** What the server says about this draft's PDF, for the buy sheet. */
export type PdfCreditState = {
  /** False until the server has answered (and always without a draft). */
  loaded: boolean;
  /** Whether this draft's PDF has been bought, on its own or with a hardcover. */
  purchased: boolean;
  /** The credit it can still use, if any. */
  credit: PdfCredit | null;
};

/**
 * One question per draft at a time. The buy sheet, the bar under the book and
 * the reveal all read this, and each answer can mean a call to Stripe, so
 * they share it for a minute rather than asking three times.
 */
const asked = new Map<string, { at: number; answer: Promise<PdfCreditState> }>();
const SHARE_FOR_MS = 60_000;

function ask(draftId: string, secret: string): Promise<PdfCreditState> {
  const cached = asked.get(draftId);
  if (cached && Date.now() - cached.at < SHARE_FOR_MS) return cached.answer;
  const answer = fetch("/api/drafts/status", {
    headers: { "x-draft-id": draftId, authorization: `Bearer ${secret}` },
  })
    .then(async (response): Promise<PdfCreditState> => {
      if (!response.ok) return NO_DRAFT;
      const data = (await response.json().catch(() => ({}))) as {
        pdfCredit?: PdfCredit | null;
        purchased?: unknown;
      };
      return { loaded: true, purchased: Boolean(data.purchased), credit: data.pdfCredit ?? null };
    })
    .catch(() => NO_DRAFT);
  asked.set(draftId, { at: Date.now(), answer });
  return answer;
}

const UNKNOWN: PdfCreditState = { loaded: false, purchased: false, credit: null };
const NO_DRAFT: PdfCreditState = { loaded: true, purchased: false, credit: null };

/**
 * The PDF credit this draft can still use, asked of the server once per
 * draft.
 *
 * Only ever a quote: the order works the credit out again when it is opened.
 */
export function usePdfCredit(draftId: string | null, secret: string | null): PdfCreditState {
  const [answer, setAnswer] = useState<{ key: string; value: PdfCreditState } | null>(null);

  useEffect(() => {
    if (!draftId || !secret) return;
    let cancelled = false;
    void ask(draftId, secret).then((value) => {
      if (!cancelled) setAnswer({ key: draftId, value });
    });
    return () => {
      cancelled = true;
    };
  }, [draftId, secret]);

  if (!draftId || !secret) return NO_DRAFT;
  return answer?.key === draftId ? answer.value : UNKNOWN;
}
