"use client";

import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CoverCanvas } from "@/components/book-viewer/PageCanvas";
import { BUY_BAR_ROOM, BuyBar } from "@/components/create/BuyBar";
import { BuySheet, useHardcoverOffer } from "@/components/create/BuySheet";
import { FlipBook, useNarrowScreen, type TurnVia } from "@/components/create/FlipBook";
import { Blossom, Lavender, Petal, Sprig } from "@/components/create/Florals";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { LockedWall } from "@/components/studio/LockedWall";
import { usePrefersReducedMotion } from "@/hooks/useCoarsePointer";
import { track } from "@/lib/analytics";
import { anchorOf, bookPages, bookSpreads, leafLocked, spreadIndexOf, type Leaf } from "@/lib/book/spreads";
import { summarizeTeaser } from "@/lib/book/teaser";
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
 * petals and their pet's name in the headline, then opens on its title page,
 * and the whole book can be turned through from there (`FlipBook`), spread by
 * spread as it will be bound.
 *
 * It used to open on a single spread with the full price list sliding up
 * under it straight away, and the only way to see the rest was to leave for
 * the editor. Now the book comes first: a small bar pinned underneath
 * (`BuyBar`) is the hardcover's price and its order button the whole time,
 * and the full buy sheet arrives at the last page, or when asked for. Every
 * page has a pencil that opens the editor on that page, and coming back to
 * buy opens the book where they left it (`revealSpreadKey`). Without an
 * account the pages past the free preview are locked as they are in the
 * editor, with the editor's wall over them; ordering never needs one.
 *
 * Drawn with the same `CoverCanvas` and `PageCanvas` the editor and the print
 * file use, so what is celebrated is exactly what would be bound. With reduced
 * motion there is no burst, no flying and no page-turn; the book is simply
 * there, and opens when asked.
 *
 * `sheet` is the quieter version for coming back to buy — from the editor's
 * order button, or after making the book longer — with the open book, the
 * sheet already under it, and none of the fanfare.
 */
export function BookReveal({
  mode,
  onBuyHardcover,
  prepareDraft,
  onExtend,
  onMakeChanges,
  unlocked,
  onUnlock,
  focusSheet = false,
}: {
  mode: "full" | "sheet";
  /** Coming back from making the book longer: the sheet is what they were on. */
  focusSheet?: boolean;
  onBuyHardcover: () => void;
  prepareDraft: () => Promise<{ draftId: string; secret: string } | null>;
  onExtend: (chapters: number) => void;
  /** Opens the editor, turned to this page (an editor slide key) when given. */
  onMakeChanges: (pageKey?: string) => void;
  /** Signed in, so the whole book is readable; otherwise past the preview is locked. */
  unlocked: boolean;
  onUnlock: () => void;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const pages = useOurTailTalesStore((state) => state.pages);
  const photos = useOurTailTalesStore((state) => state.photos);
  const reducedMotion = usePrefersReducedMotion();

  const photoMap = useMemo(() => photoMapOf(photos), [photos]);
  const photoList = useMemo(() => selectablePhotos(photos), [photos]);

  const [opened, setOpened] = useState(mode === "sheet");
  const name = meta.petName.trim();

  // Where the book is open is kept in the store, by the page it opens on, so
  // that leaving for the editor and coming back to buy — a different route,
  // and so a fresh mount of all of this — finds the same spread. Nowhere yet
  // is the title page: the first spread past the cover just shown.
  const single = useNarrowScreen();
  const spreads = useMemo(() => (single ? bookPages(pages) : bookSpreads(pages)), [single, pages]);
  const remembered = useOurTailTalesStore((state) => state.revealSpreadKey);
  const rememberRevealSpread = useOurTailTalesStore((state) => state.rememberRevealSpread);
  const found = spreadIndexOf(spreads, remembered);
  const index = found !== -1 ? found : Math.min(1, spreads.length - 1);
  const [turn, setTurn] = useState<{ dir: 1 | -1; count: number }>({ dir: 1, count: 0 });
  const layout = single ? "page" : "spread";

  useEffect(() => {
    track("book_reveal_viewed", { mode, chapters: chapters.length, spread: index + 1, of: spreads.length, layout });
    // Back from a pencil: the book is open where they left it.
    const state = useOurTailTalesStore.getState();
    if (state.revealEditing && state.revealSpreadKey) {
      track("reveal_edit_returned", { mode, spread: index + 1, of: spreads.length, layout });
      state.rememberRevealSpread(state.revealSpreadKey, false);
    }
    if (mode === "full") window.scrollTo({ top: 0 });
    // Once per showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (opened) return;
    const timer = window.setTimeout(() => setOpened(true), COVER_MS);
    return () => window.clearTimeout(timer);
  }, [opened]);

  // The full sheet: there from the start when coming back to buy, otherwise
  // at the last page or when the bar is asked for it.
  const [sheetOpen, setSheetOpen] = useState(mode === "sheet");
  /** A request to bring the sheet into view, and how far up the screen. */
  const [scrollAsk, setScrollAsk] = useState<{ share: number; delay: number; count: number } | null>(
    focusSheet ? { share: 0.12, delay: 300, count: 0 } : null,
  );
  const showSheet = useCallback(
    (via: "last_spread" | "bar", at: number = index) => {
      if (!sheetOpen || via === "bar") track("reveal_options_opened", { via, mode, spread: at + 1, of: spreads.length });
      setSheetOpen(true);
      setScrollAsk((before) => ({
        // From the bar, the sheet is what was asked for; at the last page the
        // back of the book stays in sight above it.
        share: via === "bar" ? 0.12 : 0.36,
        delay: via === "bar" ? 80 : sheetOpen ? 0 : 600,
        count: (before?.count ?? 0) + 1,
      }));
    },
    [sheetOpen, mode, index, spreads.length],
  );

  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!opened || !scrollAsk) return;
    const timer = window.setTimeout(() => {
      const node = sheetRef.current;
      if (!node) return;
      const top = node.getBoundingClientRect().top;
      // Far enough up that the hardcover and its button are on screen.
      if (top > window.innerHeight * 0.5) {
        window.scrollBy({
          top: top - window.innerHeight * scrollAsk.share,
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
    }, scrollAsk.delay);
    return () => window.clearTimeout(timer);
  }, [opened, scrollAsk, reducedMotion]);

  const onTurn = useCallback(
    (delta: 1 | -1, via: TurnVia) => {
      const next = Math.min(Math.max(index + delta, 0), spreads.length - 1);
      if (next === index) return;
      rememberRevealSpread(anchorOf(spreads[next]!));
      setTurn((before) => ({ dir: delta, count: before.count + 1 }));
      track("reveal_flip", { spread: next + 1, of: spreads.length, via, layout, mode });
      if (next === spreads.length - 1) showSheet("last_spread", next);
    },
    [index, spreads, rememberRevealSpread, layout, mode, showSheet],
  );

  /** To the editor, turned to `key`, remembering this spread for the way back. */
  const editAt = (key: string, from: "pencil" | "sheet", what: string): void => {
    rememberRevealSpread(key, true);
    track("reveal_edit_opened", { from, page: what, spread: index + 1, of: spreads.length, layout, mode });
    onMakeChanges(key);
  };
  const onEdit = (leaf: Leaf): void => {
    const what = leaf.kind === "page" ? leaf.page.kind : leaf.kind === "front" ? "cover" : "back-cover";
    editAt(leaf.key, "pencil", what);
  };
  const current = spreads[index];

  // Past the free preview, the editor's wall on the page itself. Its order
  // button is the bar's: no account is needed to buy the book.
  const teaser = useMemo(() => summarizeTeaser(pages, chapters), [pages, chapters]);
  const { summary, chapterCount } = useHardcoverOffer();
  const wall = unlocked ? null : (
    <LockedWall
      petName={meta.petName}
      hiddenPages={teaser.hiddenPages}
      hiddenChapters={teaser.hiddenChapters}
      onUnlock={onUnlock}
      onOrder={() => {
        track("buy_option_chosen", { option: "hardcover", chapters: chapterCount, from: "reveal_wall" });
        onBuyHardcover();
      }}
      price={summary.subtotal}
      compact
    />
  );

  // The moment someone runs out of free book, counted once per showing as
  // the editor counts it.
  const onLockedSpread = Boolean(opened && current?.leaves.some((leaf) => leafLocked(leaf, unlocked)));
  const wallSeen = useRef(false);
  useEffect(() => {
    if (!onLockedSpread || wallSeen.current) return;
    wallSeen.current = true;
    track("teaser_wall_reached", { pages: pages.length + 2, from: "reveal", spread: index + 1, of: spreads.length });
  }, [onLockedSpread, pages.length, index, spreads.length]);

  return (
    <div className={`relative ${opened ? BUY_BAR_ROOM : ""}`}>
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
          <section
            aria-label={name ? `${possessive(name)} book` : "Your book"}
            className={`relative mt-5 w-full max-w-4xl ${mode === "full" ? styles.openSpread : ""}`}
          >
            <FlipBook
              spreads={spreads}
              index={index}
              turn={turn}
              single={single}
              reducedMotion={reducedMotion}
              onTurn={onTurn}
              onEdit={onEdit}
              unlocked={unlocked}
              wall={wall}
              onUnlock={onUnlock}
              meta={meta}
              chapters={chapters}
              photoMap={photoMap}
              photoList={photoList}
            />
            {single ? null : <Blossom className="absolute right-3 -top-4 size-9 rotate-12" />}
          </section>
        )}
      </div>

      {opened && sheetOpen ? (
        <div ref={sheetRef} className={mode === "full" ? styles.sheetUp : ""}>
          <BuySheet
            onBuyHardcover={onBuyHardcover}
            prepareDraft={prepareDraft}
            onExtend={onExtend}
            onMakeChanges={() => editAt(current ? anchorOf(current) : "cover", "sheet", "current")}
            makeChangesLabel={mode === "full" ? "Make changes first" : "Back to the book"}
          />
        </div>
      ) : null}

      {opened ? <BuyBar onBuyHardcover={onBuyHardcover} onSeeOptions={() => showSheet("bar")} /> : null}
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
