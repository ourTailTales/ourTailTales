"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";

import { Orn } from "@/components/landing/Orn";

/**
 * "The book matches your pet": one chapter, the same photos and words, shown
 * in every design the book comes in.
 *
 * This is the moment a visitor stops thinking "a photo book" and starts
 * thinking "*her* book". Showing the same chapter fifteen ways makes the
 * point in one tap: nothing about their pet's story changes, only how it is
 * dressed.
 *
 * The designs are an ARIA tab list of little page crops: a row that scrolls
 * sideways on a phone and sits in one line on a wide screen. Arrow keys move
 * between designs, Home and End jump to the ends, and only the chosen
 * design's panel is in the page, so a visitor downloads two pages at a time
 * (about 60 KB each) and fifteen thumbnails of a few KB, not thirty spreads.
 * The renders are the real book engine's pages, made from the same chapter.
 */
type Showcase = {
  id: string;
  name: string;
  /** What fits under a thumbnail. */
  short: string;
  forWho: string;
  blurb: string;
  wash: string;
};

const THEMES: Showcase[] = [
  {
    id: "garden",
    name: "Garden Party",
    short: "Garden",
    forWho: "for the sweet, gentle one",
    blurb: "Watercolour peonies, daisies and gingham, with a bow on top.",
    wash: "var(--color-blush-wash)",
  },
  {
    id: "meadow",
    name: "Wildflower Meadow",
    short: "Meadow",
    forWho: "for the one who runs through long grass",
    blurb: "Poppies, cornflowers and bees on linen and kraft paper.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "winter",
    name: "Cozy Winter",
    short: "Winter",
    forWho: "for the snow-nosed snuggler",
    blurb: "Snowflakes, fair-isle knits, mittens and cocoa.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "forgetmenot",
    name: "Forget-Me-Not",
    short: "Forget-me-not",
    forWho: "for remembering, gently",
    blurb: "Soft skies, forget-me-nots and little stars.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "dreams",
    name: "Sweet Dreams",
    short: "Dreams",
    forWho: "for the champion napper",
    blurb: "Moons, puffy clouds and soft stars, for nappers and cuddlers.",
    wash: "var(--color-lilac-wash)",
  },
  {
    id: "treats",
    name: "Sweet Treats",
    short: "Treats",
    forWho: "for the one who never stops wagging",
    blurb: "Cupcakes, sprinkles, balloons and bunting. Pure joy.",
    wash: "var(--color-pink-wash)",
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    short: "Seaside",
    forWho: "for the beach lover",
    blurb: "Postcards, ticket stubs and stamps, with shells in the sand.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "lake",
    name: "Lake Days",
    short: "Lake",
    forWho: "for the dock jumper",
    blurb: "Dragonflies, cattails, lily pads and a red canoe.",
    wash: "var(--color-sage-wash)",
  },
  {
    id: "tropical",
    name: "Tropical Getaway",
    short: "Tropical",
    forWho: "for the sun seeker",
    blurb: "Hibiscus, palms, pineapples and a flamingo float.",
    wash: "var(--color-peach-wash)",
  },
  {
    id: "woodland",
    name: "Cozy Woodland",
    short: "Woodland",
    forWho: "for the trail buddy",
    blurb: "Ferns, toadstools and trail passes, with a patch for every place.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "cafe",
    name: "Café in the City",
    short: "Café",
    forWho: "for the city stroller",
    blurb: "Striped awnings, café cups and metro tickets.",
    wash: "var(--color-blush-wash)",
  },
  {
    id: "desert",
    name: "Desert Bloom",
    short: "Desert",
    forWho: "for the sun-warmed wanderer",
    blurb: "Flowering cacti, red mesas, a big soft sun and hummingbirds.",
    wash: "var(--color-peach-wash)",
  },
  {
    id: "roadtrip",
    name: "Road Trip",
    short: "Road trip",
    forWho: "for the co-pilot",
    blurb: "A camper van, folded maps and a 70s sunset, for the well travelled.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "classic",
    name: "Clean Classic",
    short: "Classic",
    forWho: "for letting the photos speak",
    blurb: "Quiet type and white space. Just the photographs.",
    wash: "var(--color-sage-wash)",
  },
  {
    id: "bold",
    name: "Clean Bold",
    short: "Bold",
    forWho: "for big, bright pictures",
    blurb: "Photographs to the edge of the page and big graphic type.",
    wash: "var(--color-sky-wash)",
  },
];

const page = (id: string, which: "opener" | "photos" | "thumb") => `/marketing/book/themes/${id}-${which}.webp`;

export function ThemeShowcase() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const theme = THEMES[active];

  const choose = (index: number, focus: boolean) => {
    setActive(index);
    const tab = tabs.current[index];
    if (focus) tab?.focus({ preventScroll: true });
    // Bring the chosen thumbnail into the row's view without moving the page.
    tab?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  };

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
    choose(next, true);
  };

  return (
    <section aria-labelledby="themes-heading" className="relative w-full overflow-hidden py-16 sm:py-24">
      <Orn name="posy-wide" className="pointer-events-none absolute -left-24 top-10 hidden w-72 -rotate-[30deg] opacity-90 lg:block" />
      <Orn name="posy" className="pointer-events-none absolute -right-20 bottom-8 hidden w-72 rotate-[150deg] opacity-90 lg:block" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow ott-reveal">Made to match</p>
          <h2 id="themes-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            The book matches your pet
          </h2>
          <p className="mt-3 text-pretty text-base leading-7 text-ink-soft sm:text-lg">
            Same chapter, same photos, fifteen ways to dress it. Pick the one
            that feels like them. Every design still nods to the place:
            shells at the beach, ferns on the trail.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Book designs"
          onKeyDown={onKeyDown}
          className="-mx-4 mt-7 flex snap-x gap-1 overflow-x-auto px-4 pb-2 pt-1.5 [scrollbar-width:none] sm:mx-auto sm:mt-10 sm:grid sm:grid-cols-8 sm:gap-x-1 sm:gap-y-3 sm:overflow-visible sm:px-0 lg:grid-cols-[repeat(15,minmax(0,1fr))] [&::-webkit-scrollbar]:hidden"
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
                aria-label={t.name}
                aria-selected={selected}
                aria-controls={`theme-panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => choose(i, false)}
                className="group flex w-[4.75rem] shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl p-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose sm:w-auto"
              >
                <span
                  className={`block overflow-hidden rounded-lg bg-card shadow-sm ring-2 transition-all duration-200 ${
                    selected ? "-translate-y-0.5 shadow-lift ring-rose" : "ring-line group-hover:-translate-y-0.5 group-hover:ring-blush"
                  }`}
                >
                  <Image src={page(t.id, "thumb")} alt="" width={128} height={128} sizes="64px" className="block size-16" />
                </span>
                <span className={`text-xs leading-tight ${selected ? "font-bold text-rose-deep" : "font-semibold text-ink-soft group-hover:text-ink"}`}>
                  {t.short}
                </span>
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`theme-panel-${theme.id}`}
          aria-labelledby={`theme-tab-${theme.id}`}
          className="mt-6 rounded-[2rem] p-4 transition-colors duration-500 sm:mt-8 sm:p-8"
          style={{ backgroundColor: theme.wash }}
        >
          <div key={theme.id} className="grid grid-cols-2 gap-3 sm:gap-5">
            {(["opener", "photos"] as const).map((which, i) => (
              <div
                key={which}
                // Dealt onto the table, one and then the other, each time a design is chosen.
                className="ott-deal overflow-hidden rounded-[4px] bg-card shadow-book"
                style={{ ["--i" as string]: i, ["--deal-r" as string]: i ? "1.5deg" : "-1.5deg" }}
              >
                <Image
                  src={page(theme.id, which)}
                  alt={
                    which === "opener"
                      ? `${theme.name} chapter opener for Summers at Cannon Beach.`
                      : `A ${theme.name} photo page from the same chapter.`
                  }
                  width={880}
                  height={880}
                  sizes="(min-width: 1152px) 520px, 46vw"
                  className="h-auto w-full"
                />
              </div>
            ))}
          </div>
          <div key={`${theme.id}-words`} className="ott-note-in mt-6 text-center sm:mt-8">
            <p className="font-display text-xl font-bold text-ink sm:text-2xl">{theme.name}</p>
            <p className="ott-hand mt-1 text-2xl text-rose sm:text-[1.75rem]">{theme.forWho}</p>
            <p className="mx-auto mt-1 max-w-lg text-base leading-7 text-ink-soft">{theme.blurb}</p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm leading-6 text-ink-faint">
          Not sure? The book suggests one from your pet and the places in it, and you can change it any time.
        </p>
      </div>
    </section>
  );
}
