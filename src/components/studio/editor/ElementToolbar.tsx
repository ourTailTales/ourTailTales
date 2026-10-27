"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Check,
  Crop,
  Minus,
  Palette,
  Pencil,
  Plus,
  Replace,
  RotateCcw,
  RotateCw,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

import { faceStyle } from "@/components/book-viewer/DesignView";
import {
  adjustElement,
  paragraphsOf,
  removeElement,
  resetCrop,
  resetElement,
  setWords,
  styleWords,
  zoomPhoto,
} from "@/components/studio/editor/actions";
import { selectedElement, useEditor, viewExtent, type EditSurface } from "@/components/studio/editor/surface";
import { faceName, facesOffered, colorsOffered, isFace } from "@/lib/book/design/overrides";
import type { PageElement } from "@/lib/book/design/overrides";

/**
 * The small bar that floats by whatever is selected: for words, their face,
 * size, colour, alignment and the words themselves; for a photograph, swap,
 * reframe and size; for an ornament or sticker, size and turn. Each has a
 * way back to the design and a way off the page. Everything here is a
 * button with a name, so all of it works from a keyboard and a screen
 * reader as well as a thumb.
 */
export function ElementToolbar({ surface, onSwap }: { surface: EditSurface; onSwap: (photoId: string) => void }) {
  const slideKey = useEditor((state) => state.slideKey);
  const selectedId = useEditor((state) => state.selected);
  const panel = useEditor((state) => state.panel);
  const gesture = useEditor((state) => state.gesture);
  const setPanel = useEditor((state) => state.setPanel);
  const element = selectedElement(surface, slideKey, selectedId);
  const bar = useRef<HTMLDivElement>(null);

  // Kept inside the page's width: by an element near the edge of a phone's
  // page, a bar centred on it would run off the screen.
  useLayoutEffect(() => {
    const el = bar.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const before = parseFloat(el.style.marginLeft || "0") || 0;
    const rect = el.getBoundingClientRect();
    const room = parent.getBoundingClientRect();
    const left = rect.left - before;
    const right = rect.right - before;
    let shift = 0;
    if (left < room.left + 4) shift = room.left + 4 - left;
    else if (right > room.right - 4) shift = room.right - 4 - right;
    if (Math.abs(shift - before) > 0.5) el.style.marginLeft = `${shift}px`;
  });

  if (!element || gesture) return null;

  const extent = viewExtent(element, surface.space);
  // Above what is selected when there is room, below it when there is not.
  const above = extent.top > 32;
  const centre = Math.min(Math.max((extent.left + extent.right) / 2, 5), 95);
  const problems = surface.edited.problems.filter((problem) => problem.id === element.id);
  const warning = problems.find((problem) => problem.severity === "warn");
  const note = problems.find((problem) => problem.kind === "kept-legible" || problem.kind === "kept-inside" || problem.kind === "off-face" || problem.kind === "near-trim");

  const toggle = (next: typeof panel) => setPanel(panel === next ? "none" : next);

  return (
    <div
      ref={bar}
      className="absolute z-30 flex w-max max-w-[calc(100%-0.5rem)] -translate-x-1/2 flex-col gap-1.5"
      style={{
        left: `${centre}%`,
        // Clear of the frame's handles: the turn handle stands 3rem over it.
        ...(above
          ? { bottom: `calc(${Math.min(100 - extent.top, 96)}% + 3.5rem)` }
          : { top: `calc(${Math.min(extent.bottom, 92)}% + 1.5rem)` }),
      }}
    >
      {above ? <Panels surface={surface} element={element} panel={panel} /> : null}
      <div
        role="toolbar"
        aria-label={`Change ${element.label.toLowerCase()}`}
        className="flex items-center gap-0.5 self-center rounded-full border border-page-line bg-white/98 p-1 shadow-[0_12px_32px_-12px_rgb(25_32_58/0.55)]"
      >
        {element.kind === "text" ? (
          <>
            <Tool label="Edit the words" active={panel === "words"} onClick={() => toggle("words")}>
              <Pencil className="size-4" />
            </Tool>
            <Tool label="Font" active={panel === "font"} onClick={() => toggle("font")}>
              <Type className="size-4" />
            </Tool>
            <Tool label="Smaller" onClick={() => adjustElement(surface, element, { factor: 1 / 1.1 })}>
              <Minus className="size-4" />
            </Tool>
            <Tool label="Larger" onClick={() => adjustElement(surface, element, { factor: 1.1 })}>
              <Plus className="size-4" />
            </Tool>
            <Tool label="Colour" active={panel === "color"} onClick={() => toggle("color")}>
              <Palette className="size-4" />
            </Tool>
            <AlignTool surface={surface} element={element} />
          </>
        ) : element.kind === "photo" ? (
          <>
            <Tool label="Swap photo" onClick={() => onSwap(element.photoId ?? "")}>
              <Replace className="size-4" />
            </Tool>
            <Tool label="Move and zoom the photo in its frame" active={panel === "adjust"} onClick={() => toggle("adjust")}>
              <Crop className="size-4" />
            </Tool>
            <Tool label="Smaller" onClick={() => adjustElement(surface, element, { factor: 1 / 1.08 })}>
              <Minus className="size-4" />
            </Tool>
            <Tool label="Larger" onClick={() => adjustElement(surface, element, { factor: 1.08 })}>
              <Plus className="size-4" />
            </Tool>
          </>
        ) : (
          <>
            <Tool label="Smaller" onClick={() => adjustElement(surface, element, { factor: 1 / 1.12 })}>
              <Minus className="size-4" />
            </Tool>
            <Tool label="Larger" onClick={() => adjustElement(surface, element, { factor: 1.12 })}>
              <Plus className="size-4" />
            </Tool>
            <Tool label="Turn left" onClick={() => adjustElement(surface, element, { turn: -10 })}>
              <RotateCcw className="size-4" />
            </Tool>
            <Tool label="Turn right" onClick={() => adjustElement(surface, element, { turn: 10 })}>
              <RotateCw className="size-4" />
            </Tool>
          </>
        )}
        {!element.added && element.edited ? (
          <Tool label="Back to the design" onClick={() => resetElement(surface, element)}>
            <Undo2 className="size-4" />
          </Tool>
        ) : null}
        <Tool label={element.kind === "photo" ? "Take off this page" : "Remove"} onClick={() => removeElement(surface, element)} danger>
          <Trash2 className="size-4" />
        </Tool>
      </div>
      {warning || note ? (
        <p
          className={`self-center rounded-full px-3 py-1 text-xs font-medium shadow-sm ${
            warning ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-white/95 text-page-ink-soft ring-1 ring-page-line"
          }`}
        >
          {warning ? <AlertTriangle aria-hidden className="mr-1 inline size-3.5 align-[-2px]" /> : null}
          {(warning ?? note)!.message}
        </p>
      ) : null}
      {above ? null : <Panels surface={surface} element={element} panel={panel} />}
    </div>
  );
}

function Tool({
  label,
  onClick,
  active,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex size-9 items-center justify-center rounded-full transition-colors sm:size-10 ${
        active
          ? "bg-periwinkle text-white"
          : danger
            ? "text-page-ink-soft hover:bg-red-50 hover:text-red-700"
            : "text-page-ink hover:bg-periwinkle-wash hover:text-periwinkle-deep"
      }`}
    >
      {children}
    </button>
  );
}

const ALIGN_NEXT = { left: "center", center: "right", right: "left" } as const;

function AlignTool({ surface, element }: { surface: EditSurface; element: PageElement }) {
  const block = surface.edited.design.texts[element.ref.index];
  const current = block?.paragraphs[0]?.align ?? "left";
  const Icon = current === "center" ? AlignCenter : current === "right" ? AlignRight : AlignLeft;
  return (
    <Tool label={`Alignment: ${current}. Change it`} onClick={() => styleWords(surface, element, { align: ALIGN_NEXT[current] })}>
      <Icon className="size-4" />
    </Tool>
  );
}

function Panels({ surface, element, panel }: { surface: EditSurface; element: PageElement; panel: string }) {
  const body =
    panel === "words" && element.kind === "text" ? (
      <WordsPanel surface={surface} element={element} />
    ) : panel === "font" && element.kind === "text" ? (
      <FontPanel surface={surface} element={element} />
    ) : panel === "color" && element.kind === "text" ? (
      <ColorPanel surface={surface} element={element} />
    ) : panel === "adjust" && element.kind === "photo" ? (
      <AdjustPanel surface={surface} element={element} />
    ) : null;
  return body ? <InView key={panel}>{body}</InView> : null;
}

/** A panel that has just opened is scrolled into view, if it opened past the edge of the screen. */
function InView({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <div ref={ref} className="flex flex-col">
      {children}
    </div>
  );
}

const panelClass =
  "w-[min(21rem,calc(100vw-2rem))] self-center rounded-2xl border border-page-line bg-white p-3 shadow-[0_18px_40px_-16px_rgb(25_32_58/0.5)]";

function WordsPanel({ surface, element }: { surface: EditSurface; element: PageElement }) {
  const setPanel = useEditor((state) => state.setPanel);
  const paragraphs = paragraphsOf(surface, element);
  const where = (source: (typeof paragraphs)[number]["source"]): string | null => {
    if (!source) return null;
    if (source.kind === "chapter") return source.field === "title" ? "The chapter's title" : source.field === "blurb" ? "The chapter's story" : "The chapter's date line";
    if (source.kind === "note") return "Your words for this page";
    return source.field === "petName" ? "Their name, everywhere in the book" : "The closing line, on the last page and the back cover";
  };
  return (
    <div className={panelClass} role="group" aria-label="Edit the words">
      <div className="flex max-h-[45dvh] flex-col gap-2 overflow-y-auto">
        {paragraphs.map((paragraph) => {
          const long = paragraph.text.length > 48;
          const label =
            where(paragraph.source) ?? paragraph.label ?? (paragraphs.length > 1 ? `Line ${paragraph.index + 1}` : "These words");
          return (
            <label key={paragraph.index} className="block">
              <span className="mb-1 block text-xs font-semibold text-page-ink-soft">{label}</span>
              {long ? (
                <textarea
                  value={paragraph.text}
                  rows={4}
                  onChange={(event) => setWords(surface, element, paragraph, event.target.value)}
                  className="w-full resize-none rounded-xl border-2 border-page-line px-3 py-2 text-base leading-relaxed text-page-ink outline-none focus:border-periwinkle sm:text-sm"
                />
              ) : (
                <input
                  value={paragraph.text}
                  onChange={(event) => setWords(surface, element, paragraph, event.target.value)}
                  className={`w-full rounded-xl border-2 border-page-line px-3 py-2 text-base text-page-ink outline-none focus:border-periwinkle sm:text-sm ${paragraph.uppercase ? "uppercase" : ""}`}
                />
              )}
            </label>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setPanel("none")}
        className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-periwinkle px-4 text-sm font-semibold text-white hover:bg-periwinkle-deep"
      >
        <Check aria-hidden className="size-4" />
        Done
      </button>
    </div>
  );
}

function FontPanel({ surface, element }: { surface: EditSurface; element: PageElement }) {
  const faces = useMemo(() => facesOffered(surface.base, surface.context, surface.theme), [surface.base, surface.context, surface.theme]);
  const block = surface.edited.design.texts[element.ref.index];
  const current = block?.paragraphs[0]?.font;
  const sample = (block?.paragraphs.find((paragraph) => paragraph.text.trim())?.text ?? "Biscuit").slice(0, 18);
  return (
    <div className={panelClass} role="radiogroup" aria-label="Font">
      <div className="grid max-h-[40dvh] grid-cols-2 gap-1.5 overflow-y-auto">
        {faces.map((face) => (
          <button
            key={face}
            type="button"
            role="radio"
            aria-checked={current === face}
            aria-label={faceName(face)}
            onClick={() => styleWords(surface, element, { font: face })}
            className={`flex min-h-12 flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
              current === face ? "border-periwinkle bg-periwinkle-wash" : "border-page-line hover:border-periwinkle/60"
            }`}
          >
            <span className="w-full truncate text-base leading-tight text-page-ink" style={faceStyle(face)}>
              {sample}
            </span>
            <span className="text-[0.68rem] text-page-ink-faint">{faceName(face)}</span>
          </button>
        ))}
      </div>
      {isFace(surface.edits?.elements?.[element.id]?.font) ? (
        <button
          type="button"
          onClick={() => styleWords(surface, element, { font: undefined })}
          className="mt-2 text-xs font-medium text-page-ink-soft underline underline-offset-4 hover:text-periwinkle-deep"
        >
          Use the design&rsquo;s font
        </button>
      ) : null}
    </div>
  );
}

function ColorPanel({ surface, element }: { surface: EditSurface; element: PageElement }) {
  const colors = useMemo(() => colorsOffered(surface.base, surface.context, surface.theme), [surface.base, surface.context, surface.theme]);
  const block = surface.edited.design.texts[element.ref.index];
  const current = block?.paragraphs[0]?.color?.toLowerCase();
  return (
    <div className={panelClass} role="radiogroup" aria-label="Colour">
      <div className="flex flex-wrap gap-2">
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={current === color}
            aria-label={`Colour ${color}`}
            onClick={() => styleWords(surface, element, { color })}
            className={`size-10 rounded-full border-2 shadow-inner transition-transform hover:scale-105 ${
              current === color ? "border-periwinkle ring-2 ring-periwinkle/40" : "border-page-line"
            }`}
            style={{ background: color }}
          />
        ))}
      </div>
      {surface.edits?.elements?.[element.id]?.color ? (
        <button
          type="button"
          onClick={() => styleWords(surface, element, { color: undefined })}
          className="mt-2 text-xs font-medium text-page-ink-soft underline underline-offset-4 hover:text-periwinkle-deep"
        >
          Use the design&rsquo;s colour
        </button>
      ) : null}
    </div>
  );
}

function AdjustPanel({ surface, element }: { surface: EditSurface; element: PageElement }) {
  const setPanel = useEditor((state) => state.setPanel);
  const print = surface.edited.design.prints[element.ref.index];
  const zoom = print?.zoom ?? 1;
  const canCrop = Boolean(print?.photoAspect ?? (print?.photoId ? surface.context.aspectOf?.(print.photoId) : undefined));
  return (
    <div className={panelClass} role="group" aria-label="Move and zoom the photo">
      {canCrop ? (
        <>
          <p className="text-sm leading-5 text-page-ink-soft">Drag the photo to move it in its frame. Pinch, or slide, to zoom.</p>
          <label className="mt-2 flex items-center gap-3">
            <span className="text-xs font-semibold text-page-ink-soft">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              aria-label="Zoom"
              onChange={(event) => zoomPhoto(surface, element, Number(event.target.value))}
              className="w-full accent-[var(--color-periwinkle)]"
            />
          </label>
        </>
      ) : (
        <p className="text-sm leading-5 text-page-ink-soft">This photo&rsquo;s size isn&rsquo;t known yet, so it can&rsquo;t be reframed.</p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => resetCrop(surface, element)}
          className="inline-flex min-h-10 flex-1 items-center justify-center rounded-full border border-page-line px-3 text-sm font-semibold text-page-ink hover:border-periwinkle"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={() => setPanel("none")}
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-periwinkle px-3 text-sm font-semibold text-white hover:bg-periwinkle-deep"
        >
          <Check aria-hidden className="size-4" />
          Done
        </button>
      </div>
    </div>
  );
}
