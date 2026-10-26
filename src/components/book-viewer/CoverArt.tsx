"use client";

import { useCallback, useMemo } from "react";

import { CoverLayoutChrome } from "@/components/book-viewer/CoverLayoutChrome";
import { DesignView } from "@/components/book-viewer/DesignView";
import {
  DEFAULT_COVER_FONT,
  DEFAULT_COVER_LAYOUT,
  DEFAULT_COVER_NAME_SIZE,
  coverFontVar,
  coverTextTone,
  coverUsesPhoto,
  defaultNameAnchor,
  styleForAnchor,
} from "@/lib/book/coverLayouts";
import { coverContext, designFrontCover } from "@/lib/book/design/cover";
import { lifespanText } from "@/lib/book/design/primitives";
import { resolvePalette } from "@/lib/book/palette";
import type { BookMeta, Chapter } from "@/types/book";
import { getFullUrl } from "@/lib/photo/assetStore";
import type { PhotoAsset } from "@/types/photo";

/**
 * First usable cover image: explicit pick, else the first thumbnail we have.
 *
 * The original file only when `full` is asked for, which is the cover being
 * read at size. A filmstrip frame or a tile is an inch across and the
 * thumbnail is all it can show.
 */
export function coverImageUrl(
  photos: Iterable<PhotoAsset>,
  preferredId?: string | null,
  full = false,
): string | null {
  const list = Array.from(photos);
  const original = (id: string): string | undefined =>
    full ? getFullUrl(id) : undefined;
  if (preferredId) {
    const fullUrl = original(preferredId);
    if (fullUrl) return fullUrl;
    const preferred = list.find((photo) => photo.id === preferredId)?.thumbUrl;
    if (preferred) return preferred;
  }
  const first = list.find((photo) => photo.thumbUrl);
  if (first) return original(first.id) ?? first.thumbUrl;
  return null;
}

/**
 * Hardcover front — placeholder until an album lands, then the print wrap:
 * chosen layout's photo treatment and the pet's name at their chosen spot,
 * font, and size (falling back to that layout's default anchor).
 */
export function CoverFrontArt({
  meta,
  photoUrl,
  chapters,
  photos,
}: {
  meta?: BookMeta;
  photoUrl?: string | null;
  /** The book's chapters, for the theme it is in when the owner has not chosen one. */
  chapters?: readonly Chapter[];
  /**
   * The book's photographs, so a themed cover cuts its frame to the cover
   * photograph's own shape — as the print file does.
   */
  photos?: readonly PhotoAsset[];
}) {
  const byId = useMemo(() => (photos ? new Map(photos.map((photo) => [photo.id, photo])) : undefined), [photos]);
  const themed = useMemo(
    () => (meta && photoUrl ? designFrontCover(coverContext({ meta, chapters, photos: byId })) : null),
    [meta, chapters, photoUrl, byId],
  );
  const imageFor = useCallback(() => photoUrl ?? null, [photoUrl]);
  if (themed) {
    return (
      <div className="relative h-full w-full overflow-hidden" style={{ containerType: "inline-size" }}>
        <DesignView design={themed} photoUrl={imageFor} />
      </div>
    );
  }
  return <ChosenCover meta={meta} photoUrl={photoUrl} />;
}

/** One of the cover editor's styles, with the name where the owner put it. */
function ChosenCover({ meta, photoUrl }: { meta?: BookMeta; photoUrl?: string | null }) {
  const petName = meta?.petName.trim() ?? "";
  const layoutId = meta?.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
  // A cover built from type and paper is finished the moment there is a name
  // on it; only the photographic covers have to wait for an album.
  const ready = Boolean(photoUrl) || !coverUsesPhoto(layoutId);
  const palette = resolvePalette(meta ?? {});
  const years = meta ? lifespanText(meta) : "";
  const textOnLight = coverTextTone(layoutId) === "dark";
  const fontId = meta?.coverFontId ?? DEFAULT_COVER_FONT;
  const nameStyle = styleForAnchor(
    meta?.coverNameAnchor ?? defaultNameAnchor(layoutId),
  );
  const nameBold = meta?.coverNameBold ?? true;
  const nameUnderline = meta?.coverNameUnderline ?? false;
  const nameSize = meta?.coverNameSize ?? DEFAULT_COVER_NAME_SIZE;

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${textOnLight ? "text-ink" : "text-white"}`}
    >
      <CoverLayoutChrome
        layoutId={layoutId}
        photoUrl={photoUrl ?? null}
        palette={palette}
        years={years}
        initial={petName.slice(0, 1).toUpperCase()}
      />

      {ready && petName ? (
        <p
          className="absolute z-10 max-w-[82%] leading-[1.05]"
          style={{
            ...nameStyle,
            fontFamily: coverFontVar(fontId),
            // The print file shrinks a long name until it fits the cover. CSS
            // cannot measure text, so it steps down by length the same way —
            // otherwise a short name matches the printed book and a long one
            // wraps onto three lines here and onto one there.
            fontSize: `clamp(0.9rem, ${nameSize * 2.5 * Math.min(1, 10 / Math.max(petName.length, 1))}cqw, ${nameSize * 1.25}rem)`,
            fontWeight: nameBold ? 700 : 400,
            textDecoration: nameUnderline ? "underline" : "none",
            textUnderlineOffset: "0.15em",
            textShadow: textOnLight
              ? "0 1px 3px rgba(255,255,255,0.55)"
              : "0 1px 4px rgba(15,17,23,0.55)",
          }}
        >
          {petName}
        </p>
      ) : null}
    </div>
  );
}
