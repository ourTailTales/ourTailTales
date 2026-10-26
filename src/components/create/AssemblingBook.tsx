"use client";

import { Check, Mail, PenLine } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Blossom, HeartSticker, Sprig } from "@/components/create/Florals";
import { chapterPileLabel, openingLine, possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { isLikelyEmail } from "@/components/editor/email-shape";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/** How long each of the little status lines stays before the next. */
const LINE_MS = 3200;

/**
 * The wait, spent watching the book put itself together.
 *
 * It used to be a spinner and "Writing chapter 2 of 5" for the two minutes in
 * which the customer is most excited about what they are making — exactly the
 * minutes the old screen threw away. The work was never invisible: the album
 * is split into chapters the moment the size is settled, and each chapter is
 * finished and stored on its own as the writer returns it. So that is what is
 * shown. The photographs settle into a pile per chapter, labelled with when
 * and where it happened; each pile gets its title and its first line the
 * moment that chapter is written; and a row of tiny pages fills in under them
 * as the book grows.
 *
 * Everything decorative here is decoration only: the line marked as status
 * says what is happening in words, the rotating lines are hidden from screen
 * readers, and with reduced motion the piles simply are where they belong.
 */
export function AssemblingBook({
  petName,
  chapters,
  photos,
  writing,
  leadEmail,
  onEmail,
  onStop,
}: {
  petName: string;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  /** Chapters are being written, rather than the album still being sorted. */
  writing: boolean;
  leadEmail: string | null;
  /** Keeps the address the book is sent to if they close the tab. */
  onEmail: (email: string) => void;
  onStop: () => void;
}) {
  const name = petName.trim();
  const total = chapters.length;
  const done = chapters.filter((chapter) => chapter.aiStatus === "done").length;
  const current = Math.min(done + 1, Math.max(total, 1));

  const status = !writing
    ? name
      ? `Sorting ${possessive(name)} photos into chapters`
      : "Sorting the photos into chapters"
    : total > 0 && done >= total
      ? "Binding it all together"
      : total > 0
        ? `Writing chapter ${current} of ${total}`
        : "Writing the chapters";

  // The chapter written most recently, so its first line can be read in
  // full while the next one is written. Its id is held as the run goes: the
  // order chapters finish in is the writer's, not the book's.
  const [latestId, setLatestId] = useState<string | null>(null);
  const writtenIds = chapters.filter((chapter) => chapter.aiStatus === "done").map((chapter) => chapter.id);
  const writtenKey = writtenIds.join("|");
  const [seenWritten, setSeenWritten] = useState(writtenKey);
  if (seenWritten !== writtenKey) {
    // Adjusted during render rather than in an effect: the newest id is
    // whichever one was not in the list last time.
    const before = new Set(seenWritten.split("|"));
    const fresh = writtenIds.find((id) => !before.has(id));
    setSeenWritten(writtenKey);
    if (fresh) setLatestId(fresh);
  }
  const latest = chapters.find((chapter) => chapter.id === latestId && chapter.aiStatus === "done") ?? null;

  const lines = useMemo(() => cuteLines(name), [name]);
  const [lineAt, setLineAt] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setLineAt((at) => (at + 1) % lines.length), LINE_MS);
    return () => window.clearInterval(timer);
  }, [lines.length]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center pb-10 pt-2 text-center">
      <div className="relative px-8">
        <Sprig className="absolute left-0 top-0 size-9 -scale-x-100 sm:-left-8 sm:size-12" />
        <Blossom className="absolute right-0 top-0 size-6 sm:-right-6 sm:size-8" />
        <h1 className="font-display text-[1.55rem] leading-tight text-(--ott-ink) sm:text-4xl">
          {name ? `${possessive(name)} book is coming together` : "Your book is coming together"}
        </h1>
      </div>
      <p role="status" className="mt-2 text-base font-semibold text-(--ott-rose-deep)">
        {status}
      </p>
      <p
        key={lineAt}
        aria-hidden
        className={`mt-1 min-h-6 text-base text-(--ott-ink-soft) ${styles.fadeSwap}`}
      >
        {lines[lineAt]}
      </p>

      {latest ? <JustWritten chapter={latest} /> : null}

      <ol
        aria-label="Chapters"
        className="mt-6 grid w-full grid-cols-3 gap-x-2.5 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5"
      >
        {chapters.map((chapter, index) => (
          <ChapterPile key={chapter.id} chapter={chapter} index={index} photos={photos} />
        ))}
      </ol>

      {leadEmail ? null : <StepAwayEmail onEmail={onEmail} />}

      <PageTrail chapters={chapters} photos={photos} />

      <p className="mt-6 max-w-sm text-sm leading-6 text-(--ott-ink-soft)">
        {/* A phone that locks its screen suspends the page, and the chapters
            being written at that moment go with it. The screen is asked to
            stay on where the browser allows; this is for the ones that do not. */}
        Keep this screen open while we write. Every word comes from the photos you
        gave us, and all of it is yours to change.
      </p>
      {writing ? (
        <button
          type="button"
          onClick={onStop}
          className="mt-2 inline-flex min-h-11 items-center text-sm text-(--ott-ink-soft) underline decoration-(--ott-line) underline-offset-4 hover:text-(--ott-rose-deep)"
        >
          Stop and open what is written
        </button>
      ) : null}
    </div>
  );
}

/**
 * One chapter: its photographs in a little pile, what it is called once it is
 * written, and its first line.
 */
function ChapterPile({
  chapter,
  index,
  photos,
}: {
  chapter: Chapter;
  index: number;
  photos: Map<string, PhotoAsset>;
}) {
  const stack = useMemo(() => {
    const ids = [
      chapter.heroPhotoId,
      ...chapter.photoIds.filter((id) => id !== chapter.heroPhotoId),
    ].filter((id): id is string => Boolean(id));
    return ids
      .slice(0, 4)
      .map((id) => photos.get(id))
      .filter((photo): photo is PhotoAsset => Boolean(photo?.thumbUrl))
      // Drawn bottom first, so the opening photograph lands on top.
      .reverse();
  }, [chapter.heroPhotoId, chapter.photoIds, photos]);

  const written = chapter.aiStatus === "done";
  const failed = chapter.aiStatus === "error";
  const label = chapterPileLabel(chapter) || chapter.dateLabel;
  const line = written ? openingLine(chapter.blurb) : "";

  return (
    <li className="flex flex-col items-center">
      <div className={`relative aspect-square w-[82%] ${written ? "" : styles.breathe}`}>
        {stack.map((photo, depth) => {
          const top = depth === stack.length - 1;
          const tilt = ((index * 7 + depth * 11) % 15) - 7;
          return (
            <span
              key={photo.id}
              className={`absolute inset-0 overflow-hidden rounded-md bg-white p-[6%] pb-[14%] shadow-[0_8px_18px_-10px_rgb(90_40_55/0.55)] ${styles.settle}`}
              style={
                {
                  "--from-x": `${((index * 37 + depth * 53) % 120) - 60}px`,
                  "--from-y": `${-80 - depth * 20}px`,
                  "--from-r": `${tilt * 3}deg`,
                  "--to-r": `${top ? tilt / 3 : tilt}deg`,
                  animationDelay: `${index * 140 + depth * 90}ms`,
                  transform: `rotate(${top ? tilt / 3 : tilt}deg)`,
                } as React.CSSProperties
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- object URL of the customer's own photo */}
              <img src={photo.thumbUrl} alt="" className="h-full w-full rounded-[2px] object-cover" draggable={false} />
            </span>
          );
        })}
        {written ? (
          <span className="absolute -right-2 -top-2 z-10 flex size-7 items-center justify-center rounded-full bg-(--ott-sage) text-white ring-4 ring-(--ott-cream) sm:size-8">
            <Check aria-hidden className="size-4" strokeWidth={3} />
          </span>
        ) : failed ? null : (
          <span className="absolute -right-2 -top-2 z-10 flex size-7 items-center justify-center rounded-full bg-white text-(--ott-rose) ring-4 ring-(--ott-cream) sm:size-8">
            <PenLine aria-hidden className="size-4 animate-pulse" />
          </span>
        )}
      </div>

      <p className="mt-2.5 text-sm font-semibold leading-5 text-(--ott-ink-soft)">{label}</p>
      {written ? (
        <div className={styles.slideIn}>
          <p className="mt-0.5 font-display text-sm leading-snug text-(--ott-ink) sm:text-base">
            {chapter.title}
          </p>
          {line ? (
            <p className="mt-1 hidden text-sm leading-5 text-(--ott-ink-soft) italic lg:block">
              &ldquo;{line}&rdquo;
            </p>
          ) : null}
        </div>
      ) : failed ? (
        <p className="mt-0.5 text-sm leading-5 text-(--ott-rose-deep)">
          We&rsquo;ll give this one another go
        </p>
      ) : (
        <p className="mt-0.5 text-sm leading-5 text-(--ott-ink-soft)/80">Writing&hellip;</p>
      )}
      <span className="sr-only">
        {written ? `Chapter ${index + 1} written: ${chapter.title}` : `Chapter ${index + 1} being written`}
      </span>
    </li>
  );
}

/** The chapter that has just been written, its title and first line read in full. */
function JustWritten({ chapter }: { chapter: Chapter }) {
  const line = openingLine(chapter.blurb, 160);
  return (
    <div
      key={chapter.id}
      className={`relative mt-5 w-full max-w-lg rounded-3xl border border-(--ott-line) bg-(--ott-paper) px-5 py-4 shadow-[0_16px_40px_-30px_rgb(138_52_73/0.6)] ${styles.slideIn}`}
    >
      <HeartSticker className="absolute -left-2 -top-2 size-6 -rotate-12" />
      <p className="text-sm font-semibold text-(--ott-rose-deep)">
        Chapter {chapter.index + 1} is written
      </p>
      <p className="mt-0.5 font-display text-xl leading-snug text-(--ott-ink)">{chapter.title}</p>
      {line ? (
        <p className="mt-1 text-base leading-6 text-(--ott-ink-soft) italic">&ldquo;{line}&rdquo;</p>
      ) : null}
    </div>
  );
}

/**
 * The book so far as a row of tiny pages: blank while a chapter is being
 * written, filled with its photographs once it is.
 */
function PageTrail({
  chapters,
  photos,
}: {
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
}) {
  const pages = useMemo(
    () =>
      chapters.flatMap((chapter) => {
        const written = chapter.aiStatus === "done";
        const opener = { key: `${chapter.id}-o`, written, photoId: chapter.heroPhotoId };
        const body = (chapter.pagePlan ?? []).map((page, index) => ({
          key: `${chapter.id}-${index}`,
          written,
          photoId: page.photos[0] ?? null,
        }));
        return [opener, ...body];
      }),
    [chapters],
  );
  const filled = pages.filter((page) => page.written).length;
  if (pages.length === 0) return null;

  return (
    <div
      className="mt-8 w-full max-w-3xl"
      role="progressbar"
      aria-label="Pages written"
      aria-valuemin={0}
      aria-valuemax={pages.length}
      aria-valuenow={filled}
    >
      <ol aria-hidden className="flex flex-wrap justify-center gap-1">
        {pages.map((page) => {
          const photo = page.photoId ? photos.get(page.photoId) : undefined;
          return (
            <li
              key={page.key}
              className={`size-4 overflow-hidden rounded-[3px] transition-all duration-500 sm:size-5 ${
                page.written
                  ? "bg-white shadow-[0_1px_3px_rgb(90_40_55/0.3)] ring-1 ring-white"
                  : "border border-dashed border-(--ott-blush) bg-(--ott-paper)"
              }`}
            >
              {page.written && photo?.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- object URL of the customer's own photo
                <img src={photo.thumbUrl} alt="" className={`h-full w-full object-cover ${styles.pop}`} />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-sm text-(--ott-ink-soft)">
        {filled} of {pages.length} pages
      </p>
    </div>
  );
}

/** The address, asked only when we do not have it, and only as a safety net. */
function StepAwayEmail({ onEmail }: { onEmail: (email: string) => void }) {
  const [value, setValue] = useState("");
  const [tried, setTried] = useState(false);
  const valid = isLikelyEmail(value.trim());

  return (
    <form
      className="relative mt-7 w-full max-w-md rounded-3xl border border-(--ott-line) bg-(--ott-paper) p-4 text-left shadow-[0_16px_40px_-28px_rgb(138_52_73/0.5)] sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (valid) onEmail(value.trim());
      }}
    >
      <HeartSticker className="absolute -right-2 -top-3 size-7 rotate-12" />
      <label htmlFor="stepAwayEmail" className="flex items-center gap-2 font-display text-lg text-(--ott-ink)">
        <Mail aria-hidden className="size-5 text-(--ott-rose)" />
        Where should we send it if you step away?
      </label>
      <div className="mt-3 flex gap-2">
        <input
          id="stepAwayEmail"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="you@example.com"
          aria-invalid={tried && !valid}
          className="min-h-12 min-w-0 flex-1 rounded-full border-2 border-(--ott-line) bg-white px-4 text-base text-(--ott-ink) outline-none focus:border-(--ott-rose)"
        />
        <button
          type="submit"
          className={`min-h-12 shrink-0 rounded-full bg-(--ott-rose) px-5 text-base font-semibold text-white hover:bg-(--ott-rose-deep) ${styles.sticker}`}
        >
          Save
        </button>
      </div>
      {tried && !valid ? (
        <p role="alert" className="mt-2 text-sm text-(--ott-rose-deep)">
          That doesn&rsquo;t look like a full email address yet.
        </p>
      ) : (
        <p className="mt-2 text-sm text-(--ott-ink-soft)">Just the book. No newsletters.</p>
      )}
    </form>
  );
}

/** The little lines that keep the wait company. */
function cuteLines(name: string): string[] {
  const pet = name || "your pet";
  const their = name ? possessive(name) : "their";
  return [
    `Picking ${their} very best photos…`,
    `Finding the story in ${their} adventures…`,
    "Tucking a few flowers into the margins…",
    `Counting every one of ${their} zoomies…`,
    "Choosing the cutest cover…",
    "Smoothing the pages…",
    `Writing down what ${pet} would say if ${pet} could…`,
  ];
}
