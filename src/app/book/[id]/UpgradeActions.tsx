"use client";

import { ArrowRight, BookOpen } from "lucide-react";

import { createPathForEmail } from "@/components/auth/auth-flow";
import { ClaimAndBuyDigital } from "@/components/ClaimAndBuyDigital";
import { formatUsd } from "@/lib/pricing";

/**
 * The two ways to pay, shown under the free account offer rather than instead
 * of it.
 */
export function UpgradeActions({
  draftId,
  secret,
  digitalPrice,
  hardcoverPrice,
  knownEmail,
}: {
  draftId: string;
  secret: string;
  digitalPrice: number;
  hardcoverPrice: number;
  knownEmail: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <ClaimAndBuyDigital
        draftId={draftId}
        secret={secret}
        price={digitalPrice}
        knownEmail={knownEmail}
        className="flex-1"
      />
      <a
        // With the address, so the editor opens this person's book and not an
        // empty one.
        href={createPathForEmail(knownEmail)}
        className="ott-btn-soft flex-1"
      >
        <BookOpen aria-hidden className="size-4" />
        Order the hardcover from {formatUsd(hardcoverPrice)}
        <ArrowRight aria-hidden className="size-4" />
      </a>
    </div>
  );
}
