"use client";

import { ArrowDown, ArrowUp, FilePlus2, Info, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { PhotoPicker } from "@/components/studio/controls/PhotoPicker";
import { TooLongWarning } from "@/components/studio/controls/TooLongWarning";
import { track } from "@/lib/analytics";
import { useDialogA11y } from "@/lib/a11y/useDialog";
import { CLOSING_LINE, MIN_PHOTO_PAGES_KEPT, PHOTO_PAGES_PER_CHAPTER, canAddPhotoPage, photoPageCount } from "@/lib/book/pagination";
import { BASE_CHAPTERS, chargedPrice, formatUsd } from "@/lib/pricing";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { PhotoAsset } from "@/types/photo";

/**
 * The book's shape, from the panel of the page being looked at: which
 * chapter comes where, and which pages a chapter has.
 *
 * Priced books keep to what they were priced at. A book is priced by its
 * chapters, so taking one out brings the price down with it — never below
 * the shortest book we print — and a chapter's pages only ever number what
 * its chapter was priced to hold (`PHOTO_PAGES_PER_CHAPTER`), so nothing here
 * can make a book longer than the one ordered. An order already placed has
 * its own print files, made when it was ordered, and nothing here touches
 * them.
 */

const button =
  "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-page-line bg-white px-3 text-sm font-medium text-page-ink-soft transition-colors hover:border-periwinkle hover:text-periwinkle-deep disabled:cursor-not-allowed disabled:opacity-50";

export function ChapterOrder({ chapterId }: { chapterId: string }) {
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const chapterCount = useOurTailTalesStore((state) => state.chapterCount);
  const reorderChapter = useOurTailTalesStore((state) => state.reorderChapter);
  const deleteChapter = useOurTailTalesStore((state) => state.deleteChapter);
  const [confirming, setConfirming] = useState(false);
  const at = chapters.findIndex((chapter) => chapter.id === chapterId);
  if (at === -1) return null;
  const canDelete = chapters.length > BASE_CHAPTERS;
  const after = Math.max(BASE_CHAPTERS, Math.min(chapterCount, chapters.length - 1));

  return (
    <div className="space-y-2 border-t border-page-line pt-4">
      <p className="text-sm font-medium text-page-ink-soft">
        Chapter {at + 1} of {chapters.length}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={at === 0}
          onClick={() => {
            reorderChapter(chapterId, at - 1);
            track("chapter_reordered", { to: at - 1 });
          }}
          className={button}
        >
          <ArrowUp aria-hidden className="size-4" />
          Move earlier
        </button>
        <button
          type="button"
          disabled={at === chapters.length - 1}
          onClick={() => {
            reorderChapter(chapterId, at + 1);
            track("chapter_reordered", { to: at + 1 });
          }}
          className={button}
        >
          <ArrowDown aria-hidden className="size-4" />
          Move later
        </button>
        <button type="button" disabled={!canDelete} onClick={() => setConfirming(true)} className={`${button} hover:text-red-700`}>
          <Trash2 aria-hidden className="size-4" />
          Delete chapter
        </button>
      </div>
      {!canDelete ? (
        <p className="flex items-start gap-1.5 text-sm leading-5 text-page-ink-faint sm:text-xs">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          A book has at least {BASE_CHAPTERS} chapters, so this one can be moved but not taken out.
        </p>
      ) : null}
      {confirming ? (
        <Confirm
          title={`Delete chapter ${at + 1}?`}
          body={`Its pages come out of the book; its photos stay in your album. The book becomes ${after} chapters, ${formatUsd(chargedPrice(after))} instead of ${formatUsd(chargedPrice(chapterCount))}. You can undo this.`}
          action="Delete chapter"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            deleteChapter(chapterId);
            track("chapter_deleted", { chapters: chapters.length - 1 });
            setConfirming(false);
          }}
        />
      ) : null}
    </div>
  );
}

export function PageOrder({ chapterId, pageIndex }: { chapterId: string; pageIndex: number }) {
  const chapter = useOurTailTalesStore((state) => state.chapters.find((entry) => entry.id === chapterId));
  const movePhotoPage = useOurTailTalesStore((state) => state.movePhotoPage);
  const deletePhotoPage = useOurTailTalesStore((state) => state.deletePhotoPage);
  const addPhotoPage = useOurTailTalesStore((state) => state.addPhotoPage);
  const [confirming, setConfirming] = useState(false);
  const count = useMemo(() => (chapter ? photoPageCount(chapter) : 0), [chapter]);
  const canAdd = useMemo(() => (chapter ? canAddPhotoPage(chapter) : false), [chapter]);
  if (!chapter) return null;
  const canDelete = count > MIN_PHOTO_PAGES_KEPT;

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-page-ink-soft">
        Page {pageIndex + 1} of this chapter&rsquo;s {count}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pageIndex === 0}
          onClick={() => {
            movePhotoPage(chapterId, pageIndex, pageIndex - 1);
            track("photo_page_moved", { to: pageIndex - 1 });
          }}
          className={button}
        >
          <ArrowUp aria-hidden className="size-4" />
          Move earlier
        </button>
        <button
          type="button"
          disabled={pageIndex >= count - 1}
          onClick={() => {
            movePhotoPage(chapterId, pageIndex, pageIndex + 1);
            track("photo_page_moved", { to: pageIndex + 1 });
          }}
          className={button}
        >
          <ArrowDown aria-hidden className="size-4" />
          Move later
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => {
            addPhotoPage(chapterId, pageIndex);
            track("photo_page_added", { after: pageIndex });
          }}
          className={button}
        >
          <FilePlus2 aria-hidden className="size-4" />
          Add a page after this one
        </button>
        <button type="button" disabled={!canDelete} onClick={() => setConfirming(true)} className={`${button} hover:text-red-700`}>
          <Trash2 aria-hidden className="size-4" />
          Delete this page
        </button>
      </div>
      <p className="flex items-start gap-1.5 text-sm leading-5 text-page-ink-faint sm:text-xs">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {!canAdd && count >= PHOTO_PAGES_PER_CHAPTER
          ? `A chapter holds up to ${PHOTO_PAGES_PER_CHAPTER} pages of photos, and this one is full.`
          : !canAdd
            ? "A new page takes unused photos from this chapter. Add photos to the album first."
            : !canDelete
              ? `A chapter keeps at least ${MIN_PHOTO_PAGES_KEPT} pages of photos.`
              : "Pages don't change the price: it is set by the number of chapters."}
      </p>
      {confirming ? (
        <Confirm
          title="Delete this page?"
          body="Its photos stay in your album and can go on any page of this chapter again. You can undo this."
          action="Delete page"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            deletePhotoPage(chapterId, pageIndex);
            track("photo_page_deleted", { at: pageIndex });
            setConfirming(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** The closing page: its line, which is also on the back cover, and its photograph. */
export function ClosingEditor({ photos }: { photos: PhotoAsset[] }) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const pages = useOurTailTalesStore((state) => state.pages);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const setClosingPhoto = useOurTailTalesStore((state) => state.setClosingPhoto);
  const closing = pages.find((page) => page.kind === "closing");
  const current = closing?.photoIds[0] ?? null;
  const id = "closingLineField";
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-page-ink-soft">
          The closing line
        </label>
        <textarea
          id={id}
          value={meta.closingLine ?? ""}
          placeholder={CLOSING_LINE}
          rows={3}
          maxLength={160}
          onChange={(event) => setMeta({ closingLine: event.target.value.slice(0, 160) })}
          className="w-full resize-none rounded-lg border border-page-line bg-white px-3.5 py-2.5 text-base leading-relaxed text-page-ink outline-none transition-colors placeholder:text-page-ink-faint focus:border-periwinkle focus:ring-2 focus:ring-periwinkle/20 sm:text-sm"
        />
        <TooLongWarning pages={[closing]} back roles={["closing"]} photos={photos} />
        <p className="mt-1.5 text-sm leading-5 text-page-ink-faint sm:text-xs">Printed on the last page and on the back cover. Leave it empty for &ldquo;{CLOSING_LINE}&rdquo;</p>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-page-ink-soft">The closing photo</span>
        <PhotoPicker photos={photos} selectedId={current} onPick={(photoId) => setClosingPhoto(photoId)} badge="Closing" />
        {meta.closingPhotoId ? (
          <button
            type="button"
            onClick={() => setClosingPhoto(null)}
            className="mt-2 text-xs font-medium text-page-ink-soft underline underline-offset-4 hover:text-periwinkle-deep"
          >
            Let the book choose (the last photo of the last chapter)
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Confirm({ title, body, action, onCancel, onConfirm }: { title: string; body: string; action: string; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useDialogA11y(ref, { onClose: onCancel, initialFocusRef: keep });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close" onClick={onCancel} className="absolute inset-0 w-full cursor-default bg-page-ink/30" />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-label={title} className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-lift">
        <h2 className="font-display text-xl text-page-ink">{title}</h2>
        <p className="mt-1 text-sm leading-5 text-page-ink-soft">{body}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" onClick={onConfirm} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-periwinkle px-4 text-sm font-semibold text-white hover:bg-periwinkle-deep">
            {action}
          </button>
          <button ref={keep} type="button" onClick={onCancel} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-page-line px-4 text-sm font-semibold text-page-ink hover:border-periwinkle">
            Keep it
          </button>
        </div>
      </div>
    </div>
  );
}
