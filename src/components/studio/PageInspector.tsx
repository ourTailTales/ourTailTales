"use client";

import { cloneElement, isValidElement, useId, useMemo, useState } from "react";
import { ImageMinus, Info, RefreshCw } from "lucide-react";

import { AddMediaControl } from "@/components/editor/AddMediaControl";
import { CustomCoverPanel } from "@/components/editor/CustomCoverPanel";
import { CoverStylePicker } from "@/components/studio/CoverStylePicker";
import { ChapterOrder, ClosingEditor, PageOrder } from "@/components/studio/controls/BookStructure";
import { LayoutPicker } from "@/components/studio/LayoutPicker";
import { NamePositionPicker } from "@/components/studio/controls/NamePositionPicker";
import { PageVideos } from "@/components/studio/controls/PageVideos";
import { PhotoPicker, photoLabel } from "@/components/studio/controls/PhotoPicker";
import { TooLongWarning } from "@/components/studio/controls/TooLongWarning";
import { UnprintableWarning } from "@/components/studio/controls/UnprintableWarning";
import { Tabs } from "@/components/studio/controls/Tabs";
import { useVideoMemoriesEnabled } from "@/lib/video-memory/flag-context";
import {
  COVER_FONTS,
  DEFAULT_COVER_FONT,
  DEFAULT_COVER_LAYOUT,
  DEFAULT_COVER_NAME_SIZE,
  defaultNameAnchor,
} from "@/lib/book/coverLayouts";
import { track } from "@/lib/analytics";
import { isDecorated, resolveTheme } from "@/lib/book/design";
import { layoutNoteCount, maxPhotosOnPage } from "@/lib/book/layouts";
import {
  MAX_NOTE_LENGTH,
  chapterPageLayouts,
  chapterPageNotes,
  maxPhotosForPage,
  photoPageIndex,
} from "@/lib/book/pagination";
import type { StudioSlide } from "@/lib/book/studio";
import { BRAND_PALETTE, sanitizePalette } from "@/lib/book/palette";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { CoverFontId } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import { SCENE_IDS, type SceneId } from "@/types/theme";

/** How each scene is offered as a chapter's accents. */
const SCENE_LABELS: Record<SceneId, string> = {
  beach: "\u{1F3D6}\uFE0F Beach",
  lake: "\u{1F6F6} Lake",
  mountains: "\u26F0\uFE0F Mountains",
  forest: "\u{1F332} Forest",
  snow: "\u2744\uFE0F Snow",
  city: "\u{1F3D9}\uFE0F City",
  park: "\u{1F333} Park",
  countryside: "\u{1F33E} Countryside",
  garden: "\u{1F337} Garden",
  home: "\u{1F3E1} Home",
  desert: "\u{1F335} Desert",
  mixed: "\u2728 A bit of everything",
};

const NAME_SIZES = [
  1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10,
] as const;

const inputClass =
  "w-full rounded-lg border border-page-line bg-white px-3.5 py-2.5 text-base text-page-ink outline-none sm:text-sm transition-colors placeholder:text-page-ink-faint focus:border-periwinkle focus:ring-2 focus:ring-periwinkle/20";

const selectClass =
  "h-10 w-full rounded-lg border border-page-line bg-white px-2.5 text-base text-page-ink outline-none sm:text-sm transition-colors hover:border-periwinkle focus:border-periwinkle focus:ring-2 focus:ring-periwinkle/20";

/**
 * The tools for whichever page is selected — and only those.
 *
 * A single toolbar carrying every control the book might need is unreadable by
 * the third chapter; a panel that shows the four things this page actually has
 * is not. Which page is selected changes on a tap, never on a scroll, so this
 * panel is stable while someone is hunting for a page.
 */
export function PageInspector({
  slide,
  photos,
  onRegenerate,
  onFiles,
  processing,
  unlocked = true,
  onUnlock,
}: {
  slide: StudioSlide;
  photos: PhotoAsset[];
  onRegenerate: (chapterId: string) => void;
  onFiles: (files: File[], target?: { chapterId: string; pageIndex: number }) => void;
  processing: boolean;
  /** False for a reader with no account — the locked cover styles still show. */
  unlocked?: boolean;
  onUnlock?: () => void;
}) {
  if (!slide.editable) {
    return (
      <Panel
        title={slide.label}
        hint="This page is part of the binding, not the story. Nothing to change here."
      />
    );
  }

  if (!slide.page && slide.surface === "back") {
    return (
      <Panel
        title="Back cover"
        hint="The places they've been, the closing line and the colophon. Tap any words on it to change them, move them or restyle them."
      >
        <ClosingEditor photos={photos} />
      </Panel>
    );
  }

  if (!slide.page) {
    return (
      <CoverPanel
        photos={photos}
        onFiles={onFiles}
        processing={processing}
        unlocked={unlocked}
        onUnlock={onUnlock}
      />
    );
  }

  switch (slide.page.kind) {
    case "title":
      return <TitlePanel photos={photos} />;
    case "chapter-opener":
      return (
        <ChapterPanel
          chapterId={slide.chapterId!}
          photos={photos}
          onRegenerate={onRegenerate}
        />
      );
    case "closing":
      return (
        <Panel title="Closing" hint="The book's last page. Tap anything on it to move or restyle it.">
          <ClosingEditor photos={photos} />
        </Panel>
      );
    default:
      return (
        <PhotoPagePanel
          slide={slide}
          photos={photos}
          onFiles={onFiles}
          processing={processing}
        />
      );
  }
}

/* ---------------------------------- cover --------------------------------- */

function CoverPanel({
  photos,
  onFiles,
  processing,
  unlocked,
  onUnlock,
}: {
  photos: PhotoAsset[];
  onFiles: (files: File[], target?: { chapterId: string; pageIndex: number }) => void;
  processing: boolean;
  unlocked: boolean;
  onUnlock?: () => void;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const setCoverPhoto = useOurTailTalesStore((state) => state.setCoverPhoto);
  const customCover = useOurTailTalesStore((state) => state.customCover);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const [showUpload, setShowUpload] = useState(false);

  const layoutId = meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
  // The scrapbook themes letter the name themselves on their own cover, so
  // the font, size and position settings would change nothing there.
  const themedFront =
    layoutId === DEFAULT_COVER_LAYOUT && isDecorated(resolveTheme(meta, chapters));
  const fontId = meta.coverFontId ?? DEFAULT_COVER_FONT;
  const anchor = meta.coverNameAnchor ?? defaultNameAnchor(layoutId);
  const nameSize = meta.coverNameSize ?? DEFAULT_COVER_NAME_SIZE;

  return (
    <Panel title="Cover" hint="The first thing anyone sees.">
      <Field label="Pet's name">
        <input
          type="text"
          value={meta.petName}
          onChange={(event) => setMeta({ petName: event.target.value.slice(0, 60) })}
          placeholder="Type name here"
          className={inputClass}
        />
      </Field>
      <UnprintableWarning text={meta.petName} />

      <Field label="Style">
        <CoverStylePicker
          current={layoutId}
          petName={meta.petName}
          unlocked={unlocked}
          onPick={(coverLayoutId) => setMeta({ coverLayoutId })}
          onUnlock={onUnlock ?? (() => {})}
        />
      </Field>

      <BookColors />

      {themedFront ? (
        <p className="text-sm text-page-ink-faint">
          This theme letters the name for you. Tap the name on the cover to
          change its font, size, colour or position.
        </p>
      ) : (
        <>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Font">
            <select
              value={fontId}
              onChange={(event) =>
                setMeta({ coverFontId: event.target.value as CoverFontId })
              }
              className={selectClass}
              aria-label="Name font"
            >
              {COVER_FONTS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Size">
            <select
              value={nameSize}
              onChange={(event) => setMeta({ coverNameSize: Number(event.target.value) })}
              className={selectClass}
              aria-label="Name size"
            >
              {NAME_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Name position">
          <NamePositionPicker
            value={anchor}
            onChange={(next) => setMeta({ coverNameAnchor: next })}
          />
        </Field>

        </>
      )}

      <Field label="Cover photo">
        <PhotoPicker
          photos={photos}
          selectedId={meta.coverPhotoId}
          onPick={setCoverPhoto}
          badge="Cover"
        />
        <div className="mt-3">
          <AddMediaControl
            onFiles={onFiles}
            processing={processing}
            readyCount={photos.length}
            videoCount={0}
          />
        </div>
      </Field>

      {/* The customer's own print-ready wrap, if they have one. Kept behind a
          disclosure because almost nobody does, and an upload field sitting
          open next to a finished cover reads as though one is expected. */}
      <div className="border-t border-page-line pt-4">
        <button
          type="button"
          onClick={() => setShowUpload((open) => !open)}
          aria-expanded={showUpload}
          className="text-xs font-medium text-page-ink-soft underline decoration-page-line underline-offset-4 hover:text-periwinkle-deep"
        >
          {customCover
            ? "Your uploaded cover is in use. Manage it"
            : "I have my own print-ready cover"}
        </button>
        {showUpload || customCover ? (
          <div className="mt-3">
            <CustomCoverPanel />
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

/* ---------------------------------- title --------------------------------- */

function TitlePanel({ photos }: { photos: PhotoAsset[] }) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const setCoverPhoto = useOurTailTalesStore((state) => state.setCoverPhoto);

  return (
    <Panel title="Title page" hint="The first page inside the book.">
      <Field label="Pet's name">
        <input
          type="text"
          value={meta.petName}
          onChange={(event) => setMeta({ petName: event.target.value.slice(0, 60) })}
          placeholder="Type name here"
          className={inputClass}
        />
      </Field>
      <UnprintableWarning text={meta.petName} />

      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input
            type="text"
            inputMode="numeric"
            value={meta.birthYear}
            onChange={(event) => setMeta({ birthYear: digitsOnly(event.target.value) })}
            placeholder="2011"
            className={inputClass}
          />
        </Field>
        <Field label="Until">
          <input
            type="text"
            inputMode="numeric"
            value={meta.deathYear}
            onChange={(event) => setMeta({ deathYear: digitsOnly(event.target.value) })}
            placeholder="2024"
            className={inputClass}
          />
        </Field>
      </div>

      {/* The three answers that shaped the writing rather than the page.
          Editable here so nothing collected before the upload is stuck —
          change one and rewrite a chapter from its own panel to hear it. */}
      <Field
        label="What they are"
        note="Rewrite a chapter afterwards to hear the difference."
      >
        <input
          type="text"
          value={meta.species ?? ""}
          onChange={(event) => setMeta({ species: event.target.value.slice(0, 40) })}
          placeholder="Dog"
          className={inputClass}
        />
      </Field>

      <Field label="Still with you">
        <div className="flex gap-2">
          <Toggle
            label="Yes"
            active={meta.stillHere === true}
            onClick={() => setMeta({ stillHere: true, deathYear: "" })}
          />
          <Toggle
            label="No"
            active={meta.stillHere === false}
            onClick={() => setMeta({ stillHere: false })}
          />
        </div>
      </Field>

      <Field label="What we should know about them">
        <textarea
          value={meta.notes ?? ""}
          onChange={(event) => setMeta({ notes: event.target.value.slice(0, 240) })}
          rows={3}
          placeholder="Terrified of the vacuum. Would swim in anything."
          className={`${inputClass} resize-none leading-relaxed`}
        />
      </Field>

      <BookColors />

      <Field
        label="Photo"
        note="The title page uses the cover photo. Changing it here changes both."
      >
        <PhotoPicker
          photos={photos}
          selectedId={meta.coverPhotoId}
          onPick={setCoverPhoto}
          badge="In use"
        />
      </Field>
    </Panel>
  );
}

/* ------------------------------- book colors ------------------------------ */

/**
 * The palettes proposed for this pet, and the classic ourTailTales one.
 *
 * Each is shown the way it will print (after `sanitizePalette`), with the
 * reason it was chosen, so "Picks up Rocket's red collar" is something the
 * owner can see and agree with rather than a color they have to guess at.
 */
function BookColors() {
  const meta = useOurTailTalesStore((state) => state.meta);
  const setMeta = useOurTailTalesStore((state) => state.setMeta);
  const options = meta.petProfile?.palettes ?? [];
  if (options.length === 0) return null;

  const current = meta.paletteIndex ?? 0;
  const choices = [
    ...options.map((option, index) => ({
      index,
      name: option.name,
      reason: option.reason,
      palette: sanitizePalette(option),
    })),
    {
      index: -1,
      name: "Classic ourTailTales",
      reason: "Our own rose and pastels.",
      palette: BRAND_PALETTE,
    },
  ];

  return (
    <Field label="Book colors" note="Chosen from what they look like and wear.">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Book colors">
        {choices.map((choice) => {
          const active = choice.index === current;
          return (
            <button
              key={choice.index}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMeta({ paletteIndex: choice.index })}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                active
                  ? "border-periwinkle bg-periwinkle-wash/50 ring-1 ring-periwinkle/30"
                  : "border-page-line bg-white hover:border-periwinkle"
              }`}
            >
              <span
                aria-hidden
                className="flex h-9 w-16 shrink-0 overflow-hidden rounded-md ring-1 ring-page-line"
                style={{ background: choice.palette.paper }}
              >
                <span className="w-1/4" style={{ background: choice.palette.accent }} />
                {/* Keyed by position: a palette may well use the same
                    color twice, and two swatches keyed by the same hex is a
                    React warning and a dropped swatch. */}
                {choice.palette.tape.slice(0, 3).map((color, index) => (
                  <span
                    key={`${index}-${color}`}
                    className="w-1/4"
                    style={{ background: color }}
                  />
                ))}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-page-ink">
                  {choice.name}
                </span>
                {choice.reason ? (
                  <span className="block text-xs leading-snug text-page-ink-soft">
                    {choice.reason}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/* --------------------------------- chapter -------------------------------- */

function ChapterPanel({
  chapterId,
  photos,
  onRegenerate,
}: {
  chapterId: string;
  photos: PhotoAsset[];
  onRegenerate: (chapterId: string) => void;
}) {
  const chapter = useOurTailTalesStore((state) =>
    state.chapters.find((entry) => entry.id === chapterId),
  );
  const updateChapterText = useOurTailTalesStore((state) => state.updateChapterText);
  const setChapterHero = useOurTailTalesStore((state) => state.setChapterHero);
  const setChapterScene = useOurTailTalesStore((state) => state.setChapterScene);
  // The chapter's words are printed on its opener.
  const opener = useOurTailTalesStore((state) =>
    state.pages.find((page) => page.kind === "chapter-opener" && page.chapterId === chapterId),
  );

  const chapterPhotos = useMemo(
    () =>
      chapter
        ? chapter.photoIds
            .map((id) => photos.find((photo) => photo.id === id))
            .filter((photo): photo is PhotoAsset => Boolean(photo))
        : [],
    [chapter, photos],
  );

  if (!chapter) return null;
  const writing = chapter.aiStatus === "pending";

  return (
    <Panel title="Chapter" hint="All of this is yours to change.">
      {chapter.aiStatus === "error" ? (
        // Was a lavender box in the same muted grey as every hint on the
        // panel, with nothing pointing at the retry sitting below it. A
        // chapter that failed is the one thing on this screen somebody has to
        // act on.
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs leading-5 text-red-800"
        >
          {chapter.aiError ?? "This chapter could not be written."}{" "}
          Use <span className="font-semibold">Write this chapter again</span>{" "}
          below, or write it yourself.
        </p>
      ) : null}

      <Field label="Title">
        <input
          type="text"
          value={chapter.title}
          onChange={(event) =>
            updateChapterText(chapter.id, { title: event.target.value.slice(0, 90) })
          }
          className={inputClass}
        />
      </Field>
      <UnprintableWarning text={chapter.title} />
      <TooLongWarning pages={[opener]} roles={["title"]} photos={photos} />

      <Field label="Date line">
        <input
          type="text"
          value={chapter.dateLabel}
          onChange={(event) =>
            updateChapterText(chapter.id, { dateLabel: event.target.value.slice(0, 60) })
          }
          placeholder="Summer 2019"
          className={inputClass}
        />
      </Field>
      <TooLongWarning pages={[opener]} roles={["date"]} photos={photos} />

      <Field label="Story">
        <textarea
          value={chapter.blurb}
          onChange={(event) =>
            updateChapterText(chapter.id, { blurb: event.target.value.slice(0, 1200) })
          }
          rows={7}
          className={`${inputClass} resize-none leading-relaxed`}
        />
      </Field>
      <TooLongWarning pages={[opener]} roles={["story"]} photos={photos} />

      <button
        type="button"
        onClick={() => onRegenerate(chapter.id)}
        disabled={writing}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-page-line bg-white px-3.5 text-sm font-medium text-page-ink-soft transition-colors hover:border-periwinkle hover:text-periwinkle-deep disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw
          aria-hidden
          className={`size-4 ${writing ? "animate-spin" : ""}`}
        />
        {writing ? "Writing…" : "Write this chapter again"}
      </button>

      {/* Where the chapter happened decides its little ornaments — shells
          by the sea, ferns in the woods. The book reads it off the photos;
          this is the owner's say when the book read it wrong. */}
      <Field
        label="Accents"
        note={
          chapter.scene
            ? `We read this chapter as ${SCENE_LABELS[chapter.scene].replace(/^\S+\s/, "").toLowerCase()}. Pick another to change its little decorations.`
            : "Pick where this chapter happened to change its little decorations."
        }
      >
        <div role="radiogroup" aria-label="Chapter accents" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            role="radio"
            aria-checked={!chapter.sceneOverride}
            onClick={() => {
              setChapterScene(chapter.id, null);
              track("chapter_scene_changed", { scene: "auto" });
            }}
            className={`min-h-10 rounded-full border px-3 text-sm font-medium transition-colors ${
              !chapter.sceneOverride
                ? "border-(--ott-rose) bg-(--ott-blush-wash) text-(--ott-rose-deep)"
                : "border-page-line bg-white text-page-ink-soft hover:border-(--ott-blush)"
            }`}
          >
            Automatic
          </button>
          {SCENE_IDS.map((scene) => {
            const active = chapter.sceneOverride === scene;
            return (
              <button
                key={scene}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setChapterScene(chapter.id, scene);
                  track("chapter_scene_changed", { scene });
                }}
                className={`min-h-10 rounded-full border px-3 text-sm font-medium transition-colors ${
                  active
                    ? "border-(--ott-rose) bg-(--ott-blush-wash) text-(--ott-rose-deep)"
                    : "border-page-line bg-white text-page-ink-soft hover:border-(--ott-blush)"
                }`}
              >
                {SCENE_LABELS[scene]}
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="Opening photo">
        <PhotoPicker
          photos={chapterPhotos}
          selectedId={chapter.heroPhotoId}
          onPick={(photoId) => setChapterHero(chapter.id, photoId)}
          badge="Opens"
          emptyLabel="This chapter has no photos yet."
        />
      </Field>

      <ChapterOrder chapterId={chapter.id} />
    </Panel>
  );
}

/* ------------------------------- photo pages ------------------------------ */

function PhotoPagePanel({
  slide,
  photos,
  onFiles,
  processing,
}: {
  slide: StudioSlide;
  photos: PhotoAsset[];
  onFiles: (files: File[], target?: { chapterId: string; pageIndex: number }) => void;
  processing: boolean;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const placePhoto = useOurTailTalesStore((state) => state.placePhoto);
  const removePhotoFromPage = useOurTailTalesStore((state) => state.removePhotoFromPage);
  const setPageLayout = useOurTailTalesStore((state) => state.setPageLayout);
  const setPageNote = useOurTailTalesStore((state) => state.setPageNote);
  const videoMemoriesEnabled = useVideoMemoriesEnabled();

  const page = slide.page!;
  const chapter = chapters.find((entry) => entry.id === slide.chapterId);
  const pageIndex = photoPageIndex(page);
  const [picked, setSlotIndex] = useState(0);
  // A new layout can leave fewer photos on the page than the one selected.
  const slotIndex = Math.min(picked, Math.max(0, page.photoIds.length - 1));

  const onPage = useMemo(
    () =>
      page.photoIds
        .map((id) => photos.find((photo) => photo.id === id))
        .filter((photo): photo is PhotoAsset => Boolean(photo)),
    [page.photoIds, photos],
  );

  // The whole album, this chapter's part of it first. It used to be only
  // the unused photographs from this chapter's dates — often none — so the
  // picture somebody wanted was simply not offered. One already on another
  // page trades places with the one it replaces.
  const available = useMemo(() => {
    if (!chapter) return [];
    const current = page.photoIds[slotIndex];
    const own = new Set(chapter.candidateIds);
    const ordered = [
      ...photos.filter((photo) => photo.id === current),
      ...photos.filter((photo) => photo.id !== current && own.has(photo.id)),
      ...photos.filter((photo) => photo.id !== current && !own.has(photo.id)),
    ];
    return ordered;
  }, [chapter, page.photoIds, photos, slotIndex]);

  const chosenLayout =
    chapter && pageIndex !== null ? (chapterPageLayouts(chapter)[pageIndex] ?? null) : null;
  const maxPhotos = chapter && pageIndex !== null ? maxPhotosForPage(chapter, pageIndex) : 0;

  // Only the caption layouts have anywhere to put words, and they say how
  // many: one note per photo, never more than two.
  const noteSlots = layoutNoteCount(page.layoutId);
  const written = chapter && pageIndex !== null ? (chapterPageNotes(chapter)[pageIndex] ?? []) : [];

  const notesField =
    chapter && pageIndex !== null && noteSlots === 0 ? (
      <Field label="Words on this page">
        <p className="text-sm leading-5 text-page-ink-faint sm:text-xs">
          This layout has no room for words. Choose one with a caption in
          Layout, and what you write appears beside the photograph.
        </p>
      </Field>
    ) : chapter && pageIndex !== null && noteSlots > 0 ? (
      <Field
        label={noteSlots === 1 ? "Words on this page" : "Words beside each photo"}
        note="Leave it empty and the page keeps the month the photos were taken."
      >
        <div className="flex flex-col gap-2">
          {Array.from({ length: noteSlots }, (_, slot) => (
            <textarea
              key={slot}
              value={written[slot] ?? ""}
              onChange={(event) =>
                setPageNote(chapter.id, pageIndex, slot, event.target.value.slice(0, MAX_NOTE_LENGTH))
              }
              // Counted once the note is finished, not once per keystroke.
              onBlur={(event) => {
                if (event.target.value.trim()) track("page_note_written", { slot });
              }}
              rows={3}
              maxLength={MAX_NOTE_LENGTH}
              aria-label={noteSlots === 1 ? "Note for this page" : `Note ${slot + 1} of ${noteSlots}`}
              // What the page prints in this slot when the owner writes
              // nothing: the line written for that photograph, the page's
              // caption in the first slot, or a sample of what to write.
              placeholder={writtenForYou(page, slot) ?? (slot === 0 ? "He met the water the way he met everything." : "And the second photo's story.")}
              className={`${inputClass} resize-none leading-relaxed`}
            />
          ))}
        </div>
      </Field>
    ) : null;

  const layoutField =
    chapter && pageIndex !== null && maxPhotos > 0 ? (
      <Field
        label="Layout"
        note="Choosing a layout with more photos brings in unused ones from this chapter first."
      >
        <LayoutPicker
          meta={meta}
          current={page.layoutId === "chapter-opener" ? null : page.layoutId}
          chosen={chosenLayout !== null}
          maxPhotos={maxPhotos}
          onPick={(layoutId) => {
            setPageLayout(chapter.id, pageIndex, layoutId);
            track("page_layout_changed", { layout: layoutId ?? "auto" });
          }}
        />
      </Field>
    ) : null;

  // One control, whether the page has photographs on it or has run out of
  // them: adding more is the answer to an empty page as much as to a full one.
  //
  // Photographs chosen here are for *this* page. They join the chapter behind
  // whatever is already on it, the page's layout grows to hold them, and any
  // that will not fit go onto a page of their own, which the editor then turns
  // to. Videos are not offered: their codes are chosen in the Videos tab.
  const addMedia = (
    <AddMediaControl
      compact
      photosOnly
      onFiles={(files) =>
        chapter && pageIndex !== null
          ? onFiles(files, { chapterId: chapter.id, pageIndex })
          : onFiles(files)
      }
      processing={processing}
      readyCount={photos.length}
      videoCount={0}
    />
  );

  if (onPage.length === 0) {
    return (
      <Panel
        title={slide.label}
        hint={
          layoutField
            ? "This page has no photos yet. Pick a layout to fill it from this chapter."
            : "This page has no photos on it. The chapter ran out before reaching it."
        }
      >
        {layoutField}
        {notesField}
        <Field label="Add to the album">{addMedia}</Field>
      </Panel>
    );
  }

  const active = page.photoIds[slotIndex];

  // Photographs and the words beside them are one tab: they are the same
  // decision seen twice — which pictures are on this page, and what is written
  // next to them — and splitting them put a tab between a caption and the
  // photograph it belongs to.
  const photosTab = (
    <>
      <Field
        label={onPage.length === 1 ? "Photo on this page" : "Photos on this page"}
        note={`Adding one puts it on this page, up to ${maxPhotosOnPage(noteSlots > 0)}. Taking one off the page keeps it in your album, and the book closes up around it.`}
      >
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2">
          {onPage.map((photo, index) => (
            <li key={photo.id} className="relative">
              <button
                type="button"
                onClick={() => setSlotIndex(index)}
                aria-pressed={index === slotIndex}
                aria-label={photoLabel(photo, index)}
                className={`block aspect-square w-full overflow-hidden rounded-md ring-1 transition-all ${
                  index === slotIndex
                    ? "ring-2 ring-periwinkle"
                    : "ring-page-ink/10 hover:ring-periwinkle/60"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                <img
                  src={photo.thumbUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </button>
              {/* Beside the picture rather than buried in a gallery: the one
                  place somebody is already looking at the photograph they have
                  decided against. */}
              <button
                type="button"
                onClick={() => {
                  if (chapter) removePhotoFromPage(chapter.id, photo.id);
                }}
                aria-label={`Take ${photoLabel(photo, index)} off this page (it stays in your album)`}
                className="absolute right-0.5 top-0.5 inline-flex size-6 items-center justify-center rounded-full bg-page-ink/70 text-white transition-colors hover:bg-red-600"
              >
                <ImageMinus aria-hidden className="size-3" />
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-3">{addMedia}</div>
      </Field>

      <Field label="Swap it for">
        <PhotoPicker
          photos={available}
          selectedId={active ?? null}
          onPick={(incoming) => {
            if (!chapter || !active || incoming === active) return;
            placePhoto(chapter.id, active, incoming);
            track("photo_swapped", { page: "photos", from: "panel" });
          }}
          badge="On page"
          emptyLabel="Add more photos to choose from."
        />
      </Field>

      {notesField}
    </>
  );

  return (
    <Panel title={slide.label}>
      {/* One page can be given four different things, and stacked in a column
          the one being looked for was always below the fold. The labels are
          also the answer to "what can I do to this page?". */}
      <Tabs
        label={`${slide.label} tools`}
        tabs={[
          {
            id: "layout",
            label: "Layout",
            content: () =>
              layoutField ?? (
                <p className="text-xs leading-5 text-page-ink-faint">
                  This page takes its layout from the book.
                </p>
              ),
          },
          { id: "photos", label: "Photos", content: () => photosTab },
          ...(chapter && pageIndex !== null
            ? [{ id: "page", label: "Page", content: () => <PageOrder chapterId={chapter.id} pageIndex={pageIndex} /> }]
            : []),
          // Only with Video Memories switched on. `PageVideos` is the one
          // place that talks to `/api/videos` and `/api/placements`, so not
          // mounting it is also what keeps those calls from being made.
          ...(videoMemoriesEnabled
            ? [
                {
                  id: "videos",
                  label: "Videos",
                  content: () => <PageVideos pageId={page.id} />,
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
}

/* --------------------------------- pieces --------------------------------- */

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg text-page-ink">{title}</h2>
        {hint ? <p className="mt-1 text-sm leading-5 text-page-ink-faint sm:text-xs">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-10 flex-1 rounded-lg border px-3 text-sm font-medium transition-colors ${
        active
          ? "border-periwinkle bg-periwinkle text-white"
          : "border-page-line bg-white text-page-ink-soft hover:border-periwinkle hover:text-periwinkle-deep"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * The words a note slot prints when the owner has written none: the line
 * written for the photograph in that slot (`BookPage.aiNotes`), or, in the
 * first slot, the page's caption. Null when the slot would print only a date.
 */
export function writtenForYou(
  page: { notes?: (string | null)[]; aiNotes?: boolean[]; caption?: string },
  slot: number,
): string | null {
  const line = page.aiNotes?.[slot] ? page.notes?.[slot]?.trim() : undefined;
  if (line) return line;
  return slot === 0 && page.caption?.trim() ? page.caption.trim() : null;
}

/** Years only — a date picker for a birth year nobody is certain of is worse. */
function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, 4);
}

/**
 * A labelled control.
 *
 * The label used to be a `<span>`, which is not a label: every text field in
 * the editor — the pet's name, the years, the notes, every
 * chapter title and story — announced as "edit text, blank" to anyone not
 * looking at the screen, and tapping the label did nothing.
 *
 * Where the child is a single form control it is given an id and a real
 * `<label>` is tied to it. Where it is a group of buttons or a picker there is
 * nothing to tie a label to, and one would steal the click, so those keep a
 * plain caption. The distinction is made here rather than at twenty call
 * sites, which is how it drifted in the first place.
 */
const LABELLABLE = new Set(["input", "textarea", "select"]);

function Field({
  label,
  note,
  children,
}: {
  label: string;
  note?: string;
  children: React.ReactNode;
}) {
  const generated = useId();

  const control =
    isValidElement(children) &&
    typeof children.type === "string" &&
    LABELLABLE.has(children.type)
      ? cloneElement(children as React.ReactElement<{ id?: string }>, {
          id: (children.props as { id?: string }).id ?? generated,
        })
      : null;

  const id = control
    ? ((control.props as { id?: string }).id ?? generated)
    : null;

  return (
    <div>
      {id ? (
        <label
          htmlFor={id}
          className="mb-1.5 block text-sm font-medium text-page-ink-soft"
        >
          {label}
        </label>
      ) : (
        <span className="mb-1.5 block text-sm font-medium text-page-ink-soft">
          {label}
        </span>
      )}
      {control ?? children}
      {note ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-sm leading-5 text-page-ink-faint sm:text-[0.7rem] sm:leading-4">
          <Info aria-hidden className="mt-px size-3 shrink-0" />
          {note}
        </p>
      ) : null}
    </div>
  );
}
