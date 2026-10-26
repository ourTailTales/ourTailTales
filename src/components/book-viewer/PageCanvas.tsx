"use client";

import { useCallback, useMemo } from "react";

import { CoverFrontArt, coverImageUrl } from "@/components/book-viewer/CoverArt";
import { DesignView } from "@/components/book-viewer/DesignView";
import { designContext, designPage } from "@/lib/book/design";
import { coverContext, designBackCover } from "@/lib/book/design/cover";
import type { PageDesign, Print } from "@/lib/book/design/primitives";
import { BLEED_INCHES, PAGE_INCHES, TRIM_INCHES } from "@/lib/book/layouts";
import { getFullUrl } from "@/lib/photo/assetStore";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * One page of the book, drawn in the browser.
 *
 * It draws the page's design (`lib/book/design`) — the same primitives, in
 * the same order, that the print renderer draws — so what a customer sees
 * here is what gets bound, in whichever design the book is set in. Sizes are
 * expressed as a share of the page width in `cqw`, which makes one component
 * correct at every size it is used at — a 72px filmstrip thumbnail and a
 * 700px editor viewport are the same markup at two container widths.
 *
 * Crucially this renders from the book's *data*, not from the PDF. An edit
 * shows up on the next React render rather than after a round trip through a
 * renderer, which is what makes the editor feel like an editor.
 */

/** Percentage of the bleed page that the finished trim occupies. */
const TRIM_SCALE = (PAGE_INCHES / TRIM_INCHES) * 100;
const TRIM_OFFSET = (BLEED_INCHES / TRIM_INCHES) * 100;

/** The back cover has no photographs. */
const noPhoto = (): null => null;

export type PageCanvasProps = {
  page: BookPage;
  meta: BookMeta;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  /**
   * Show the page as it will look bound — bleed cropped away. False renders
   * the printer's view, including the margin the binder cuts off.
   */
  trimmed?: boolean;
  /** Skip photos entirely. Used for filmstrip thumbnails far from the viewport. */
  placeholder?: boolean;
  /**
   * Draw the photographs from the original files rather than the browsing
   * thumbnails.
   *
   * Only for the page somebody is actually looking at — the one in the
   * editor's window, or blown up to fill the screen. Every other use is a
   * tile, a design sample or a filmstrip frame an inch across, and decoding a
   * twelve-megapixel original for each of those is what made a phone run out
   * of memory in the editor. The thumbnail is plenty at that size.
   */
  full?: boolean;
};

export function PageCanvas({
  page,
  meta,
  chapters,
  photos,
  trimmed = true,
  placeholder = false,
  full = false,
}: PageCanvasProps) {
  const chapter = useMemo(
    () => chapters.find((entry) => entry.id === page.chapterId),
    [chapters, page.chapterId],
  );

  const body = (
    <div
      className="absolute inset-0"
      style={{ containerType: "inline-size" }}
    >
      <PageBody
        page={page}
        meta={meta}
        chapter={chapter}
        chapters={chapters}
        photos={photos}
        placeholder={placeholder}
        full={full}
      />
    </div>
  );

  if (!trimmed) {
    return <div className="relative aspect-square w-full overflow-hidden">{body}</div>;
  }

  // The layout lives on the bleed page; the finished book is the middle of it.
  return (
    <div className="relative aspect-square w-full overflow-hidden bg-white">
      <div
        className="absolute"
        style={{
          width: `${TRIM_SCALE}%`,
          height: `${TRIM_SCALE}%`,
          left: `-${TRIM_OFFSET}%`,
          top: `-${TRIM_OFFSET}%`,
        }}
      >
        {body}
      </div>
    </div>
  );
}

/**
 * A page design the editor is showing as it is being changed — the same
 * framing as `PageCanvas` (an interior page's bleed cropped to its trim) or
 * as a cover board (its trim, edge to edge).
 */
export function DesignSquare({
  design,
  space,
  photoUrl,
}: {
  design: PageDesign;
  space: "page" | "cover";
  photoUrl: (print: Print) => string | null;
}) {
  const body = (
    <div className="absolute inset-0" style={{ containerType: "inline-size" }}>
      <DesignView design={design} photoUrl={photoUrl} />
    </div>
  );
  if (space === "cover") return <div className="absolute inset-0 overflow-hidden">{body}</div>;
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute"
        style={{ width: `${TRIM_SCALE}%`, height: `${TRIM_SCALE}%`, left: `-${TRIM_OFFSET}%`, top: `-${TRIM_OFFSET}%` }}
      >
        {body}
      </div>
    </div>
  );
}

/** The front cover — or, with `surface="back"`, the back — at the same aspect and scale as an interior page. */
export function CoverCanvas({
  meta,
  photos,
  chapters,
  full = false,
  surface = "front",
}: {
  meta: BookMeta;
  photos: PhotoAsset[];
  /**
   * The book's chapters, for the theme its cover is drawn in. Read from the
   * book being edited when not given.
   */
  chapters?: readonly Chapter[];
  /** The original file rather than the thumbnail — see `PageCanvas`. */
  full?: boolean;
  surface?: "front" | "back";
}) {
  const editing = useOurTailTalesStore((state) => state.chapters);
  const photoUrl = useMemo(
    () => coverImageUrl(photos, meta.coverPhotoId, full),
    [photos, meta.coverPhotoId, full],
  );
  const book = chapters ?? editing;
  const back = useMemo(
    () => (surface === "back" ? designBackCover(coverContext({ meta, chapters: book })) : null),
    [surface, meta, book],
  );

  if (back) {
    return (
      <div
        className="relative aspect-square w-full overflow-hidden bg-white"
        style={{ containerType: "inline-size" }}
      >
        <DesignView design={back} photoUrl={noPhoto} />
      </div>
    );
  }

  return (
    <div
      className="relative aspect-square w-full overflow-hidden bg-white"
      style={{ containerType: "inline-size" }}
    >
      <CoverFrontArt meta={meta} photoUrl={photoUrl} chapters={chapters ?? editing} photos={photos} />
    </div>
  );
}

/* ------------------------------- the page ------------------------------- */

function PageBody({
  page,
  meta,
  chapter,
  chapters,
  photos,
  placeholder,
  full,
}: {
  page: BookPage;
  meta: BookMeta;
  chapter: Chapter | undefined;
  chapters: Chapter[];
  photos: Map<string, PhotoAsset>;
  placeholder: boolean;
  full: boolean;
}) {
  const design = useMemo(
    () => designPage(page, designContext({ meta, chapter, chapters, photos })),
    [page, meta, chapter, chapters, photos],
  );
  const photoUrl = useCallback(
    (print: Print): string | null => {
      const photoId = print.photoId;
      if (!photoId || placeholder) return null;
      return (full ? getFullUrl(photoId) : undefined) ?? photos.get(photoId)?.thumbUrl ?? null;
    },
    [photos, placeholder, full],
  );

  return <DesignView design={design} photoUrl={photoUrl} />;
}
