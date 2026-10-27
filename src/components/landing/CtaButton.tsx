import Link from "next/link";
import { CalendarHeart, PawPrint } from "lucide-react";

import { LAUNCH_DATE_LABEL, launchOpen } from "@/lib/launch";

/**
 * The landing page's one call to action: "Make their book — it's free".
 *
 * It goes straight to /create. The page used to open with an email field,
 * which asked for something before it had shown anything, at exactly the
 * moment the visitor was most excited to start. The create flow asks for the
 * address later, once there is a book worth sending. The words are the same
 * everywhere it appears, so a visitor who scrolls never wonders whether the
 * button at the bottom does something different from the one at the top.
 *
 * Before launch (`launchOpen()`) it says when book-making opens and goes
 * nowhere; `/create` itself is closed by `proxy.ts`.
 */
export const CTA_LABEL = "Make their book — it’s free";
export const CTA_LOCKED_LABEL = `Opening ${LAUNCH_DATE_LABEL}`;

export function CtaButton({
  size = "lg",
  className = "",
}: {
  size?: "md" | "lg";
  className?: string;
}) {
  const sizing = `ott-btn ${size === "lg" ? "ott-btn-lg" : ""} ${className}`;
  if (!launchOpen()) {
    return (
      <p className={`${sizing} ott-btn-soon`}>
        <CalendarHeart aria-hidden className="size-5 shrink-0" strokeWidth={2.2} />
        {CTA_LOCKED_LABEL}
      </p>
    );
  }
  return (
    <Link href="/create" className={sizing}>
      <PawPrint aria-hidden className="size-5 shrink-0 -rotate-12" strokeWidth={2.2} />
      {CTA_LABEL}
    </Link>
  );
}

/** One line under the hero's button while book-making is still closed. */
export function LaunchNotice({ className = "" }: { className?: string }) {
  if (launchOpen()) return null;
  return (
    <p className={`text-sm font-medium text-ink-soft ${className}`}>
      We&rsquo;re putting the finishing touches on it. You can make your book from{" "}
      <strong className="font-semibold text-rose">{LAUNCH_DATE_LABEL}</strong>.
    </p>
  );
}
