import type { CSSProperties, ReactNode } from "react";

import { BrandMark } from "@/components/BrandMark";
import { Orn } from "@/components/landing/Orn";

/**
 * The frame for the small pages around the book: the emailed book link, the
 * claim and password pages, the library, "not found" and the error page.
 *
 * These are often the second thing a customer sees, straight from an email,
 * and they used to be bare white cards on a cool grey that felt like a
 * different company from the landing page that sent them. This gives them the
 * same cream paper, watercolour washes and a posy in the corner, without
 * crowding pages whose whole job is one form or one message.
 *
 * Server pages use `PaperPage` (PaperPage.tsx), which adds the flower sheet.
 * Client pages use this frame directly; its corner posies simply draw nothing
 * when no sheet is on the page.
 */
export function PaperFrame({
  children,
  right,
  width = "narrow",
  sprite = null,
}: {
  children: ReactNode;
  /**
   * The flower sheet, passed in by `PaperPage`. The frame does not import it
   * itself so that the client-side error page can use the frame without
   * shipping the flower drawing code to every visitor.
   */
  sprite?: ReactNode;
  /** Optional actions at the right of the header. */
  right?: ReactNode;
  /** narrow: one card (forms, messages). wide: the book and the library. */
  width?: "narrow" | "medium" | "wide";
}) {
  const max = width === "wide" ? "max-w-6xl" : width === "medium" ? "max-w-2xl" : "max-w-lg";
  return (
    // `main-content` is where the skip link points.
    <main id="main-content" className="relative isolate w-full flex-1 overflow-x-clip">
      {sprite}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] [mask-image:linear-gradient(to_bottom,black_60%,transparent)]">
        <div className="absolute -right-40 -top-48 size-[40rem] rounded-full bg-[radial-gradient(closest-side,rgb(244_199_195/0.6),transparent)]" />
        <div className="absolute -left-48 top-20 size-[30rem] rounded-full bg-[radial-gradient(closest-side,rgb(180_200_166/0.32),transparent)]" />
        <div className="absolute left-[35%] -top-40 size-[24rem] rounded-full bg-[radial-gradient(closest-side,rgb(242_210_126/0.22),transparent)]" />
      </div>
      <Orn name="posy-wide" className="pointer-events-none absolute -right-20 top-24 -z-10 hidden w-72 rotate-[160deg] opacity-80 md:block" />
      <Orn name="posy" className="pointer-events-none absolute -left-24 bottom-10 -z-10 hidden w-72 -rotate-[20deg] opacity-80 md:block" />

      <div className={`mx-auto w-full ${max} px-4 pb-16 pt-4 sm:px-8 sm:pt-6`}>
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-3">
          <BrandMark href="/" size="md" />
          {right ? <div className="flex flex-wrap items-center justify-end gap-2">{right}</div> : null}
        </header>
        {children}
        {/* On a phone the corner posies are hidden, so one small posy sits
            under the card instead. Only when the flower sheet is on the page:
            without it the posy would be an empty box. */}
        {sprite ? <Orn name="posy" className="mx-auto mt-6 w-36 md:hidden" /> : null}
      </div>
    </main>
  );
}

/**
 * One card of card stock on the page, with a strip of washi tape across its
 * top edge. `tape` picks the tape colour (a CSS colour or token).
 */
export function PaperCard({
  children,
  className = "",
  tape = "var(--color-blush)",
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  tape?: string | null;
  as?: "section" | "div";
}) {
  return (
    <Tag className={`ott-card relative ${className}`}>
      {tape ? (
        <span
          aria-hidden
          className="ott-tape ott-tape--dots -top-3 left-1/2 w-24 -translate-x-1/2 -rotate-2"
          style={{ "--tape": tape } as CSSProperties}
        />
      ) : null}
      {children}
    </Tag>
  );
}
