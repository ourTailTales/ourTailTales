"use client";

import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, type MouseEvent, type PointerEvent, type ReactNode } from "react";

import { CoverCanvas, PageCanvas } from "@/components/book-viewer/PageCanvas";
import styles from "@/components/create/warm.module.css";
import { editLabel, leafLocked, spreadLabel, type Leaf, type Spread } from "@/lib/book/spreads";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/** How the customer turned the page, for `reveal_flip`. */
export type TurnVia = "button" | "key" | "swipe" | "tap";

/** Below this a spread's pages are each under 300px: one page at a time reads better. */
const NARROW_QUERY = "(max-width: 639px)";

/** A horizontal swipe this long, and more sideways than down, turns the page. */
const SWIPE_PX = 40;

function subscribeNarrow(onChange: () => void): () => void {
  const list = window.matchMedia(NARROW_QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * Whether the screen is phone-narrow. Server-rendered as wide; the reveal is
 * only ever opened in the browser, after a book has been made in it.
 */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

/**
 * The revealed book, turned a spread at a time — or a page at a time on a
 * phone, where two pages side by side are each smaller than a playing card.
 *
 * Every way of turning a page does the same thing: the arrows under the book,
 * the arrow keys, a swipe, or a tap on the left or right half of the book.
 * Only the spread on show and the one either side of it are drawn, so a long
 * book costs no more to open than a short one, and the next page is already
 * there when it is turned to; everything else is drawn when it is reached.
 *
 * Each printed side carries a pencil that opens the editor on that page
 * (`onEdit`). The counter under the book is announced as it changes.
 *
 * Without an account the pages past the free preview are locked exactly as
 * the editor locks them (`leafLocked`): drawn blurred and without their
 * photographs, with no pencil, and the editor's wall (`wall`) laid over them.
 * A tap on the blurred page outside the wall asks for the account too. The
 * book still turns, and the bar under it still orders, on a locked page.
 */
export function FlipBook({
  spreads,
  index,
  turn,
  single,
  reducedMotion,
  onTurn,
  onEdit,
  unlocked,
  wall,
  onUnlock,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  spreads: readonly Spread[];
  index: number;
  /** The last turn's direction, counted so the same direction twice still animates. */
  turn: { dir: 1 | -1; count: number };
  single: boolean;
  reducedMotion: boolean;
  onTurn: (delta: 1 | -1, via: TurnVia) => void;
  onEdit: (leaf: Leaf) => void;
  /** Whether there is an account, and so no page is locked. */
  unlocked: boolean;
  /** The wall laid over a locked page (`LockedWall`), and the account it asks for. */
  wall: ReactNode;
  onUnlock: () => void;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  const atStart = index <= 0;
  const atEnd = index >= spreads.length - 1;
  const unit = single ? "page" : "spread";

  // The arrow keys, anywhere on the page except where they type or choose.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
      if (event.key === "ArrowLeft") onTurn(-1, "key");
      if (event.key === "ArrowRight") onTurn(1, "key");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onTurn]);

  // A swipe is read from where the finger went down to where it came up. The
  // book takes `touch-action: pan-y`, so scrolling the page still works and
  // only a sideways stroke is ours.
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  /** The click a swipe ends with is not also a tap on half of the book. */
  const swiped = useRef(false);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    swiped.current = false;
    swipeFrom.current = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    swiped.current = true;
    onTurn(dx < 0 ? 1 : -1, "swipe");
  };
  const onTapBook = (event: MouseEvent<HTMLDivElement>): void => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    onTurn(event.clientX < box.left + box.width / 2 ? -1 : 1, "tap");
  };

  /** The blurred page tapped outside its wall: the account, unless that was a swipe. */
  const onVeil = (event: MouseEvent<HTMLDivElement>): void => {
    // Never also a tap on that half of the book.
    event.stopPropagation();
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    if (event.target === event.currentTarget) onUnlock();
  };

  const spread = spreads[index];
  // On a phone the wall is taller than a page is wide, so a locked page is
  // given a little more height to sit in rather than the wall spilling over
  // the counter. Only past the preview; every free page stays square.
  const tall = single && Boolean(spread && wholeSpreadLocked(spread, unlocked));
  const label = spread ? spreadLabel(spread) : "";
  const animate = !reducedMotion && turn.count > 0;
  const progress = spreads.length > 1 ? index / (spreads.length - 1) : 1;

  return (
    <div className="flex w-full flex-col items-center">
      {/* The book. Taps and swipes only — the buttons below do the same for
          a keyboard and a screen reader, so this is not a control itself. */}
      <div
        className={`relative grid w-full cursor-pointer select-none touch-pan-y ${
          single ? (tall ? "aspect-[4/5]" : "aspect-square") : "aspect-[2/1]"
        }`}
        style={{
          // Kept short enough that the counter and the buy bar fit under it
          // on a laptop screen, rather than the book running off the bottom.
          maxWidth: single ? "min(100%, calc(100svh - 24rem))" : "min(100%, calc((100svh - 27rem) * 2))",
        }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeFrom.current = null;
        }}
        onClick={onTapBook}
      >
        {spreads.map((entry, at) => {
          if (Math.abs(at - index) > 1) return null;
          const current = at === index;
          // Every printed side locked: the wall goes over the whole book
          // rather than one board or page, where a phone has no room for it.
          const allLocked = wholeSpreadLocked(entry, unlocked);
          return (
            <div
              key={entry.key}
              className={`relative flex h-full w-full items-center justify-center [grid-area:1/1] ${
                current ? (animate ? (turn.dir > 0 ? styles.turnNext : styles.turnPrev) : "") : "invisible"
              }`}
              aria-hidden={!current}
              inert={!current}
            >
              <SpreadView
                spread={entry}
                single={single}
                onEdit={onEdit}
                unlocked={unlocked}
                // A wall on just the locked side, for a spread the preview ends in the middle of.
                sideWall={allLocked ? null : <Veil onClick={onVeil}>{wall}</Veil>}
                meta={meta}
                chapters={chapters}
                photoMap={photoMap}
                photoList={photoList}
              />
              {allLocked ? <Veil onClick={onVeil}>{wall}</Veil> : null}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex w-full max-w-md items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onTurn(-1, "button")}
          disabled={atStart}
          aria-label={`Previous ${unit}`}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-(--ott-line) bg-white text-(--ott-rose-deep) transition-colors hover:enabled:border-(--ott-blush) disabled:opacity-40"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p aria-live="polite" aria-atomic="true" className="text-base font-semibold leading-6 text-(--ott-ink)">
            {single ? (
              <>
                {label}
                <span className="sr-only">, {index + 1} of {spreads.length}</span>
              </>
            ) : (
              <>
                Spread {index + 1} of {spreads.length}
                <span className="sr-only">, {label}</span>
              </>
            )}
          </p>
          <p aria-hidden className="text-sm leading-5 text-(--ott-ink-soft)">
            {single ? `${index + 1} of ${spreads.length}` : label}
          </p>
          <span aria-hidden className="mx-auto mt-1.5 block h-1 w-28 overflow-hidden rounded-full bg-(--ott-blush-wash)">
            <span
              className="block h-full rounded-full bg-(--ott-rose) transition-[width] duration-300"
              style={{ width: `${Math.max(6, progress * 100)}%` }}
            />
          </span>
        </div>
        <button
          type="button"
          onClick={() => onTurn(1, "button")}
          disabled={atEnd}
          aria-label={`Next ${unit}`}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-(--ott-line) bg-white text-(--ott-rose-deep) transition-colors hover:enabled:border-(--ott-blush) disabled:opacity-40"
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
      <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-(--ott-ink-soft)">
        <Pencil aria-hidden className="size-3.5" />
        Tap the pencil on a page to change it
      </p>
    </div>
  );
}

/** Whether every printed side of a spread is past the free preview. */
function wholeSpreadLocked(spread: Spread, unlocked: boolean): boolean {
  const printed = spread.leaves.filter((leaf) => leaf.kind !== "blank");
  return printed.length > 0 && printed.every((leaf) => leafLocked(leaf, unlocked));
}

/** One opening of the book: a board on its own, or two pages and the gutter between them. */
function SpreadView({
  spread,
  single,
  onEdit,
  unlocked,
  sideWall,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  spread: Spread;
  single: boolean;
  onEdit: (leaf: Leaf) => void;
  unlocked: boolean;
  /** The wall for a locked side when the rest of the spread is readable. */
  sideWall: ReactNode;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  const pair = spread.leaves.length === 2;
  const board = !pair && (spread.leaves[0]?.kind === "front" || spread.leaves[0]?.kind === "back");

  return (
    <div
      className={`relative grid overflow-hidden bg-white shadow-[0_30px_60px_-30px_rgb(90_40_55/0.55)] ring-1 ring-(--ott-line) ${
        pair ? "w-full grid-cols-2 rounded-xl" : single ? "w-full" : "w-1/2"
      } ${board ? "rounded-[4px_12px_12px_4px]" : pair ? "" : "rounded-xl"}`}
    >
      {spread.leaves.map((leaf, side) => {
        const locked = leafLocked(leaf, unlocked);
        return (
          <div key={leaf.key} className="relative">
            {locked ? (
              // As the editor shows a locked page: blurred, its photographs
              // not even loaded, under a soft veil.
              <>
                <div className="blur-[7px] saturate-50">
                  <LeafView leaf={leaf} locked meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
                </div>
                <div aria-hidden className="absolute inset-0 bg-white/40" />
                {sideWall}
              </>
            ) : (
              <LeafView leaf={leaf} meta={meta} chapters={chapters} photoMap={photoMap} photoList={photoList} />
            )}
            {locked || leaf.kind === "blank" || (leaf.kind === "page" && leaf.page.kind === "imprint") ? null : (
              <button
                type="button"
                onClick={(event) => {
                  // A pencil, not a tap on that half of the book.
                  event.stopPropagation();
                  onEdit(leaf);
                }}
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                aria-label={editLabel(leaf)}
                className={`absolute top-2 z-10 inline-flex size-10 items-center justify-center rounded-full bg-white/95 text-(--ott-rose-deep) shadow-[0_4px_12px_-4px_rgb(90_40_55/0.5)] ring-1 ring-(--ott-line) transition-colors hover:bg-(--ott-blush-wash) ${
                  pair && side === 0 ? "left-2" : "right-2"
                }`}
              >
                <Pencil aria-hidden className="size-4" />
              </button>
            )}
          </div>
        );
      })}
      {pair ? (
        // The gutter: two pages bound, not two pictures side by side.
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-1/2 w-16 -translate-x-1/2 bg-[linear-gradient(to_right,transparent,rgb(60_30_40/0.16)_48%,rgb(60_30_40/0.22)_50%,rgb(60_30_40/0.12)_52%,transparent)]"
        />
      ) : null}
      {board ? <span aria-hidden className={styles.gloss} /> : null}
    </div>
  );
}

/** One side of a leaf, drawn the way it prints. */
function LeafView({
  leaf,
  locked = false,
  meta,
  chapters,
  photoMap,
  photoList,
}: {
  leaf: Leaf;
  /** Past the free preview: the design without its photographs. */
  locked?: boolean;
  meta: BookMeta;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
}) {
  // The original files, as the editor's open page uses: these fill most of
  // the screen, and a 256px browsing thumbnail would print-preview blurry.
  // Only the three spreads drawn at a time ever ask for them.
  if (leaf.kind === "front") return <CoverCanvas meta={meta} photos={photoList} full />;
  if (leaf.kind === "back") return <CoverCanvas meta={meta} photos={photoList} surface="back" />;
  if (leaf.kind === "page") {
    return <PageCanvas page={leaf.page} meta={meta} chapters={chapters} photos={photoMap} placeholder={locked} full={!locked} />;
  }
  // Paper: the inside of the front board, or the back of the last page.
  return <div aria-hidden className="aspect-square w-full bg-[#fbf8f3]" />;
}

/**
 * Where a locked page's wall sits: over the blurred page, centred, taking
 * the taps the page would (`onClick` decides which ones ask for the account).
 */
function Veil({ onClick, children }: { onClick: (event: MouseEvent<HTMLDivElement>) => void; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 z-20 flex cursor-pointer items-center justify-center p-2 sm:p-6"
      onClick={onClick}
    >
      <div className="w-full max-w-md cursor-auto sm:max-w-xl">{children}</div>
    </div>
  );
}
