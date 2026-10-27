"use client";

import { Check, Lock } from "lucide-react";
import { memo, useCallback, useDeferredValue, useMemo } from "react";

import { DesignView } from "@/components/book-viewer/DesignView";
import { track } from "@/lib/analytics";
import { COVER_LAYOUTS, coverLayoutUnlocked, coverStyleOf, type CoverLayoutSpec } from "@/lib/book/coverLayouts";
import { baseFrontCover, coverContext, designFrontCover } from "@/lib/book/design/cover";
import { FACES, type FaceId } from "@/lib/book/design/faces";
import type { PageDesign, Print } from "@/lib/book/design/primitives";
import type { BookMeta, Chapter, CoverLayoutId, CoverLettering } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The cover styles, all of them, each drawn as it would be on this book:
 * in its theme, with its photographs and its pet's name — the same design
 * the cover itself is drawn from, small. A style is a composition and the
 * theme dresses it, so the only honest preview of one is the book's own.
 *
 * Signed out, every style is still on the page with a lock on it, because
 * the question somebody is answering at this point is "is there a version
 * of this I would want?". Tapping a locked style asks for the account
 * rather than silently doing nothing.
 */
export function CoverStylePicker({
  meta,
  chapters,
  photos,
  unlocked,
  onPick,
  onUnlock,
}: {
  meta: BookMeta;
  chapters: readonly Chapter[];
  photos: readonly PhotoAsset[];
  /** False for a reader with no account: every style but the free one is locked. */
  unlocked: boolean;
  onPick: (layoutId: CoverLayoutId) => void;
  onUnlock: () => void;
}) {
  const active = coverStyleOf(meta);
  // Typing the name should not wait for six covers to be laid out again.
  const book = useDeferredValue(meta);
  const byId = useMemo(() => new Map(photos.map((photo) => [photo.id, photo])), [photos]);
  const lockedCount = COVER_LAYOUTS.filter((layout) => !coverLayoutUnlocked(layout.id, unlocked)).length;

  return (
    <div>
      <div role="radiogroup" aria-label="Cover style" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {COVER_LAYOUTS.map((layout) => {
          const available = coverLayoutUnlocked(layout.id, unlocked);
          return (
            <StyleThumbnail
              key={layout.id}
              spec={layout}
              meta={book}
              chapters={chapters}
              photos={byId}
              active={active === layout.id}
              locked={!available}
              onClick={() => {
                if (!available) {
                  track("cover_style_locked_tapped", { cover: layout.id });
                  onUnlock();
                  return;
                }
                if (active !== layout.id) {
                  onPick(layout.id);
                  track("cover_style_changed", { cover: layout.id });
                }
              }}
            />
          );
        })}
      </div>

      {lockedCount > 0 ? (
        <p className="mt-2.5 flex items-start gap-1.5 text-[0.7rem] leading-4 text-page-ink-faint">
          <Lock aria-hidden className="mt-px size-3 shrink-0" />
          <span>
            {lockedCount} more cover {lockedCount === 1 ? "style" : "styles"}, each in your book&rsquo;s theme, come
            with a free account.
          </span>
        </p>
      ) : null}
    </div>
  );
}

/** One style, drawn on this book, its name under it. */
const StyleThumbnail = memo(function StyleThumbnail({
  spec,
  meta,
  chapters,
  photos,
  active,
  locked,
  onClick,
}: {
  spec: CoverLayoutSpec;
  meta: BookMeta;
  chapters: readonly Chapter[];
  photos: Map<string, PhotoAsset>;
  active: boolean;
  locked: boolean;
  onClick: () => void;
}) {
  const design: PageDesign = useMemo(() => {
    const context = coverContext({ meta: { ...meta, coverLayoutId: spec.id }, chapters, photos });
    // The style in use shows the owner's changes to it; the others as the theme lays them out.
    return active ? designFrontCover(context) : baseFrontCover(context);
  }, [meta, chapters, photos, spec.id, active]);
  const photoUrl = useCallback((print: Print) => (print.photoId ? (photos.get(print.photoId)?.thumbUrl ?? null) : null), [photos]);

  return (
    <button
      type="button"
      onClick={onClick}
      role="radio"
      aria-checked={active}
      aria-label={`${spec.label} cover${locked ? ", needs an account" : ""}`}
      title={locked ? `${spec.label}: ${spec.description} Free account required.` : spec.description}
      className={`group relative block w-full overflow-hidden rounded-lg border-2 text-left transition-all ${
        active ? "border-periwinkle shadow-md" : "border-line hover:border-periwinkle/50"
      }`}
    >
      <span className={`relative block aspect-square w-full overflow-hidden bg-white ${locked ? "opacity-70 saturate-50" : ""}`} style={{ containerType: "inline-size" }}>
        <DesignView design={design} photoUrl={photoUrl} />
      </span>

      {active ? (
        <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-periwinkle text-white shadow-sm">
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
        </span>
      ) : locked ? (
        <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white shadow-sm">
          <Lock aria-hidden className="size-3" strokeWidth={2.5} />
        </span>
      ) : null}

      <span
        className={`block border-t px-2 py-1.5 text-center text-[0.75rem] font-medium ${
          active ? "border-periwinkle/40 bg-periwinkle-wash/50 text-periwinkle-deep" : "border-line bg-white text-page-ink-soft"
        }`}
      >
        {spec.label}
      </span>
    </button>
  );
});

/**
 * How the name is lettered on the cover: the theme's script or its display
 * face, each shown as the name itself so the choice is the one you see.
 * Nothing to choose in a theme whose script is its display face.
 */
export function CoverLetteringPicker({
  name: petName,
  faces,
  current,
  onPick,
}: {
  name: string;
  /** The theme's two faces (`coverLetterings`). */
  faces: Record<CoverLettering, FaceId>;
  /** The one the name is set in now. */
  current: CoverLettering | null;
  onPick: (lettering: CoverLettering) => void;
}) {
  if (faces.script === faces.display) return null;
  const name = petName.trim() || "Their name";
  const options: { id: CoverLettering; label: string }[] = [
    { id: "script", label: "Script lettering" },
    { id: "display", label: "Display lettering" },
  ];
  return (
    <div role="radiogroup" aria-label="Name lettering" className="grid grid-cols-2 gap-2">
      {options.map((option) => {
        const css = FACES[faces[option.id]].css;
        const chosen = current === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={option.label}
            onClick={() => {
              if (chosen) return;
              onPick(option.id);
              track("cover_lettering_changed", { lettering: option.id });
            }}
            className={`flex h-12 items-center justify-center overflow-hidden rounded-lg border-2 px-2 text-xl leading-none text-page-ink transition-colors ${
              chosen ? "border-periwinkle bg-periwinkle-wash/40" : "border-line bg-white hover:border-periwinkle/50"
            }`}
          >
            <span className="truncate" style={{ fontFamily: css.family, fontWeight: css.weight, fontStyle: css.style ?? "normal" }}>
              {name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
