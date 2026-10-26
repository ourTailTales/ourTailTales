import type { ReactNode } from "react";

import { BrandMark } from "@/components/BrandMark";

/**
 * The bar across the top of every page: the mark on the left, one optional
 * action on the right. It sits in the page's flow rather than floating, so a
 * headline can never slide up underneath it, and it has no background of its
 * own: it lies on whatever paper the page is printed on.
 */
export function SiteHeader({
  right,
  status,
  className,
}: {
  right?: ReactNode;
  /** Optional content shown just after the logo, top-left of the header. */
  status?: ReactNode;
  /** Classes for the brand mark (its colour, mostly). */
  className?: string;
}) {
  return (
    <header className="flex min-h-14 items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <BrandMark href="/" size="md" priority className={className} />
        {status}
      </div>
      {right}
    </header>
  );
}
