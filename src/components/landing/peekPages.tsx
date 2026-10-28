"use client";

import Image from "next/image";
import Link from "next/link";
import { PawPrint } from "lucide-react";
import { createContext, memo, useContext, type CSSProperties } from "react";

import { BoardArt, boardFaceStyle, BoardFinish } from "@/components/book3d/Book3D";
import type { SideParts } from "@/components/create/turnEngine";
import styles from "@/components/create/warm.module.css";
import { Orn } from "@/components/landing/Orn";
import type { Leaf, Spread } from "@/lib/book/spreads";
import { slotsOf, type Half, type Placed } from "@/lib/book/turn";

/**
 * Biscuit's book, page by page: the Garden Party sample pages, what each one
 * says in the margin, and how its sides are drawn. Shared by the landing
 * page's two ways of showing it: turned by scrolling (`ScrollBook`) and, for
 * anyone who asked for less motion, turned by its buttons (`PeekBook`).
 */

type Art = { src: string; alt: string };

export const ART: Record<string, Art> = {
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
export const NOTES: Record<string, string> = {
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

export const WIDE: Spread[] = [solo(FRONT), facing(INSIDE, OPENER), facing(PHOTOS, MORNINGS), facing(FAVORITES, YOURS), solo(BACK)];
export const NARROW: Spread[] = [FRONT, OPENER, PHOTOS, MORNINGS, FAVORITES, YOURS, BACK].map(solo);

export function isBoard(leaf: Leaf | null): boolean {
  return leaf?.kind === "front" || leaf?.kind === "back";
}

/** Which page's note to show: on a spread, the right-hand page (the one just turned to). */
export function notedLeaf(spread: Spread | undefined, single: boolean): string {
  const { left, right } = slotsOf(spread, single);
  return (right ?? left)?.key ?? "cover";
}

const HALF_PLACE: Record<Half, string> = {
  left: "left-0 w-1/2 origin-right",
  right: "left-1/2 w-1/2 origin-left",
  full: "left-0 w-full origin-left",
};

export function Side({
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
export function PaperBack() {
  return <div aria-hidden className="size-full bg-[#f8f3ec]" />;
}

/** What is printed on a side. Kept from redrawing as a side lifts and lands. */
/**
 * Whether the front cover is drawn as plain cloth, with nothing printed on
 * it (the scroll book's, which only fills up once it is opened).
 */
export const PlainCover = createContext(false);

export const SideArt = memo(function SideArt({ leafKey, single }: { leafKey: string; single: boolean }) {
  const plainCover = useContext(PlainCover);
  if (leafKey === "cover" && plainCover) return <PlainCloth />;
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
  if (leafKey === "peek-title") return <TitlePage />;
  if (leafKey === "blank-inside-back") return <Gingham />;
  return <div aria-hidden className="size-full bg-[#fbf8f3]" />;
});

const GINGHAM: CSSProperties = {
  backgroundImage:
    "linear-gradient(90deg, rgb(232 160 168 / 0.22) 50%, transparent 50%), linear-gradient(rgb(232 160 168 / 0.22) 50%, transparent 50%)",
  backgroundSize: "28px 28px",
};

const CLOTH: CSSProperties = {
  backgroundImage:
    "radial-gradient(circle at 30% 20%, rgb(255 255 255 / 0.14), transparent 55%), repeating-linear-gradient(45deg, rgb(255 255 255 / 0.035) 0 2px, transparent 2px 5px)",
};

/** The inside of the front board: gingham endpaper and a bookplate. */
function Endpaper() {
  return (
    <div aria-hidden className="flex size-full items-center justify-center bg-[#fbeee9]" style={GINGHAM}>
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

/** The inside of the back board: the same gingham, with nothing on it. */
function Gingham() {
  return <div aria-hidden className="size-full bg-[#fbeee9]" style={GINGHAM} />;
}

/** A front board of plain rose cloth: nothing printed on it yet (the scroll book's, before it is filled). */
function PlainCloth() {
  return <div aria-hidden className="size-full bg-rose" style={CLOTH} />;
}

/** The title page: their name, as the book's first page. */
function TitlePage() {
  return (
    <div aria-hidden className="relative flex size-full flex-col items-center justify-center bg-[#fdf9f4] p-[10%] text-center">
      <Orn name="sprig" className="absolute left-[8%] top-[7%] w-[11%] -rotate-[28deg] opacity-80" />
      <Orn name="forget-me-not" className="absolute bottom-[9%] right-[10%] w-[9%] opacity-80" />
      <Orn name="heart" className="w-[13%]" />
      <p className="ott-hand mt-[4%] text-[clamp(2rem,6.5vw,4.2rem)] leading-none text-rose">Biscuit</p>
      <p className="mt-[5%] font-display text-[clamp(0.7rem,1.9vw,1.15rem)] italic text-ink-soft">a sweet little life, in chapters</p>
      <p className="mt-[3%] text-[clamp(0.55rem,1.3vw,0.8rem)] tracking-[0.3em] text-ink-faint">2016 &middot; 2024</p>
    </div>
  );
}

/** The back board: rose cloth, the paw, the name. */
function BackCover() {
  return (
    <div aria-hidden className="flex size-full flex-col items-center justify-center gap-[3%] bg-rose text-white" style={CLOTH}>
      <PawPrint className="size-[16%] -rotate-12 opacity-90" strokeWidth={1.8} />
      <p className="font-display text-[clamp(1rem,3vw,1.8rem)] font-bold">ourTailTales</p>
      <p className="ott-hand text-[clamp(1rem,2.8vw,1.6rem)] opacity-90">Their life, in chapters.</p>
    </div>
  );
}