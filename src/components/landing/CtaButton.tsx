import Link from "next/link";
import { PawPrint } from "lucide-react";

/**
 * The landing page's one call to action: "Make their book. It's free".
 *
 * It goes straight to /create. The page used to open with an email field,
 * which asked for something before it had shown anything, at exactly the
 * moment the visitor was most excited to start. The create flow asks for the
 * address later, once there is a book worth sending. The words are the same
 * everywhere it appears, so a visitor who scrolls never wonders whether the
 * button at the bottom does something different from the one at the top.
 *
 * The search pages pass an `href` that starts the book in the design they
 * show (`/create?design=meadow`, see `lib/book/startPreset`).
 */
export const CTA_LABEL = "Make their book. It’s free";

export function CtaButton({
  size = "lg",
  className = "",
  href = "/create",
}: {
  size?: "md" | "lg";
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={`ott-btn ott-cta ${size === "lg" ? "ott-btn-lg" : ""} ${className}`}
    >
      <PawPrint aria-hidden className="size-5 shrink-0 -rotate-12" strokeWidth={2.2} />
      {CTA_LABEL}
    </Link>
  );
}
