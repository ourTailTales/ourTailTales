"use client";

import { AlertTriangle, Eye, Redo2, RotateCcw, Sticker, Undo2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { addSticker, resetPage, restoreElement } from "@/components/studio/editor/actions";
import { useEditor, type EditSurface } from "@/components/studio/editor/surface";
import { track } from "@/lib/analytics";
import { useDialogA11y } from "@/lib/a11y/useDialog";
import { artImage, artOf } from "@/lib/book/design/ornaments";
import { hasPageEdits, stickerKit, type KitPiece } from "@/lib/book/design/overrides";
import { editedPageCount } from "@/lib/book/page-edits";
import { redo, undo, useEditHistory } from "@/store/editHistory";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";

/**
 * The row under the page while it is being edited: undo and redo, a sticker
 * from the theme's kit, what was taken off the page, what is worth a second
 * look, and the way back to the design — for this page, or for the book.
 *
 * Editing is optional and the defaults are the book: nothing here asks for
 * attention until something has been changed.
 */
export function EditBar({ surface }: { surface: EditSurface | null }) {
  const { canUndo, canRedo } = useEditHistory();
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const notice = useOurTailTalesStore((state) => state.editsNotice);
  const dismissNotice = useOurTailTalesStore((state) => state.dismissEditsNotice);
  const resetAllEdits = useOurTailTalesStore((state) => state.resetAllEdits);
  const panel = useEditor((state) => state.panel);
  const setPanel = useEditor((state) => state.setPanel);
  const select = useEditor((state) => state.select);
  const announcement = useEditor((state) => state.announcement);
  const [confirmAll, setConfirmAll] = useState(false);

  const editedPages = useMemo(() => editedPageCount(meta, chapters), [meta, chapters]);
  const changedHere = Boolean(surface && hasPageEdits(surface.edits));
  const hidden = surface?.edited.hidden ?? [];
  const warnings = (surface?.edited.problems ?? []).filter((problem) => problem.severity === "warn");
  const button =
    "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-page-line bg-white px-3 text-sm font-medium text-page-ink transition-colors hover:border-periwinkle hover:text-periwinkle-deep disabled:cursor-not-allowed disabled:opacity-45";

  return (
    <div className="flex flex-col gap-2">
      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-periwinkle/30 bg-periwinkle-wash/50 px-3 py-2 text-sm text-periwinkle-deep">
          <p className="flex-1 leading-5">{notice}</p>
          {canUndo ? (
            <button type="button" onClick={() => undo()} className="shrink-0 font-semibold underline underline-offset-4">
              Undo
            </button>
          ) : null}
          <button type="button" aria-label="Dismiss" onClick={dismissNotice} className="shrink-0 rounded-full p-0.5 hover:bg-white/70">
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}

      <div role="toolbar" aria-label="Page editing" className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (undo()) track("edit_undone", { how: "button" });
          }}
          disabled={!canUndo}
          aria-keyshortcuts="Control+Z Meta+Z"
          className={button}
        >
          <Undo2 aria-hidden className="size-4" />
          Undo
        </button>
        <button type="button" onClick={() => redo()} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" className={button}>
          <Redo2 aria-hidden className="size-4" />
          Redo
        </button>
        {surface ? (
          <button type="button" onClick={() => setPanel(panel === "stickers" ? "none" : "stickers")} aria-expanded={panel === "stickers"} className={button}>
            <Sticker aria-hidden className="size-4" />
            Add sticker
          </button>
        ) : null}
        {hidden.length > 0 ? (
          <button type="button" onClick={() => setPanel(panel === "removed" ? "none" : "removed")} aria-expanded={panel === "removed"} className={button}>
            <Eye aria-hidden className="size-4" />
            Removed ({hidden.length})
          </button>
        ) : null}
        {surface && changedHere ? (
          <button type="button" onClick={() => resetPage(surface)} className={button}>
            <RotateCcw aria-hidden className="size-4" />
            Reset page
          </button>
        ) : null}
        {editedPages > 1 || (editedPages === 1 && !changedHere) ? (
          <button type="button" onClick={() => setConfirmAll(true)} className={`${button} text-page-ink-soft`}>
            Reset all pages
          </button>
        ) : null}
      </div>

      {warnings.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {warnings.map((warning, index) => (
            <li key={`${warning.id}-${index}`}>
              <button
                type="button"
                onClick={() => surface && select(surface.slideKey, warning.id)}
                className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-left text-sm leading-5 text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
              >
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span className="flex-1">{warning.message}</span>
                <span className="shrink-0 font-semibold underline underline-offset-2">Show me</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {panel === "removed" && surface && hidden.length > 0 ? (
        <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Taken off this page">
          {hidden.map((element) => (
            <li key={element.id}>
              <button type="button" onClick={() => restoreElement(surface, element.id)} className={button}>
                Put back {element.label.toLowerCase()}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {panel === "stickers" && surface ? <StickerSheet surface={surface} onClose={() => setPanel("none")} /> : null}

      {confirmAll ? (
        <ConfirmResetAll
          pages={editedPages}
          onCancel={() => setConfirmAll(false)}
          onConfirm={() => {
            resetAllEdits();
            setConfirmAll(false);
            useEditor.getState().clear();
            track("page_edits_reset", { scope: "book" });
          }}
        />
      ) : null}

      {/* What the last action did, for anyone not looking at the page. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

/** The theme's own pieces, to put on the page. */
function StickerSheet({ surface, onClose }: { surface: EditSurface; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogA11y(ref, { onClose });
  const kit = useMemo(() => stickerKit(surface.context, surface.theme), [surface.context, surface.theme]);
  const pick = (piece: KitPiece): void => {
    addSticker(surface, piece);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 w-full cursor-default bg-page-ink/30" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Add a sticker"
        className="absolute inset-x-0 bottom-0 flex max-h-[55dvh] flex-col rounded-t-[1.75rem] bg-white shadow-[0_-12px_40px_-16px_rgb(25_32_58/0.45)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[80dvh] sm:w-[34rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-page-line px-5 py-3">
          <div>
            <h2 className="font-display text-lg text-page-ink">Add a sticker</h2>
            <p className="text-sm text-page-ink-soft">From this book&rsquo;s own look. Drag it anywhere once it&rsquo;s on.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full text-page-ink-soft hover:bg-periwinkle-wash">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <ul className="grid grid-cols-4 gap-2 overflow-y-auto overscroll-contain p-4 sm:grid-cols-6">
          {kit.pieces.map((piece) => {
            const image = artImage(artOf(piece.art), kit.tint, piece.sticker);
            return (
              <li key={piece.art}>
                <button
                  type="button"
                  onClick={() => pick(piece)}
                  aria-label={`Add ${piece.label.toLowerCase()}`}
                  className="flex aspect-square w-full items-center justify-center rounded-xl border border-page-line bg-[#fbf7f1] p-2 transition-colors hover:border-periwinkle"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- an inline SVG document, built here */}
                  <img src={image.url} alt="" className="max-h-full max-w-full object-contain" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function ConfirmResetAll({ pages, onCancel, onConfirm }: { pages: number; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useDialogA11y(ref, { onClose: onCancel, initialFocusRef: keep });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close" onClick={onCancel} className="absolute inset-0 w-full cursor-default bg-page-ink/30" />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="resetAllTitle" className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-lift">
        <h2 id="resetAllTitle" className="font-display text-xl text-page-ink">
          Put every page back to its design?
        </h2>
        <p className="mt-1 text-sm leading-5 text-page-ink-soft">
          What you moved, resized, restyled or added on {pages} {pages === 1 ? "page" : "pages"} goes back to how the design laid it out. Your chapter titles, stories and notes stay. You can undo this.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" onClick={onConfirm} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-periwinkle px-4 text-sm font-semibold text-white hover:bg-periwinkle-deep">
            Reset all pages
          </button>
          <button ref={keep} type="button" onClick={onCancel} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-page-line px-4 text-sm font-semibold text-page-ink hover:border-periwinkle">
            Keep my changes
          </button>
        </div>
      </div>
    </div>
  );
}
