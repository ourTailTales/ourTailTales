import { Loader2 } from "lucide-react";

import { PaperPage } from "@/components/landing/PaperPage";

/** Painted the instant a book is clicked, before the server has signed its files. */
export default function BookLoading() {
  return (
    <PaperPage width="wide">
      <section className="ott-card mt-8 overflow-hidden" aria-busy>
        <div className="flex items-center gap-4 border-b border-line p-5 sm:p-7">
          <div className="size-16 animate-pulse rounded-lg bg-blush-wash" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-3 w-28 animate-pulse rounded bg-line/70" />
            <div className="h-8 w-2/3 max-w-sm animate-pulse rounded bg-line" />
          </div>
        </div>
        <div className="bg-blush-wash/60 p-3 sm:p-6">
          <div
            role="status"
            className="flex h-[72dvh] min-h-[34rem] w-full flex-col items-center justify-center gap-3 rounded-xl bg-white text-ink-soft shadow-[0_8px_24px_-12px_rgb(59_42_49/0.35)]"
          >
            <Loader2 aria-hidden className="size-8 animate-spin text-rose" />
            <p className="text-sm">Opening your book…</p>
          </div>
        </div>
      </section>
    </PaperPage>
  );
}
