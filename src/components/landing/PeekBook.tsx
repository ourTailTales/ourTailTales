"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, PawPrint } from "lucide-react";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

import { BoardArt, boardFaceStyle, BoardFinish, BookBase, BookStage, CurlLeaf, PageBlock, Sparkles } from "@/components/book3d/Book3D";
import stageStyles from "@/components/book3d/book3d.module.css";
import { Orn } from "@/components/landing/Orn";
import { useNarrowScreen } from "@/components/create/FlipBook";
import { curlStrips, TurnEngine, type SideParts } from "@/components/create/turnEngine";
import styles from "@/components/create/warm.module.css";
import { usePrefersReducedMotion } from "@/hooks/useCoarsePointer";
import type { Leaf, Spread } from "@/lib/book/spreads";
import { curlsOf, slotsOf, stageOf, viewAt, type Half, type Placed, type View } from "@/lib/book/turn";

/**
 * Biscuit's book, held up in the air: the landing page's "peek inside".
 *
 * The same book the reveal shows a customer theirs in (`Book3D`, moved by
 * `TurnEngine`), here with the Garden Party sample pages. It floats shut,
 * tilted to show its spine and the depth of its pages, until it is well into
 * view. Then, if nobody has touched it, it shows itself: the board swings
 * open, a page corner lifts, a page and then another bend over, and it
 * riffles shut again, twice at most. A hand on it (a drag, a tap, a key, a
 * button) and it is theirs: nothing moves by itself again.
 *
 * The last page is not a sample but an empty one waiting for their pet, with
 * the button on it. The back cover closes on the brand.
 *
 * With reduced motion it is the same book without the 3D or the tour: the
 * cover, then each spread in place, changed by the buttons.
 */

type Art = { src: string; alt: string };

const ART: Record<string, Art> = {
  cover: {
    src: "/marketing/book/garden-cover.webp",
    alt: "Cover: a golden dog in an arched frame, peonies and a bow, and the name Biscuit in script.",
  },
  "peek-opener": {
    src: "/marketing/book/garden-opener.webp",
    alt: "Chapter opener: Puppy Days on Hollyhock Lane, with a puppy photo in a flower wreath and a luggage tag naming the place and dates.",
  },
  "peek-photos": {
    src: "/marketing/book/garden-photos.webp",
    alt: "Photo page: two taped polaroids of the puppy with handwritten captions and a little journal card.",
  },
  "peek-mornings": {
    src: "/marketing/book/garden-mornings.webp",
    alt: "Photo page: Slow Mornings, four photos of the grown-up dog at home with captions like porch patrol.",
  },
  "peek-favorites": {
    src: "/marketing/book/garden-favorites.webp",
    alt: "A page of favourite things: an oval portrait surrounded by cards for favourite toy, treat, best friend and silliest habit.",
  },
};

/** What each page does, in the margin, in handwriting. */
const NOTES: Record<string, string> = {
  cover: "their face, their name, their years",
  "peek-opener": "every chapter opens on a place you went",
  "peek-photos": "your photos, tucked in like prints",
  "peek-mornings": "captions that sound like you",
  "peek-favorites": "all their favourite things",
  "peek-yours": "and this page is waiting for yours",
  "back-cover": "then it lives on your shelf, for good",
};

const FRONT: Leaf = { key: "cover", kind: "front", page: null };
const BACK: Leaf = { key: "back-cover", kind: "back", page: null };
const INSIDE: Leaf = { key: "blank-inside-front", kind: "blank", page: null };
// The sample pages are pictures, not laid-out pages, so they ride as
// "blank" leaves (no `BookPage` behind them) and are drawn by key here.
const sample = (key: string): Leaf => ({ key, kind: "blank", page: null });
const OPENER = sample("peek-opener");
const PHOTOS = sample("peek-photos");
const MORNINGS = sample("peek-mornings");
const FAVORITES = sample("peek-favorites");
const YOURS = sample("peek-yours");

const solo = (leaf: Leaf): Spread => ({ key: leaf.key, leaves: [leaf] });
const facing = (left: Leaf, right: Leaf): Spread => ({ key: `${left.key}|${right.key}`, leaves: [left, right] });

const WIDE: Spread[] = [solo(FRONT), facing(INSIDE, OPENER), facing(PHOTOS, MORNINGS), facing(FAVORITES, YOURS), solo(BACK)];
const NARROW: Spread[] = [FRONT, OPENER, PHOTOS, MORNINGS, FAVORITES, YOURS, BACK].map(solo);

/** The tour an untouched book gives itself, in ms: shut to open, between turns, open to shut. */
const TOUR = { open: 700, firstTurn: 3400, turn: 2900, close: 3200, reopen: 2600 } as const;
/** Times round, at most, before it rests open for good. */
const TOUR_ROUNDS = 2;

export function PeekBook() {
  const single = useNarrowScreen();
  const reducedMotion = usePrefersReducedMotion();
  const motion = !reducedMotion;
  const spreads = single ? NARROW : WIDE;
  const count = spreads.length;

  const [closed, setClosed] = useState(true);
  const [index, setIndex] = useState(1);
  const [inView, setInView] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [touched, setTouched] = useState(false);
  const rounds = useRef(0);

  const [engine] = useState(() => new TurnEngine(0, count, true));
  const [view, setView] = useState<View>(() => viewAt(0, count));
  const ahead = useDeferredValue(view);
  const placed = useMemo(() => {
    const needed = stageOf(spreads, view, single, false);
    const drawn = new Set(needed.map((entry) => entry.leaf.key));
    const ready = stageOf(spreads, ahead, single, true)
      .filter((entry) => !drawn.has(entry.leaf.key))
      .map((entry) => ({ ...entry, role: "hidden" as const }));
    return [...ready, ...needed];
  }, [spreads, view, ahead, single]);
  const curls = useMemo(() => (motion ? curlsOf(spreads, view, ahead, single) : []), [motion, spreads, view, ahead, single]);
  const [sparkle, setSparkle] = useState(0);
  const [invited, setInvited] = useState(0);

  const turn = useCallback(
    (delta: 1 | -1) => setIndex((at) => Math.min(Math.max(at + delta, 0), count - 1)),
    [count],
  );
  const open = useCallback(() => setClosed(false), []);
  /** A hand on the book: from here on nothing moves by itself. */
  const touch = useCallback(() => setTouched(true), []);

  const bookRef = useRef<HTMLDivElement>(null);
  const attachBook = useCallback((node: HTMLElement | null) => engine.attach("book", node), [engine]);
  const attachGround = useCallback((node: HTMLElement | null) => engine.attach("ground", node), [engine]);
  const attachEdgeLeft = useCallback((node: HTMLElement | null) => engine.attach("edgeLeft", node), [engine]);
  const attachEdgeRight = useCallback((node: HTMLElement | null) => engine.attach("edgeRight", node), [engine]);
  const register = useCallback(
    (key: string, part: keyof SideParts, node: HTMLElement | null) => engine.register(key, part, node),
    [engine],
  );

  useLayoutEffect(() => {
    engine.configure({
      spreads,
      single,
      motion,
      invite: true,
      closed,
      restTilt: 9,
      onTurn: (delta) => turn(delta),
      onOpen: open,
      onView: setView,
      onSparkle: () => setSparkle((before) => before + 1),
      onInvite: () => setInvited((before) => before + 1),
    });
  }, [engine, spreads, single, motion, closed, turn, open]);

  // The phone turned (a page at a time, or a spread): start again, shut.
  const [drawnFor, setDrawnFor] = useState(spreads);
  if (drawnFor !== spreads) {
    setDrawnFor(spreads);
    setClosed(true);
    setIndex(1);
    setView(viewAt(0, spreads.length));
  }
  useLayoutEffect(() => {
    engine.reset(0);
  }, [engine, spreads]);

  useLayoutEffect(() => {
    engine.drawn(view, placed);
  }, [engine, view, placed]);

  useEffect(() => {
    if (!closed) engine.goTo(index);
  }, [engine, index, closed]);

  useEffect(() => () => engine.dispose(), [engine]);

  // In view, the book arrives; out of it, the tour pauses where it is.
  useEffect(() => {
    const node = bookRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const seen = Boolean(entry?.isIntersecting);
        setInView(seen);
        if (seen) setArrived(true);
      },
      { threshold: 0.45 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // The tour, one step at a time, for as long as it is untouched and in view.
  useEffect(() => {
    if (!inView || touched || !motion) return;
    let step: (() => void) | null = null;
    let wait = 0;
    if (closed) {
      step = open;
      wait = TOUR.open;
    } else if (index === 0) {
      if (rounds.current < TOUR_ROUNDS) {
        step = () => turn(1);
        wait = TOUR.reopen;
      }
    } else if (index < count - 2) {
      step = () => turn(1);
      wait = index === 1 ? TOUR.firstTurn : TOUR.turn;
    } else {
      // At the empty page waiting for theirs: riffle shut, and round again.
      step = () => {
        rounds.current += 1;
        if (rounds.current < TOUR_ROUNDS) setIndex(0);
      };
      wait = TOUR.close;
    }
    if (!step) return;
    const timer = window.setTimeout(step, wait);
    return () => window.clearTimeout(timer);
  }, [inView, touched, motion, closed, index, count, open, turn]);

  // Opened and untouched: the corner of the next page lifts, once.
  useEffect(() => {
    if (!invited) return;
    const lift = window.setTimeout(() => engine.invite(), 700);
    return () => window.clearTimeout(lift);
  }, [engine, invited]);

  const onTapBook = (event: MouseEvent<HTMLDivElement>): void => {
    if (engine.takeDragged()) return;
    touch();
    if (closed) {
      open();
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    turn(event.clientX < box.left + box.width / 2 ? -1 : 1);
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    touch();
    engine.key(event.key);
  };

  const resting = !closed && view.kind === "idle" && view.s === index;
  const noteKey = notedLeaf(closed ? spreads[0] : spreads[index], single);
  const note = NOTES[noteKey] ?? "";
  const atStart = closed || index <= 0;
  const atEnd = !closed && index >= count - 1;
  const unit = single ? "page" : "spread";
  const widths = curlStrips(single);

  return (
    <div className="flex w-full flex-col items-center">
      <div
        ref={bookRef}
        role="group"
        aria-roledescription="book"
        aria-label="Biscuit’s book. Drag a page, tap either side, or use the arrow keys to turn it."
        tabIndex={0}
        onKeyDown={onKey}
        className={`relative w-full cursor-pointer select-none touch-pan-y rounded-xl outline-offset-[1.5rem] focus-visible:outline-2 focus-visible:outline-rose ${
          single ? "aspect-square max-w-[min(100%,27rem)]" : "aspect-[2/1] max-w-[min(100%,58rem)]"
        } ${motion ? (arrived ? stageStyles.arrive : "opacity-0") : ""}`}
        onPointerDown={(event) => {
          touch();
          engine.pointerDown(event);
        }}
        onPointerMove={(event) => {
          if (!engine.pointerMove(event)) return;
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // A pointer that has already gone; the drag still works over the book.
          }
        }}
        onPointerUp={(event) => engine.pointerUp(event)}
        onPointerCancel={(event) => engine.pointerCancel(event)}
        onDragStart={(event) => event.preventDefault()}
        onClick={onTapBook}
      >
        <BookStage
          motion={motion}
          single={single}
          className="h-full w-full"
          attachGround={attachGround}
          under={sparkle > 0 && motion ? <Sparkles key={sparkle} /> : null}
        >
          <div ref={attachBook} className={`absolute inset-0 ${motion ? "[transform-style:preserve-3d]" : ""}`}>
            {/* The book lying open, flat; only the leaf in the air is 3D. */}
            <BookBase>
              {single ? null : <PageBlock side="left" single={single} attach={attachEdgeLeft} />}
              <PageBlock side="right" single={single} attach={attachEdgeRight} />
              {placed.map((entry) => (
                <Side key={entry.leaf.key} placed={entry} still={resting} register={register} single={single} />
              ))}
            </BookBase>
            {curls.map((curl) => (
              <CurlLeaf
                key={`curl-${curl.a}`}
                a={curl.a}
                widths={widths}
                single={single}
                shown={curl.shown}
                board={isBoard(curl.front) ? "front" : isBoard(curl.back) ? "back" : null}
                front={curl.front ? <SideArt leafKey={curl.front.key} single={single} /> : null}
                back={curl.back ? <SideArt leafKey={curl.back.key} single={single} /> : <PaperBack />}
                register={engine.registerCurl}
              />
            ))}
          </div>
        </BookStage>
      </div>

      {/* The margin note for what is open, in handwriting, written in as it changes. */}
      <p className="ott-hand mt-10 flex min-h-[2.2em] items-center justify-center px-4 text-center text-[1.35rem] leading-tight text-rose sm:text-[1.6rem]">
        <span key={noteKey} className="ott-note-in inline-flex items-center gap-2">
          <Orn name="forget-me-not" className="size-5 shrink-0" />
          {note}
        </span>
      </p>

      <div className="relative mt-3 flex w-full max-w-sm items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            touch();
            turn(-1);
          }}
          disabled={atStart}
          aria-label={`Previous ${unit}`}
          className="ott-btn-soft size-12 shrink-0 p-0 disabled:opacity-40"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <span aria-hidden className="flex items-center gap-1.5">
          {spreads.map((spread, at) => (
            <span
              key={spread.key}
              className={`block h-2 rounded-full transition-[width,background-color] duration-500 ${
                !closed && at === index ? "w-6 bg-rose" : "w-2 bg-blush"
              }`}
            />
          ))}
        </span>
        <button
          type="button"
          onClick={() => {
            touch();
            if (closed) open();
            else turn(1);
          }}
          disabled={atEnd}
          aria-label={closed ? "Open the book" : `Next ${unit}`}
          className="ott-btn-soft size-12 shrink-0 p-0 disabled:opacity-40"
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
      <p aria-hidden className="mt-3 text-sm text-ink-faint">
        {closed
          ? "Tap the cover to open it"
          : !motion
            ? "Tap a page, or use the arrows, to turn it"
            : single
              ? "Drag the page to turn it"
              : "Grab a page by its edge and turn it"}
      </p>
    </div>
  );
}

function isBoard(leaf: Leaf | null): boolean {
  return leaf?.kind === "front" || leaf?.kind === "back";
}

/** Which page's note to show: on a spread, the right-hand page (the one just turned to). */
function notedLeaf(spread: Spread | undefined, single: boolean): string {
  const { left, right } = slotsOf(spread, single);
  return (right ?? left)?.key ?? "cover";
}

const HALF_PLACE: Record<Half, string> = {
  left: "left-0 w-1/2 origin-right",
  right: "left-1/2 w-1/2 origin-left",
  full: "left-0 w-full origin-left",
};

function Side({
  placed,
  still,
  register,
  single,
}: {
  placed: Placed;
  still: boolean;
  register: (key: string, part: keyof SideParts, node: HTMLElement | null) => void;
  single: boolean;
}) {
  const { leaf, half, role } = placed;
  const key = leaf.key;
  const board = leaf.kind === "front" || leaf.kind === "back";
  // The leaf in the air is drawn bending (`CurlLeaf`); its flat sides wait under it, hidden.
  const shown = role === "static" || role === "under";
  const reading = role === "static" && still;
  const spineRight = half === "left";
  const corners = board
    ? spineRight
      ? "rounded-[10px_3px_3px_10px]"
      : "rounded-[3px_10px_10px_3px]"
    : half === "left"
      ? "rounded-l-[10px]"
      : half === "right"
        ? "rounded-r-[10px]"
        : "rounded-[4px_10px_10px_4px]";

  return (
    <div
      ref={(node) => register(key, "root", node)}
      data-leaf={key}
      data-role={role}
      className={`absolute top-0 h-full ${HALF_PLACE[half]} ${styles.side} ${shown ? "" : "invisible"}`}
      aria-hidden={!shown}
      inert={!reading}
    >
      {/* A cover is a board: a little larger than the pages it covers. */}
      <div
        className={`${board ? "" : "relative h-full"} overflow-hidden bg-white ${corners} ${styles.paper}`}
        style={board ? boardFaceStyle(spineRight ? "left" : "right") : undefined}
      >
        {board ? (
          <BoardArt outer={spineRight ? "left" : "right"}>
            <SideArt leafKey={key} single={single} />
          </BoardArt>
        ) : (
          <SideArt leafKey={key} single={single} />
        )}
        {board ? (
          <BoardFinish spine={spineRight ? "right" : "left"} />
        ) : (
          <span aria-hidden className={spineRight ? styles.gutterRight : half === "full" ? styles.gutterSoft : styles.gutterLeft} />
        )}
        <div ref={(node) => register(key, "shade", node)} aria-hidden className={spineRight ? styles.shadeLeftPage : styles.shadeRightPage} />
        <div
          ref={(node) => register(key, "cast", node)}
          aria-hidden
          className={spineRight ? styles.castLeftPage : styles.castRightPage}
        />
      </div>
    </div>
  );
}

/** The back of a phone page as it swings away: plain paper. */
function PaperBack() {
  return <div aria-hidden className="size-full bg-[#f8f3ec]" />;
}

/** What is printed on a side. Kept from redrawing as a side lifts and lands. */
const SideArt = memo(function SideArt({ leafKey, single }: { leafKey: string; single: boolean }) {
  const art = ART[leafKey];
  if (art) {
    return (
      <Image
        src={art.src}
        alt={art.alt}
        width={880}
        height={880}
        draggable={false}
        sizes={single ? "(max-width: 639px) 92vw, 432px" : "(min-width: 1024px) 464px, 46vw"}
        className="size-full object-cover"
      />
    );
  }
  if (leafKey === "back-cover") return <BackCover />;
  if (leafKey === "blank-inside-front") return <Endpaper />;
  if (leafKey === "peek-yours") return <YourPage />;
  return <div aria-hidden className="size-full bg-[#fbf8f3]" />;
});

/** The inside of the front board: gingham endpaper and a bookplate. */
function Endpaper() {
  return (
    <div
      aria-hidden
      className="flex size-full items-center justify-center bg-[#fbeee9]"
      style={{
        backgroundImage:
          "linear-gradient(90deg, rgb(232 160 168 / 0.22) 50%, transparent 50%), linear-gradient(rgb(232 160 168 / 0.22) 50%, transparent 50%)",
        backgroundSize: "28px 28px",
      }}
    >
      <div className="w-[58%] rotate-[-3deg] rounded-md border-2 border-dashed border-blush bg-card px-[6%] py-[8%] text-center shadow-lift">
        <Orn name="heart" className="mx-auto w-[22%]" />
        <p className="mt-[6%] font-display text-[clamp(0.7rem,2.2vw,1.15rem)] font-bold text-ink">This book belongs to</p>
        <p className="ott-hand text-[clamp(1.2rem,4vw,2.2rem)] leading-none text-rose">Biscuit</p>
      </div>
    </div>
  );
}

/** The last page: an empty frame waiting for their pet, and the button. */
function YourPage() {
  return (
    <div className="relative flex size-full flex-col items-center justify-center bg-[#fdf9f4] p-[9%] text-center">
      <div className="relative flex aspect-[4/3.4] w-[64%] rotate-2 items-center justify-center rounded-[3px] bg-card p-[4%] shadow-[var(--shadow-print)]">
        <span aria-hidden className="ott-tape ott-tape--gingham left-1/2 top-[-0.6rem] -translate-x-1/2 -rotate-3" style={{ "--tape": "var(--color-sage)" } as CSSProperties} />
        <div className="flex size-full items-center justify-center rounded-[2px] border-2 border-dashed border-blush bg-blush-wash/60">
          <PawPrint aria-hidden className="size-[34%] -rotate-12 text-rose/70" strokeWidth={1.6} />
        </div>
      </div>
      <p className="ott-hand mt-[7%] text-[clamp(1.1rem,3.4vw,1.9rem)] leading-tight text-ink-soft">your pet goes here</p>
      <Link
        href="/create"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        className="ott-btn ott-btn-sm ott-cta mt-[6%] text-[clamp(0.75rem,1.7vw,0.95rem)]"
      >
        <PawPrint aria-hidden className="size-4 shrink-0 -rotate-12" />
        Start their book
      </Link>
    </div>
  );
}

/** The back board: rose cloth, the paw, the name. */
function BackCover() {
  return (
    <div
      aria-hidden
      className="flex size-full flex-col items-center justify-center gap-[3%] bg-rose text-white"
      style={{
        backgroundImage:
          "radial-gradient(circle at 30% 20%, rgb(255 255 255 / 0.14), transparent 55%), repeating-linear-gradient(45deg, rgb(255 255 255 / 0.035) 0 2px, transparent 2px 5px)",
      }}
    >
      <PawPrint className="size-[16%] -rotate-12 opacity-90" strokeWidth={1.8} />
      <p className="font-display text-[clamp(1rem,3vw,1.8rem)] font-bold">ourTailTales</p>
      <p className="ott-hand text-[clamp(1rem,2.8vw,1.6rem)] opacity-90">Their life, in chapters.</p>
    </div>
  );
}
