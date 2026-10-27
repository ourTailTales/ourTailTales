"use client";

import { useCallback, useMemo } from "react";

import { DesignView } from "@/components/book-viewer/DesignView";
import { coverContext, designFrontCover } from "@/lib/book/design/cover";
import type { Print } from "@/lib/book/design/primitives";
import type { BookMeta, Chapter } from "@/types/book";
import { getFullUrl } from "@/lib/photo/assetStore";
import type { PhotoAsset } from "@/types/photo";

/**
 * Hardcover front, in the book's theme and the owner's cover style — the
 * design the print file draws (`design/cover.ts`), so what is on screen is
 * what is printed. Before an album lands its frames stand empty.
 */
export function CoverFrontArt({
  meta,
  chapters,
  photos,
  full = false,
}: {
  meta: BookMeta;
  /** The book's chapters: the theme it is in when the owner has not chosen one, and a collage's photographs. */
  chapters?: readonly Chapter[];
  /** The book's photographs, so each frame is cut to its photograph's own shape — as the print file does. */
  photos?: readonly PhotoAsset[];
  /** The originals rather than the thumbnails (`PageCanvas`). */
  full?: boolean;
}) {
  const byId = useMemo(() => new Map((photos ?? []).map((photo) => [photo.id, photo])), [photos]);
  const design = useMemo(() => designFrontCover(coverContext({ meta, chapters, photos: byId })), [meta, chapters, byId]);
  const imageFor = useCallback(
    (print: Print): string | null => {
      if (!print.photoId) return null;
      return (full ? getFullUrl(print.photoId) : undefined) ?? byId.get(print.photoId)?.thumbUrl ?? null;
    },
    [byId, full],
  );
  return (
    <div className="relative h-full w-full overflow-hidden" style={{ containerType: "inline-size" }}>
      <DesignView design={design} photoUrl={imageFor} />
    </div>
  );
}
