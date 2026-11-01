"use client";

import { useHardcoverOffer } from "@/components/create/BuySheet";
import {
  BookHeart,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Palette,
  SlidersHorizontal,
} from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { track } from "@/lib/analytics";

import { CoverCanvas, PageCanvas } from "@/components/book-viewer/PageCanvas";
import { PageZoom } from "@/components/book-viewer/PageZoom";
import styles from "@/components/create/warm.module.css";
import { LockedWall } from "@/components/studio/LockedWall";
import {
  HotspotPopover,
  PageHotspots,
  SwapSheet,
  type HotspotTarget,
} from "@/components/studio/PageHotspots";
import { EditBar } from "@/components/studio/editor/EditBar";
import { ElementToolbar } from "@/components/studio/editor/ElementToolbar";
import { PageEditLayer } from "@/components/studio/editor/PageEditLayer";
import { buildSurface, useEditor } from "@/components/studio/editor/surface";
import { useEditorKeys } from "@/components/studio/editor/useEditorKeys";
import { ThemePicker } from "@/components/studio/ThemePicker";
import { installEditHistory } from "@/store/editHistory";
import { PageFilmstrip } from "@/components/studio/PageFilmstrip";
import { PageInspector } from "@/components/studio/PageInspector";
import { ToolsDock, type ToolSection } from "@/components/studio/ToolsDock";
import { buildSlides, followSelection, type StudioSlide } from "@/lib/book/studio";
import { summarizeTeaser } from "@/lib/book/teaser";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { formatUsd } from "@/lib/pricing";
import { photoMapOf, useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * How much of the book the carousel actually draws, in pages either side of
 * the one in the window.
 *
 * The row holds every page so that a scroll has somewhere to go and its
 * arithmetic stays the page's own index; a fifty-chapter book is over five
 * hundred of them, and drawing every one with its photographs to show one page
 * would decode a couple of thousand images.
 *
 * So it thins out with distance. Within `PHOTO_WINDOW` a page is itself,
 * photographs and all. Past that, as far as `SHAPE_WINDOW`, it is drawn
 * without them — the frames, the words and the tape, which is a page rather
 * than a hole, and is what anybody scrolling quickly actually sees go by.
 * Beyond that a page holds its place with an empty square of the same size,
 * and fills in as the window comes near.
 */
const PHOTO_WINDOW = 2;
const SHAPE_WINDOW = 10;

/** Pixels of travel before a press on the page counts as a drag, not a click. */
const PAN_SLOP = 5;

/** How much of a page the carousel is drawing at this distance from it. */
type PageDraw = "photos" | "shape" | "nothing";

/**
 * One page in the carousel's row.
 *
 * Memoised because the row is long and the page in the window changes on every
 * frame of a scroll: without this, moving the book re-ran every page's layout
 * for every frame it moved, and the work of that is what a scroll cannot
 * afford. As it is, a frame re-renders the page being left, the page being
 * arrived at, and whichever pages crossed a drawing threshold — a handful,
 * however long the book is.
 */
const CarouselPage = memo(function CarouselPage({
  slide,
  meta,
  chapters,
  photos,
  photoList,
  draw,
  current,
  overlay,
}: {
  slide: StudioSlide;
  meta: BookMeta;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  photoList: PhotoAsset[];
  draw: PageDraw;
  /** The one page in the window, and so the only one being read. */
  current: boolean;
  /**
   * What sits on the page being read: the tap targets for editing it. Inside
   * the page rather than over the carousel, so a swipe that starts on a
   * photograph still turns the page.
   */
  overlay?: ReactNode;
}) {
  return (
    <div
      // Each page clips its own: a locked neighbour is blurred, and a blur
      // paints past the box it is on — without this the page being read picks
      // up a smear of the next one along its edge.
      className="relative w-full shrink-0 snap-start overflow-hidden"
      // The rest are off the window's edges, and a five-hundred-page book read
      // out in sequence is nobody's idea of this screen.
      aria-hidden={!current}
    >
      <div className={slide.locked ? "blur-[7px] saturate-50" : ""}>
        {draw === "nothing" ? (
          <div className="aspect-square w-full bg-white" />
        ) : slide.page ? (
          <PageCanvas
            page={slide.page}
            meta={meta}
            chapters={chapters}
            photos={photos}
            placeholder={slide.locked || draw === "shape"}
            // The originals only for the page being read. Its neighbours are
            // drawn so a swipe has something to land on, and the thumbnail is
            // what they show until they are the one in the window.
            full={current}
          />
        ) : (
          <CoverCanvas meta={meta} photos={photoList} full={current} surface={slide.surface} />
        )}
      </div>

      {slide.locked ? (
        // A soft veil only: the way through is the wall laid over the page
        // being read (see `BookStudio`), never a second competing control.
        <div aria-hidden className="absolute inset-0 bg-white/40" />
      ) : null}
      {overlay}
    </div>
  );
});

/**
 * A page's width, which is the carousel's window.
 *
 * Measured rather than taken from `clientWidth`, which is rounded to whole
 * pixels: the book's column is a share of the viewport and lands on fractions
 * of one, and a third of a pixel per page is four pixels out by page twelve —
 * enough for the carousel and the page it thinks it is on to start correcting
 * each other.
 */
function pageWidth(el: HTMLDivElement): number {
  return el.getBoundingClientRect().width || el.clientWidth || 1;
}

/** Which of `pages` pages the carousel's window is on. */
function pageUnderWindow(el: HTMLDivElement, pages: number): number {
  return Math.min(Math.max(Math.round(el.scrollLeft / pageWidth(el)), 0), pages - 1);
}

/**
 * How long a scroll of the carousel's own making is given to finish.
 *
 * Only a deadline for the `scrollend` that normally ends it: long enough for a
 * smooth scroll of one page, short enough that a browser which never fires
 * that event does not leave the book ignoring its own reader.
 */
const SYNC_DEADLINE_MS = 700;

/**
 * The book, page by page, with the tools for whichever page is open.
 *
 * One component serves both the signed-out reader and the signed-in editor.
 * They are the same flip-through; `unlocked` decides whether the pages past
 * the teaser are readable and whether the side panel offers tools or an
 * account. Keeping them as one thing is what stops the preview and the editor
 * from slowly becoming two different books.
 */
export function BookStudio({
  unlocked,
  onUnlock,
  onRegenerate,
  onFiles,
  processing,
  onDownload,
  onFinish,
  downloading,
  notice,
}: {
  unlocked: boolean;
  /**
   * The hardcover's price, as the caller worked it out. Not shown: the studio
   * quotes what the buy sheet does (`useHardcoverOffer`), sale and PDF credit
   * included, so the button and the sheet it opens agree.
   */
  price?: number;
  onUnlock: () => void;
  onRegenerate: (chapterId: string) => void;
  onFiles: (files: File[], target?: { chapterId: string; pageIndex: number }) => void;
  processing: boolean;
  onDownload: () => void;
  /** Done editing: on to the price and the order. */
  onFinish: () => void;
  downloading: boolean;
  notice?: string | null;
}) {
  const { toPay: price } = useHardcoverOffer();
  // The book in its own theme for everyone. Signed-out readers used to see
  // it forced into the scrapbook design, which made the book they had just
  // been shown at the reveal — and whose look they may have picked on the buy
  // sheet — turn into a different one the moment they opened it.
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const pages = useOurTailTalesStore((state) => state.pages);
  const photos = useOurTailTalesStore((state) => state.photos);

  const [selected, setSelected] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  /** What was tapped on the page, while its little card is open. */
  const [tapped, setTapped] = useState<{ key: string; target: HotspotTarget } | null>(null);
  /** The photograph being swapped, while the album sheet is open. */
  const [swapping, setSwapping] = useState<{ key: string; photoId: string | null } | null>(null);

  const photoMap = useMemo(() => photoMapOf(photos), [photos]);
  const photoList = useMemo(() => selectablePhotos(photos), [photos]);
  const slides = useMemo(
    () => buildSlides(pages, chapters, { unlocked }),
    [pages, chapters, unlocked],
  );
  const teaser = useMemo(
    () => summarizeTeaser(pages, chapters),
    [pages, chapters],
  );

  // A book that shrinks under the cursor (chapters removed, photos pulled)
  // must never leave the viewport pointing at a page that no longer exists.
  const position = Math.min(selected, Math.max(0, slides.length - 1));
  const slide = slides[position];

  // Everything on the page in the window, as something to select and change
  // (`editor/`): words, photographs, ornaments, stickers.
  const canEdit = Boolean(unlocked && slide && !slide.locked && slide.editable);
  const surface = useMemo(
    () => (canEdit && slide ? buildSurface(slide, meta, chapters, photoMap) : null),
    [canEdit, slide, meta, chapters, photoMap],
  );
  const elementSelected = useEditor((state) => Boolean(state.selected && state.slideKey === slide?.key));
  useEffect(() => installEditHistory(), []);
  useEditorKeys(surface, canEdit);
  // Turning the page lets go of whatever was selected on the last one.
  useEffect(() => {
    const editor = useEditor.getState();
    if (editor.slideKey !== slide?.key) {
      editor.clear();
      if (slide) editor.select(slide.key, null);
    }
  }, [slide?.key, slide]);

  const move = useCallback(
    (delta: number) => {
      setSelected((current) =>
        Math.min(Math.max(current + delta, 0), slides.length - 1),
      );
    },
    [slides.length],
  );

  /**
   * Moving the book sideways.
   *
   * The carousel is a scroller, not a slideshow the page is posted into, so
   * every way of scrolling something horizontally moves the book: a finger, a
   * trackpad, a shift-wheel, a scrollbar gesture on a tablet. Mandatory snap
   * points mean it can only ever come to rest on one whole page, whichever of
   * those did the moving. Before this it answered to one hand-rolled pointer
   * drag and nothing else — the arrows and the strip turned pages and the page
   * itself could not be pushed at all on a trackpad.
   *
   * A mouse has no horizontal scroll of its own, so a press and a pull still
   * drives the scroller directly, the same way the filmstrip's does. Snapping
   * is switched off for the length of that drag: with it on, every `scrollLeft`
   * the handler writes is pulled straight back to the nearest page, so the
   * book jumped a page at a time instead of following the hand. Putting it
   * back at the end of the drag is also what settles the book on one page.
   */
  const carouselRef = useRef<HTMLDivElement>(null);
  /** Set while the customer is dragging the carousel with a pointer. */
  const panning = useRef(false);
  /** Where the drag began, and how far it has travelled. */
  const panOrigin = useRef({ x: 0, scrollLeft: 0, moved: 0 });
  /** True from the end of a drag until the click it would otherwise fire. */
  const justPanned = useRef(false);
  /**
   * Set when the selection changed because the carousel scrolled.
   *
   * The two follow each other — scrolling picks the page, and picking a page
   * scrolls to it — so one of the directions has to say so, or a scroll would
   * be answered by a scroll back to where it started.
   */
  const fromScroll = useRef(false);
  /**
   * True while a scroll this component asked for is still in flight.
   *
   * The only thing the frame reader below must not answer. An animated scroll
   * of our own making passes through every page between here and the one that
   * was asked for, and reading those would select each in turn — one press of
   * a chevron flickering the label, the tools and the strip through a page
   * nobody chose. A customer's own scroll clears it the moment they touch the
   * book: whatever they are doing now outranks a move we started.
   */
  const syncing = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Lifts the guard above, held so a later move can stand it down early. */
  const endSync = useRef<(() => void) | null>(null);
  const scrollFrame = useRef<number | null>(null);

  /**
   * Whichever page the window is on is the page being read — every frame of
   * every scroll, not once the scrolling stops.
   *
   * Read on a settle first, and that is the desync: a scroll is one long
   * gesture, so through all of it the book thought it was still on the page it
   * started from. The strip below did not move, the tools were for a page that
   * had gone by, and the pages past the drawn window around a selection that
   * was standing still came up blank — scroll far enough in one go and the
   * whole book to the right was empty until the moment you let go of it.
   */
  const onCarouselScroll = (): void => {
    // A burst of scroll events costs one read of the DOM per paint.
    if (scrollFrame.current !== null) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = null;
      const el = carouselRef.current;
      if (!el || el.clientWidth === 0 || syncing.current) return;
      const page = pageUnderWindow(el, slides.length);
      if (page === position) return;
      fromScroll.current = true;
      setSelected(page);
    });
  };

  /** Moves the carousel, and says so, so the frame reader stays out of it. */
  const scrollToPage = useCallback((el: HTMLDivElement, page: number, smooth: boolean): void => {
    // Any guard still standing from an earlier move stands down first. Left
    // attached, its `scrollend` — fired by the scroll this call is starting —
    // would lift this move's guard rather than its own, and the frame reader
    // would answer the rest of the move with the page it was passing. That is
    // a filmstrip dragged across the book: selections arriving faster than a
    // scroll can finish, each one replacing the last.
    endSync.current?.();
    syncing.current = true;
    const done = (): void => {
      syncing.current = false;
      endSync.current = null;
      el.removeEventListener("scrollend", done);
      if (syncTimer.current) {
        clearTimeout(syncTimer.current);
        syncTimer.current = null;
      }
    };
    endSync.current = done;
    el.addEventListener("scrollend", done);
    // `scrollend` is missing from browsers this book has to open in, and a
    // browser that has it skips it when there was nothing to animate. Either
    // way the guard has to come off.
    syncTimer.current = setTimeout(done, SYNC_DEADLINE_MS);
    el.scrollTo({ left: page * pageWidth(el), behavior: smooth ? "smooth" : "auto" });
  }, []);

  const startPan = (event: React.PointerEvent<HTMLDivElement>): void => {
    // Hands off: from here the customer is moving the book, whatever we had
    // started. Before the touch check below, which leaves the scrolling itself
    // to the browser.
    endSync.current?.();
    // A finger already scrolls this natively; driving scrollLeft as well moves
    // it twice as far as the hand and fights the momentum.
    if (event.button !== 0 || event.pointerType === "touch" || zoomed) return;
    const el = carouselRef.current;
    if (!el) return;
    panning.current = true;
    panOrigin.current = { x: event.clientX, scrollLeft: el.scrollLeft, moved: 0 };
  };

  const pan = (event: React.PointerEvent<HTMLDivElement>): void => {
    const el = carouselRef.current;
    if (!panning.current || !el) return;
    const travelled = event.clientX - panOrigin.current.x;
    panOrigin.current.moved = Math.max(panOrigin.current.moved, Math.abs(travelled));
    // Until it is clearly a drag it may still be a click on the page.
    if (panOrigin.current.moved <= PAN_SLOP) return;
    if (!el.hasPointerCapture(event.pointerId)) el.setPointerCapture(event.pointerId);
    el.style.scrollSnapType = "none";
    el.scrollLeft = panOrigin.current.scrollLeft - travelled;
  };

  const endPan = (event: React.PointerEvent<HTMLDivElement>): void => {
    const el = carouselRef.current;
    if (el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
    if (!panning.current) return;
    panning.current = false;
    const dragged = panOrigin.current.moved > PAN_SLOP;
    // The click this pointer is about to fire belongs to the drag, not to
    // whatever it happened to finish on top of.
    justPanned.current = dragged;
    if (!el || !dragged) return;
    const page = pageUnderWindow(el, slides.length);
    el.style.scrollSnapType = "";
    // Restoring the snap settles it, but on our terms rather than every
    // browser's: whichever page the window is most of the way onto. Not
    // guarded — the reader should follow this last little slide, which is
    // going where the hand left off.
    el.scrollTo({ left: page * pageWidth(el), behavior: "smooth" });
  };

  /**
   * The carousel follows the selection — from the arrows, the strip, the
   * keyboard, or a page that has just been repaginated out from under it.
   *
   * A move of one page is worth watching. A jump of twenty is twenty pages
   * flickering past, and a selection arriving while the last one is still
   * being animated to is the filmstrip being dragged, which has to track the
   * hand rather than trail a page behind it: both simply land.
   */
  useEffect(() => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    // This selection came from the carousel; scrolling it again would be an
    // argument with the hand that is still moving it.
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    if (panning.current) return;
    const width = pageWidth(el);
    const away = Math.abs(el.scrollLeft - position * width);
    // Under half a pixel out is the carousel already being where it belongs.
    if (away < 0.5) return;
    scrollToPage(el, position, !syncing.current && away <= width * 1.5);
  }, [position, scrollToPage]);

  useEffect(
    () => () => {
      endSync.current?.();
      if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    },
    [],
  );

  /**
   * Where the reader is once the book has been rebuilt.
   *
   * Two things can decide it, and they decide it here rather than in whatever
   * made the change:
   *
   * A page the book has been *asked* to show wins. Photographs added while
   * looking at a page can overflow onto a page that did not exist a moment
   * ago, and leaving somebody on the page they were on — unchanged, because
   * everything went past its ceiling — looks exactly like an upload that did
   * nothing.
   *
   * Otherwise the page being edited is followed through the rebuild, which is
   * `followSelection`: a page can come back at a different index or not come
   * back at all, and without this, choosing a layout that used up the
   * chapter's last page left the selection meaning the next chapter's opener.
   */
  //
  // Asked from outside the editor too: the print check sends the customer
  // here to look at a page it found a problem on, and the reveal's pencils
  // send them to the page they were looking at. The book is not rebuilt for
  // that, so the ask is listened to as well as the book, and on arrival the
  // book turns to the page instead of opening on its cover.
  const shelf = useRef(slides);
  const revealAsked = useOurTailTalesStore((state) => state.revealPageId);
  useEffect(() => {
    const before = shelf.current;
    shelf.current = slides;
    if (before === slides && !revealAsked) return;

    const asked = useOurTailTalesStore.getState().revealPageId;
    // By slide key, which is an interior page's own id, so the boards can be
    // asked for too (`cover`, `back-cover`) — the reveal's pencils do.
    const revealed = asked
      ? slides.findIndex((entry) => entry.key === asked)
      : -1;
    // An ask for a page that is not built yet waits for the rebuild that
    // makes it.
    if (asked && (revealed !== -1 || before !== slides)) {
      useOurTailTalesStore.getState().revealPage(null);
    }

    const next =
      revealed !== -1 ? revealed : followSelection(before, slides, selected);
    if (next !== selected) setSelected(next);
  }, [slides, selected, revealAsked]);

  // The moment someone runs out of free book is the number worth watching.
  const wallSeen = useRef(false);
  useEffect(() => {
    if (unlocked || wallSeen.current) return;
    if (!slides[position]?.locked) return;
    wallSeen.current = true;
    track("teaser_wall_reached", { pages: slides.length });
  }, [position, slides, unlocked]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      // Arrow keys belong to whatever the customer is typing in.
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  if (!slide) return null;

  // Only where "Continue to Edit" ever meant anything: a free page, read by
  // someone with no account yet. A locked page already makes its own case in
  // LockedWall, and an unlocked account has nothing left to continue to.
  const showContinueToEdit = !slide.locked && !unlocked;

  // One definition of each tool panel, shown in the sidebar on a wide screen
  // and lifted into a sheet from the dock on a narrow one.
  const themePanel = (): ReactNode => <ThemePicker meta={meta} chapters={chapters} />;
  const pagePanel = (): ReactNode => (
    <PageInspector
      key={slide.key}
      slide={slide}
      photos={photoList}
      onRegenerate={onRegenerate}
      onFiles={onFiles}
      processing={processing}
      unlocked={unlocked}
      onUnlock={onUnlock}
    />
  );

  // What the tools are, for this page and this reader. A signed-out reader
  // has none: the panel of greyed, locked cover styles that used to stand
  // beside the cover at the reveal only told them what they could not have.
  // A locked page has the wall instead, laid over the page itself.
  const pageSection: ToolSection | null =
    slide.locked || !unlocked
      ? null
      : {
          id: `page-${slide.key}`,
          label: slide.page || slide.surface === "back" ? slide.label : "Cover",
          icon: <SlidersHorizontal aria-hidden className="size-5" />,
          panel: pagePanel,
        };

  // The book's look sits under the carousel on a wide screen, where it
  // belongs to the whole book rather than to this page; on a phone, where
  // there is no room under anything, it stays in the dock.
  const showThemeBelow = unlocked && !slide.locked;
  const dockSections: ToolSection[] = [
    ...(pageSection ? [pageSection] : []),
    ...(showThemeBelow
      ? [
          {
            id: "theme",
            label: "Book look",
            icon: <Palette aria-hidden className="size-5" />,
            panel: themePanel,
          },
        ]
      : []),
  ];

  // Tap-to-edit, only where the page can be edited and only on the page in
  // the window. Closed whenever the page changes, so a card never points at a
  // photograph that has scrolled away.
  const editable = unlocked && !slide.locked && slide.editable;
  const openTap = tapped && tapped.key === slide.key ? tapped.target : null;
  const openSwap = swapping && swapping.key === slide.key ? swapping : null;

  return (
    <div className="flex flex-col gap-5">
      {notice ? (
        <p
          role="alert"
          className="rounded-xl border border-periwinkle/30 bg-periwinkle-wash/40 px-4 py-3 text-sm text-periwinkle-deep"
        >
          {notice}
        </p>
      ) : null}

      {/* The book and its tools, side by side where there is room for both.
          The tools used to sit under the page and under the filmstrip, so
          changing anything began with scrolling the book off the screen. */}
      <div
        className={
          pageSection
            ? // One gap for the whole editor: the same space between the page
              // and the strip as between the book and its tools.
              //
              // The book's column is the width of the book — the same cap the
              // page itself takes, so the column cannot be wider than what it
              // holds — and the pair is centred together. Sized to what was
              // left over instead, the column centred the page inside itself,
              // which put ninety pixels between the tools and the book and
              // sixteen everywhere else.
              // `items-stretch` is what keeps the tools flush with the book:
              // the first row is as tall as the page and the carousel, and
              // the tools' cell is stretched to it whatever the panel holds.
              "lg:grid lg:grid-cols-[21rem_minmax(0,calc(100dvh-9rem))] lg:items-stretch lg:justify-center lg:gap-4"
            : ""
        }
      >
        {/*
         * The tools, flush with the book beside them: the top of the page to
         * the foot of the carousel, exactly, at whatever height the book
         * takes.
         *
         * The panel inside is taken out of the flow — absolute inside a
         * stretched grid cell — so its own height can never set the height of
         * the row. It used to: the cover's panel is twice the height of a
         * photo page's, so turning a page resized the whole layout and the
         * book jumped under the reader while they were moving sideways
         * through it. Now the book decides the height — the page and the
         * carousel, the only things sharing this row — and the tools fit
         * themselves into it, scrolling inside if there is more of them.
         */}
        <aside className="relative hidden select-none lg:block [&_input]:select-text [&_textarea]:select-text">
          {pageSection ? (
            <div className="absolute inset-0 overflow-y-auto rounded-2xl border border-page-line bg-white/95 p-5">
              {pageSection.panel()}
            </div>
          ) : null}
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
        {/* The page and the strip of pages under it, at one width: the strip
            is the book's own pages, so it is as wide as a page is.

            One page in view at every width, chevrons either side of it on a
            phone as on a desktop. What the carousel below never does is show
            a slice of the next page beside it: a page drawn narrower than the
            window is a page set for the wrong trim. */}
        <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-9rem))] flex-col gap-4">
        <div className="relative" data-editor-scope="">
          <div
            className="relative w-full select-none"
            // A drag that ends on the zoom button, or on a chevron, was a
            // drag and not a tap.
            onClickCapture={(event) => {
              if (!justPanned.current) return;
              justPanned.current = false;
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            {/*
             * The carousel: the book's pages in one long row, each exactly a
             * page wide, in a scroller whose window is exactly one page wide.
             *
             * The page used to be the only thing rendered, so turning one
             * swapped the canvas underneath and the neighbour was never there
             * to see. The pages either side are really in the row now, and the
             * row is scrolled rather than posted from page to page, so every
             * way of moving something sideways moves the book and mandatory
             * snap points stop it anywhere but on one whole page.
             *
             * One page in the window, at every width. The peek-at-the-
             * neighbours treatment this replaces sized each slide to a
             * fraction of the viewport, and `PageCanvas` measures its type in
             * `cqw` — a page squeezed into a partial-width slide came out set
             * for a page that width, which is not the book anyone is buying.
             */}
            <div
              ref={carouselRef}
              onScroll={onCarouselScroll}
              onPointerDown={startPan}
              onPointerMove={pan}
              onPointerUp={endPan}
              onPointerCancel={endPan}
              // A trackpad and a wheel never press anything, so this is the
              // only word we get that the customer has taken the book over.
              onWheel={() => endSync.current?.()}
              // A page's own photograph is an image, and an image dragged with
              // a mouse starts a native drag-and-drop, which cancels the
              // pointer stream the pan above is following.
              onDragStart={(event) => event.preventDefault()}
              className="page-carousel isolate flex w-full cursor-grab snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-xl bg-white shadow-[0_18px_50px_-24px_rgb(25_32_58/0.5)] ring-1 ring-page-line active:cursor-grabbing"
            >
              {slides.map((item, index) => {
                const distance = Math.abs(index - position);
                return (
                  <CarouselPage
                    key={item.key}
                    slide={item}
                    meta={meta}
                    chapters={chapters}
                    photos={photoMap}
                    photoList={photoList}
                    draw={
                      distance <= PHOTO_WINDOW
                        ? "photos"
                        : distance <= SHAPE_WINDOW
                          ? "shape"
                          : "nothing"
                    }
                    current={index === position}
                    overlay={
                      index === position && editable ? (
                        surface && surface.slideKey === item.key ? (
                          <PageEditLayer
                            surface={surface}
                            photos={photoMap}
                            full
                            onSwap={(photoId) => setSwapping({ key: item.key, photoId: photoId || null })}
                          />
                        ) : (
                          // A cover in one of the editor's own styles: its photo, here; the rest in the cover panel.
                          <PageHotspots
                            slide={item}
                            meta={meta}
                            chapters={chapters}
                            photos={photoMap}
                            onPick={(target) => setTapped({ key: item.key, target })}
                          />
                        )
                      ) : undefined
                    }
                  />
                );
              })}
            </div>

            {/* Set body text on a page this size reads around six pixels on a
                phone. This is the way to actually read it. One button for
                whatever is in the window, and outside the scroller rather than
                in it: anything positioned inside a scroller scrolls away with
                the pages. */}
            {slide.locked ? null : (
              <button
                type="button"
                onClick={() => setZoomed(true)}
                aria-label={`Read ${slide.label} full size`}
                className="absolute bottom-2.5 right-2.5 flex size-9 items-center justify-center rounded-full bg-white/90 text-page-ink-soft shadow-sm backdrop-blur transition-colors hover:text-periwinkle-deep"
              >
                <Maximize2 aria-hidden className="size-4" strokeWidth={2.25} />
              </button>
            )}

            <button
              type="button"
              aria-label="Previous page"
              onClick={() => move(-1)}
              disabled={position === 0}
              className="absolute -left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-page-line bg-white/95 text-page-ink shadow-sm transition-colors hover:border-periwinkle disabled:opacity-0 sm:-left-5"
            >
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next page"
              onClick={() => move(1)}
              disabled={position >= slides.length - 1}
              className="absolute -right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-page-line bg-white/95 text-page-ink shadow-sm transition-colors hover:border-periwinkle disabled:opacity-0 sm:-right-5"
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>

            {surface && editable ? (
              <ElementToolbar
                surface={surface}
                onSwap={(photoId) => setSwapping({ key: slide.key, photoId: photoId || null })}
              />
            ) : null}

            {openTap ? (
              <HotspotPopover
                target={openTap}
                slide={slide}
                onClose={() => setTapped(null)}
                onSwap={(photoId) => {
                  setTapped(null);
                  setSwapping({ key: slide.key, photoId });
                }}
              />
            ) : null}

            {/* The wall, on the blurred page itself: where the reader's eyes
                already are, on a phone and a laptop alike. It used to sit
                under the filmstrip, below the fold on most laptops. Tapping
                anywhere on the blurred page asks for the account too. */}
            {slide.locked ? (
              <div
                className="absolute inset-0 z-20 flex cursor-pointer items-center justify-center p-2.5 sm:p-6"
                onClick={(event) => {
                  if (event.target === event.currentTarget) onUnlock();
                }}
              >
                <div className="w-full max-w-md sm:max-w-xl">
                  <LockedWall
                    petName={meta.petName}
                    hiddenPages={teaser.hiddenPages}
                    hiddenChapters={teaser.hiddenChapters}
                    onUnlock={onUnlock}
                    onOrder={onFinish}
                    price={price}
                    compact
                  />
                </div>
              </div>
            ) : null}
          </div>

          {zoomed ? (
            <PageZoom
              page={slide.page}
              surface={slide.surface}
              label={slide.label}
              meta={meta}
              chapters={chapters}
              photos={photoMap}
              photoList={photoList}
              onClose={() => setZoomed(false)}
            />
          ) : null}

          {/* Floating on the seam between the page and the carousel below it
              — the moment someone has just been reading is the moment this
              is most worth catching their eye, not a panel further down the
              page they may never scroll to. */}
          {showContinueToEdit ? (
            <button
              type="button"
              onClick={onUnlock}
              className={`absolute bottom-0 left-1/2 z-20 inline-flex -translate-x-1/2 translate-y-1/2 items-center justify-center whitespace-nowrap rounded-full bg-(--ott-rose) px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-(--ott-rose-deep) sm:px-8 ${styles.sticker}`}
            >
              Edit and read it all
            </button>
          ) : null}
        </div>

        {editable ? <EditBar surface={surface} /> : null}

        {/* Filmstrip — under the page on every width, so switching pages and
            looking at one stay next to each other. */}
        <div className="overflow-hidden rounded-xl border border-page-line">
          <PageFilmstrip
            slides={slides}
            selected={position}
            onSelect={setSelected}
            meta={meta}
            chapters={chapters}
            photos={photoMap}
            photoList={photoList}
          />
        </div>
        </div>

        </div>

        {/* The design belongs to the whole book, so it sits under the whole
            book — a second row of the editor, under the carousel and under
            the tools, spanning both. Keeping it out of the book's own column
            is also what lets the tools end level with the carousel instead of
            running on down the side of a panel that is not theirs. */}
        {showThemeBelow ? (
          <div className="hidden select-none rounded-[1.75rem] border border-(--ott-line) bg-white/95 p-5 lg:col-span-2 lg:block">
            {themePanel()}
          </div>
        ) : null}

        {/* Where the editor ends. The way on is the order pill, which is
            always on screen; this is the quiet rest of it. */}
        {unlocked && !slide.locked ? (
          <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-page-ink-soft lg:col-span-2">
            <span>Tap any photo or words on the page to change them.</span>
            <button
              type="button"
              onClick={onDownload}
              disabled={downloading}
              className="inline-flex min-h-11 items-center gap-1.5 underline decoration-page-line underline-offset-4 hover:text-(--ott-rose-deep) disabled:opacity-60"
            >
              <Download aria-hidden className="size-4" />
              {downloading ? "Preparing\u2026" : "Download a preview PDF"}
            </button>
          </div>
        ) : null}

        {/* Room for the dock to float over, so the last control on the page is
            never under it. */}
        <div aria-hidden className="h-20 lg:h-16" />
      </div>

      <ToolsDock sections={dockSections} />

      {/* Always on screen, phone and desktop: the book is for sale from every
          page of it. On a phone it sits bottom left, clear of the tools
          button in the other corner, which used to cover the order card. */}
      {/* Out of the way while something on the page is being changed: the
          card or sheet that is open is what the thumb is for. */}
      <button
        type="button"
        onClick={onFinish}
        hidden={Boolean(openTap || openSwap || elementSelected)}
        className={`fixed bottom-5 left-4 z-40 inline-flex min-h-13 items-center gap-2 rounded-full bg-(--ott-rose) pl-4 pr-5 text-base font-semibold text-white hover:bg-(--ott-rose-deep) lg:bottom-6 lg:left-auto lg:right-6 ${styles.sticker}`}
      >
        <BookHeart aria-hidden className="size-5" />
        Order &middot; {formatUsd(price)}
      </button>

      {openSwap ? (
        <SwapSheet slide={slide} outgoingId={openSwap.photoId} onClose={() => setSwapping(null)} />
      ) : null}
    </div>
  );
}