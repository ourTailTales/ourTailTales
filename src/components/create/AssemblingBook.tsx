"use client";

import { Check, Mail, PenLine, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { BuildStage } from "@/components/create/BuildStage";
import {
  albumFacts,
  buildSteps,
  chapterRows,
  describeTimeLeft,
  estimateSecondsLeft,
  readyLine,
  statusLine,
  type BuildInput,
  type BuildStep,
  type ChapterRow,
} from "@/components/create/buildProgress";
import { HeartSticker } from "@/components/create/Florals";
import { PlaceTrailMap } from "@/components/create/PlaceTrailMap";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { isLikelyEmail } from "@/components/editor/email-shape";
import { track } from "@/lib/analytics";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The wait, spent watching the real book being made, and being told what it
 * is looking at.
 *
 * It used to be piles of polaroids and rotating cute lines: pleasant, but it
 * never showed a page of the book or said why the book was shaped the way it
 * was. Now the screen is three honest things side by side:
 *
 * - the book itself (`BuildStage`): the cover the moment the look at the pet
 *   has chosen it and the theme, then each chapter's opening spread the moment
 *   it is written, drawn by the editor's own renderer in the book's theme;
 * - what has been learned, as a checklist that ticks off: how many photos and
 *   from when, the chapters and the stretches of life they cover, what the pet
 *   looks like and why the book is in the theme it is in, each chapter's
 *   title as it lands, and the places, named as the geocoder names them;
 * - where the book goes (`PlaceTrailMap`), when the photos say.
 *
 * Every sentence comes from the store (`buildProgress`), so nothing is
 * invented or animated towards: no percentages, and a time left measured from
 * the chapters this book has actually written. The one status line is a
 * polite live region that changes only when something happens; nothing here
 * takes focus. With reduced motion the pages simply appear.
 *
 * `ready` is the last beat — "Biscuit's book is ready — 5 chapters, 28 pages"
 * — held for a moment by `BookFlow` before the reveal takes over, without a
 * tap in between.
 */
export function AssemblingBook({
  petName,
  chapters,
  photos,
  writing,
  ready = false,
  leadEmail,
  onEmail,
  onStop,
}: {
  petName: string;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  /** Chapters are being written, rather than the album still being sorted. */
  writing: boolean;
  /** Everything is written; the reveal is a moment away. */
  ready?: boolean;
  leadEmail: string | null;
  /** Keeps the address the book is sent to if they close the tab. */
  onEmail: (email: string) => void;
  onStop: () => void;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const pages = useOurTailTalesStore((state) => state.pages);
  const clock = useOurTailTalesStore((state) => state.storyClock);
  const albumPhotos = useOurTailTalesStore((state) => state.photos);

  const album = useMemo(() => albumFacts(albumPhotos), [albumPhotos]);
  const photoList = useMemo(() => selectablePhotos(albumPhotos), [albumPhotos]);

  const input: BuildInput = useMemo(
    () => ({ petName, writing, ready, chapters, pages, meta, album, clock }),
    [petName, writing, ready, chapters, pages, meta, album, clock],
  );
  const steps = useMemo(() => buildSteps(input), [input]);
  const rows = useMemo(() => chapterRows(input), [input]);
  const status = statusLine(input);

  const name = petName.trim();
  useBuildAnalytics(input);

  // The photos were chosen from lower down the start card, and a phone keeps
  // that scroll: the status line and the top of the book would open off
  // screen. Brought into view once a run, never again after the person has
  // scrolled to read on. Scrolling only; focus stays where it was.
  const startedAt = clock.startedAt;
  useEffect(() => {
    if (startedAt === null || scrolledFor === startedAt) return;
    scrolledFor = startedAt;
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  }, [startedAt]);

  return (
    <div className="mx-auto w-full max-w-6xl pb-10 pt-1">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-[1.5rem] leading-tight text-(--ott-ink) sm:text-[2.2rem]">
          {ready
            ? readyLine(input)
            : name
              ? `${possessive(name)} book is coming together`
              : "Your book is coming together"}
        </h1>
        {/* The one line that says what just happened. Polite, and it only
            changes when something does, so it never talks over anyone. */}
        <p
          role="status"
          aria-live="polite"
          className="mx-auto mt-1.5 min-h-6 max-w-xl text-base font-semibold leading-6 text-(--ott-rose-deep)"
        >
          {ready ? (
            <>
              {/* The heading says it on screen; this is so it is heard too. */}
              <span className="sr-only">{readyLine(input)}. </span>
              Opening it for you…
            </>
          ) : (
            status
          )}
        </p>
        {writing && !ready ? <TimeLeft input={input} /> : null}
      </header>

      <div className="mt-5 grid items-start gap-7 lg:mt-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <BuildStage
            petName={petName}
            meta={meta}
            chapters={chapters}
            pages={pages}
            photoMap={photos}
            photoList={photoList}
            clock={clock}
            writing={writing}
            ready={ready}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Checklist steps={steps} rows={rows} />
          {album.withGps > 0 ? (
            <PlaceTrailMap petName={petName} chapters={chapters} photoMap={photos} />
          ) : null}
          {ready ? null : <EmailToo leadEmail={leadEmail} onEmail={onEmail} />}
        </div>
      </div>

      {ready ? null : (
        <div className="mt-8 flex flex-col items-center text-center">
          <p className="max-w-sm text-sm leading-6 text-(--ott-ink-soft)">
            {/* A phone that locks its screen suspends the page, and the
                chapters being written at that moment go with it. The screen
                is asked to stay on where the browser allows; this is for the
                ones that do not. */}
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
      )}
    </div>
  );
}

/**
 * "About 20 seconds left", re-measured every second on its own, so the rest
 * of the screen is not redrawn with it. Not a live region: a countdown read
 * aloud every second would drown out everything else.
 */
function TimeLeft({ input }: { input: BuildInput }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = estimateSecondsLeft(input, now);
  if (seconds === null) return null;
  return <p className="mt-0.5 text-sm text-(--ott-ink-soft)">{describeTimeLeft(seconds)}</p>;
}

/** What has happened and what is happening, ticking off as it goes. */
function Checklist({ steps, rows }: { steps: BuildStep[]; rows: ChapterRow[] }) {
  return (
    <section
      aria-label="How your book is being made"
      className="rounded-3xl border border-(--ott-line) bg-(--ott-paper) px-4 py-4 shadow-[0_16px_40px_-32px_rgb(138_52_73/0.6)] sm:px-5"
    >
      <ol className="flex flex-col gap-3.5">
        {steps.map((step) => (
          <li key={step.id} className="flex gap-3">
            <StepMark state={step.state} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p
                className={`text-[0.95rem] font-semibold leading-6 ${
                  step.state === "waiting" ? "text-(--ott-ink-soft)" : "text-(--ott-ink)"
                }`}
              >
                {step.label}
                <span className="sr-only">
                  {step.state === "done" ? " (done)" : step.state === "active" ? " (in progress)" : step.state === "trouble" ? " (needs another go)" : " (still to come)"}
                </span>
              </p>
              {step.detail.map((line) => (
                <p key={line} className={`text-sm leading-[1.45rem] text-(--ott-ink-soft) ${styles.fadeSwap}`}>
                  {line}
                </p>
              ))}
              {step.id === "writing" && step.state !== "waiting" && rows.length > 0 ? (
                <ChapterRows rows={rows} />
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepMark({ state }: { state: BuildStep["state"] }) {
  if (state === "done") {
    return (
      <span
        key="done"
        aria-hidden
        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-sage-deep) text-white ${styles.tick}`}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (state === "active") {
    return (
      <span
        aria-hidden
        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-(--ott-rose) text-white ${styles.glow}`}
      >
        <PenLine className="size-3.5" />
      </span>
    );
  }
  if (state === "trouble") {
    return (
      <span
        aria-hidden
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-(--ott-peach) text-(--ott-ink)"
      >
        <RotateCcw className="size-3.5" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="mt-0.5 size-6 shrink-0 rounded-full border-2 border-dashed border-(--ott-blush) bg-white"
    />
  );
}

/** Each chapter: when and where it is, and its title the moment it has one. */
function ChapterRows({ rows }: { rows: ChapterRow[] }) {
  return (
    <ol aria-label="Chapters" className="mt-2 flex flex-col gap-1.5">
      {rows.map((row) => (
        <li
          key={row.id}
          className={`flex items-start gap-2 rounded-xl px-2.5 py-1.5 ${
            row.state === "done"
              ? "bg-(--ott-sage-wash)/70"
              : row.state === "writing" || row.state === "retrying"
                ? "bg-(--ott-blush-wash)"
                : row.state === "failed" || row.state === "gaveUp"
                  ? "bg-(--color-peach-wash)"
                  : "bg-white/60"
          }`}
        >
          <span className="mt-0.5 w-5 shrink-0 text-center text-sm font-semibold text-(--ott-ink-soft)">
            {row.number}
          </span>
          <div className="min-w-0 flex-1">
            {row.title ? (
              <p key="title" className={`font-display text-[0.95rem] leading-snug text-(--ott-ink) ${styles.slideIn}`}>
                {row.title}
              </p>
            ) : null}
            <p className="text-[0.8rem] leading-5 text-(--ott-ink-soft)">
              {[row.when, row.state === "done" ? "" : row.note].filter(Boolean).join(" · ")}
            </p>
          </div>
          {row.state === "done" ? (
            <Check aria-hidden className={`mt-1 size-4 shrink-0 text-(--color-sage-deep) ${styles.tick}`} strokeWidth={3} />
          ) : row.state === "writing" || row.state === "retrying" ? (
            <PenLine aria-hidden className="mt-1 size-4 shrink-0 animate-pulse text-(--ott-rose) motion-reduce:animate-none" />
          ) : null}
          <span className="sr-only">
            {row.state === "done" ? `Chapter ${row.number} written: ${row.title}` : `Chapter ${row.number}: ${row.note}`}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The address, asked only when we do not have it, and only as a safety net.
 * Below the book, never over it.
 */
function EmailToo({
  leadEmail,
  onEmail,
}: {
  leadEmail: string | null;
  onEmail: (email: string) => void;
}) {
  const [value, setValue] = useState("");
  const [tried, setTried] = useState(false);
  const [savedHere, setSavedHere] = useState(false);
  const valid = isLikelyEmail(value.trim());
  // The button they just pressed goes away with the form. Its thank-you takes
  // the focus in its place, so a keyboard or screen reader is not dropped at
  // the top of the page — and only then, never on its own.
  const thanks = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (savedHere && leadEmail) thanks.current?.focus();
  }, [savedHere, leadEmail]);

  if (leadEmail) {
    return savedHere ? (
      <p
        ref={thanks}
        tabIndex={-1}
        className={`flex items-center gap-2 rounded-2xl bg-(--ott-sage-wash) px-4 py-3 text-sm text-(--ott-ink) outline-none ${styles.fadeSwap}`}
      >
        <Check aria-hidden className="size-4 shrink-0 text-(--color-sage-deep)" strokeWidth={3} />
        Thank you. We&rsquo;ll email it to {leadEmail} too.
      </p>
    ) : null;
  }

  return (
    <form
      className="relative rounded-3xl border border-(--ott-line) bg-(--ott-paper) px-4 py-4 shadow-[0_16px_40px_-32px_rgb(138_52_73/0.6)] sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!valid) return;
        setSavedHere(true);
        onEmail(value.trim());
      }}
    >
      <HeartSticker className="absolute -right-2 -top-3 size-6 rotate-12" />
      <label htmlFor="stepAwayEmail" className="flex items-start gap-2 text-[0.95rem] font-semibold leading-6 text-(--ott-ink)">
        <Mail aria-hidden className="mt-1 size-4 shrink-0 text-(--ott-rose)" />
        We&rsquo;ll email it to you too, in case you step away
      </label>
      <div className="mt-2.5 flex gap-2">
        <input
          id="stepAwayEmail"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="you@example.com"
          aria-invalid={tried && !valid}
          aria-describedby="stepAwayEmailHint"
          className="min-h-11 min-w-0 flex-1 rounded-full border-2 border-(--color-field-line) bg-white px-4 text-base text-(--ott-ink) outline-none focus:border-(--ott-rose)"
        />
        <button
          type="submit"
          className={`min-h-11 shrink-0 rounded-full bg-(--ott-rose) px-5 text-base font-semibold text-white hover:bg-(--ott-rose-deep) ${styles.sticker}`}
        >
          Send it
        </button>
      </div>
      {tried && !valid ? (
        <p id="stepAwayEmailHint" role="alert" className="mt-2 text-sm text-(--ott-rose-deep)">
          That doesn&rsquo;t look like a full email address yet.
        </p>
      ) : (
        <p id="stepAwayEmailHint" className="mt-2 text-sm text-(--ott-ink-soft)">
          Just the book. No newsletters.
        </p>
      )}
    </form>
  );
}

/** The run the screen was last scrolled into view for. */
let scrolledFor: number | null = null;

/**
 * Which run has been counted, kept outside the component: the screen can be
 * mounted again for the same run (a notice appearing above it, the ready
 * beat), and that is not a second look at it.
 */
const counted = { viewed: null as number | null, ready: null as number | null };

/** Counted once a run: that the screen was seen, and how long the book took. */
function useBuildAnalytics(input: BuildInput): void {
  const startedAt = input.clock.startedAt;
  const { ready, chapters, pages, album } = input;

  useEffect(() => {
    if (startedAt === null || counted.viewed === startedAt) return;
    counted.viewed = startedAt;
    track("book_build_viewed", {
      chapters: chapters.length,
      photos: album.count,
      located: album.withGps > 0,
      dated: album.cameraDated > 0,
    });
  }, [startedAt, chapters.length, album]);

  useEffect(() => {
    if (!ready || startedAt === null || counted.ready === startedAt) return;
    counted.ready = startedAt;
    const written = chapters.filter((chapter) => chapter.aiStatus === "done").length;
    track("book_build_ready", {
      seconds: Math.round((Date.now() - startedAt) / 1000),
      chapters: chapters.length,
      written,
      pages: pages.length + 1,
    });
  }, [ready, startedAt, chapters, pages.length]);
}
