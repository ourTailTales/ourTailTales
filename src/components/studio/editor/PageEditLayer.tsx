"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DesignSquare } from "@/components/book-viewer/PageCanvas";
import {
  fromView,
  previewOf,
  selectedElement,
  useEditor,
  viewBox,
  type EditSurface,
} from "@/components/studio/editor/surface";
import { commitGeometry } from "@/components/studio/editor/actions";
import { printIsSoft } from "@/components/studio/PageHotspots";
import type { EditedPage, PageElement } from "@/lib/book/design/overrides";
import { photoPlacement, photoPolygon, type Vec } from "@/lib/book/design/geometry";
import type { Print } from "@/lib/book/design/primitives";
import { setElementEdit, updateAdded } from "@/lib/book/page-edits";
import { getFullUrl } from "@/lib/photo/assetStore";
import type { PhotoAsset } from "@/types/photo";

/**
 * The page under the owner's hands: every element on it — words,
 * photographs, ornaments, stickers — as something to tap, and the one that
 * was tapped as something to drag, stretch, turn and pinch.
 *
 * It sits inside the carousel's page, over the page as drawn. A tap selects,
 * and only a selected element takes the finger for itself, so a swipe that
 * starts anywhere else still turns the page. While something is being
 * moved, the page is drawn here, from the same design with the move in it,
 * and the move is written to the book once, when the finger lifts — one
 * step to undo.
 */

const LAYER_ORDER: Record<string, number> = { under: 0, prints: 1, over: 2, doodles: 3, texts: 4, arcs: 5 };

type Mode = "move" | "scale" | "rotate" | "pan";

type Gesture = {
  id: string;
  mode: Mode;
  /** Pointers down, in design coordinates. */
  pointers: Map<number, Vec>;
  /** Where they were when this phase of the gesture began. */
  origin: Map<number, Vec>;
  /** The element's middle, in design coordinates. */
  centre: Vec;
  /** How far the element reaches from its middle: a stretch is measured from no nearer than this. */
  reach: number;
  /** The element's move, size and turn when this phase began. */
  start: { dx: number; dy: number; scale: number; rotate: number };
  /** A sticker the owner added: its own record, which is moved instead. */
  added?: { cx: number; cy: number; size: number; rotation: number };
  /** A photograph being reframed: its crop when this phase began. */
  crop?: { x: number; y: number; zoom: number; photoId: string; print: Print };
  moved: boolean;
  /** Pressed with a mouse on something not yet selected: a drag if it moves, a click if not. */
  pressOnly: boolean;
};

function distance(a: Vec, b: Vec): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function angle(from: Vec, to: Vec): number {
  return (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
}

function mid(points: Vec[]): Vec {
  return [points.reduce((sum, point) => sum + point[0], 0) / points.length, points.reduce((sum, point) => sum + point[1], 0) / points.length];
}

/** A turn that lands near level, or near a quarter, snaps to it. */
function snapAngle(value: number): number {
  for (const target of [-180, -90, 0, 90, 180]) if (Math.abs(value - target) < 3) return target;
  return Math.round(value * 10) / 10;
}

export function PageEditLayer({
  surface,
  photos,
  full,
  onSwap,
}: {
  surface: EditSurface;
  photos: Map<string, PhotoAsset>;
  full: boolean;
  onSwap: (photoId: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const slideKey = useEditor((state) => state.slideKey);
  const selectedId = useEditor((state) => state.selected);
  const panel = useEditor((state) => state.panel);
  const select = useEditor((state) => state.select);
  const setGesture = useEditor((state) => state.setGesture);
  const [preview, setPreview] = useState<EditedPage | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef<number | null>(null);

  const shown = preview ?? surface.edited;
  const selected = selectedElement(surface, slideKey, selectedId);
  const live = selected ? (shown.elements.find((element) => element.id === selected.id) ?? selected) : null;
  const adjusting = panel === "adjust" && selected?.kind === "photo";

  const ordered = useMemo(
    () => [...shown.elements].sort((a, b) => LAYER_ORDER[a.ref.layer]! - LAYER_ORDER[b.ref.layer]! || a.ref.index - b.ref.index),
    [shown.elements],
  );

  const photoUrl = useCallback(
    (print: Print): string | null => {
      if (!print.photoId) return null;
      return (full ? getFullUrl(print.photoId) : undefined) ?? photos.get(print.photoId)?.thumbUrl ?? null;
    },
    [photos, full],
  );

  /** A pointer's place on the page, in the design's own coordinates. */
  const pointOf = useCallback(
    (event: { clientX: number; clientY: number }): Vec => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return [0.5, 0.5];
      return [fromView((event.clientX - rect.left) / rect.width, surface.space), fromView((event.clientY - rect.top) / rect.height, surface.space)];
    },
    [surface.space],
  );

  const addedRecord = useCallback(
    (id: string) => surface.edits?.added?.find((entry) => `a:${entry.id}` === id),
    [surface.edits],
  );

  /** The edits the gesture in progress would make. */
  const transient = useCallback(
    (current: Gesture) => {
      const points = [...current.pointers.entries()];
      const before = points.map(([pointer]) => current.origin.get(pointer) ?? current.pointers.get(pointer)!);
      const now = points.map(([, point]) => point);
      let dx = 0;
      let dy = 0;
      let factor = 1;
      let turn = 0;
      if (now.length >= 2) {
        // Two fingers: apart is bigger, round is turned, together is moved.
        factor = distance(now[0]!, now[1]!) / Math.max(1e-6, distance(before[0]!, before[1]!));
        turn = angle(now[0]!, now[1]!) - angle(before[0]!, before[1]!);
        const [mx, my] = mid(now);
        const [ox, oy] = mid(before);
        dx = mx - ox;
        dy = my - oy;
      } else if (now.length === 1) {
        const [point, origin] = [now[0]!, before[0]!];
        if (current.mode === "move" || current.mode === "pan") {
          dx = point[0] - origin[0];
          dy = point[1] - origin[1];
        } else if (current.mode === "scale") {
          factor = distance(point, current.centre) / Math.max(current.reach, distance(origin, current.centre));
        } else if (current.mode === "rotate") {
          turn = angle(current.centre, point) - angle(current.centre, origin);
        }
      }
      factor = Math.min(5, Math.max(0.2, factor));
      if (turn > 180) turn -= 360;
      if (turn < -180) turn += 360;

      if (current.crop) {
        // Reframing a photograph: the picture follows the finger inside its frame.
        const { print } = current.crop;
        const placed = photoPlacement({ ...print, focus: { x: current.crop.x, y: current.crop.y }, zoom: current.crop.zoom, photoAspect: print.photoAspect ?? surface.context.aspectOf?.(current.crop.photoId) });
        const radians = (-print.rotation * Math.PI) / 180;
        const lx = dx * Math.cos(radians) - dy * Math.sin(radians);
        const ly = dx * Math.sin(radians) + dy * Math.cos(radians);
        const zoom = Math.min(4, Math.max(1, current.crop.zoom * factor));
        return setElementEdit(
          surface.edits,
          current.id,
          {
            focus: {
              x: Math.min(1, Math.max(0, current.crop.x - lx / Math.max(1e-6, placed.w))),
              y: Math.min(1, Math.max(0, current.crop.y - ly / Math.max(1e-6, placed.h))),
            },
            zoom,
            photoId: current.crop.photoId,
          },
          surface.theme,
        );
      }
      if (current.added) {
        const id = current.id.slice(2);
        return updateAdded(
          surface.edits,
          id,
          {
            cx: current.added.cx + dx,
            cy: current.added.cy + dy,
            size: Math.min(0.9, Math.max(0.02, current.added.size * factor)),
            rotation: snapAngle(current.added.rotation + turn),
            placedScale: surface.edited.contentScale,
          },
          surface.theme,
        );
      }
      return setElementEdit(
        surface.edits,
        current.id,
        {
          dx: current.start.dx + dx,
          dy: current.start.dy + dy,
          scale: current.start.scale * factor,
          rotate: snapAngle(current.start.rotate + turn),
        },
        surface.theme,
      );
    },
    [surface],
  );

  const schedule = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const current = gesture.current;
      if (!current) return;
      setPreview(previewOf(surface, transient(current)));
    });
  }, [surface, transient]);

  /** The gesture's starting point for the element as it is now drawn. */
  const begin = useCallback(
    (element: PageElement, mode: Mode, event: React.PointerEvent, pressOnly = false) => {
      const effective = surface.edited.effective[element.id];
      const current = surface.edits?.elements?.[element.id];
      const added = element.added ? addedRecord(element.id) : undefined;
      const print = element.kind === "photo" ? surface.edited.design.prints[element.ref.index] : undefined;
      const point = pointOf(event);
      gesture.current = {
        id: element.id,
        mode,
        pointers: new Map([[event.pointerId, point]]),
        origin: new Map([[event.pointerId, point]]),
        centre: [element.box.cx, element.box.cy],
        reach: Math.max(0.025, Math.hypot(element.box.w, element.box.h) / 2),
        start: {
          dx: effective?.dx ?? current?.dx ?? 0,
          dy: effective?.dy ?? current?.dy ?? 0,
          scale: effective?.scale ?? current?.scale ?? 1,
          rotate: effective?.rotate ?? current?.rotate ?? 0,
        },
        ...(added
          ? {
              added: {
                cx: added.cx + (effective?.dx ?? 0),
                cy: added.cy + (effective?.dy ?? 0),
                size: added.size * (effective?.scale ?? 1),
                rotation: added.rotation,
              },
            }
          : {}),
        ...(mode === "pan" && print?.photoId
          ? { crop: { x: print.focus?.x ?? 0.5, y: print.focus?.y ?? 0.5, zoom: print.zoom ?? 1, photoId: print.photoId, print } }
          : {}),
        moved: false,
        pressOnly,
      };
    },
    [surface, addedRecord, pointOf],
  );

  const finish = useCallback(
    (commit: boolean) => {
      const current = gesture.current;
      gesture.current = null;
      if (frame.current !== null) {
        cancelAnimationFrame(frame.current);
        frame.current = null;
      }
      setGesture(false);
      if (!current) return;
      if (commit && current.moved) {
        const result = previewOf(surface, transient(current));
        commitGeometry(surface, current.id, result, transient(current));
      }
      setPreview(null);
    },
    [surface, transient, setGesture],
  );

  // While a gesture is under way, every pointer on the page is its.
  useEffect(() => {
    const onMove = (event: PointerEvent): void => {
      const current = gesture.current;
      if (!current || !current.pointers.has(event.pointerId)) return;
      const point = pointOf(event);
      current.pointers.set(event.pointerId, point);
      const origin = current.origin.get(event.pointerId)!;
      if (!current.moved) {
        const rect = rootRef.current?.getBoundingClientRect();
        const travel = distance(point, origin) * (rect?.width ?? 400);
        if (travel < 3) return;
        current.moved = true;
        setGesture(true);
      }
      event.preventDefault();
      schedule();
    };
    const onDown = (event: PointerEvent): void => {
      const current = gesture.current;
      if (!current || current.pointers.has(event.pointerId) || current.pointers.size >= 2) return;
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
      // A second finger: start again from what the first has done so far, as a pinch.
      const done = transient(current);
      const now = previewOf(surface, done);
      const effective = now.effective[current.id];
      const element = now.elements.find((entry) => entry.id === current.id);
      if (effective) current.start = { ...effective };
      if (current.added && element) {
        const record = done?.added?.find((entry) => `a:${entry.id}` === current.id);
        if (record) current.added = { cx: record.cx, cy: record.cy, size: record.size, rotation: record.rotation };
      }
      if (current.crop) {
        const edit = done?.elements?.[current.id];
        current.crop = { ...current.crop, x: edit?.focus?.x ?? current.crop.x, y: edit?.focus?.y ?? current.crop.y, zoom: edit?.zoom ?? current.crop.zoom };
      }
      if (element) current.centre = [element.box.cx, element.box.cy];
      const point = pointOf(event);
      current.pointers.set(event.pointerId, point);
      current.origin = new Map([...current.pointers.entries()]);
      current.moved = true;
      setGesture(true);
      event.preventDefault();
    };
    const onUp = (event: PointerEvent): void => {
      const current = gesture.current;
      if (!current || !current.pointers.has(event.pointerId)) return;
      if (current.pointers.size > 1) {
        // One finger of two lifts: carry on with the other, from here.
        const done = transient(current);
        const now = previewOf(surface, done);
        const effective = now.effective[current.id];
        if (effective) current.start = { ...effective };
        if (current.added) {
          const record = done?.added?.find((entry) => `a:${entry.id}` === current.id);
          if (record) current.added = { cx: record.cx, cy: record.cy, size: record.size, rotation: record.rotation };
        }
        if (current.crop) {
          const edit = done?.elements?.[current.id];
          current.crop = { ...current.crop, x: edit?.focus?.x ?? current.crop.x, y: edit?.focus?.y ?? current.crop.y, zoom: edit?.zoom ?? current.crop.zoom };
        }
        current.pointers.delete(event.pointerId);
        current.origin = new Map([...current.pointers.entries()]);
        if (current.mode !== "pan") current.mode = "move";
        return;
      }
      finish(event.type === "pointerup");
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerdown", onDown, { passive: false, capture: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [pointOf, schedule, finish, transient, surface, setGesture]);

  // Turning the page, or the book changing under it, ends whatever was going on.
  useEffect(() => () => finish(false), [finish, surface.slideKey]);

  const press = (element: PageElement, event: React.PointerEvent): void => {
    if (event.button !== 0) return;
    const isSelected = selected?.id === element.id;
    // A finger on something not selected is left alone: it may be a swipe.
    if (!isSelected && event.pointerType !== "mouse") return;
    event.stopPropagation();
    if (!isSelected) select(surface.slideKey, element.id);
    begin(element, adjusting && element.id === selected?.id ? "pan" : "move", event, !isSelected);
  };

  const handle = (mode: Mode) => (event: React.PointerEvent) => {
    if (!live || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    begin(live, mode, event);
  };

  return (
    <div ref={rootRef} className="absolute inset-0 z-10" data-edit-layer="">
      {preview ? (
        // The page as it will be, while the hand is still on it.
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: preview.design.paper }}>
          <DesignSquare design={preview.design} space={surface.space} photoUrl={photoUrl} />
        </div>
      ) : null}

      {/* A tap on the page itself, away from everything on it, lets go. */}
      <div
        aria-hidden
        className="absolute inset-0"
        onClick={() => {
          if (selected) select(surface.slideKey, null);
        }}
      />

      {ordered.map((element) => {
        const box = viewBox(element, surface.space);
        const isSelected = live?.id === element.id;
        const print = element.kind === "photo" ? shown.design.prints[element.ref.index] : undefined;
        const soft = print ? printIsSoft(print, photos) : false;
        return (
          <button
            key={element.id}
            type="button"
            data-element={element.id}
            aria-label={`${element.label}${element.edited ? ", changed" : ""}${soft ? ", may print soft" : ""}`}
            aria-pressed={isSelected}
            onPointerDown={(event) => press(element, event)}
            onClick={(event) => {
              event.stopPropagation();
              if (!isSelected) select(surface.slideKey, element.id);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              if (element.kind === "text") useEditor.getState().setPanel("words");
              if (element.kind === "photo") onSwap(element.photoId ?? "");
            }}
            className={`absolute rounded-[3px] outline-none transition-shadow focus-visible:ring-4 focus-visible:ring-periwinkle/70 ${
              isSelected ? "cursor-move" : "cursor-pointer hover:ring-2 hover:ring-white/90 hover:ring-offset-1 hover:ring-offset-periwinkle/40"
            }`}
            style={{
              left: `${box.left}%`,
              top: `${box.top}%`,
              width: `${Math.max(box.width, 0.5)}%`,
              height: `${Math.max(box.height, 0.5)}%`,
              minWidth: 24,
              minHeight: 24,
              transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
              touchAction: isSelected ? "none" : "auto",
            }}
          >
            {soft ? (
              <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2 py-0.5 text-[11px] font-semibold text-amber-900 shadow-sm sm:text-xs">
                <AlertTriangle aria-hidden className="size-3" />
                May print soft
              </span>
            ) : null}
          </button>
        );
      })}

      {live ? <SelectionFrame surface={surface} element={live} adjusting={adjusting} onHandle={handle} /> : null}
    </div>
  );
}

/** The frame round what is selected: drag inside it, stretch from its corners, turn from its top. */
function SelectionFrame({
  surface,
  element,
  adjusting,
  onHandle,
}: {
  surface: EditSurface;
  element: PageElement;
  adjusting: boolean;
  onHandle: (mode: Mode) => (event: React.PointerEvent) => void;
}) {
  const box = viewBox(element, surface.space);
  const window = element.kind === "photo" ? photoPolygon(surface.edited.design.prints[element.ref.index]!) : null;
  const canTurn = !adjusting;
  const corner = "absolute flex size-8 items-center justify-center";
  const dot = "block size-3 rounded-full border-2 border-white bg-periwinkle shadow";
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute"
      style={{
        left: `${box.left}%`,
        top: `${box.top}%`,
        width: `${box.width}%`,
        height: `${box.height}%`,
        // A small sticker still gets handles a thumb can hold that leave its
        // middle free to drag.
        minWidth: 56,
        minHeight: 56,
        transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
      }}
    >
      <div className={`absolute -inset-1 rounded-[4px] border-2 ${adjusting ? "border-dashed border-white" : "border-periwinkle"} shadow-[0_0_0_1px_rgb(255_255_255/0.85)]`} />
      {adjusting && window ? null : (
        <>
          {(["-left-4 -top-4", "-right-4 -top-4", "-left-4 -bottom-4", "-right-4 -bottom-4"] as const).map((where) => (
            <span
              key={where}
              className={`${corner} ${where} pointer-events-auto cursor-nwse-resize`}
              style={{ touchAction: "none" }}
              onPointerDown={onHandle("scale")}
            >
              <span className={dot} />
            </span>
          ))}
          {canTurn ? (
            <span
              className={`${corner} pointer-events-auto -top-12 left-1/2 -translate-x-1/2 cursor-grab`}
              style={{ touchAction: "none" }}
              onPointerDown={onHandle("rotate")}
            >
              <span className="flex size-6 items-center justify-center rounded-full border-2 border-white bg-periwinkle text-white shadow">
                <RotateCw className="size-3.5" strokeWidth={2.5} />
              </span>
            </span>
          ) : null}
        </>
      )}
    </div>
  );
}
