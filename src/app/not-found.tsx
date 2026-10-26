import Link from "next/link";

import { Orn } from "@/components/landing/Orn";
import { PaperCard, PaperPage } from "@/components/landing/PaperPage";

export default function NotFound() {
  return (
    <PaperPage width="medium">
      <PaperCard className="mt-10 p-8 text-center sm:p-10">
        <Orn name="butterfly" className="mx-auto w-14 -rotate-12" />
        <h1 className="mt-3 text-balance font-display text-3xl font-bold text-ink">
          There is nothing at this link
        </h1>
        <p className="mx-auto mt-3 max-w-md text-pretty text-base leading-7 text-ink-soft">
          It may have been mistyped, or it may be a free book whose 30 days have
          passed. Either way, making a new one takes a couple of minutes.
        </p>
        <Link href="/create" className="ott-btn mt-7">
          Make a book
        </Link>
      </PaperCard>
    </PaperPage>
  );
}
