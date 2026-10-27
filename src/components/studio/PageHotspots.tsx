"use client";

import { AlertTriangle, Check, ImageMinus, Pencil, Replace, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

import { designContext, designPage } from "@/lib/book/design";
import { photoPlacement } from "@/lib/book/design/geometry";
import { photoWindow, type Print } from "@/lib/book/design/primitives";
import { BLEED_INCHES, PAGE_INCHES, TRIM_INCHES, layoutNoteCount } from "@/lib/book/layouts";
import { TooLongWarning } from "@/components/studio/controls/TooLongWarning";
import { MAX_NOTE_LENGTH, chapterPageNotes, photoPageIndex } from "@/lib/book/pagination";
import type { StudioSlide } from "@/lib/book/studio";
import { track } from "@/lib/analytics";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { useDialogA11y } from "@/lib/a11y/useDialog";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * Below this many pixels per inch a photograph prints visibly soft.
 *
 * The same line the print renderer draws (`LOW_PPI_THRESHOLD` in
 * `lib/book/interior-pdf`), restated rather than imported so the editor does
 * not pull the PDF library in to read one number.
 */
export const SOFT_PPI = 180;

/** A rectangle on the page as the reader sees it: percentages of the trimmed page. */
export type PageRect = { left: number; top: number; width: number; height: number };

export type HotspotTarget =
  | { kind: "photo"; photoId: string; rect: PageRect; soft: boolean }
  | { kind: "text"; rect: PageRect }
  | { kind: "cover"; rect: PageRect };

/** Bleed-page coordinates (0..1) to a share of the trimmed page, in percent. */
function toTrim(value: number): number {
  return ((value * PAGE_INCHES - BLEED_INCHES) / TRIM_INCHES) * 100;
}
function sizeToTrim(value: number): number {
  return ((value * PAGE_INCHES) / TRIM_INCHES) * 100;
}

/**
 * How sharply a photograph prints in this frame.
 *
 * A frame crops its photograph to fill it, so what decides the sharpness is
 * the photograph's shorter side relative to the frame, not its size overall.
 * The sides are matched to the orientation the photograph is shown in, which
 * is the one the album records rather than the one the file was saved in.
 */
export function effectivePpi(
  photo: Pick<PhotoAsset, "width" | "height" | "orientation">,
  frame: { w: number; h: number },
): number {
  let { width, height } = photo;
  if (
    (photo.orientation === "portrait" && width > height) ||
    (photo.orientation === "landscape" && height > width)
  ) {
    [width, height] = [height, width];
  }
  const inchesWide = frame.w * PAGE_INCHES;
  const inchesHigh = frame.h * PAGE_INCHES;
  if (inchesWide <= 0 || inchesHigh <= 0 || width <= 0 || height <= 0) return Infinity;
  return Math.min(width / inchesWide, height / inchesHigh);
}

/**
 * Whether a print's photograph would come out soft — measured against the
 * size it is drawn at, which a zoomed crop makes larger than its frame.
 */
export function printIsSoft(print: Print, photos: Map<string, PhotoAsset>): boolean {
  const photo = print.photoId ? photos.get(print.photoId) : undefined;
  if (!photo) return false;
  const placed = photoPlacement(print);
  return effectivePpi(photo, placed.whole ? placed : photoWindow(print)) < SOFT_PPI;
}

/**
 * The parts of the page under the reader's finger: every photograph and every
 * block of words, as invisible buttons laid exactly over where the page draws
 * them.
 *
 * The page itself (`PageCanvas`) is the same component the print file is
 * checked against and has no idea anybody might touch it, so this sits on top
 * of it, built from the same design the page was drawn from. It lives inside
 * the carousel's own page so a swipe that starts on a photograph still turns
 * the page; only a tap opens anything.
 */
export function PageHotspots({
  slide,
  meta,
  chapters,
  photos,
  onPick,
}: {
  slide: StudioSlide;
  meta: BookMeta;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  onPick: (target: HotspotTarget) => void;
}) {
  const page = slide.page;
  const chapter = useMemo(
    () => chapters.find((entry) => entry.id === page?.chapterId),
    [chapters, page?.chapterId],
  );
  const design = useMemo(
    () => (page ? designPage(page, designContext({ meta, chapter, photos })) : null),
    [page, meta, chapter, photos],
  );

  if (!page) {
    return (
      <button
        type="button"
        aria-label="Change the cover photo"
        onClick={() => onPick({ kind: "cover", rect: { left: 30, top: 30, width: 40, height: 40 } })}
        className="absolute inset-[18%] z-10 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-white/90"
      />
    );
  }
  if (!design || page.kind === "closing" || page.kind === "imprint") return null;

  const words = page.kind === "chapter-opener" || page.kind === "title" || page.kind === "photos";

  return (
    <div className="absolute inset-0 z-10">
      {design.prints.map((print, index) => {
        if (!print.photoId) return null;
        const rect: PageRect = {
          left: toTrim(print.cx - print.w / 2),
          top: toTrim(print.cy - print.h / 2),
          width: sizeToTrim(print.w),
          height: sizeToTrim(print.h),
        };
        const soft = printIsSoft(print, photos);
        const photoId = print.photoId;
        return (
          <button
            key={`print-${index}`}
            type="button"
            aria-label={`Photo ${index + 1}: swap or remove${soft ? " (may print soft)" : ""}`}
            onClick={() => onPick({ kind: "photo", photoId, rect, soft })}
            className="group absolute outline-none"
            style={{
              left: `${rect.left}%`,
              top: `${rect.top}%`,
              width: `${rect.width}%`,
              height: `${rect.height}%`,
              transform: print.rotation ? `rotate(${print.rotation}deg)` : undefined,
            }}
          >
            <span className="absolute inset-0 rounded-[3px] ring-white/90 transition-shadow group-hover:ring-4 group-focus-visible:ring-4" />
            {soft ? (
              <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2 py-0.5 text-[11px] font-semibold text-amber-900 shadow-sm sm:text-xs">
                <AlertTriangle aria-hidden className="size-3" />
                May print soft
              </span>
            ) : null}
          </button>
        );
      })}
      {words
        ? design.texts.map((block, index) => {
            const rect: PageRect = {
              left: toTrim(block.x),
              top: toTrim(block.y),
              width: sizeToTrim(block.w),
              height: sizeToTrim(block.h),
            };
            return (
              <button
                key={`text-${index}`}
                type="button"
                aria-label="Edit these words"
                onClick={() => onPick({ kind: "text", rect })}
                className="absolute rounded-md outline-none ring-(--ott-rose)/60 ring-offset-2 transition-shadow hover:ring-2 focus-visible:ring-2"
                style={{
                  left: `${rect.left}%`,
                  top: `${rect.top}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`,
                  transform: block.rotation ? `rotate(${block.rotation}deg)` : undefined,
                }}
              />
            );
          })
        : null}
    </div>
  );
}

/**
 * What a tap on the page offers: a small card by the thing that was tapped.
 *
 * Photographs get Swap and Remove from page — remove, not delete: the old
 * trash button took the photograph out of the album altogether, which is not
 * what anybody means when they take a picture off one page. Words open right
 * there for editing, with the page still in view above them.
 */
export function HotspotPopover({
  target,
  slide,
  onClose,
  onSwap,
}: {
  target: HotspotTarget;
  slide: StudioSlide;
  onClose: () => void;
  onSwap: (photoId: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const removePhotoFromPage = useOurTailTalesStore((state) => state.removePhotoFromPage);
  const page = slide.page;

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: PointerEvent): void => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    // Next frame, so the tap that opened it does not close it.
    const frame = requestAnimationFrame(() => window.addEventListener("pointerdown", onDown));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose]);

  // On the page, level with what was tapped: inside the page rather than
  // beside it, because on a phone there is no beside. Centred across, so it
  // can never run off either edge however narrow the page is.
  const middle = target.rect.top + target.rect.height / 2;
  const position: React.CSSProperties = {
    top: `${Math.min(Math.max(middle - 12, 4), target.kind === "text" ? 30 : 62)}%`,
  };

  const canRemove =
    target.kind === "photo" && (page?.kind === "photos" || page?.kind === "chapter-opener");

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={target.kind === "text" ? "Edit words" : "Photo"}
      className="absolute left-1/2 z-30 w-[min(20rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-(--ott-line) bg-white p-2 shadow-[0_18px_40px_-16px_rgb(90_40_55/0.55)]"
      style={position}
    >
      {target.kind === "text" ? (
        <InlineWords slide={slide} onDone={onClose} />
      ) : (
        <div className="flex flex-col gap-1">
          {target.kind === "photo" && target.soft ? (
            <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-900">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              This photo is small for its frame and may print a little soft. Swap it, or
              pick a layout with smaller frames.
            </p>
          ) : null}
          <button
            type="button"
            autoFocus
            onClick={() => onSwap(target.kind === "photo" ? target.photoId : null)}
            className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-(--ott-ink) hover:bg-(--ott-blush-wash)"
          >
            <Replace aria-hidden className="size-5 text-(--ott-rose)" />
            {target.kind === "cover" ? "Change the cover photo" : "Swap photo"}
          </button>
          {canRemove && target.kind === "photo" && page?.chapterId ? (
            <button
              type="button"
              onClick={() => {
                removePhotoFromPage(page.chapterId!, target.photoId);
                track("photo_removed_from_page", { page: page.kind });
                onClose();
              }}
              className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-(--ott-ink) hover:bg-(--ott-blush-wash)"
            >
              <ImageMinus aria-hidden className="size-5 shrink-0 text-(--ott-ink-soft)" />
              <span>
                Remove from page
                <span className="block text-sm font-normal text-(--ott-ink-soft)">It stays in your album</span>
              </span>
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The words on this page, edited where they are. */
function InlineWords({ slide, onDone }: { slide: StudioSlide; onDone: () => void }) {
  const page = slide.page as BookPage;
  const meta = useOurTailTalesStore((state) => state.meta);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const chapter = useOurTailTalesStore((state) =>
    state.chapters.find((entry) => entry.id === page.chapterId),
  );
  const updateChapterText = useOurTailTalesStore((state) => state.updateChapterText);
  const setPageNote = useOurTailTalesStore((state) => state.setPageNote);

  const field =
    "w-full rounded-xl border-2 border-(--ott-line) bg-white px-3 py-2 text-base text-(--ott-ink) outline-none focus:border-(--ott-rose)";

  let body: React.ReactNode;
  if (page.kind === "title") {
    body = (
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-(--ott-ink-soft)">Their name</span>
        <input
          autoFocus
          value={meta.petName}
          onChange={(event) => setMeta({ petName: event.target.value.slice(0, 60) })}
          className={field}
        />
      </label>
    );
  } else if (page.kind === "chapter-opener" && chapter) {
    body = (
      <div className="flex flex-col gap-2">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-(--ott-ink-soft)">Chapter title</span>
          <input
            autoFocus
            value={chapter.title}
            onChange={(event) =>
              updateChapterText(chapter.id, { title: event.target.value.slice(0, 90) })
            }
            className={field}
          />
        </label>
        <TooLongWarning pages={[page]} roles={["title"]} />
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-(--ott-ink-soft)">The story</span>
          <textarea
            value={chapter.blurb}
            rows={4}
            onChange={(event) =>
              updateChapterText(chapter.id, { blurb: event.target.value.slice(0, 1200) })
            }
            className={`${field} resize-none leading-relaxed`}
          />
        </label>
        <TooLongWarning pages={[page]} roles={["story"]} />
      </div>
    );
  } else if (page.kind === "photos" && chapter) {
    const pageIndex = photoPageIndex(page);
    const slots = layoutNoteCount(page.layoutId);
    const written = pageIndex !== null ? (chapterPageNotes(chapter)[pageIndex] ?? []) : [];
    body =
      slots === 0 || pageIndex === null ? (
        <p className="px-1 text-sm leading-5 text-(--ott-ink-soft)">
          This layout prints the date here. Pick a layout with a caption in the page
          tools and you can write your own words.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {Array.from({ length: slots }, (_, slot) => (
            <label key={slot} className="block">
              <span className="mb-1 block text-sm font-semibold text-(--ott-ink-soft)">
                {slots === 1 ? "Your words for this page" : `Words for photo ${slot + 1}`}
              </span>
              <textarea
                autoFocus={slot === 0}
                rows={3}
                maxLength={MAX_NOTE_LENGTH}
                value={written[slot] ?? ""}
                placeholder={page.caption ?? "He met the water the way he met everything."}
                onChange={(event) =>
                  setPageNote(chapter.id, pageIndex, slot, event.target.value.slice(0, MAX_NOTE_LENGTH))
                }
                className={`${field} resize-none leading-relaxed`}
              />
            </label>
          ))}
        </div>
      );
  } else {
    body = null;
  }

  return (
    <div className="p-1">
      <p className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-(--ott-rose-deep)">
        <Pencil aria-hidden className="size-4" />
        Changes show on the page as you type
      </p>
      {body}
      <button
        type="button"
        onClick={() => {
          track("inline_text_edited", { page: page.kind });
          onDone();
        }}
        className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-(--ott-rose) px-4 text-base font-semibold text-white hover:bg-(--ott-rose-deep)"
      >
        <Check aria-hidden className="size-4" />
        Done
      </button>
    </div>
  );
}

/**
 * Every photograph in the album, to put in the place of the one tapped.
 *
 * "Replace it with" used to offer only the unused photographs from the same
 * chapter — usually a handful, often none — so the picture somebody wanted on
 * the page was simply not on the list. This is the whole album, this chapter's
 * first. A photograph already on another page trades places with the one it
 * replaces; nothing is printed twice and nothing the owner placed vanishes.
 *
 * Half the screen on a phone, so the page being changed stays in view above.
 */
export function SwapSheet({
  slide,
  outgoingId,
  onClose,
}: {
  slide: StudioSlide;
  /** The photograph being replaced; null for the cover. */
  outgoingId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogA11y(ref, { onClose });
  const photos = useOurTailTalesStore((state) => state.photos);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const meta = useOurTailTalesStore((state) => state.meta);
  const placePhoto = useOurTailTalesStore((state) => state.placePhoto);
  const setCoverPhoto = useOurTailTalesStore((state) => state.setCoverPhoto);
  const setClosingPhoto = useOurTailTalesStore((state) => state.setClosingPhoto);

  const page = slide.page;
  const chapter = chapters.find((entry) => entry.id === page?.chapterId);
  const usesCover = !page || page.kind === "title";
  // The closing page's photograph is the book's to choose, not a chapter's.
  const usesClosing = page?.kind === "closing";
  const current = usesCover ? meta.coverPhotoId : usesClosing ? (page?.photoIds[0] ?? null) : outgoingId;

  const { mine, rest, inBook } = useMemo(() => {
    const album = selectablePhotos(photos);
    const inChapter = new Set(chapter?.candidateIds ?? []);
    const placed = new Set(chapters.flatMap((entry) => entry.photoIds));
    return {
      mine: album.filter((photo) => inChapter.has(photo.id)),
      rest: album.filter((photo) => !inChapter.has(photo.id)),
      inBook: placed,
    };
  }, [photos, chapter, chapters]);

  const pick = (incoming: string): void => {
    if (incoming === current) {
      onClose();
      return;
    }
    if (usesCover) setCoverPhoto(incoming);
    else if (usesClosing) setClosingPhoto(incoming);
    else if (chapter && outgoingId) placePhoto(chapter.id, outgoingId, incoming);
    track("photo_swapped", { page: page?.kind ?? "cover", fromChapter: mine.some((p) => p.id === incoming) });
    onClose();
  };

  const grid = (list: PhotoAsset[]) => (
    <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
      {list.map((photo) => {
        const active = photo.id === current;
        const placed = inBook.has(photo.id);
        return (
          <li key={photo.id} className="relative">
            <button
              type="button"
              onClick={() => pick(photo.id)}
              aria-pressed={active}
              aria-label={`${active ? "Current photo" : placed ? "Photo already in the book, trade places" : "Unused photo"}`}
              className={`block aspect-square w-full overflow-hidden rounded-lg ring-2 transition-all ${
                active ? "ring-(--ott-rose)" : "ring-transparent hover:ring-(--ott-blush)"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
              <img src={photo.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
            {active ? (
              <span className="pointer-events-none absolute left-1 top-1 rounded-full bg-(--ott-rose) px-1.5 text-xs font-semibold text-white">
                Here
              </span>
            ) : placed ? (
              <span className="pointer-events-none absolute bottom-1 right-1 size-2.5 rounded-full bg-(--ott-sage) ring-2 ring-white" />
            ) : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 w-full cursor-default bg-(--ott-ink)/30"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={usesCover ? "Choose the cover photo" : "Swap photo"}
        className="absolute inset-x-0 bottom-0 flex max-h-[50dvh] flex-col rounded-t-[1.75rem] bg-white shadow-[0_-12px_40px_-16px_rgb(90_40_55/0.45)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[80dvh] sm:w-[40rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-(--ott-line) px-5 py-3">
          <div>
            <h2 className="font-display text-lg text-(--ott-ink)">
              {usesCover ? "Choose the cover photo" : "Swap photo"}
            </h2>
            <p className="text-sm text-(--ott-ink-soft)">
              <span className="mr-1 inline-block size-2.5 rounded-full bg-(--ott-sage) align-middle" />
              already in the book: those trade places
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-10 items-center justify-center rounded-full text-(--ott-ink-soft) hover:bg-(--ott-blush-wash)"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-6 pt-3">
          {mine.length > 0 ? (
            <>
              <h3 className="mb-2 text-sm font-semibold text-(--ott-ink-soft)">From this chapter</h3>
              {grid(mine)}
            </>
          ) : null}
          {rest.length > 0 ? (
            <>
              <h3 className="mb-2 mt-4 text-sm font-semibold text-(--ott-ink-soft)">
                {mine.length > 0 ? "Everything else" : "Your album"}
              </h3>
              {grid(rest)}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
