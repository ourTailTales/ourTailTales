"use client";

import { memo, useEffect, useMemo, useState } from "react";

import { CoverCanvas, PageCanvas } from "@/components/book-viewer/PageCanvas";
import { chapterSpread, coverShown, finishedOrder, pageTrail, themeChoice } from "@/components/create/buildProgress";
import { Blossom, Sprig } from "@/components/create/Florals";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import type { StoryClock } from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * How long each new spread stays before the next one is turned to. Chapters
 * come in two at a time, so without this one would replace the other before
 * anybody had read its title.
 */
const SPREAD_MS = 2000;

/** Further behind than this and the book skips ahead to keep up with the writer. */
const MAX_BEHIND = 1;

/**
 * The real book, appearing as it is made.
 *
 * Drawn with the editor's own renderer (`CoverCanvas`, `PageCanvas`) in the
 * book's own theme, so these are the pages that will be printed, not a
 * picture of pages. The cover lands as soon as the look at the pet has chosen
 * it and the book has settled on its theme, which it keeps; then each
 * chapter, the moment it is written, turns onto
 * the spread: its opening page and its first page of photographs with their
 * captions. Only one spread is ever drawn, from the browsing thumbnails, so a
 * phone is never asked to draw the whole book while it waits.
 */
export const BuildStage = memo(function BuildStage({
  petName,
  meta,
  chapters,
  pages,
  photoMap,
  photoList,
  clock,
  writing,
  ready,
}: {
  petName: string;
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  photoMap: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
  clock: StoryClock;
  writing: boolean;
  ready: boolean;
}) {
  // The cover waits for the book's look to be settled, and once it is shown
  // that look is the book's for good: the chapters arriving after it never
  // redraw it in another.
  const coverReady = coverShown({ meta, clock, chapters, ready });
  // Joined, so a fresh array with the same chapters in it is the same queue.
  const orderKey = finishedOrder(chapters, clock).join("|");
  const queue = useMemo(
    () => [
      ...(coverReady ? ["cover"] : []),
      ...(orderKey ? orderKey.split("|").map((id) => `chapter:${id}`) : []),
    ],
    [coverReady, orderKey],
  );

  const [shown, setShown] = useState<string | null>(null);
  // The finished book does not wait its turn.
  const showing = ready
    ? "ready"
    : shown !== null && queue.includes(shown)
      ? shown
      : (queue[0] ?? null);
  const at = showing ? queue.indexOf(showing) : -1;

  useEffect(() => {
    if (at < 0 || at >= queue.length - 1) return;
    const timer = window.setTimeout(() => {
      setShown(queue[Math.max(at + 1, queue.length - 1 - MAX_BEHIND)] ?? null);
    }, SPREAD_MS);
    return () => window.clearTimeout(timer);
  }, [at, queue]);

  const theme = themeChoice(meta, chapters);
  const name = petName.trim();
  const chapterId = showing?.startsWith("chapter:") ? showing.slice("chapter:".length) : null;
  const chapter = chapterId ? chapters.find((entry) => entry.id === chapterId) : undefined;
  const spread = chapterId ? chapterSpread(pages, chapterId) : [];

  const caption = !showing
    ? `The cover comes first, as soon as we've had a good look at ${name || "your pet"}.`
    : showing === "ready"
      ? `${upperFirst(possessive(name))} finished cover, in ${theme.name}.`
      : showing === "cover"
        ? `The cover, in ${theme.name}. Each chapter will turn onto the page here as it's written.`
        : chapter
          ? `Chapter ${chapter.index + 1}, “${chapter.title}”: its opening page and first page of photos.`
          : "";

  return (
    <figure className="flex w-full flex-col items-center">
      <div
        className="relative flex aspect-[2/1.08] w-full max-w-[36rem] items-center justify-center [perspective:1400px]"
        aria-hidden
      >
        <Sprig className="pointer-events-none absolute -left-1 bottom-1 z-10 size-10 -scale-x-100 sm:size-12" />
        <Blossom className="pointer-events-none absolute -right-1 top-0 z-10 size-7 sm:size-9" />

        {!showing ? (
          <BlankCover />
        ) : showing === "cover" || showing === "ready" ? (
          <div key={showing} className={`relative w-[48%] ${styles.coverIn}`}>
            <div className="overflow-hidden rounded-[3px_8px_8px_3px] shadow-[14px_18px_34px_-16px_rgb(90_40_55/0.5),0_0_0_1px_rgb(90_40_55/0.08)]">
              <CoverCanvas meta={meta} photos={photoList} chapters={chapters} />
            </div>
            {showing === "ready" ? (
              <span
                className={`absolute -right-4 -top-3 rotate-6 rounded-full bg-(--ott-rose) px-3 py-1 text-sm font-semibold text-white ${styles.tick}`}
              >
                Ready!
              </span>
            ) : null}
          </div>
        ) : spread.length > 0 ? (
          <div
            key={showing}
            className="relative grid w-full grid-cols-2 rounded-lg bg-white shadow-[0_24px_48px_-26px_rgb(90_40_55/0.55)] ring-1 ring-(--ott-line) [transform-style:preserve-3d]"
          >
            <div className={`relative overflow-hidden rounded-l-lg ${styles.pageFlip}`}>
              <PageCanvas page={spread[0]!} meta={meta} chapters={chapters} photos={photoMap} />
            </div>
            <div className={`relative overflow-hidden rounded-r-lg ${styles.pageSettle}`}>
              {spread[1] ? (
                <PageCanvas page={spread[1]} meta={meta} chapters={chapters} photos={photoMap} />
              ) : (
                <div className="aspect-square w-full bg-(--ott-paper)" />
              )}
            </div>
            <span className="pointer-events-none absolute inset-y-0 left-1/2 w-10 -translate-x-1/2 bg-[linear-gradient(to_right,transparent,rgb(60_30_40/0.14)_48%,rgb(60_30_40/0.2)_50%,rgb(60_30_40/0.1)_52%,transparent)]" />
          </div>
        ) : null}
      </div>

      <figcaption className="mt-4 min-h-12 max-w-md px-2 text-center text-[0.95rem] leading-6 text-(--ott-ink-soft)">
        {caption}
      </figcaption>

      <PageRow meta={meta} chapters={chapters} pages={pages} photoMap={photoMap} clock={clock} ready={ready} writing={writing} />
    </figure>
  );
});

function upperFirst(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}

/** The cover before there is one: a blank board, softly shining. */
function BlankCover() {
  return (
    <div className="relative w-[48%] rotate-[-1.5deg]">
      <div className="relative aspect-square w-full overflow-hidden rounded-[3px_8px_8px_3px] border border-dashed border-(--ott-blush) bg-(--ott-paper) shadow-[14px_18px_34px_-20px_rgb(90_40_55/0.35)]">
        <div className={`absolute inset-0 ${styles.shimmer}`} />
        <div className="absolute inset-[14%] rounded-md bg-(--ott-blush-wash)" />
        <div className="absolute inset-x-[22%] bottom-[9%] h-[5%] rounded-full bg-(--ott-blush)/70" />
      </div>
    </div>
  );
}

/**
 * The whole book as a row of little pages, cover first, each filled in with
 * its photograph the moment its words are written. Thumbnails only: this is
 * the cheap way to show all of it.
 */
function PageRow({
  meta,
  chapters,
  pages,
  photoMap,
  clock,
  ready,
  writing,
}: {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  photoMap: Map<string, PhotoAsset>;
  clock: StoryClock;
  ready: boolean;
  writing: boolean;
}) {
  const trail = useMemo(
    () => pageTrail({ chapters, pages, meta, clock, ready, writing }),
    [chapters, pages, meta, clock, ready, writing],
  );
  const filled = trail.filter((page) => page.ready).length;
  if (pages.length === 0) return null;

  return (
    <div
      className="mt-3 w-full max-w-[36rem]"
      role="progressbar"
      aria-label="Pages ready"
      aria-valuemin={0}
      aria-valuemax={trail.length}
      aria-valuenow={filled}
      aria-valuetext={`${filled} of ${trail.length} pages ready`}
    >
      <ol aria-hidden className="flex flex-wrap justify-center gap-1">
        {trail.map((page) => {
          const photo = page.photoId ? photoMap.get(page.photoId) : undefined;
          return (
            <li
              key={page.key}
              className={`size-3.5 overflow-hidden rounded-[3px] sm:size-4 ${
                page.ready
                  ? "bg-white shadow-[0_1px_3px_rgb(90_40_55/0.3)] ring-1 ring-white"
                  : "border border-dashed border-(--ott-blush) bg-(--ott-paper)"
              }`}
            >
              {page.ready && photo?.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- object URL of the customer's own photo
                <img src={photo.thumbUrl} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${styles.pop}`} />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-sm text-(--ott-ink-soft)">
        {filled} of {trail.length} pages ready
      </p>
    </div>
  );
}
