import Link from "next/link";

import { BrandMark } from "@/components/BrandMark";
import { CheckoutNotice } from "@/components/checkout/ui";
import type { CheckoutRefusal } from "@/lib/order/checkout-access";

/** Why this checkout cannot be shown, in the same words on every step. */
export function CheckoutRefused({
  reason,
  orderHref,
}: {
  reason: CheckoutRefusal;
  /** Known when the order was found but is past paying for. */
  orderHref?: string | null;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-10 sm:pt-16">
      <header className="flex items-center justify-between gap-4">
        <BrandMark href="/" size="md" />
        <p className="text-xs font-medium tracking-wide text-ink-faint">Checkout</p>
      </header>

      {reason === "not_configured" ? (
        <CheckoutNotice title="Checkout is not connected yet">
          Supabase credentials are missing, so orders cannot be stored. Add{" "}
          <code className="text-periwinkle-deep">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="text-periwinkle-deep">SUPABASE_SERVICE_ROLE_KEY</code> to{" "}
          <code className="text-periwinkle-deep">.env.local</code> and run the
          migration in <code className="text-periwinkle-deep">supabase/migrations</code>.
        </CheckoutNotice>
      ) : reason === "already_ordered" ? (
        <CheckoutNotice title="This order is already on its way">
          {orderHref ? (
            <Link
              href={orderHref}
              className="underline decoration-line underline-offset-4"
            >
              Check its progress
            </Link>
          ) : (
            "Check the link in your confirmation email"
          )}
          .
        </CheckoutNotice>
      ) : reason === "memories_preparing" ? (
        <CheckoutNotice title="Your book is still being prepared">
          Your Video Memories are still being made ready. Head back to your book
          and try ordering again in a moment.
        </CheckoutNotice>
      ) : reason === "expired" ? (
        <CheckoutNotice title="This checkout has expired">
          It was left unpaid for a week, so we closed it and nothing was charged.
          Open your book in the browser you made it in and order it again from
          there.{" "}
          <Link href="/create" className="underline decoration-line underline-offset-4">
            Back to your book
          </Link>
          .
        </CheckoutNotice>
      ) : reason === "print_files_uploading" ? (
        <CheckoutNotice title="Your print files are still uploading">
          Head back to your book and try ordering again in a moment.
        </CheckoutNotice>
      ) : (
        <CheckoutNotice title="We couldn't find that order">
          Start again from the beginning and we&rsquo;ll rebuild your book.{" "}
          <Link href="/" className="underline decoration-line underline-offset-4">
            Back to ourTailTales
          </Link>
          .
        </CheckoutNotice>
      )}
    </main>
  );
}
