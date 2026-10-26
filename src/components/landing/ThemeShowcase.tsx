"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";

import { Orn, type OrnName } from "@/components/landing/Orn";

/**
 * "The book matches your pet": one chapter, the same photos and words, shown
 * in each of the three scrapbook designs.
 *
 * This is the moment a visitor stops thinking "a photo book" and starts
 * thinking "*her* book". Showing the same chapter three ways makes the point
 * in one tap: nothing about their pet's story changes, only how it is dressed.
 *
 * It is an ARIA tab list: arrow keys move between designs, Home and End jump
 * to the ends, and only the chosen design's panel is in the page. All three
 * spreads are small WebP files, so switching is instant after the first tap.
 */
const THEMES: {
  id: string;
  name: string;
  /** What fits in a tab at phone width. */
  short: string;
  forWho: string;
  blurb: string;
  icon: OrnName;
  wash: string;
  opener: { src: string; alt: string };
  photos: { src: string; alt: string };
}[] = [
  {
    id: "garden",
    name: "Garden Party",
    short: "Garden",
    forWho: "for the sweet, gentle one",
    blurb: "Watercolour peonies, gingham, a bow on top, and a luggage tag for every place they went.",
    icon: "peony",
    wash: "var(--color-blush-wash)",
    opener: {
      src: "/marketing/book/beach-garden-opener.webp",
      alt: "Garden Party chapter opener for Summers at Cannon Beach: a round photo in a flower wreath with shells, and a luggage tag.",
    },
    photos: {
      src: "/marketing/book/beach-garden-photos.webp",
      alt: "Garden Party photo page: two taped polaroids from the beach, a journal card and a bouquet.",
    },
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    short: "Seaside",
    forWho: "for the beach lover",
    blurb: "Postcards, ticket stubs and stamps, with shells in the sand and a wave along the bottom.",
    icon: "scallop",
    wash: "var(--color-sky-wash)",
    opener: {
      src: "/marketing/book/beach-sea-opener.webp",
      alt: "Seaside Summer chapter opener: Greetings from Cannon Beach in postcard letters, with a ticket stub and a polaroid.",
    },
    photos: {
      src: "/marketing/book/beach-sea-photos.webp",
      alt: "Seaside Summer photo page: polaroids on cabana stripes and a postcard-back journal.",
    },
  },
  {
    id: "woodland",
    name: "Cozy Woodland",
    short: "Woodland",
    forWho: "for the trail buddy",
    blurb: "Ferns, toadstools and trail passes, with a stitched patch for every place they sniffed.",
    icon: "maple",
    wash: "var(--color-butter-wash)",
    opener: {
      src: "/marketing/book/beach-wood-opener.webp",
      alt: "Cozy Woodland chapter opener: a tall print with photo corners, a beach patch, and a Day Pass for Cannon Beach.",
    },
    photos: {
      src: "/marketing/book/beach-wood-photos.webp",
      alt: "Cozy Woodland photo page: polaroids on grid paper, a field notes card and taped shells.",
    },
  },
];

export function ThemeShowcase() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const theme = THEMES[active];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = THEMES.length - 1;
    const next =
      event.key === "ArrowRight" ? (active === last ? 0 : active + 1)
      : event.key === "ArrowLeft" ? (active === 0 ? last : active - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <section aria-labelledby="themes-heading" className="relative w-full overflow-hidden py-16 sm:py-24">
      <Orn name="posy-wide" className="pointer-events-none absolute -left-24 top-10 hidden w-72 -rotate-[30deg] opacity-90 lg:block" />
      <Orn name="posy" className="pointer-events-none absolute -right-20 bottom-8 hidden w-72 rotate-[150deg] opacity-90 lg:block" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow">Made to match</p>
          <h2 id="themes-heading" className="mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            The book matches your pet
          </h2>
          <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
            Same chapter, same photos, three ways to dress it. Pick the one that
            feels like them. Every design still nods to the place: shells at
            the beach, ferns on the trail.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Book designs"
          onKeyDown={onKeyDown}
          className="mx-auto mt-10 flex w-full max-w-xl gap-1.5 rounded-full border border-line bg-card p-1.5 shadow-sm"
        >
          {THEMES.map((t, i) => {
            const selected = i === active;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`theme-tab-${t.id}`}
                aria-selected={selected}
                aria-controls={`theme-panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(i)}
                className={`flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold transition-colors sm:gap-2 sm:text-base ${
                  selected ? "bg-rose text-white shadow-lift" : "text-ink-soft hover:bg-blush-wash hover:text-ink"
                }`}
              >
                <Orn name={t.icon} className="size-5 shrink-0 sm:size-6" />
                <span className="leading-tight sm:hidden">{t.short}</span>
                <span className="hidden leading-tight sm:inline">{t.name}</span>
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`theme-panel-${theme.id}`}
          aria-labelledby={`theme-tab-${theme.id}`}
          className="mt-10 rounded-[2rem] p-4 transition-colors duration-500 sm:p-8"
          style={{ backgroundColor: theme.wash }}
        >
          <div key={theme.id} className="animate-fade-up grid grid-cols-2 gap-3 sm:gap-5">
            {[theme.opener, theme.photos].map((page, i) => (
              <div
                key={page.src}
                className={`overflow-hidden rounded-[4px] bg-card shadow-book ${i ? "rotate-[1.5deg]" : "-rotate-[1.5deg]"}`}
              >
                <Image src={page.src} alt={page.alt} width={880} height={880} sizes="(min-width: 1152px) 520px, 46vw" className="h-auto w-full" />
              </div>
            ))}
          </div>
          <div className="mt-6 text-center sm:mt-8">
            <p className="ott-hand text-2xl text-rose sm:text-[1.75rem]">{theme.forWho}</p>
            <p className="mx-auto mt-1 max-w-lg text-base leading-7 text-ink-soft">{theme.blurb}</p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm leading-6 text-ink-faint">
          Prefer it simple? There&rsquo;s a Clean Classic design too.
        </p>
      </div>
    </section>
  );
}
