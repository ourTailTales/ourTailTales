"use client";

import { useMemo } from "react";

import type { PhotoAsset } from "@/types/photo";
import { cameraDate } from "@/lib/photo/dates";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";

/**
 * A grid of the album, one photo selectable at a time.
 *
 * Used wherever a page has a photo the customer can change: the cover, the
 * title page, a slot on a photo page. The `selectedId` is the photo currently
 * in that spot, so the grid always shows which one they are replacing.
 *
 * Every tile is the browsing thumbnail. It used to be the original file, so
 * opening the cover's picker on a phone decoded every twelve-megapixel
 * photograph in the album to fill squares eighty pixels wide — the editor
 * stalled, and on an iPhone the tab reloaded and the edit was gone.
 *
 * Photos just added to a made book come first, marked "New": added at the end
 * of an album of hundreds, with nothing to tell them apart, they were as good
 * as lost (`recentPhotoIds`).
 */
export function PhotoPicker({
  photos,
  selectedId,
  onPick,
  badge,
  emptyLabel = "Add more photos to choose from.",
}: {
  photos: PhotoAsset[];
  selectedId: string | null;
  onPick: (photoId: string) => void;
  /** Short word shown on the current photo, e.g. "Cover" or "In use". */
  badge?: string;
  emptyLabel?: string;
}) {
  const recentPhotoIds = useOurTailTalesStore((state) => state.recentPhotoIds);
  const { ordered, recent } = useMemo(() => {
    const recent = new Set(recentPhotoIds);
    if (recent.size === 0) return { ordered: photos, recent };
    return {
      ordered: [
        ...photos.filter((photo) => recent.has(photo.id)),
        ...photos.filter((photo) => !recent.has(photo.id)),
      ],
      recent,
    };
  }, [photos, recentPhotoIds]);

  if (photos.length === 0) {
    return <p className="text-xs text-page-ink-faint">{emptyLabel}</p>;
  }

  return (
    <ol className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2">
      {ordered.map((photo, index) => {
        const active = selectedId === photo.id;
        const isNew = recent.has(photo.id);
        return (
          <li key={photo.id} className="relative">
            <button
              type="button"
              onClick={() => onPick(photo.id)}
              aria-pressed={active}
              // The picture is all the button holds, and a picture with no
              // words is a list of identical unnamed buttons to anybody
              // listening rather than looking.
              aria-label={`${photoLabel(photo, index)}${isNew ? ", new" : ""}`}
              className={`block w-full overflow-hidden rounded-md ring-1 transition-all ${
                active
                  ? "ring-2 ring-periwinkle"
                  : "ring-page-ink/10 hover:ring-periwinkle/60"
              }`}
            >
              <span className="block aspect-square">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                <img
                  src={photo.thumbUrl}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </span>
            </button>
            {active && badge ? (
              <span className="pointer-events-none absolute left-1 top-1 rounded bg-page-ink/75 px-1 py-0.5 text-[9px] uppercase tracking-wide text-white">
                {badge}
              </span>
            ) : null}
            {isNew ? (
              <span
                aria-hidden
                className="pointer-events-none absolute right-1 top-1 rounded bg-periwinkle px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
              >
                New
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * "Photo 3, 14 May 2021", or just "Photo 3" when the camera never said when.
 * A file's own date is the day it was copied, not the day it was taken.
 */
export function photoLabel(
  photo: Pick<PhotoAsset, "capturedAt" | "dateSource">,
  index: number,
): string {
  const name = `Photo ${index + 1}`;
  const taken = cameraDate(photo);
  if (taken === null) return name;
  const date = new Date(taken);
  if (Number.isNaN(date.getTime())) return name;
  return `${name}, ${date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;
}
