"use client";

import { useState } from "react";

import type { ReactNode } from "react";

import { AuthGate, AuthInline } from "@/components/auth/AuthGate";
import { captureClientException } from "@/lib/analytics";
import { postHogHeaders } from "@/lib/posthog-client";
import { formatUsd } from "@/lib/pricing";
import { useIsAuthenticated } from "@/hooks/useIsAuthenticated";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";

/**
 * Buying the clean PDF, without a dead end at "make your free account
 * first".
 *
 * That instruction is not filler copy: `checkout-digital` really has nothing
 * to sell until the whole book is rendered and banked, which only happens
 * once, in the browser that holds the actual photos. On the finishing step in
 * the editor that browser is always this one. On the emailed link it usually
 * is too — but either way, the old door this pointed at was a whole separate
 * page that lost the purchase in progress, needless friction for the case
 * that matters most: the same visitor, same tab, wanting to pay right now.
 *
 * So a click here first asks this browser whether it still has that book's
 * pages at all. If it does, the account (or an existing session) is all
 * that is missing, and this gets it inline — sign up, bank the clean file,
 * finish the checkout it already had underway. If it does not — the emailed
 * link opened on a different device than the one that made the book — there
 * truly is nothing to render from, and no form here changes that; the
 * message says so plainly instead of guessing.
 */
export function ClaimAndBuyDigital({
  draftId: givenDraftId,
  secret: givenSecret,
  prepareDraft,
  price,
  knownEmail,
  label,
  className = "",
  buttonClassName,
  inlineAuth = false,
  disabled = false,
}: {
  /**
   * The server draft the PDF is sold against. May be missing on the buy
   * sheet that follows the reveal: the book has only just been written and
   * nothing has been banked yet. `prepareDraft` makes one on the first tap.
   */
  draftId: string | null;
  secret: string | null;
  prepareDraft?: () => Promise<{ draftId: string; secret: string } | null>;
  price: number;
  knownEmail: string | null;
  /** Overrides the default wording, which leads with the price. */
  label?: ReactNode;
  className?: string;
  /** Overrides the button's look, for a caller with its own. */
  buttonClassName?: string;
  /**
   * Ask for the account in the page, under the button, rather than in a
   * dialog over it. The buy sheet uses this: the account is still required
   * for the PDF, but asking for it should not hide the book being bought.
   */
  inlineAuth?: boolean;
  /** Held, with the reason said by the caller: a book with chapters still to be written. */
  disabled?: boolean;
}) {
  const [prepared, setPrepared] = useState<{ draftId: string; secret: string } | null>(null);
  const draftId = givenDraftId ?? prepared?.draftId ?? null;
  const secret = givenSecret ?? prepared?.secret ?? null;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [claimableHere, setClaimableHere] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const isAuthenticated = useIsAuthenticated();

  const checkout = async (
    ids: { draftId: string; secret: string } | null = draftId && secret ? { draftId, secret } : null,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!ids) return { ok: false, error: "Your book could not be prepared. Please try again." };
    const { draftId, secret } = ids;
    const response = await fetch("/api/stripe/checkout-digital", {
      method: "POST",
      headers: {
        ...postHogHeaders(),
        "Content-Type": "application/json",
        "x-draft-id": draftId,
        authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({ draftId }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    if (response.ok && data.url) {
      window.location.href = data.url;
      return { ok: true };
    }
    return { ok: false, error: data.error };
  };

  /** Whether this browser's local copy is the same book this link points at. */
  const bookIsLocallyAvailable = (id: string | null = draftId): boolean => {
    const state = useOurTailTalesStore.getState();
    return Boolean(id) && state.draftId === id && state.pages.length > 0;
  };

  const finishClaimAndBuy = async (
    ids: { draftId: string; secret: string } | null = draftId && secret ? { draftId, secret } : null,
  ): Promise<void> => {
    // Held by the caller (a chapter still to be written): also after a
    // sign-in that was opened before it was held.
    if (disabled) return;
    setBusy(true);
    setNotice(null);
    try {
      // Loaded on demand. It brings the PDF renderer with it, which this page
      // (opened from an email, often on a phone) should not download to show
      // a button.
      const { renderAndBankFullBook } = await import("@/lib/drafts/claim");
      await renderAndBankFullBook();
      const result = await checkout(ids);
      if (!result.ok) {
        setNotice(result.error ?? "Checkout is not available just yet.");
      }
    } catch (error) {
      captureClientException(error);
      setNotice("Your book could not be prepared. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const buy = async (): Promise<void> => {
    if (disabled) return;
    setBusy(true);
    setNotice(null);
    try {
      let ids = draftId && secret ? { draftId, secret } : null;
      if (!ids && prepareDraft) {
        ids = await prepareDraft();
        if (ids) setPrepared(ids);
      }
      if (!ids) {
        setNotice("Your book could not be prepared. Please try again.");
        return;
      }
      const result = await checkout(ids);
      if (result.ok) return;

      const needsAccount = /make your free account first/i.test(result.error ?? "");
      if (!needsAccount) {
        setNotice(result.error ?? "Checkout is not available just yet.");
        return;
      }

      // Only restore from local storage when the live store does not already
      // have this book — on the editor's own finishing screen it always
      // does. Restoring unconditionally would overwrite whatever is live in
      // memory with the last *persisted* snapshot, which is exactly how a
      // click here could silently roll back edits made since the last
      // autosave, right before rendering the file that gets sold.
      if (!bookIsLocallyAvailable(ids.draftId)) {
        await useOurTailTalesStore.getState().restoreLocalBook(knownEmail);
      }

      if (!bookIsLocallyAvailable(ids.draftId)) {
        setClaimableHere(false);
        setNotice(
          "This book's photos are only saved on the device where you made it. Open this same link there and make your free account. Then you can buy the clean PDF.",
        );
        return;
      }

      setClaimableHere(true);
      if (isAuthenticated) {
        await finishClaimAndBuy(ids);
      } else {
        setAuthOpen(true);
      }
    } catch {
      setNotice("Checkout could not be reached. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => void buy()}
        disabled={busy || disabled}
        className={
          buttonClassName ??
          "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-page-line bg-white px-5 py-3 text-sm font-semibold text-page-ink transition-colors hover:border-periwinkle hover:text-periwinkle-deep disabled:opacity-60"
        }
      >
        {busy ? "Opening checkout…" : (label ?? `${formatUsd(price)} · keep the full PDF`)}
      </button>
      {notice ? (
        <p role="status" className="mt-3 text-sm text-periwinkle-deep">
          {notice}
        </p>
      ) : null}

      {authOpen && claimableHere && inlineAuth ? (
        <div className="mt-3 text-left">
          <AuthInline
            initialEmail={knownEmail}
            title="One last thing: a password"
            blurb="The PDF is kept in your library so you can download it again any time. Pick a password and we'll take you to checkout."
            submitLabel="Continue to checkout"
            onClose={() => setAuthOpen(false)}
            onAuthenticated={() => {
              setAuthOpen(false);
              void finishClaimAndBuy();
            }}
          />
        </div>
      ) : null}

      {authOpen && claimableHere && !inlineAuth && (
        <AuthGate
          initialEmail={knownEmail}
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            setAuthOpen(false);
            void finishClaimAndBuy();
          }}
        />
      )}
    </div>
  );
}
