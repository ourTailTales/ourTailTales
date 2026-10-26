"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { CoverCanvas, PageCanvas } from "@/components/book-viewer/PageCanvas";
import { BuySheet } from "@/components/create/BuySheet";
import { Blossom, Lavender, Petal, Sprig } from "@/components/create/Florals";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { usePrefersReducedMotion } from "@/hooks/useCoarsePointer";
import { track } from "@/lib/analytics";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { photoMapOf, useOurTailTalesStore } from "@/store/useOurTailTalesStore";

/** How long the closed book is shown before it opens by itself. */
const COVER_MS = 2600;

const PETAL_COLORS = [
  "var(--ott-blush)",
  "var(--ott-peach)",
  "var(--ott-lilac)",
  "var(--ott-butter)",
  "var(--ott-sage)",
  "var(--ott-blush)",
];

/**
 * The book, shown off.
 *
 * Everything before this is the customer handing things over and waiting.
 * This is the moment they get something back, and it used to be the editor
 * opening on a cover with "Sign up to edit" across it. Now the cover they
 * have never seen arrives as a real-looking hardcover with a little burst of
 * petals and their pet's name in the headline, then opens on its first spread,
 * and the way to take it home slides up underneath while they are still
 * looking at it — because that is when they want it.
 *
 * Drawn with the same `CoverCanvas` and `PageCanvas` the editor and the print
 * file use, so what is celebrated is exactly what would be bound. With reduced
 * motion there is no burst and no flying; the book is simply there, and opens
 * when asked.
 *
 * `sheet` is the quieter version for coming back to buy — from the editor's
 * order button, or after making the book longer — with the open book and the
 * sheet and none of the fanfare.
 */
export function BookReveal({
  mode,
  onBuyHardcover,
  prepareDraft,
  onExtend,
  onMakeChanges,
  focusSheet = false,
}: {
  mode: "full" | "sheet";
  /** Coming back from making the book longer: the sheet is what they were on. */
  focusSheet?: boolean;
  onBuyHardcover: () => void;
  prepareDraft: () => Promise<{ draftId: string; secret: string } | null>;
  onExtend: (chapters: number) => void;
  onMakeChanges: () => void;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const pages = useOurTailTalesStore((state) => state.pages);
  const photos = useOurTailTalesStore((state) => state.photos);
  const reducedMotion = usePrefersReducedMotion();

  const photoMap = useMemo(() => photoMapOf(photos), [photos]);
  const photoList = useMemo(() => selectablePhotos(photos), [photos]);
  const titlePage = pages.find((page) => page.kind === "title") ?? null;
  const opener = pages.find((page) => page.kind === "chapter-opener") ?? null;

  const [opened, setOpened] = useState(mode === "sheet");
  const name = meta.petName.trim();

  useEffect(() => {
    track("book_reveal_viewed", { mode, chapters: chapters.length });
    if (mode === "full") window.scrollTo({ top: 0 });
    // Once per showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (opened) return;
    const timer = window.setTimeout(() => setOpened(true), COVER_MS);
    return () => window.clearTimeout(timer);
  }, [opened]);

  // The sheet arrives a breath after the book opens, and is brought into view
  // on a phone, where the open book alone fills most of the screen.
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!opened || (mode !== "full" && !focusSheet)) return;
    const timer = window.setTimeout(
      () => {
        const node = sheetRef.current;
        if (!node) return;
        const top = node.getBoundingClientRect().top;
        // Far enough up that the hardcover and its button are on screen,
        // with the open book still showing above it.
        if (top > window.innerHeight * 0.5) {
          window.scrollBy({
            top: top - window.innerHeight * (focusSheet ? 0.12 : 0.36),
            behavior: reducedMotion ? "auto" : "smooth",
          });
        }
      },
      focusSheet ? 300 : 1100,
    );
    return () => window.clearTimeout(timer);
  }, [opened, mode, focusSheet, reducedMotion]);

  return (
    <div className="relative">
      <div
        className={`relative flex flex-col items-center px-1 text-center ${
          opened ? "pb-6 pt-2" : "min-h-[78svh] justify-center pb-10"
        }`}
      >
        {mode === "full" ? (
          <>
            <Sprig className="absolute left-[8%] top-0 hidden size-14 -scale-x-100 sm:block lg:left-[18%]" />
            <Lavender className="absolute right-[9%] top-0 hidden h-16 w-8 rotate-12 sm:block lg:right-[20%]" />
          </>
        ) : null}

        <h1 className="relative font-display text-[1.55rem] leading-tight text-(--ott-ink) sm:text-[2.6rem]">
          {name ? `${possessive(name)} book is ready` : "Your book is ready"}{" "}
          <span aria-hidden className="whitespace-nowrap">💕</span>
        </h1>
        {focusSheet ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-(--ott-sage-wash) px-3 py-1 text-sm font-semibold text-(--ott-ink)">
            Now {chapters.length} chapters &middot; the new ones are written
          </p>
        ) : (
          <p className="mt-1 text-base text-(--ott-ink-soft)">
            {chapters.length} chapters &middot; {pages.length + 1} pages, all about {name || "them"}
          </p>
        )}

        {!opened ? (
          <button
            type="button"
            onClick={() => setOpened(true)}
            aria-label="Open the book"
            className="relative mt-8 w-[min(72vw,22rem)] [perspective:1600px]"
          >
            <span className={`block ${styles.rise}`}>
              <span className={`block ${styles.hardcover} overflow-visible`}>
                <span className="block overflow-hidden rounded-[4px_10px_10px_4px]">
                  <CoverCanvas meta={meta} photos={photoList} full />
                </span>
                <span className={styles.gloss} />
              </span>
            </span>
            {reducedMotion ? null : <PetalBurst />}
            <span className="mt-6 inline-flex items-center gap-1 text-base font-semibold text-(--ott-rose-deep)">
              Open it <ChevronRight aria-hidden className="size-4" />
            </span>
          </button>
        ) : (
          <div
            className={`relative mt-5 w-full ${mode === "full" ? `max-w-3xl lg:max-w-2xl ${styles.openSpread}` : "max-w-2xl"}`}
          >
            <div className="relative grid grid-cols-2 overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-30px_rgb(90_40_55/0.55)] ring-1 ring-(--ott-line)">
              <div className="relative">
                {titlePage ? (
                  <PageCanvas page={titlePage} meta={meta} chapters={chapters} photos={photoMap} full />
                ) : (
                  <CoverCanvas meta={meta} photos={photoList} />
                )}
              </div>
              <div className="relative">
                {opener ? (
                  <PageCanvas page={opener} meta={meta} chapters={chapters} photos={photoMap} full />
                ) : null}
              </div>
              {/* The gutter: two pages bound, not two pictures side by side. */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-1/2 w-16 -translate-x-1/2 bg-[linear-gradient(to_right,transparent,rgb(60_30_40/0.16)_48%,rgb(60_30_40/0.22)_50%,rgb(60_30_40/0.12)_52%,transparent)]"
              />
            </div>
            <Blossom className="absolute -right-3 -top-4 size-9 rotate-12" />
          </div>
        )}
      </div>

      {opened ? (
        <div ref={sheetRef} className={mode === "full" ? styles.sheetUp : ""} style={{ animationDelay: "250ms" }}>
          <BuySheet
            onBuyHardcover={onBuyHardcover}
            prepareDraft={prepareDraft}
            onExtend={onExtend}
            onMakeChanges={onMakeChanges}
            makeChangesLabel={mode === "full" ? "Make changes first" : "Back to the book"}
          />
        </div>
      ) : null}
    </div>
  );
}

/** A soft burst of petals from behind the book. Decoration only. */
function PetalBurst() {
  const petals = useMemo(
    () =>
      Array.from({ length: 26 }, (_, index) => {
        const angle = (index / 26) * Math.PI * 2 + (index % 3) * 0.2;
        const reach = 120 + ((index * 37) % 110);
        return {
          index,
          color: PETAL_COLORS[index % PETAL_COLORS.length]!,
          size: 12 + ((index * 7) % 12),
          dx: `${Math.round(Math.cos(angle) * reach)}px`,
          // Out, then down: gravity has the last word on a petal.
          dy: `${Math.round(Math.sin(angle) * reach * 0.7 + 140)}px`,
          spin: `${((index * 97) % 540) - 270}deg`,
          delay: `${0.35 + (index % 6) * 0.06}s`,
          dur: `${2.4 + (index % 5) * 0.3}s`,
        };
      }),
    [],
  );
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-[40%] block size-0">
      {petals.map((petal) => (
        <Petal
          key={petal.index}
          color={petal.color}
          className={`absolute ${styles.petal}`}
          style={
            {
              width: petal.size,
              height: petal.size,
              left: -petal.size / 2,
              top: -petal.size / 2,
              "--dx": petal.dx,
              "--dy": petal.dy,
              "--spin": petal.spin,
              "--delay": petal.delay,
              "--dur": petal.dur,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}
