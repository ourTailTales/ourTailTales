import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PaperCard, PaperPage } from "@/components/landing/PaperPage";
import { ClaimForm } from "@/app/claim/[id]/ClaimForm";
import { createPathForEmail } from "@/components/auth/auth-flow";
import { loadDraftPreview } from "@/lib/drafts/preview";
import { draftLeadEmail } from "@/lib/drafts/lead";
import { createAuthServerClient } from "@/lib/supabase/auth-server";

export const metadata: Metadata = {
  title: "Open your book | ourTailTales",
  robots: { index: false, follow: false },
};

/**
 * Where the link in the welcome email lands.
 *
 * The customer read their first ten pages in an attachment and came back for
 * the rest, so this page has exactly one job: take a password and let them in.
 * There is no separate "confirm your email" step afterwards, because arriving
 * here at all means they opened a link that went only to their own inbox —
 * that *is* the confirmation, and a second one would strand them one click
 * from the thing they came for.
 */
export default async function ClaimPage({
  params,
  searchParams,
}: PageProps<"/claim/[id]">) {
  const { id } = await params;
  const { k, mode } = await searchParams;
  const secret = typeof k === "string" && k.length > 0 ? k : null;

  const draft = await loadDraftPreview(id, secret);
  if (!draft || !secret) notFound();

  const supabase = await createAuthServerClient();
  const { data: authData } = await supabase.auth.getUser();
  const signedIn = Boolean(authData.user);

  const knownEmail = await draftLeadEmail(id);
  const name = draft.petName.trim();

  return (
    <PaperPage>
      <PaperCard className="mt-8 p-6 sm:p-8">
        <p className="ott-eyebrow">
          Your book
        </p>
        <h1 className="mt-1.5 text-balance font-display text-3xl font-bold text-ink">
          {name ? `${possessive(name)} whole story` : "Your pet’s whole story"}
        </h1>
        <p className="mt-2.5 text-pretty text-base leading-7 text-ink-soft">
          {draft.chapterCount
            ? `All ${draft.chapterCount} chapters, and every page between them.`
            : "Every chapter, and every page between them."}{" "}
          Pick a password and every page opens. To change it, open it on the device you made it on.
        </p>

        {signedIn ? (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-ink-soft">
              You are signed in.
            </p>
            <Link
              // The album in this browser is filed under the address the book
              // was made with. Without it the editor opens an empty book.
              href={createPathForEmail(knownEmail)}
              className="ott-btn w-full"
            >
              Open your book
            </Link>
          </div>
        ) : (
          <ClaimForm
            knownEmail={knownEmail}
            initialMode={mode === "signin" ? "signin" : "signup"}
          />
        )}

        {draft.pdfUrl ? (
          <p className="mt-6 border-t border-dashed border-line pt-5 text-sm text-ink-faint">
            <a
              href={draft.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-rose-deep"
            >
              Read the free pages again
            </a>{" "}
            without making an account.
          </p>
        ) : null}
      </PaperCard>
    </PaperPage>
  );
}

function possessive(name: string): string {
  return /s$/i.test(name.trim()) ? `${name.trim()}’` : `${name.trim()}’s`;
}
