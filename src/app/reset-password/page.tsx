import type { Metadata } from "next";
import Link from "next/link";

import { PaperCard, PaperPage } from "@/components/landing/PaperPage";
import { ResetPasswordForm } from "@/app/reset-password/ResetPasswordForm";
import { createAuthServerClient } from "@/lib/supabase/auth-server";

export const metadata: Metadata = {
  title: "Reset your password | ourTailTales",
  robots: { index: false, follow: false },
};

/**
 * Where the "reset your password" email lands, after `/auth/callback`
 * exchanges the emailed code for a session.
 *
 * That exchange is what proves this visitor followed a link that went only to
 * their own inbox, so by the time this renders there is either a fresh
 * session to set a new password on, or there isn't — a stale or already-used
 * link fails the exchange upstream and never reaches this page with a
 * session at all. There is no separate "confirm it's you" step here for the
 * same reason `/claim` skips one: arriving here signed in already is the
 * confirmation.
 */
export default async function ResetPasswordPage() {
  const supabase = await createAuthServerClient();
  const { data: authData } = await supabase.auth.getUser();

  return (
    <PaperPage>
      <PaperCard className="mt-8 p-6 sm:p-8">
        {authData.user ? (
          <>
            <p className="ott-eyebrow">
              Your account
            </p>
            <h1 className="mt-1.5 text-balance font-display text-3xl font-bold text-ink">
              Choose a new password
            </h1>
            <p className="mt-2.5 text-base leading-7 text-ink-soft">
              Pick something you&rsquo;ll remember. You&rsquo;ll stay signed in
              with it right after.
            </p>

            <ResetPasswordForm />
          </>
        ) : (
          <>
            <p className="ott-eyebrow">
              Link expired
            </p>
            <h1 className="mt-1.5 text-balance font-display text-3xl font-bold text-ink">
              This reset link didn&rsquo;t work
            </h1>
            <p className="mt-2.5 text-base leading-7 text-ink-soft">
              It may have already been used, or it&rsquo;s more than an hour
              old. Head back and ask for a new one from the sign-in form.
            </p>
            <Link
              href="/"
              className="ott-btn mt-6 w-full"
            >
              Back to ourTailTales
            </Link>
          </>
        )}
      </PaperCard>
    </PaperPage>
  );
}
