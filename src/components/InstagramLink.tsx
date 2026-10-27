import { brand } from "@/lib/brand";

/**
 * The Instagram glyph. Lucide dropped brand marks, so it is drawn here, in the
 * same 24-unit, round-stroked style as the rest of the site's icons.
 */
export function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** "@officialourtailtales", opening Instagram in a new tab. */
export function InstagramLink({ className }: { className?: string }) {
  return (
    <a
      href={brand.instagram.url}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      <InstagramIcon className="size-4 shrink-0" />
      <span>@{brand.instagram.handle}</span>
    </a>
  );
}
