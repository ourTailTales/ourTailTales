"use client";

import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";

import { designContext, editablePage } from "@/lib/book/design";
import { coverContext, editableBackCover } from "@/lib/book/design/cover";
import { cutWordRoles } from "@/lib/book/edit-check";
import { photoMapOf, useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookPage } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * Says, beside the field they are typed into, that some words are too long
 * for their place on the page.
 *
 * The page sets words as small as they read before cutting any (`layoutTextBlock`),
 * and everything the book writes itself fits whole in every theme. An owner
 * can still type more — a story of a thousand letters, a long closing line —
 * and then the page, on screen and in print, ends it on an ellipsis. This
 * says so while they type, and the print check asks again before ordering.
 *
 * Lays the page out the way it is drawn (`editablePage`), so it says exactly
 * what the page shows.
 */
export function TooLongWarning({
  pages,
  back = false,
  roles,
  photos,
  className = "mt-1.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs leading-5 text-amber-900 ring-1 ring-amber-200",
}: {
  /** The interior pages the words are printed on. */
  pages: readonly (BookPage | undefined)[];
  /** The back cover too: the closing line is printed there as well. */
  back?: boolean;
  /** Which words: `title`, `story`, `date`, `closing`… (`PageElement.role`). */
  roles: readonly string[];
  /** The book's photos; the store's when not given. */
  photos?: PhotoAsset[];
  className?: string;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const stored = useOurTailTalesStore((state) => state.photos);
  const photoMap = useMemo(() => photoMapOf(photos ?? stored), [photos, stored]);

  const cut = useMemo(() => {
    const found = new Set<string>();
    for (const page of pages) {
      if (!page) continue;
      const chapter = chapters.find((entry) => entry.id === page.chapterId);
      for (const role of cutWordRoles(editablePage(page, designContext({ meta, chapter, chapters, photos: photoMap })))) found.add(role);
    }
    if (back) for (const role of cutWordRoles(editableBackCover(coverContext({ meta, chapters, photos: photoMap })))) found.add(role);
    return found;
  }, [pages, back, meta, chapters, photoMap]);

  if (!roles.some((role) => cut.has(role))) return null;
  return (
    <p role="status" className={className}>
      <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>Too long to fit on the page, so it would print cut short. Shorten it to print it whole.</span>
    </p>
  );
}
