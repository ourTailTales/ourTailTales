import Link from "next/link";

import { brand } from "@/lib/brand";

const SIZES = {
  sm: { px: 28, text: "text-lg" },
  md: { px: 38, text: "text-xl" },
  lg: { px: 52, text: "text-2xl" },
} as const;

/**
 * The mark: a little blush hardcover with a heart-shaped paw on it and a sprig
 * of sage tucked behind, drawn in the same plum ink as the type.
 *
 * It is drawn inline rather than loaded from `/branding/logo-512.png` because
 * that file is a periwinkle-blue book from the old palette, and a blue logo
 * at the top of a rose-and-cream page reads as a different company. Inline
 * also means no request and no layout shift. The raster logo is still what
 * the favicon, the emails and the share card use, until it is redrawn.
 */
function BookHeartMark({ px, label }: { px: number; label?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={px}
      height={px}
      className="shrink-0"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* sage sprig peeking out behind the book */}
      <path d="M36.5 9.5 C39 4.5 43.5 2.8 46 4 C44.6 8.4 40.6 10.6 36.5 9.5Z" fill="#a8bf9a" stroke="#5c7d58" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M35 12 C34.6 7.6 31.4 4.2 28 3.6 C27.6 7.6 30.6 11.2 35 12Z" fill="#b4c8a6" stroke="#5c7d58" strokeWidth="1.2" strokeLinejoin="round" />
      {/* page block */}
      <path d="M12.5 41.5 H37.5 C39.6 41.5 41 40.1 41 38 V13" fill="#fffdf9" stroke="#3b2a31" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 40 H37 M39.5 15 V37" stroke="#e8d9d3" strokeWidth="1.2" strokeLinecap="round" />
      {/* cover */}
      <path
        d="M9 9.2 C9 7.4 10.4 6 12.2 6 H35.4 C37.2 6 38.6 7.4 38.6 9.2 V35.8 C38.6 37.6 37.2 39 35.4 39 H12.2 C10.4 39 9 37.6 9 35.8Z"
        fill="#f4c7c3"
        stroke="#3b2a31"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M14.2 6.6 V38.4" stroke="#3b2a31" strokeOpacity=".35" strokeWidth="1.3" />
      {/* heart-paw */}
      <path
        d="M26.6 31.6 C21.2 28.1 19.9 25.1 21.5 22.9 C23 20.9 25.6 21.5 26.6 23.5 C27.6 21.5 30.2 20.9 31.7 22.9 C33.3 25.1 32 28.1 26.6 31.6Z"
        fill="#b83f62"
      />
      <ellipse cx="20.6" cy="18.4" rx="1.9" ry="2.4" transform="rotate(-24 20.6 18.4)" fill="#b83f62" />
      <ellipse cx="24.6" cy="15.2" rx="1.9" ry="2.4" transform="rotate(-8 24.6 15.2)" fill="#b83f62" />
      <ellipse cx="28.8" cy="15.2" rx="1.9" ry="2.4" transform="rotate(8 28.8 15.2)" fill="#b83f62" />
      <ellipse cx="32.7" cy="18.4" rx="1.9" ry="2.4" transform="rotate(24 32.7 18.4)" fill="#b83f62" />
      <path d="M22.6 24 C23.2 23.1 24.2 22.9 25 23.3" stroke="#fff" strokeOpacity=".7" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function BrandMark({
  href = "/",
  size = "md",
  showWordmark = true,
  // Kept for callers that still pass it. The mark is inline SVG now, so there
  // is no image to preload.
  priority: _priority = false,
  className,
}: {
  href?: string | null;
  size?: keyof typeof SIZES;
  showWordmark?: boolean;
  priority?: boolean;
  className?: string;
}) {
  void _priority;
  const { px, text } = SIZES[size];

  const mark = (
    <span className={`inline-flex items-center gap-2 ${className ?? "text-ink"}`}>
      <BookHeartMark px={px} label={showWordmark || href ? undefined : brand.name} />
      {showWordmark ? (
        <span className={`font-display font-bold tracking-tight ${text}`}>
          our<span className="text-rose">Tail</span>Tales
        </span>
      ) : null}
    </span>
  );

  if (!href) return mark;

  return (
    <Link
      href={href}
      className="inline-flex rounded-full transition-transform hover:-rotate-1 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-rose-deep"
      aria-label={showWordmark ? undefined : brand.name}
    >
      {mark}
    </Link>
  );
}
