"use client";

import { Cat, Check, Dog, ImagePlus, PawPrint, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { Blossom, CornerFlorals, Lavender } from "@/components/create/Florals";
import { possessive, setAsideLabel } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { MediaLibraryModal } from "@/components/editor/MediaLibraryModal";
import { UnprintableWarning } from "@/components/studio/controls/UnprintableWarning";
import { useCoarsePointer } from "@/hooks/useCoarsePointer";
import { isCustomerFile } from "@/lib/photo/process";
import { MIN_PHOTOS_FOR_BOOK } from "@/lib/pricing";
import { useVideoMemoriesEnabled } from "@/lib/video-memory/flag-context";
import {
  describeWait,
  secondsRemaining,
  useOurTailTalesStore,
  type AlbumVideoPreview,
} from "@/store/useOurTailTalesStore";
import type { PhotoAsset } from "@/types/photo";

/** Thumbnails drawn in the mosaic before the rest are counted on one tile. */
const MOSAIC_LIMIT = 47;

const KINDS = [
  { kind: "dog", label: "Dog", Icon: Dog },
  { kind: "cat", label: "Cat", Icon: Cat },
  { kind: "other", label: "Other", Icon: PawPrint },
] as const;
type Kind = (typeof KINDS)[number]["kind"];

export type StartAction = {
  label: string;
  /** Why it cannot be pressed yet, said under it rather than left to guess. */
  hint: string | null;
  onClick: () => void;
};

/**
 * Who the book is about and their photographs, on one card.
 *
 * This was three steps: a screen asking dog or cat, a Confirm button, then an
 * upload screen further down the page that also asked for the email address
 * the customer had typed on the landing page a moment earlier. Every one of
 * those was a place to stop. Now it is one card with a name, three stickers
 * (dog, cat, or any other animal, typed) and the biggest thing on the screen —
 * the place the photographs go — and the book starts the moment it has what
 * it needs.
 *
 * The photographs come back at once. A grid of the customer's own pet
 * growing under the drop zone is the first proof that this is really going to
 * be their book, and it used to be a folder icon with a number on it.
 */
export function StartCard({
  onFiles,
  processing,
  pageDragOver,
  photos,
  videos,
  placeable,
  onRemovePhoto,
  onRemoveVideo,
  action,
  starting,
  notice,
  onTypingChange,
}: {
  onFiles: (files: File[]) => void;
  processing: boolean;
  /** Something is being dragged over the page; the zone lights up to catch it. */
  pageDragOver: boolean;
  photos: PhotoAsset[];
  videos: AlbumVideoPreview[];
  /** Photographs that will go in the book: usable and not a near-duplicate. */
  placeable: number;
  onRemovePhoto: (id: string) => void;
  onRemoveVideo: (id: string) => void;
  /** The one button, once there is anything to press it for. */
  action: StartAction | null;
  /** Everything is in and the book is about to start by itself. */
  starting: boolean;
  notice?: string | null;
  /** Whether the name or the animal is being typed, so the book does not start mid-word. */
  onTypingChange?: (typing: boolean) => void;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const read = useOurTailTalesStore((state) => state.progress);
  const videoMemoriesEnabled = useVideoMemoriesEnabled();
  const touch = useCoarsePointer();

  const photosRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const otherRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [zoneOver, setZoneOver] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const mosaicRef = useRef<HTMLDivElement>(null);
  // The first photographs to arrive are brought into view: on a phone the
  // mosaic starts below the fold, and seeing their own pet pop in is the
  // point of it.
  const hadPhotos = useRef(photos.length > 0);
  useEffect(() => {
    if (hadPhotos.current || photos.length === 0) return;
    hadPhotos.current = true;
    const frame = requestAnimationFrame(() =>
      mosaicRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [photos.length]);
  const [nameTouched, setNameTouched] = useState(false);
  const nameId = useId();
  const nameHintId = useId();
  const otherId = useId();

  const name = meta.petName.trim();
  const typedSpecies = meta.species?.trim() ?? "";
  const lowerSpecies = typedSpecies.toLowerCase();
  // "Other" stays chosen while its box is empty, and anything typed there is
  // the animal, even "dog": the box does not jump away under the cursor.
  const [otherChosen, setOtherChosen] = useState(
    () => typedSpecies !== "" && lowerSpecies !== "dog" && lowerSpecies !== "cat",
  );
  const kind: Kind | "" = otherChosen
    ? "other"
    : lowerSpecies === "dog" || lowerSpecies === "cat"
      ? lowerSpecies
      : "";
  const choose = (next: Kind, fromAsk = false): void => {
    if (next !== "other") {
      setOtherChosen(false);
      setMeta({ species: next });
      return;
    }
    setOtherChosen(true);
    if (lowerSpecies === "dog" || lowerSpecies === "cat") setMeta({ species: "" });
    // Typed beside the name, where the answer stays visible. From the
    // reminder near the button, that is back up the page, so it is brought
    // into view and focused rather than left for them to find.
    requestAnimationFrame(() => {
      if (fromAsk) otherRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      otherRef.current?.focus({ preventScroll: fromAsk });
    });
  };
  // Asked again beside the button when it is all that is missing. Once the
  // photographs arrive the mosaic scrolls the first question off a phone's
  // screen, and "Tap Dog or Cat" under a grey button sent people hunting
  // back up the page for it. Not once "Other" is chosen: its box is the
  // question then.
  const askSpecies = Boolean(name) && !typedSpecies && !otherChosen;
  const lit = zoneOver || pageDragOver;
  const missing = Math.max(0, MIN_PHOTOS_FOR_BOOK - placeable);
  const setAside = processing ? null : setAsideLabel(photos);
  const left = processing ? secondsRemaining(read) : null;

  // Everything chosen goes through, photographs or not; the flow says what it
  // had to leave out. Filtering here made a pick of nothing usable silent.
  const emit = (list: FileList | null): void => {
    const files = Array.from(list ?? []).filter(isCustomerFile);
    if (files.length > 0) onFiles(files);
  };
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    emit(event.target.files);
    event.target.value = "";
  };

  // The zone lights up itself, not just the edge of the page: that is where
  // the eye is while dragging. The drop is caught by the page around it
  // (`BookFlow`), which reads folders as well as files.
  const zoneDrag = {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setZoneOver(true);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setZoneOver(true);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) return;
      setZoneOver(false);
    },
    onDrop: () => setZoneOver(false),
  };

  const shown = photos.filter((photo) => photo.thumbUrl).slice(0, MOSAIC_LIMIT);
  const more = photos.length - shown.length;
  const totalMedia = photos.length + videos.length;

  const countLine = processing
    ? read.total > 0
      ? `Reading ${read.processed.toLocaleString()} of ${read.total.toLocaleString()}${
          left === null ? "" : ` · about ${describeWait(left)} left`
        }`
      : "Reading your photos…"
    : placeable === 0
      ? null
      : missing === 0
        ? `${placeable.toLocaleString()} lovely photos`
        : `${placeable} photo${placeable === 1 ? "" : "s"} · ${missing} more and we can start`;

  return (
    <div className="mx-auto w-full max-w-xl animate-fade-up">
      <header className="relative px-8 pb-4 text-center sm:pb-5 sm:pt-2">
        <Lavender className="absolute left-0 top-0 h-12 w-6 -rotate-12 sm:left-6 sm:h-14 sm:w-7" />
        <Blossom className="absolute right-0 top-0 size-7 rotate-12 sm:right-8 sm:size-8" />
        <h1 className="font-display text-[1.6rem] leading-tight text-(--ott-ink) sm:text-4xl">
          {name ? `Let’s make ${possessive(name)} book` : "Let’s make their book"}
        </h1>
        <p className="mx-auto mt-1.5 max-w-sm text-base leading-6 text-(--ott-ink-soft)">
          Their name and photos. We do the rest.
        </p>
      </header>

      {notice ? (
        <p
          role="alert"
          className="mb-4 rounded-2xl border border-(--ott-line) bg-(--ott-blush-wash) px-4 py-3 text-sm leading-6 text-(--ott-rose-deep)"
        >
          {notice}
        </p>
      ) : null}

      <div className="relative overflow-hidden rounded-[2rem] border border-(--ott-line) bg-(--ott-paper) p-4 shadow-[0_24px_60px_-34px_rgb(138_52_73/0.45)] sm:p-6">
        <CornerFlorals className="-right-1 -top-1 h-16 w-16" flip />

        {/* Who */}
        <label htmlFor={nameId} className="block text-sm font-semibold text-(--ott-ink-soft)">
          Who&rsquo;s the star?
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <input
            ref={nameRef}
            id={nameId}
            type="text"
            value={meta.petName}
            onChange={(event) => setMeta({ petName: event.target.value.slice(0, 60) })}
            onFocus={() => onTypingChange?.(true)}
            onBlur={() => {
              setNameTouched(true);
              onTypingChange?.(false);
            }}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            placeholder="Their name"
            aria-required
            aria-invalid={nameTouched && !name}
            aria-describedby={nameTouched && !name ? nameHintId : undefined}
            className="min-h-14 w-full flex-1 rounded-2xl border-2 border-(--ott-line) bg-white px-4 font-display text-2xl text-(--ott-ink) outline-none transition-colors placeholder:font-sans placeholder:text-lg placeholder:text-(--ott-ink-soft)/70 focus:border-(--ott-rose)"
          />
          <div role="radiogroup" aria-label="What kind of animal" className="grid grid-cols-3 gap-2 sm:w-72">
            {KINDS.map(({ kind: option, label, Icon }) => {
              const active = kind === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => choose(option)}
                  className={`flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border-2 text-base font-semibold transition-colors ${
                    active
                      ? `border-(--ott-rose) bg-(--ott-blush-wash) text-(--ott-rose-deep) ${styles.sticker}`
                      : "border-(--ott-line) bg-white text-(--ott-ink-soft) hover:border-(--ott-blush)"
                  }`}
                >
                  <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        {otherChosen ? (
          <div className="mt-3">
            <label htmlFor={otherId} className="block text-sm font-semibold text-(--ott-ink-soft)">
              What kind of animal{name ? ` is ${name}` : ""}?
            </label>
            <input
              ref={otherRef}
              id={otherId}
              type="text"
              value={meta.species ?? ""}
              onChange={(event) => setMeta({ species: event.target.value.slice(0, 40) })}
              onFocus={() => onTypingChange?.(true)}
              onBlur={() => onTypingChange?.(false)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="done"
              placeholder="Rabbit, horse, parrot…"
              className="mt-2 min-h-12 w-full rounded-2xl border-2 border-(--ott-line) bg-white px-4 text-lg text-(--ott-ink) outline-none transition-colors placeholder:text-base placeholder:text-(--ott-ink-soft)/70 focus:border-(--ott-rose)"
            />
          </div>
        ) : null}
        {nameTouched && !name ? (
          <p id={nameHintId} className="mt-2 text-sm text-(--ott-rose-deep)">
            Their name goes on the cover, so we need it.
          </p>
        ) : null}
        <UnprintableWarning text={meta.petName} className="mt-2 text-sm text-(--ott-rose-deep)" />

        {photos.length > 0 ? (
          <div ref={mosaicRef} className="mt-5 scroll-mt-4">
            <div className="flex items-center justify-between gap-3">
              <p
                role="status"
                className="flex items-center gap-1.5 text-base font-semibold text-(--ott-ink)"
              >
                {countLine}
                {!processing && missing === 0 && placeable > 0 ? (
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-(--ott-sage) text-white">
                    <Check aria-hidden className="size-4" strokeWidth={3} />
                  </span>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="shrink-0 text-sm font-medium text-(--ott-ink-soft) underline decoration-(--ott-line) underline-offset-4 hover:text-(--ott-rose-deep)"
              >
                Review {totalMedia}
              </button>
            </div>
            {setAside ? (
              <p className="mt-1 text-sm leading-6 text-(--ott-ink-soft)">
                We set aside {setAside}. They stay in your album but do not
                count toward the {MIN_PHOTOS_FOR_BOOK}
                {missing > 0 ? ". Photos straight from your camera roll work best." : "."}
              </p>
            ) : null}

            {processing && read.total > 0 ? (
              <div
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-(--ott-blush-wash)"
                role="progressbar"
                aria-label="Reading your photos"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((read.processed / read.total) * 100)}
              >
                <span
                  className="block h-full rounded-full bg-(--ott-rose) transition-[width] duration-300"
                  style={{ width: `${Math.max(4, Math.round((read.processed / read.total) * 100))}%` }}
                />
              </div>
            ) : null}

            <ul
              aria-label="Your photos"
              className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-8"
            >
              {shown.map((photo, index) => (
                <li
                  key={photo.id}
                  className={`aspect-square overflow-hidden rounded-lg bg-(--ott-blush-wash) ring-2 ring-white ${styles.pop} ${
                    photo.usable && !photo.isDuplicate ? "" : "opacity-40 grayscale"
                  }`}
                  style={{ animationDelay: `${(index % 12) * 35}ms` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- object URL of a file the customer just picked */}
                  <img src={photo.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} />
                </li>
              ))}
              {more > 0 ? (
                <li className="flex aspect-square items-center justify-center rounded-lg bg-(--ott-lilac-wash) text-sm font-semibold text-(--ott-ink-soft) ring-2 ring-white">
                  +{more.toLocaleString()}
                </li>
              ) : null}
            </ul>
            <p className="mt-2 text-sm leading-5 text-(--ott-ink-soft)">
              They stay on this device while we read them.
            </p>
          </div>
        ) : null}

        {/* Their photos */}
        <input
          ref={photosRef}
          type="file"
          accept={videoMemoriesEnabled ? "image/*,video/*" : "image/*"}
          multiple
          className="sr-only"
          onChange={handleChange}
          aria-hidden
          tabIndex={-1}
        />
        <input
          ref={folderRef}
          type="file"
          {...({ webkitdirectory: "", directory: "" } as object)}
          multiple
          className="sr-only"
          onChange={handleChange}
          aria-hidden
          tabIndex={-1}
        />

        <button
          type="button"
          onClick={() => photosRef.current?.click()}
          {...zoneDrag}
          aria-describedby="startZoneHelp"
          className={`relative mt-5 flex w-full items-center justify-center rounded-[1.6rem] border-[3px] border-dashed px-4 text-center transition-all duration-200 ${
            photos.length > 0
              ? "min-h-16 flex-row gap-3 py-3"
              : "min-h-52 flex-col gap-2 py-7 sm:min-h-64"
          } ${
            lit
              ? "scale-[1.015] border-(--ott-rose) bg-(--ott-blush-wash) shadow-[0_0_0_8px_rgb(244_199_195/0.45)]"
              : "border-(--ott-blush) bg-(--ott-cream) hover:border-(--ott-rose)/70"
          }`}
        >
          <span
            className={`flex shrink-0 items-center justify-center rounded-full bg-white text-(--ott-rose) transition-transform ${
              photos.length > 0 ? "size-10" : "size-16"
            } ${lit ? "scale-110" : ""} ${styles.sticker}`}
          >
            <ImagePlus aria-hidden className={photos.length > 0 ? "size-5" : "size-7"} strokeWidth={1.75} />
          </span>
          <span
            className={`font-display text-(--ott-ink) ${
              photos.length > 0 ? "text-lg" : "text-xl sm:text-2xl"
            }`}
          >
            {lit
              ? "Let go, we’ve got them"
              : touch
                ? photos.length > 0
                  ? "Add more from Photos"
                  : "Choose from Photos"
                : photos.length > 0
                  ? "Add more photos"
                  : `Drop ${name ? possessive(name) : "their"} photos here`}
          </span>
          <span
            id="startZoneHelp"
            className={photos.length > 0 ? "sr-only" : "text-sm leading-5 text-(--ott-ink-soft)"}
          >
            {touch
              ? `Pick ${MIN_PHOTOS_FOR_BOOK} or more. The more years, the better the story.`
              : `or click to choose · ${MIN_PHOTOS_FOR_BOOK} or more, the more years the better`}
          </span>
        </button>

        {touch ? null : (
          <p className="mt-2 text-center">
            <button
              type="button"
              onClick={() => folderRef.current?.click()}
              className="text-sm font-medium text-(--ott-rose-deep) underline decoration-(--ott-blush) underline-offset-4 hover:decoration-(--ott-rose)"
            >
              or choose a whole folder
            </button>
          </p>
        )}

        {starting ? (
          <p
            role="status"
            className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-(--ott-sage-wash) px-4 py-3 text-base font-semibold text-(--ott-ink)"
          >
            <Sparkles aria-hidden className="size-5 text-(--ott-rose)" />
            Starting {name ? possessive(name) : "their"} book&hellip;
          </p>
        ) : action && askSpecies ? (
          <div
            role="group"
            aria-labelledby="startSpeciesAsk"
            className="mt-5 rounded-3xl bg-(--ott-blush-wash) px-4 pb-4 pt-3.5 text-center"
          >
            <p id="startSpeciesAsk" className="font-display text-xl text-(--ott-ink)">
              What kind of pet is {name}?
            </p>
            <p className="mt-0.5 text-sm text-(--ott-ink-soft)">
              {processing
                ? "Tap one now. We start as soon as your photos are read."
                : missing > 0
                  ? `Then add ${missing} more photo${missing === 1 ? "" : "s"} and we start.`
                  : `Tap one and we start ${possessive(name)} book.`}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {KINDS.map(({ kind: option, label, Icon }) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => choose(option, true)}
                  className={`flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-(--ott-blush) bg-white text-lg font-semibold text-(--ott-ink) transition-colors hover:border-(--ott-rose) ${styles.sticker}`}
                >
                  <Icon aria-hidden className="size-5 shrink-0 text-(--ott-rose)" strokeWidth={1.75} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : action ? (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                // A missing name is the one thing that can be off screen by
                // now; the press takes them to it rather than doing nothing.
                if (!name) {
                  setNameTouched(true);
                  nameRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                  nameRef.current?.focus({ preventScroll: true });
                  return;
                }
                action.onClick();
              }}
              aria-disabled={action.hint !== null}
              aria-describedby={action.hint ? "startActionHint" : undefined}
              className={`inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-lg font-semibold transition-colors ${
                action.hint
                  ? "bg-(--ott-line) text-(--ott-ink-soft)"
                  : `bg-(--ott-rose) text-white hover:bg-(--ott-rose-deep) ${styles.sticker}`
              }`}
            >
              <Sparkles aria-hidden className="size-5" />
              {action.label}
            </button>
            {action.hint ? (
              <p id="startActionHint" className="mt-2 text-center text-sm text-(--ott-rose-deep)">
                {otherChosen && name && !typedSpecies && !processing
                  ? `Type what kind of animal ${name} is to start.`
                  : action.hint}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="mt-4 text-center text-sm text-(--ott-ink-soft)">
        Reading it is free. You only pay if you want it printed.
      </p>

      {libraryOpen ? (
        <MediaLibraryModal
          photos={photos}
          videos={videos}
          onRemovePhoto={onRemovePhoto}
          onRemoveVideo={onRemoveVideo}
          onClose={() => setLibraryOpen(false)}
        />
      ) : null}
    </div>
  );
}
