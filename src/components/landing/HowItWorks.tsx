import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { CtaButton } from "@/components/landing/CtaButton";
import { Orn } from "@/components/landing/Orn";

/**
 * How it works, in three steps a visitor can picture: their photos going in,
 * the book sorting itself by the places they have been, and the hardcover in
 * their hands. Each step shows a thing rather than an icon, because the
 * second step ("we sort them by place") is the part nobody else does and it
 * only lands when you can see the map it makes.
 */
export function HowItWorks({
  videoMemoriesEnabled = false,
}: {
  /** The server-side flag, read by the server component that renders this. */
  videoMemoriesEnabled?: boolean;
}) {
  const steps: { title: string; body: string; art: ReactNode; badge: string }[] = [
    {
      title: videoMemoriesEnabled ? "Drop in their photos & videos" : "Drop in their photos",
      body: "Straight from your phone or computer. Any album, any order, blurry favourites welcome.",
      art: <PhotoPile />,
      badge: "var(--color-blush)",
    },
    {
      title: "We sort them into chapters and write their story",
      body: "The first days home, the sunny windowsill, the beach trips, that one trail: each stretch of their life becomes a chapter, and we write it warm, funny and a little bit them.",
      art: <MapPage />,
      badge: "var(--color-butter)",
    },
    {
      title: "Hold it in your hands",
      body: "Read every page for free. When you love it, we print it as an 8.5-inch square hardcover and send it to your door.",
      art: <Hardcover />,
      badge: "var(--color-sage)",
    },
  ];

  return (
    <section aria-labelledby="how-heading" className="relative w-full bg-blush-wash/60">
      <div aria-hidden className="ott-scallop-edge text-[rgb(251_234_230/0.6)]" />
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ott-eyebrow ott-reveal">How it works</p>
          <h2 id="how-heading" style={{ ["--i" as string]: 1 }} className="ott-reveal mt-2 text-balance font-display text-3xl font-bold leading-tight text-ink sm:text-[2.6rem]">
            Three little steps to their book
          </h2>
        </div>

        <ol className="mt-14 grid gap-14 md:grid-cols-3 md:gap-8 lg:gap-12">
          {steps.map((step, i) => (
            <li key={step.title} className="ott-reveal flex flex-col items-center text-center" style={{ ["--i" as string]: i * 2 }}>
              <div className="relative aspect-[1/0.82] w-full max-w-[20rem]">{step.art}</div>
              <span
                aria-hidden
                className="ott-reveal ott-reveal--pop mt-6 flex size-11 items-center justify-center rounded-full border-[3px] border-white font-display text-lg font-bold text-ink shadow-lift"
                style={{ backgroundColor: step.badge, ["--i" as string]: i * 2 }}
              >
                {i + 1}
              </span>
              <h3 className="mt-4 max-w-[19rem] text-balance font-display text-xl font-bold leading-snug text-ink">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-2.5 max-w-[20rem] text-pretty text-base leading-7 text-ink-soft">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-14 flex justify-center">
          <CtaButton className="w-full sm:w-auto" />
        </div>
      </div>
    </section>
  );
}

const PILE = [
  { src: "/marketing/photos/cat-window.webp", alt: "A cream cat dozing on a wooden window ledge", cls: "left-[2%] top-[10%] w-[44%] -rotate-[9deg]", caption: "naptime", align: "text-left pl-3" },
  { src: "/marketing/photos/trail-ferns.webp", alt: "A golden retriever among green ferns", cls: "right-[2%] top-[4%] w-[44%] rotate-[8deg]", caption: "boss", align: "text-right pr-3" },
  { src: "/marketing/photos/puppy-flowers.webp", alt: "A golden puppy sitting in purple flowers", cls: "left-[27%] top-[18%] z-10 w-[46%] -rotate-1", caption: "so tiny!", align: "text-center" },
] as const;

/** Step one: a little pile of snapshots. */
function PhotoPile() {
  return (
    <>
      {PILE.map((photo, i) => (
        // Dropped onto the page one at a time, each pressed flat with a little give.
        <figure key={photo.src} className={`ott-print ott-reveal ott-reveal--drop absolute ${photo.cls}`} style={{ ["--i" as string]: i } as CSSProperties}>
          <Image src={photo.src} alt={photo.alt} width={520} height={600} sizes="160px" className="aspect-[13/15] h-auto w-full rounded-[2px] object-cover" />
          <figcaption className={`ott-hand absolute inset-x-0 bottom-0.5 text-lg text-ink-soft ${photo.align}`}>{photo.caption}</figcaption>
        </figure>
      ))}
      <Orn name="heart" className="absolute bottom-[2%] right-[8%] z-20 w-[15%] rotate-12" />
      <Orn name="sparkle" className="absolute left-[4%] top-[-2%] w-[9%]" />
    </>
  );
}

/** Step two: the map page the book makes from where the photos were taken. */
function MapPage() {
  return (
    <>
      <div className="ott-reveal ott-reveal--drop absolute inset-x-[8%] top-0 rotate-2 overflow-hidden rounded-[4px] bg-card shadow-book" style={{ ["--i" as string]: 1, ["--drop-r" as string]: "8deg" } as CSSProperties}>
        <Image
          src="/marketing/book/sea-map.webp"
          alt="A map page titled Places Biscuit has sniffed, with pins for Cannon Beach, Hood River, Mount Hood and home, joined by dotted car routes."
          width={880}
          height={880}
          sizes="(min-width: 768px) 260px, 80vw"
          className="aspect-[1/0.9] h-auto w-full object-cover object-top"
        />
      </div>
      <span aria-hidden className="ott-tape ott-tape--stripes left-[2%] top-[4%] -rotate-[30deg]" style={{ "--tape": "var(--color-peach)" } as CSSProperties} />
      <Orn name="starfish" className="absolute -bottom-[4%] right-[2%] w-[16%] rotate-12" />
      <Orn name="scallop" className="absolute -bottom-[2%] left-[4%] w-[14%] -rotate-12" />
    </>
  );
}

/** Step three: the printed book. */
function Hardcover() {
  return (
    <>
      <div className="ott-reveal ott-reveal--drop absolute inset-x-[8%] top-0 -rotate-2 overflow-hidden rounded-xl border-[6px] border-card shadow-book" style={{ ["--i" as string]: 1, ["--drop-r" as string]: "-10deg" } as CSSProperties}>
        <Image
          src="/marketing/hardcover-on-dresser.webp"
          alt="A printed hardcover pet book standing on a bedside table, with a small dog named Gracie on the cover."
          width={900}
          height={900}
          sizes="(min-width: 768px) 260px, 80vw"
          className="aspect-[1/0.9] h-auto w-full object-cover object-[center_60%]"
        />
      </div>
      <Orn name="posy-wide" className="absolute -bottom-[6%] -right-[12%] w-[40%] -rotate-[20deg]" />
    </>
  );
}
