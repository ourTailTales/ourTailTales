"use client";

import { migrateCoverMeta } from "@/lib/book/coverLayouts";
import { create } from "zustand";

import { formatDateLabel, pickCover, pickHero, proposeChapters } from "@/lib/photo/cluster";
import { newId } from "@/lib/photo/id";
import { groupDuplicates, selectablePhotos } from "@/lib/photo/dedupe";
import {
  addPhotoPage as addPageToChapter,
  addPhotosToPage as placeOnPage,
  applyPageLayout,
  movePhotoPage as movePageInChapter,
  removePhotoPage as removePageFromChapter,
  applyPageNote,
  paginateBook,
  photoPageIndex,
  withoutDedicationPages,
  type PhotoLookup,
} from "@/lib/book/pagination";
import { withGutters } from "@/lib/book/gutter";
import { isPhotoLayout } from "@/lib/book/layouts";
import {
  photoFactsOf as plannableOf,
  planFromIndexes,
  reconcilePlan,
  type PlannablePhoto,
} from "@/lib/book/page-plan";
import { distinctTitle, titlesClash } from "@/lib/story/lines";
import { chapterBodyIds } from "@/lib/story/client";
import { coverPhotoIdFrom } from "@/lib/story/profile";
import {
  albumSignals,
  openingTheme,
  pinTheme,
  resolveTheme,
  suggestTheme,
  themeSettled,
  withTheme,
} from "@/lib/book/design";
import { knownDates } from "@/lib/photo/dates";
import {
  hasLayoutEditsOutside,
  keepWordsOnly,
  mapAllEdits,
  readEdits,
  writeEdits,
  type EditTarget,
} from "@/lib/book/page-edits";
import * as assetStore from "@/lib/photo/assetStore";
import { clearCustomCoverFile } from "@/lib/book/customCoverStore";
import {
  releaseAllVideoPosters,
  releaseVideoPoster,
} from "@/lib/photo/videoPreview";
import {
  chaptersForSpan,
  maxSupportedChapters,
  BASE_CHAPTERS,
  MAX_CHAPTERS,
} from "@/lib/pricing";
import type {
  BookMeta,
  BookPage,
  Chapter,
  CustomCoverMeta,
  PageEdits,
  PhotoLayoutId,
  PlaceLabel,
} from "@/types/book";
import type { PetProfile, StoryDraft } from "@/types/story";
import type { SceneId, ThemeId } from "@/types/theme";
import type {
  PhotoAsset,
  ProcessedPhoto,
  ProcessingPhase,
  ProcessingProgressState,
} from "@/types/photo";
import type { VideoAsset, VideoMemoryPlacement } from "@/types/video-memory";
import { loadStoredDraft } from "@/lib/video-memory/client";
import {
  clearLocalDraft,
  onLocalDraftIdChange,
  restoreLocalDraft,
} from "@/lib/drafts/local";

export type FunnelState =
  | "idle"
  | "processing"
  | "album_ready"
  | "configure"
  | "organizing"
  | "ai_generating"
  | "editing"
  | "exporting";

type State = {
  funnelState: FunnelState;
  photos: PhotoAsset[];
  /**
   * Photos added to a book that was already made, in this visit: they go to
   * the album, and the photo picker shows them first, marked new, so they can
   * be found among hundreds (`PhotoPicker`). Not persisted.
   */
  recentPhotoIds: string[];
  progress: ProcessingProgressState;
  processingError: string | null;
  meta: BookMeta;
  chapterCount: number;
  /**
   * The customer has said how long a book they want, so the album may be
   * grouped and written. Until then nothing is, because every chapter is a
   * paid model call at a price nobody has agreed to yet.
   *
   * Not persisted: a draft that got far enough to have chapters is past this,
   * and one that did not should be asked again rather than have a size
   * assumed for it.
   */
  sizeConfirmed: boolean;
  chapters: Chapter[];
  pages: BookPage[];
  leadEmail: string | null;
  exportMessage: string | null;
  draftId: string | null;
  draftSecret: string | null;
  videoAssets: VideoAsset[];
  placements: VideoMemoryPlacement[];
  videoNotice: string | null;
  /**
   * A page the editor should turn to, once it can: an interior page's id, or
   * `cover` / `back-cover` for the boards (the editor's slide keys).
   */
  revealPageId: string | null;
  albumVideos: AlbumVideoPreview[];
  freePreviewReady: boolean;
  /** Shareable link to the banked free preview, once it has been uploaded. */
  bookUrl: string | null;
  /** When the banked free preview stops being kept, or null once there's an account. */
  bookExpiresAt: Date | null;
  /**
   * When this book was saved to an account, or null if it never has been.
   * `bookUrl` cannot say: the free preview sets it too.
   */
  claimedAt: string | null;
  /**
   * The id of the local draft this book is saved under, which is also its id
   * in the account library. Null until the first save. A new book after
   * "Start over" gets a new one, so this is what tells two books apart when
   * the address is the same.
   */
  localDraftId: string | null;
  /** Local-draft save state, shown in the header as a saved/saving indicator. */
  saveStatus: "saved" | "saving" | "error";
  /** Customer-uploaded print-ready cover, used instead of the designed one when set. */
  customCover: CustomCoverMeta | null;
  /**
   * The book exactly as it was written, kept so every edit is undoable in one
   * step. The fear of ruining something they already love is the main reason
   * people back out of an editor; a way back makes the whole thing safe to
   * touch. Captured once, when generation finishes, and never overwritten.
   */
  originalBook: BookSnapshot | null;
  /**
   * The owner chose the cover photograph themselves.
   *
   * The profile look picks a cover too — the photo where the pet faces the
   * camera, sharp and well lit — and it arrives while the chapters are being
   * written. It may only ever fill in for nobody: a cover somebody tapped on
   * is theirs, and a model answering late must not quietly undo it.
   */
  coverPickedByOwner: boolean;
  /**
   * The book has just finished being written and has not been shown yet.
   *
   * `first` is the moment the whole flow builds towards: the book revealed,
   * full screen, with the way to buy it right underneath. `extended` is the
   * same book coming back from being made longer, which skips the fanfare and
   * goes straight back to the buy sheet it was extended from. `revisit` is a
   * finished book opened again from the library: shown the same way as the
   * first time, without the petals. Not persisted — a reload opens the book,
   * not a celebration of it.
   */
  revealPending: "first" | "extended" | "revisit" | null;
  /** The reveal has been shown for this book, so a later retry does not repeat it. */
  revealShown: boolean;
  /**
   * Where the book was open at in the reveal, by the key of its first printed
   * side (`lib/book/spreads`), so coming back to buy — from the editor, or
   * from the finish step's own address — opens it there again. Not persisted.
   */
  revealSpreadKey: string | null;
  /** The reveal was left for the editor from one of its pencils, and not yet come back to. */
  revealEditing: boolean;
  /**
   * Said once when a change of look set the owner's layout edits aside
   * (their words are kept), until they have read it. Not persisted.
   */
  editsNotice: string | null;
  /** When each part of the current writing run happened. Not persisted. */
  storyClock: StoryClock;
};

/**
 * When each part of a writing run happened, for the screen that shows the
 * book being made (`AssemblingBook`): which chapters the writer has actually
 * picked up (as opposed to waiting their turn), which are being tried again,
 * and how long the finished ones took, which is what an honest "about 20
 * seconds left" is measured from.
 *
 * Recorded by the store's own actions, so nothing that drives the run has
 * to know it is being watched. Reset whenever a run begins; never saved.
 */
export type StoryClock = {
  /** When the run began, or null before the first one. */
  startedAt: number | null;
  /** When the profile look landed in this run, or null. */
  profileAt: number | null;
  /** When the writer last picked each chapter up, by chapter id. */
  pickedUpAt: Record<string, number>;
  /** How many times the writer has picked each chapter up: 2 is a retry. */
  attempts: Record<string, number>;
  /** When each chapter written in this run was finished. */
  doneAt: Record<string, number>;
  /** When each chapter last failed in this run. */
  failedAt: Record<string, number>;
};

export const EMPTY_STORY_CLOCK: StoryClock = {
  startedAt: null,
  profileAt: null,
  pickedUpAt: {},
  attempts: {},
  doneAt: {},
  failedAt: {},
};

/**
 * Saving a book to the account, as seen from anywhere.
 *
 * Kept here rather than in the component that starts it: the editor and the
 * finish step are two mounts of that component, and a save started on one is
 * usually still running, or has just failed, when the other is on screen.
 * These belong to the tab, not to a book, so starting over or opening another
 * address does not wipe them the way it wipes `State`.
 */
type ClaimState = {
  /** The save in progress, or the last one that failed. Named by draft id. */
  claim: { draftId: string; phase: "saving" | "failed" } | null;
  /** Draft ids a save has already been started for since the page loaded. */
  claimAttemptedFor: string[];
};

const initialClaimState: ClaimState = {
  claim: null,
  claimAttemptedFor: [],
};

/** How a save to the account ended. */
export type ClaimOutcome =
  /** In the library and banked. */
  | "claimed"
  /**
   * The whole-book file could not be banked, so it is not in the library yet
   * either: the library copy is made on the server from the banked book.
   */
  | "partial"
  /** The book on screen changed while it was being saved, so nothing was recorded. */
  | "abandoned"
  | "failed";

const PARTIAL_CLAIMS_KEY = "ott.partialClaims";
/** One automatic retry of a half-finished save per tab session, then leave it. */
const MAX_PARTIAL_CLAIMS = 2;

function readPartialClaims(): Record<string, number> {
  try {
    const raw = window.sessionStorage.getItem(PARTIAL_CLAIMS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const counts: Record<string, number> = {};
    for (const [id, count] of Object.entries(parsed)) {
      if (typeof count === "number") counts[id] = count;
    }
    return counts;
  } catch {
    // No window (server render) or storage refused. Nothing is remembered.
    return {};
  }
}

function notePartialClaim(draftId: string): void {
  try {
    const counts = readPartialClaims();
    counts[draftId] = (counts[draftId] ?? 0) + 1;
    window.sessionStorage.setItem(PARTIAL_CLAIMS_KEY, JSON.stringify(counts));
  } catch {
    // Best effort: without it the save is simply tried again next load.
  }
}

/**
 * Draft ids whose save keeps ending half done: the whole book never banked.
 *
 * Rendering the whole book is the expensive part and it used to be redone on
 * every page load for as long as banking kept failing. Session storage rather
 * than the store, because a page load is exactly what clears the store.
 */
export function exhaustedPartialClaims(): string[] {
  return Object.entries(readPartialClaims())
    .filter(([, count]) => count >= MAX_PARTIAL_CLAIMS)
    .map(([id]) => id);
}

export type BookSnapshot = {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
};

export type AlbumVideoPreview = {
  id: string;
  posterUrl: string;
  previewUrl: string;
  fileName: string;
};

type Actions = {
  startProcessing: (total: number) => void;
  advanceProcessing: (count?: number) => void;
  setProgressPhase: (phase: ProcessingPhase) => void;
  addProcessedPhotos: (batch: ProcessedPhoto[]) => void;
  noteFailures: (count: number) => void;
  finishProcessing: () => void;
  failProcessing: (message: string) => void;
  cancelProcessing: () => void;

  setMeta: (patch: Partial<BookMeta>) => void;
  goToConfigure: () => void;
  /** The customer has said how long a book they want. */
  chooseBookSize: (chapters: number) => void;
  confirmBookSize: () => void;

  beginStoryGeneration: () => void;
  setChapterAiStatus: (
    chapterId: string,
    status: Chapter["aiStatus"],
    error?: string,
  ) => void;
  applyChapterStory: (
    chapterId: string,
    story: StoryDraft,
    /** The photographs the writer was shown, so their pages print its line. */
    spotlightIds?: string[],
  ) => void;
  setChapterPlaces: (chapterId: string, places: PlaceLabel[]) => void;
  finishStoryGeneration: () => void;
  /**
   * The one look at the pet came back: their appearance, the book's colors,
   * and which of the photographs it was shown makes the best cover.
   * `sentPhotoIds` are those photographs, in the order they were sent.
   */
  applyPetProfile: (profile: PetProfile, sentPhotoIds: string[]) => void;
  /** The owner chose the book's look; `null` hands it back to the book's own pick. */
  setTheme: (themeId: ThemeId | null) => void;
  /**
   * The book settles on its look, once, as its cover is first shown: the
   * owner's pick if there is one, otherwise the book's own (`openingTheme`),
   * pinned into `meta.themeId`. A book already settled is left alone, and
   * nothing the owner moved or wrote is touched or remarked on.
   */
  settleTheme: () => void;
  /** The owner said no to the look the chapters offered (`themeOffer`). */
  declineThemeOffer: (themeId: ThemeId) => void;
  /** The owner's say on where a chapter happened; `null` hands it back. */
  setChapterScene: (chapterId: string, scene: SceneId | null) => void;
  /**
   * Makes the book longer, at the moment of buying it.
   *
   * The album is grouped again at the new length. Every chapter the new
   * grouping leaves exactly as it was is kept — written, edited, and all —
   * and only the chapters that changed are written again.
   */
  extendBook: (chapters: number) => void;
  /**
   * Starts the book again from the whole album, old photos and new.
   *
   * Every chapter is grouped and written afresh and every edit the owner made
   * is dropped. Only what they told us at the start is kept — the name, the
   * animal, the years, the note — along with the album itself and the length
   * they settled on.
   */
  rebuildBook: () => void;
  dismissReveal: () => void;
  /** Shows a finished book as it was first revealed, opened from the library. */
  revisitBook: () => void;
  /** Where the reveal is open at; `editing` when it is being left for the editor from there. */
  rememberRevealSpread: (key: string, editing?: boolean) => void;

  updateChapterText: (
    chapterId: string,
    patch: Partial<Pick<Chapter, "title" | "blurb" | "dateLabel">>,
  ) => void;
  swapChapterPhoto: (
    chapterId: string,
    outgoingId: string,
    incomingId: string,
  ) => void;
  reorderChapterPhoto: (
    chapterId: string,
    photoId: string,
    toIndex: number,
  ) => void;
  setCoverPhoto: (photoId: string) => void;
  /**
   * Takes a photograph off its page and leaves it in the album, where it can
   * still be chosen again. Distinct from `removeAlbumPhoto`, which deletes it.
   */
  removePhotoFromPage: (chapterId: string, photoId: string) => void;
  /**
   * Puts `incomingId` where `outgoingId` is in this chapter.
   *
   * Any photograph in the album can be chosen. One already on a page of the
   * book trades places with the one it replaces, so nothing is printed twice
   * and nothing the owner placed disappears; one that was not in the book
   * simply takes the spot, and the one it replaces goes back to the album.
   */
  placePhoto: (chapterId: string, outgoingId: string, incomingId: string) => void;
  setChapterHero: (chapterId: string, photoId: string) => void;
  /**
   * Gives one of a chapter's photo pages a layout from the design's
   * catalogue, or hands it back to the book with `null`.
   */
  setPageLayout: (
    chapterId: string,
    pageIndex: number,
    layoutId: PhotoLayoutId | null,
  ) => void;
  /**
   * Puts photographs that have just been added onto one of a chapter's pages,
   * growing its layout to fit them and sending the rest to the pages after it.
   */
  addPhotosToPage: (
    chapterId: string,
    pageIndex: number,
    photoIds: string[],
  ) => void;
  /**
   * Asks the editor to turn to a page — by its id, or `cover` / `back-cover`
   * for the boards. Cleared by whoever turns to it, so a
   * page that has just been made or just been filled can be shown without the
   * editor and the panel inside it having to know about each other.
   */
  revealPage: (pageId: string | null) => void;
  /**
   * The owner's words for one of a chapter's photo pages. Empty text clears
   * the note and the page falls back to its own date.
   */
  setPageNote: (
    chapterId: string,
    pageIndex: number,
    slot: number,
    text: string,
  ) => void;

  /**
   * The owner's edits to one page (moved words, a sticker, a crop) changed
   * by `change`, which is given the page's edits and the book's theme and
   * returns the new ones (helpers in lib/book/page-edits).
   */
  editPage: (
    target: EditTarget,
    change: (edits: PageEdits | undefined, theme: ThemeId) => PageEdits | undefined,
  ) => void;
  /** One page back to its design. */
  resetPageEdits: (target: EditTarget) => void;
  /** Every page back to its design. */
  resetAllEdits: () => void;
  dismissEditsNotice: () => void;
  /** The photograph on the closing page; null hands it back to the book. */
  setClosingPhoto: (photoId: string | null) => void;
  /** A chapter moved to another place in the book. */
  reorderChapter: (chapterId: string, toIndex: number) => void;
  /**
   * A chapter taken out of the book. Never below the shortest book we print
   * (BASE_CHAPTERS), and the book's priced length comes down with it.
   */
  deleteChapter: (chapterId: string) => void;
  /** One of a chapter's photo pages moved within the chapter. */
  movePhotoPage: (chapterId: string, from: number, to: number) => void;
  /** One of a chapter's photo pages taken out; its photographs stay in the album. */
  deletePhotoPage: (chapterId: string, pageIndex: number) => void;
  /** A new photo page after this one, from the chapter's unused photographs. */
  addPhotoPage: (chapterId: string, afterIndex: number) => void;

  setLeadEmail: (email: string) => void;
  setExporting: (message: string | null) => void;
  goToEditing: () => void;
  setDraft: (draftId: string, draftSecret: string) => void;
  setBookUrl: (bookUrl: string | null) => void;
  setBookExpiresAt: (bookExpiresAt: Date | null) => void;
  setClaimedAt: (claimedAt: string | null) => void;
  setLocalDraftId: (localDraftId: string | null) => void;
  /** A save of this draft to the account has started. */
  beginClaim: (draftId: string) => void;
  /** It ended. Says so only for the book it was started for. */
  endClaim: (draftId: string, outcome: ClaimOutcome) => void;
  setVideoLibrary: (
    assets: VideoAsset[],
    placements: VideoMemoryPlacement[],
  ) => void;
  setVideoNotice: (message: string | null) => void;
  addAlbumVideos: (videos: AlbumVideoPreview[]) => void;
  removeAlbumPhoto: (id: string) => void;
  removeAlbumVideo: (id: string) => void;
  hydrateDraft: () => void;
  /**
   * `bookId` opens one particular book of this address's, when the browser
   * holds more than one; without it, the one worked on last.
   */
  restoreLocalBook: (
    knownEmail?: string | null,
    bookId?: string | null,
  ) => Promise<boolean>;
  setFreePreviewReady: (ready: boolean) => void;
  setSaveStatus: (status: "saved" | "saving" | "error") => void;
  setCustomCover: (customCover: CustomCoverMeta | null) => void;
  setOriginalBook: (snapshot: BookSnapshot | null) => void;
  reset: () => void;
};

export type OurTailTalesStore = State & ClaimState & Actions;

const emptyProgress: ProcessingProgressState = {
  processed: 0,
  total: 0,
  phase: "reading",
  failed: 0,
  startedAt: 0,
};

export function beginBatchProgress(
  total: number,
  startedAt = Date.now(),
): ProcessingProgressState {
  return {
    processed: 0,
    total: Math.max(0, total),
    phase: "reading",
    failed: 0,
    startedAt,
  };
}

/**
 * How much longer this album has, in seconds, or null while it is too early
 * to say.
 *
 * A bar creeping across with no numbers on it is the same picture whether an
 * album has thirty photographs or four thousand, and four thousand is the
 * album this has to be honest about. Measured from what has actually been read
 * so far rather than from a guess at what a photograph costs, and withheld
 * until enough have gone through to mean anything.
 */
export function secondsRemaining(
  progress: ProcessingProgressState,
  now = Date.now(),
): number | null {
  const done = progress.processed;
  const left = progress.total - done;
  if (done < 8 || left <= 0) return null;
  const elapsed = now - progress.startedAt;
  if (elapsed <= 0) return null;
  return Math.max(1, Math.round((elapsed / done) * left) / 1000);
}

/** "two minutes", "40 seconds" — the shape of a wait, not a stopwatch. */
export function describeWait(seconds: number): string {
  if (seconds < 20) return "a few seconds";
  if (seconds < 90) return `${Math.round(seconds / 10) * 10} seconds`;
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? "a minute" : `${minutes} minutes`;
}

export function advanceBatchProgress(
  progress: ProcessingProgressState,
  count = 1,
  failed = 0,
): ProcessingProgressState {
  const completed = Math.max(0, count);
  return {
    ...progress,
    processed: Math.min(progress.total, progress.processed + completed),
    failed: progress.failed + Math.max(0, failed),
  };
}

const emptyMeta: BookMeta = {
  petName: "",
  birthYear: "",
  deathYear: "",
  coverPhotoId: null,
};

const initialState: State = {
  funnelState: "idle",
  photos: [],
  recentPhotoIds: [],
  progress: emptyProgress,
  processingError: null,
  meta: emptyMeta,
  chapterCount: BASE_CHAPTERS,
  sizeConfirmed: false,
  chapters: [],
  pages: [],
  leadEmail: null,
  exportMessage: null,
  draftId: null,
  draftSecret: null,
  bookUrl: null,
  bookExpiresAt: null,
  claimedAt: null,
  localDraftId: null,
  videoAssets: [],
  placements: [],
  videoNotice: null,
  revealPageId: null,
  albumVideos: [],
  freePreviewReady: false,
  saveStatus: "saved",
  customCover: null,
  originalBook: null,
  coverPickedByOwner: false,
  revealPending: null,
  revealShown: false,
  revealSpreadKey: null,
  revealEditing: false,
  editsNotice: null,
  storyClock: EMPTY_STORY_CLOCK,
};

export const useOurTailTalesStore = create<OurTailTalesStore>((set, get) => ({
  ...initialState,
  ...initialClaimState,

  startProcessing: (total) =>
    set(() => ({
      funnelState: "processing",
      progress: beginBatchProgress(total),
      processingError: null,
    })),

  advanceProcessing: (count = 1) =>
    set((state) => ({
      progress: advanceBatchProgress(state.progress, count),
    })),

  setProgressPhase: (phase) =>
    set((state) => ({ progress: { ...state.progress, phase } })),

  addProcessedPhotos: (batch) =>
    set((state) => {
      // Listed field by field on purpose: the thumbnail Blob stays in the asset
      // store and must never enter React render state.
      const added: PhotoAsset[] = batch.map((processed) => ({
        id: processed.id,
        fileName: processed.fileName,
        fileSize: processed.fileSize,
        capturedAt: processed.capturedAt,
        dateSource: processed.dateSource,
        lat: processed.lat,
        lng: processed.lng,
        width: processed.width,
        height: processed.height,
        orientation: processed.orientation,
        qualityScore: processed.qualityScore,
        dHash: processed.dHash,
        fingerprint: processed.fingerprint,
        usable: processed.usable,
        isDuplicate: false,
        thumbUrl: assetStore.getThumbUrl(processed.id) ?? "",
      }));

      return {
        photos: [...state.photos, ...added],
        ...(state.chapters.length > 0
          ? {
              recentPhotoIds: [
                ...state.recentPhotoIds,
                ...added.filter((photo) => photo.usable).map((photo) => photo.id),
              ],
            }
          : {}),
        progress: {
          ...advanceBatchProgress(state.progress, batch.length),
        },
      };
    }),

  noteFailures: (count) =>
    set((state) => ({
      progress: advanceBatchProgress(state.progress, count, count),
    })),

  finishProcessing: () =>
    set((state) => {
      const deduped = groupDuplicates(state.photos);
      const selectable = selectablePhotos(deduped);
      const usable = selectable.length;
      const dated = selectable
        .map((photo) => photo.capturedAt)
        .filter((value): value is number => value !== null && value !== undefined)
        .sort((a, b) => a - b);
      // Where the size picker opens: a chapter for each year the album
      // spans, held to what these photographs can actually fill. The
      // customer confirms or changes it before anything is written.
      //
      // Only while that is still a suggestion. This runs after every batch,
      // including photographs added from inside a finished book, and it used
      // to put the count back to the album's default every time: a customer
      // who had chosen and been shown eight chapters added three photos to a
      // page and the price, the PDF's price, the ordered page count, the
      // custom cover check and the order itself all moved to whatever the
      // album's span came to. Once they have agreed a size, or the chapters
      // exist, the number is theirs and nothing here touches it.
      const settled = state.sizeConfirmed || state.chapters.length > 0;
      return {
        photos: deduped,
        ...(settled
          ? {}
          : {
              chapterCount: Math.min(
                chaptersForSpan(dated.at(0) ?? null, dated.at(-1) ?? null),
                maxSupportedChapters(usable),
              ),
            }),
        progress: { ...state.progress, phase: "done" },
        funnelState: "album_ready",
      };
    }),

  failProcessing: (message) =>
    set({ processingError: message, funnelState: "idle" }),

  cancelProcessing: () =>
    set((state) => {
      assetStore.releaseAll();
      releaseAllVideoPosters();
      clearCustomCoverFile();
      const stored = loadStoredDraft(state.leadEmail);
      return {
        ...initialState,
        leadEmail: state.leadEmail,
        // Unlike `reset`, this does not delete the local draft, so the next
        // save goes into the same record under the same id.
        localDraftId: state.localDraftId,
        draftId: stored?.draftId ?? null,
        draftSecret: stored?.secret ?? null,
      };
    }),

  // No edit here changes the page list, so layouts the customer chose are not
  // re-dealt on every keystroke.
  setMeta: (patch) => set((state) => ({ meta: { ...state.meta, ...patch } })),

  goToConfigure: () => set({ funnelState: "configure" }),

  /**
   * The length the customer chose, and their agreement to what it costs.
   *
   * Separate from `confirmBookSize`, which does the work: this records the
   * decision, and the flow acts on it. Nothing is written before it.
   */
  chooseBookSize: (chapters) =>
    set((state) => {
      const supported = maxSupportedChapters(selectablePhotos(state.photos).length);
      return {
        chapterCount: Math.min(
          Math.max(Math.floor(chapters), BASE_CHAPTERS),
          Math.min(supported, MAX_CHAPTERS),
        ),
        sizeConfirmed: true,
      };
    }),

  confirmBookSize: () =>
    set((state) => {
      // No chapter opens on a cover the owner already chose; and the cover the
      // book starts with is one no chapter opens on, so the title page and
      // the first opener are never the same picture twice.
      const chapters = proposeChapters(state.photos, state.chapterCount, {
        avoid: [state.meta.coverPhotoId],
      });
      const coverPhotoId = state.meta.coverPhotoId ?? pickCover(state.photos, chapters);
      const meta = { ...state.meta, coverPhotoId };
      return {
        chapters,
        meta,
        pages: paginateBook(meta, chapters, photoFactsOf(state.photos)),
        funnelState: "organizing",
      };
    }),

  beginStoryGeneration: () =>
    set((state) => ({
      funnelState: "ai_generating",
      storyClock: { ...EMPTY_STORY_CLOCK, startedAt: Date.now() },
      chapters: state.chapters.map((chapter) => ({
        ...chapter,
        aiStatus: chapter.aiStatus === "done" ? "done" : "pending",
        aiError: undefined,
      })),
    })),

  setChapterAiStatus: (chapterId, status, error) =>
    set((state) => ({
      chapters: state.chapters.map((chapter) =>
        chapter.id === chapterId
          ? { ...chapter, aiStatus: status, aiError: error }
          : chapter,
      ),
      storyClock: clockFor(state.storyClock, chapterId, status),
    })),

  applyChapterStory: (chapterId, story, spotlightIds = []) =>
    set((state) => {
      const facts = plannableFactsOf(state.photos);
      const written = state.chapters.map((chapter) => {
        if (chapter.id !== chapterId) return chapter;
        // The model laid the chapter's pages out and captioned them as well
        // as writing it. Anything unusable leaves the chapter with the
        // grouping it was created with, never without one. A page it put
        // together from photographs weeks apart is split here.
        const body = chapterBodyIds(chapter);
        const planned = planFromIndexes(body, story.pages, spotlightIds, facts);
        const opened = withOpener(chapter, planned ?? chapter.pagePlan, story.opener, body, {
          cover: state.meta.coverPhotoId,
          others: state.chapters,
          facts,
        });
        return {
          ...chapter,
          ...opened,
          title: story.title || chapter.title,
          // A chapter whose dates are not known has no date line, whatever
          // came back: the writer was told so (`datesUnknown`), and a season
          // or a year it supplied anyway would be invented.
          dateLabel: chapter.startAt === null ? "" : story.dateLabel || chapter.dateLabel,
          blurb: story.blurb || chapter.blurb,
          // Where the model judged the chapter happened. The owner's own
          // choice lives in `sceneOverride` and is never touched here.
          scene: story.scene ?? chapter.scene,
          ...(story.angle ? { angle: story.angle } : {}),
          ...(typeof story.otherAnimal === "boolean" ? { otherAnimal: story.otherAnimal } : {}),
          aiStatus: "done" as const,
          aiError: undefined,
        };
      });
      // Titles the owner has changed since the book was written are theirs,
      // and never renamed to make room for this one.
      const ownerTitled = new Set(
        (state.originalBook?.chapters ?? [])
          .filter((original) => written.some((entry) => entry.id === original.id && entry.title !== original.title))
          .map((original) => original.id),
      );
      const chapters = withDistinctTitle(written, chapterId, ownerTitled);
      // The closing page's line comes with the book's last chapter. Taken only
      // while that chapter is still the last one — a book made longer since
      // the request went out has a different last chapter, whose own line is
      // the one that belongs there.
      const last = chapters.at(-1);
      const closingLine = story.closingLine?.trim();
      const meta =
        closingLine && last?.id === chapterId ? { ...state.meta, closingLine } : state.meta;
      return {
        chapters,
        meta,
        pages: paginateBook(meta, chapters, photoFactsOf(state.photos)),
        storyClock: clockFor(state.storyClock, chapterId, "done"),
      };
    }),

  setChapterPlaces: (chapterId, places) =>
    set((state) => ({
      chapters: state.chapters.map((chapter) =>
        chapter.id === chapterId ? { ...chapter, places } : chapter,
      ),
    })),

  applyPetProfile: (profile, sentPhotoIds) =>
    set((state) => {
      const picked = state.coverPickedByOwner
        ? null
        : coverPhotoIdFrom(profile, sentPhotoIds);
      // Only a photograph that is still in the album: the model answers about
      // what it was sent, and the owner may have removed one since.
      const inAlbum =
        picked && state.photos.some((photo) => photo.id === picked) ? picked : null;
      // The cover must not be a chapter's opener as well: the title page and
      // that chapter would print the same picture. A chapter not yet written
      // takes another opener; one already written was written beside its
      // opener, so the cover pick gives way to it instead.
      const opensWritten = state.chapters.some(
        (chapter) => chapter.heroPhotoId === inAlbum && chapter.aiStatus === "done",
      );
      const usable = inAlbum && !opensWritten ? inAlbum : null;
      const chapters = usable ? reopenAround(state.chapters, usable, state.photos) : state.chapters;
      // The cover is shown the moment this lands, so the book's look is
      // settled now, from what the look at the pet just said and what the
      // album knows — and never again on its own.
      const meta: BookMeta = settledMeta(
        {
          ...state.meta,
          petProfile: profile,
          paletteIndex: 0,
          ...(usable ? { coverPhotoId: usable } : {}),
        },
        chapters,
        state.photos,
      );
      return {
        meta,
        storyClock: { ...state.storyClock, profileAt: Date.now() },
        ...(chapters !== state.chapters ? { chapters } : {}),
        // The title page prints the cover photograph as well, so a new cover
        // is a new page list. Before there is a book there is none to build.
        ...(usable && state.chapters.length > 0
          ? { pages: paginateBook(meta, chapters, photoFactsOf(state.photos)) }
          : {}),
      };
    }),

  setTheme: (themeId) =>
    set((state) => {
      const meta =
        themeId === null
          ? settledMeta({ ...state.meta, themeId: state.meta.themePick?.id }, state.chapters, state.photos)
          : withTheme(state.meta, themeId);
      // Where things were moved to belonged to the old look's composition. In
      // the new one they start from its design again; what the owner wrote
      // is kept, and they are told.
      const theme = resolveTheme(meta, state.chapters);
      if (!hasLayoutEditsOutside(meta, state.chapters, theme)) return { meta };
      const kept = mapAllEdits(meta, state.chapters, (edits) => keepWordsOnly(edits));
      return {
        meta: kept.meta,
        chapters: kept.chapters,
        editsNotice:
          "The new look starts from its own design, so the things you moved, resized or added are back where it puts them. Your words are kept.",
      };
    }),

  settleTheme: () =>
    set((state) => {
      const meta = settledMeta(state.meta, state.chapters, state.photos);
      return meta === state.meta ? {} : { meta };
    }),

  declineThemeOffer: (themeId) =>
    set((state) =>
      state.meta.themeDeclined === themeId ? {} : { meta: { ...state.meta, themeDeclined: themeId } },
    ),

  setChapterScene: (chapterId, scene) =>
    set((state) => ({
      chapters: state.chapters.map((chapter) =>
        chapter.id === chapterId
          ? { ...chapter, sceneOverride: scene ?? undefined }
          : chapter,
      ),
    })),

  extendBook: (chapterCount) =>
    set((state) => {
      const supported = maxSupportedChapters(selectablePhotos(state.photos).length);
      const target = Math.min(
        Math.max(Math.floor(chapterCount), BASE_CHAPTERS),
        Math.min(supported, MAX_CHAPTERS),
      );
      if (target <= state.chapters.length) return {};
      const chapters = replanChapters(state.chapters, state.photos, target, state.meta.coverPhotoId);
      return {
        chapterCount: target,
        sizeConfirmed: true,
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
        // The book on paper is a different book now. "Reset to original"
        // restoring the shorter one would print fewer chapters than were
        // paid for, so the way back is taken again once the new chapters are
        // written (`finishStoryGeneration`).
        originalBook: null,
        revealPending: "extended",
        // Not `editing`: from here the flow sees chapters with nothing in
        // them and writes exactly those, on the same screen as the first time.
        funnelState: "organizing",
      };
    }),

  rebuildBook: () =>
    set((state) => {
      // A custom print-ready cover was made for the old book's spine, and the
      // new one may not have the same number of pages.
      clearCustomCoverFile();
      const supported = maxSupportedChapters(selectablePhotos(state.photos).length);
      return {
        chapterCount: clamp(state.chapterCount, BASE_CHAPTERS, Math.max(BASE_CHAPTERS, Math.min(supported, MAX_CHAPTERS))),
        // The length was agreed long ago; the flow goes straight to grouping.
        sizeConfirmed: true,
        chapters: [],
        pages: [],
        // Part of the album now, like every other photo the new book is made from.
        recentPhotoIds: [],
        meta: rebuiltMeta(state.meta),
        customCover: null,
        originalBook: null,
        coverPickedByOwner: false,
        // A new book is revealed like the first one was.
        revealPending: null,
        revealShown: false,
        revealPageId: null,
        revealSpreadKey: null,
        revealEditing: false,
        editsNotice: null,
        storyClock: EMPTY_STORY_CLOCK,
        // From here the flow sees an album with no chapters and builds them.
        funnelState: "album_ready",
      };
    }),

  dismissReveal: () => set({ revealPending: null, revealShown: true }),

  revisitBook: () =>
    set((state) =>
      state.pages.length > 0 ? { revealPending: "revisit", revealSpreadKey: null, revealEditing: false } : {},
    ),

  rememberRevealSpread: (key, editing = false) =>
    set({ revealSpreadKey: key, revealEditing: editing }),

  finishStoryGeneration: () =>
    set((before) => {
      // Settled long before now, as the cover was shown; this is only the net
      // under a run that never got that far.
      const state = { ...before, meta: settledMeta(before.meta, before.chapters, before.photos) };
      return {
        meta: state.meta,
        funnelState: "editing",
        // Only a run that actually produced a book is shown off. A run that was
        // just a retry from inside the editor has nothing to reveal; it sets
        // nothing, and whatever reveal was already waiting keeps waiting.
        revealPending:
          state.funnelState === "ai_generating" &&
          state.chapters.some((chapter) => chapter.aiStatus === "done")
            ? (state.revealPending ?? (state.revealShown ? null : "first"))
            : state.revealPending,
        // The way back. Taken at the last moment the book is purely what we
        // wrote, because everything after it is the customer's own.
        //
        // Kept if it already exists. This runs again whenever generation is
        // re-entered — a draft restored mid-write, one failed chapter retried —
        // and re-taking it there would snapshot a book the customer has already
        // edited, so "reset to original" would quietly restore their edits
        // instead of undoing them.
        // Not taken at all until every chapter is written. A first pass that
        // left one chapter failed used to be snapshotted as it stood, and since
        // it is never retaken, a successful retry afterwards meant "reset to
        // original" walked the customer back to a book with a hole in it and
        // threw away the retry.
        originalBook:
          state.originalBook ??
          (state.chapters.length > 0 &&
          state.chapters.every((chapter) => chapter.aiStatus === "done")
            ? {
                meta: structuredClone(state.meta),
                chapters: structuredClone(state.chapters),
                pages: structuredClone(state.pages),
              }
            : null),
      };
    }),

  updateChapterText: (chapterId, patch) =>
    set((state) => ({
      chapters: state.chapters.map((chapter) =>
        chapter.id === chapterId ? { ...chapter, ...patch } : chapter,
      ),
    })),

  swapChapterPhoto: (chapterId, outgoingId, incomingId) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) => {
        if (chapter.id !== chapterId) return chapter;
        if (chapter.photoIds.includes(incomingId)) return chapter;
        const photoIds = chapter.photoIds.map((id) =>
          id === outgoingId ? incomingId : id,
        );
        const heroPhotoId =
          chapter.heroPhotoId === outgoingId ? incomingId : chapter.heroPhotoId;
        return { ...chapter, photoIds, heroPhotoId };
      });
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  reorderChapterPhoto: (chapterId, photoId, toIndex) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) => {
        if (chapter.id !== chapterId) return chapter;
        const from = chapter.photoIds.indexOf(photoId);
        if (from === -1) return chapter;
        const photoIds = [...chapter.photoIds];
        photoIds.splice(from, 1);
        photoIds.splice(clamp(toIndex, 0, photoIds.length), 0, photoId);
        return { ...chapter, photoIds };
      });
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  setCoverPhoto: (photoId) =>
    set((state) => {
      const meta = { ...state.meta, coverPhotoId: photoId };
      return {
        meta,
        coverPickedByOwner: true,
        pages: paginateBook(meta, state.chapters, photoFactsOf(state.photos)),
      };
    }),

  removePhotoFromPage: (chapterId, photoId) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) => {
        if (chapter.id !== chapterId || !chapter.photoIds.includes(photoId)) {
          return chapter;
        }
        const photoIds = chapter.photoIds.filter((id) => id !== photoId);
        return {
          ...chapter,
          photoIds,
          // The opener needs a picture. The next one in the chapter steps up
          // rather than leaving a blank opener behind.
          heroPhotoId:
            chapter.heroPhotoId === photoId ? (photoIds[0] ?? null) : chapter.heroPhotoId,
        };
      });
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  placePhoto: (chapterId, outgoingId, incomingId) =>
    set((state) => {
      if (outgoingId === incomingId) return {};
      const chapters = swapPhotosAcrossChapters(
        state.chapters,
        chapterId,
        outgoingId,
        incomingId,
      );
      if (chapters === state.chapters) return {};
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  /**
   * Which of a chapter's photos opens it. Distinct from swapping a photo: the
   * picture is already in the chapter, it just moves to the opener's full-page
   * slot, so the page list has to be rebuilt around it.
   */
  setChapterHero: (chapterId, photoId) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId && chapter.photoIds.includes(photoId)
          ? { ...chapter, heroPhotoId: photoId }
          : chapter,
      );
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  setPageLayout: (chapterId, pageIndex, layoutId) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId
          ? applyPageLayout(chapter, pageIndex, layoutId)
          : chapter,
      );
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  addPhotosToPage: (chapterId, pageIndex, photoIds) =>
    set((state) => {
      const page = state.pages.find(
        (entry) =>
          entry.chapterId === chapterId && photoPageIndex(entry) === pageIndex,
      );
      const target = state.chapters.find((entry) => entry.id === chapterId);
      if (!target) return {};

      const { chapter } = placeOnPage(target, pageIndex, photoIds, {
        photoIds: page?.photoIds ?? [],
        layoutId: isPhotoLayout(page?.layoutId) ? page.layoutId : null,
      });
      const chapters = state.chapters.map((entry) =>
        entry.id === chapterId ? chapter : entry,
      );
      const pages = paginateBook(state.meta, chapters, photoFactsOf(state.photos));

      // Wherever the last of them ended up is where the customer should be
      // looking: the page they were on if it had room, and the page the book
      // just made if it did not.
      const landed = photoIds.at(-1);
      const reveal = landed
        ? (pages.find((entry) => entry.photoIds.includes(landed))?.id ?? null)
        : null;

      return { chapters, pages, revealPageId: reveal };
    }),

  revealPage: (pageId) => set({ revealPageId: pageId }),

  setPageNote: (chapterId, pageIndex, slot, text) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId
          ? applyPageNote(chapter, pageIndex, slot, text)
          : chapter,
      );
      return {
        chapters,
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  editPage: (target, change) =>
    set((state) => {
      const theme = resolveTheme(state.meta, state.chapters);
      const next = change(readEdits(target, state.meta, state.chapters), theme);
      return writeEdits(target, state.meta, state.chapters, next);
    }),

  resetPageEdits: (target) =>
    set((state) => writeEdits(target, state.meta, state.chapters, undefined)),

  resetAllEdits: () =>
    set((state) => {
      const cleared = mapAllEdits(state.meta, state.chapters, () => undefined);
      return cleared.changed
        ? { meta: cleared.meta, chapters: cleared.chapters, editsNotice: null }
        : {};
    }),

  dismissEditsNotice: () => set({ editsNotice: null }),

  setClosingPhoto: (photoId) =>
    set((state) => {
      const meta = { ...state.meta };
      if (photoId) meta.closingPhotoId = photoId;
      else delete meta.closingPhotoId;
      return { meta, pages: paginateBook(meta, state.chapters, photoFactsOf(state.photos)) };
    }),

  reorderChapter: (chapterId, toIndex) =>
    set((state) => {
      const from = state.chapters.findIndex((chapter) => chapter.id === chapterId);
      if (from === -1) return {};
      const to = clamp(toIndex, 0, state.chapters.length - 1);
      if (to === from) return {};
      const moved = [...state.chapters];
      const [chapter] = moved.splice(from, 1);
      moved.splice(to, 0, chapter!);
      const chapters = moved.map((entry, index) =>
        entry.index === index ? entry : { ...entry, index },
      );
      return { chapters, pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)) };
    }),

  deleteChapter: (chapterId) =>
    set((state) => {
      if (state.chapters.length <= BASE_CHAPTERS) return {};
      if (!state.chapters.some((chapter) => chapter.id === chapterId)) return {};
      const chapters = state.chapters
        .filter((chapter) => chapter.id !== chapterId)
        .map((entry, index) => (entry.index === index ? entry : { ...entry, index }));
      return {
        chapters,
        // The book is priced by its chapters: one fewer is one fewer to pay
        // for, and a book is never priced shorter than it prints.
        chapterCount: Math.max(BASE_CHAPTERS, Math.min(state.chapterCount, chapters.length)),
        pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)),
      };
    }),

  movePhotoPage: (chapterId, from, to) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId ? movePageInChapter(chapter, from, to) : chapter,
      );
      const pages = paginateBook(state.meta, chapters, photoFactsOf(state.photos));
      // The reader goes with the page they moved.
      const landed = pages.find(
        (page) => page.chapterId === chapterId && page.chapterPageIndex === to,
      );
      return { chapters, pages, revealPageId: landed?.id ?? null };
    }),

  deletePhotoPage: (chapterId, pageIndex) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId ? removePageFromChapter(chapter, pageIndex) : chapter,
      );
      return { chapters, pages: paginateBook(state.meta, chapters, photoFactsOf(state.photos)) };
    }),

  addPhotoPage: (chapterId, afterIndex) =>
    set((state) => {
      const chapters = state.chapters.map((chapter) =>
        chapter.id === chapterId ? addPageToChapter(chapter, afterIndex) : chapter,
      );
      const pages = paginateBook(state.meta, chapters, photoFactsOf(state.photos));
      const landed = pages.find(
        (page) => page.chapterId === chapterId && page.chapterPageIndex === afterIndex + 1,
      );
      return { chapters, pages, revealPageId: landed?.id ?? null };
    }),

  setLeadEmail: (email) => set({ leadEmail: email }),

  setExporting: (message) =>
    set((state) => ({
      exportMessage: message,
      funnelState: message ? "exporting" : state.funnelState,
    })),

  goToEditing: () => set({ funnelState: "editing" }),

  setDraft: (draftId, draftSecret) => set({ draftId, draftSecret }),

  setBookUrl: (bookUrl) => set({ bookUrl }),

  setBookExpiresAt: (bookExpiresAt) => set({ bookExpiresAt }),

  setClaimedAt: (claimedAt) => set({ claimedAt }),

  // The server draft is filed under the book's id, so a book that has just
  // been given one is asked about again: the credentials in memory may be a
  // previous book's.
  setLocalDraftId: (localDraftId) =>
    set((state) => {
      if (state.localDraftId === localDraftId) return {};
      const stored = localDraftId ? loadStoredDraft(state.leadEmail) : null;
      return {
        localDraftId,
        draftId: stored?.draftId ?? null,
        draftSecret: stored?.secret ?? null,
      };
    }),

  beginClaim: (draftId) =>
    set((state) => ({
      claim: { draftId, phase: "saving" },
      claimAttemptedFor: state.claimAttemptedFor.includes(draftId)
        ? state.claimAttemptedFor
        : [...state.claimAttemptedFor, draftId],
    })),

  endClaim: (draftId, outcome) => {
    if (outcome === "partial") notePartialClaim(draftId);
    set((state) => {
      // Something else has started since. Its status is not ours to change.
      if (state.claim && state.claim.draftId !== draftId) return {};
      // A failure is only worth saying for the book that is still on screen.
      const failed = outcome === "failed" && state.localDraftId === draftId;
      return { claim: failed ? { draftId, phase: "failed" } : null };
    });
  },

  setVideoLibrary: (videoAssets, placements) =>
    set({ videoAssets, placements }),

  setVideoNotice: (videoNotice) => set({ videoNotice }),

  addAlbumVideos: (videos) =>
    set((state) => ({ albumVideos: [...state.albumVideos, ...videos] })),

  removeAlbumPhoto: (id) =>
    set((state) => {
      assetStore.releaseAsset(id);
      const photos = state.photos.filter((photo) => photo.id !== id);
      const empty = photos.length === 0 && state.albumVideos.length === 0;
      let meta =
        state.meta.coverPhotoId === id
          ? { ...state.meta, coverPhotoId: null }
          : state.meta;
      if (meta.closingPhotoId === id) meta = { ...meta, closingPhotoId: null };
      // A photograph that has left the album has left the book with it. This
      // used to take it out of the album alone, which was harmless while the
      // only way to remove one was from the album step — but the editor can
      // remove a photograph that is on a page, and a chapter still pointing
      // at a released asset prints a hole where the picture was. The page
      // plan needs no help: `reconcilePlan` drops what is no longer there.
      const chapters = state.chapters.map((chapter) =>
        chapter.photoIds.includes(id) ||
        chapter.candidateIds.includes(id) ||
        chapter.heroPhotoId === id
          ? {
              ...chapter,
              photoIds: chapter.photoIds.filter((photoId) => photoId !== id),
              candidateIds: chapter.candidateIds.filter((photoId) => photoId !== id),
              heroPhotoId: chapter.heroPhotoId === id ? null : chapter.heroPhotoId,
            }
          : chapter,
      );
      return {
        photos,
        meta,
        chapters,
        // Before there is a book there is nothing to repaginate, and building
        // pages here would conjure one out of an album still being gathered.
        ...(state.chapters.length > 0
          ? { pages: paginateBook(meta, chapters, photoFactsOf(photos)) }
          : {}),
        funnelState:
          empty && state.funnelState === "album_ready"
            ? "idle"
            : state.funnelState,
      };
    }),

  removeAlbumVideo: (id) =>
    set((state) => {
      releaseVideoPoster(id);
      const albumVideos = state.albumVideos.filter((video) => video.id !== id);
      const empty = state.photos.length === 0 && albumVideos.length === 0;
      return {
        albumVideos,
        funnelState:
          empty && state.funnelState === "album_ready"
            ? "idle"
            : state.funnelState,
      };
    }),

  hydrateDraft: () =>
    set((state) => {
      const stored = loadStoredDraft(state.leadEmail);
      if (!stored) return {};
      return { draftId: stored.draftId, draftSecret: stored.secret };
    }),

  /**
   * Loads the book belonging to this address, and only that one.
   *
   * The miss case is the important one. This store lives for as long as the
   * tab does, so arriving from the landing page with a second address used to
   * find nothing, return early, and leave the first person's book sitting in
   * memory — the new visitor was shown someone else's pet. Finding nothing now
   * clears everything instead, which is the honest answer to "show me this
   * address's book" when there isn't one.
   */
  restoreLocalBook: async (knownEmail, bookId) => {
    let restored: Awaited<ReturnType<typeof restoreLocalDraft>>;
    try {
      restored = await restoreLocalDraft(knownEmail, bookId);
    } catch (error) {
      // Storage refused to answer. That is not the same as "this address has
      // no book", and treating it as one is how an intact record gets thrown
      // away: the screen is cleared, the next save mints a fresh id, and it
      // writes straight over the book that was there all along.
      console.error("[ourTailTales] Local draft could not be read", error);

      const asking = knownEmail?.trim().toLowerCase() || null;
      const holding = get().leadEmail?.trim().toLowerCase() || null;

      if (asking !== holding) {
        // Except here. We cannot show one person's pet to another while we
        // work out whether the database is well, so privacy wins over the
        // book and the screen starts empty.
        assetStore.releaseAll();
        releaseAllVideoPosters();
        clearCustomCoverFile();
        set({
          ...initialState,
          leadEmail: knownEmail?.trim() || null,
          saveStatus: "error",
        });
        return false;
      }

      // Same person, unreadable storage: leave their book on screen and say
      // plainly that it is not being saved.
      set({ saveStatus: "error" });
      return false;
    }

    if (!restored) {
      assetStore.releaseAll();
      releaseAllVideoPosters();
      clearCustomCoverFile();
      // No server draft either. The one this browser may hold for the address
      // belongs to a book that is not here any more; a new book gets its own
      // the first time it is banked.
      set({
        ...initialState,
        leadEmail: knownEmail?.trim() || null,
      });
      return false;
    }
    const stored = loadStoredDraft(restored.leadEmail ?? knownEmail);
    // A book saved before only the camera's dates were printed loses the
    // files' dates from its chapters; one saved before looks were pinned is
    // pinned in the look it has been shown in.
    const originalBook = restored.originalBook
      ? { ...restored.originalBook, chapters: withCameraDates(restored.originalBook.chapters, restored.photos) }
      : null;
    const restoredChapters = withCameraDates(restored.chapters, restored.photos, originalBook?.chapters ?? null);
    // An old book's cover settings are brought across to today's styles.
    const migrated = migrateCoverMeta(restored.meta);
    const restoredMeta = restoredChapters.some((chapter) => chapter.aiStatus === "done")
      ? settledMeta(migrated, restoredChapters, restored.photos)
      : migrated;
    set({
      draftId: stored?.draftId ?? null,
      draftSecret: stored?.secret ?? null,
      funnelState: restored.funnelState,
      photos: restored.photos,
      recentPhotoIds: [],
      progress: restored.progress,
      processingError: null,
      meta: restoredMeta,
      chapterCount: restored.chapterCount,
      // Chapters exist, so this album was sized and grouped long ago.
      sizeConfirmed: restored.chapters.length > 0,
      chapters: restoredChapters,
      // Pages saved before the gutter was set, or with a length since changed, get it now.
      pages: withGutters(withoutDedicationPages(restored.pages), restored.chapters.length),
      leadEmail: restored.leadEmail,
      albumVideos: restored.albumVideos,
      freePreviewReady: Boolean(restored.previewPdf),
      saveStatus: "saved",
      customCover: restored.customCover ?? null,
      originalBook,
      // Not saved with the draft. A cover that is not the first chapter's
      // opening photograph was chosen by somebody, and is kept as theirs.
      coverPickedByOwner:
        restored.meta.coverPhotoId !== null &&
        restored.meta.coverPhotoId !== (restored.chapters[0]?.heroPhotoId ?? null) &&
        restored.meta.coverPhotoId !== pickCover(restored.photos, restored.chapters),
      revealPending: null,
      // A book coming back from storage has been seen already.
      revealShown: restored.chapters.length > 0,
      // Another book's place in the reveal means nothing in this one.
      revealSpreadKey: null,
      revealEditing: false,
      bookExpiresAt: restored.bookExpiresAt
        ? new Date(restored.bookExpiresAt)
        : null,
      bookUrl: restored.bookUrl ?? null,
      claimedAt: restored.claimedAt ?? null,
      localDraftId: restored.localDraftId,
    });
    return true;
  },

  setFreePreviewReady: (freePreviewReady) => set({ freePreviewReady }),

  setSaveStatus: (saveStatus) => set({ saveStatus }),

  setCustomCover: (customCover) => set({ customCover }),

  setOriginalBook: (originalBook) => set({ originalBook }),

  reset: () =>
    set((state) => {
      assetStore.releaseAll();
      releaseAllVideoPosters();
      clearCustomCoverFile();
      void clearLocalDraft();
      return {
        ...initialState,
        // The next book is a different one, with its own id once it is saved,
        // and is owed its own save to the account. A save still running for
        // the book just discarded is left to finish: it checks which book is
        // on screen before it records anything.
        claimAttemptedFor: [],
        claim: state.claim?.phase === "saving" ? state.claim : null,
        leadEmail: state.leadEmail,
        // And its own server draft. It used to pick up the one this address
        // already had, so the second book was banked over the first, the
        // emailed link opened the new one, and an order for the first one
        // printed a PDF of the second.
        draftId: null,
        draftSecret: null,
      };
    }),
}));

// A book made in this tab gets its id at its first save, not at restore.
onLocalDraftIdChange((localDraftId) => {
  useOurTailTalesStore.getState().setLocalDraftId(localDraftId);
});

/* --------------------------------- derivations -------------------------------- */

/**
 * Plain functions rather than Zustand selectors: each returns a fresh object, so
 * components must memoize them against `photos` instead of subscribing directly.
 */

export type AlbumSummary = {
  total: number;
  placeable: number;
  duplicates: number;
  weak: number;
  approximateDates: boolean;
  withGps: number;
  firstAt: number | null;
  lastAt: number | null;
  maxChapters: number;
};

export function summarizeAlbum(photos: PhotoAsset[]): AlbumSummary {
  const placeable = photos.filter(
    (photo) => photo.usable && !photo.isDuplicate,
  );
  const dated = placeable
    .map((photo) => photo.capturedAt)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b);

  return {
    total: photos.length,
    placeable: placeable.length,
    duplicates: photos.filter((photo) => photo.isDuplicate).length,
    weak: photos.filter((photo) => !photo.usable).length,
    approximateDates: photos.some((photo) => photo.dateSource !== "exif"),
    withGps: placeable.filter((photo) => photo.lat !== undefined).length,
    firstAt: dated.at(0) ?? null,
    lastAt: dated.at(-1) ?? null,
    maxChapters: maxSupportedChapters(placeable.length),
  };
}

/** What a chapter the customer stopped says, so it can be told from one that failed. */
export const STORY_STOPPED_MESSAGE =
  "You stopped this one. Write it again whenever you like.";

export type StoryProgress = {
  total: number;
  written: number;
  /** Chapters with no story because writing them went wrong or was stopped. */
  missing: number;
  /** Of those, the ones the customer stopped rather than the ones that failed. */
  stopped: number;
  /** The ids of every missing chapter, in book order. */
  missingIds: string[];
  /** Why the first chapter that failed (rather than was stopped) failed. */
  reason: string | null;
};

/**
 * How much of the book is written, from the chapters themselves.
 *
 * Read wherever a book could otherwise be shown, banked or mailed as if it
 * were finished: an AI outage used to leave every chapter empty and still
 * open the book, count it as created and email it out, because nothing ever
 * asked whether there were any words in it.
 */
export function storyProgress(chapters: Chapter[]): StoryProgress {
  const missing = chapters.filter((chapter) => chapter.aiStatus === "error");
  const stopped = missing.filter(
    (chapter) => chapter.aiError === STORY_STOPPED_MESSAGE,
  );
  return {
    total: chapters.length,
    written: chapters.filter((chapter) => chapter.aiStatus === "done").length,
    missing: missing.length,
    stopped: stopped.length,
    missingIds: missing.map((chapter) => chapter.id),
    reason:
      missing.find((chapter) => chapter.aiError !== STORY_STOPPED_MESSAGE)
        ?.aiError ?? null,
  };
}

/** Every chapter written: the book is what it says it is. */
export function bookIsWritten(chapters: Chapter[]): boolean {
  return (
    chapters.length > 0 && chapters.every((chapter) => chapter.aiStatus === "done")
  );
}

/**
 * The run's clock after a chapter changed status.
 *
 * Only an explicit "pending" counts as being picked up: the run marks every
 * chapter pending as it begins (`beginStoryGeneration`), and then the writer
 * marks each again as it actually starts on it, which is the moment worth
 * timing from.
 */
export function clockFor(
  clock: StoryClock,
  chapterId: string,
  status: Chapter["aiStatus"],
  now = Date.now(),
): StoryClock {
  switch (status) {
    case "pending":
      return {
        ...clock,
        pickedUpAt: { ...clock.pickedUpAt, [chapterId]: now },
        attempts: { ...clock.attempts, [chapterId]: (clock.attempts[chapterId] ?? 0) + 1 },
      };
    case "done":
      return { ...clock, doneAt: { ...clock.doneAt, [chapterId]: now } };
    case "error":
      return { ...clock, failedAt: { ...clock.failedAt, [chapterId]: now } };
    default:
      return clock;
  }
}

export function photoMapOf(photos: PhotoAsset[]): Map<string, PhotoAsset> {
  return new Map(photos.map((photo) => [photo.id, photo]));
}

/** True once the customer has work that closing the tab would destroy. */
/**
 * What survives `rebuildBook`: what the owner told us at the start, and the
 * look at the pet, which is about the animal rather than the book. Everything
 * else on the meta is a choice made about the old book — its cover, its look,
 * its colours, every moved or restyled word — and goes with it.
 */
function rebuiltMeta(meta: BookMeta): BookMeta {
  return {
    petName: meta.petName,
    birthYear: meta.birthYear,
    deathYear: meta.deathYear,
    coverPhotoId: null,
    ...(meta.species !== undefined ? { species: meta.species } : {}),
    ...(meta.stillHere !== undefined ? { stillHere: meta.stillHere } : {}),
    ...(meta.notes !== undefined ? { notes: meta.notes } : {}),
    ...(meta.petProfile !== undefined ? { petProfile: meta.petProfile } : {}),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * What pagination needs from the album: which way each photograph faces, when
 * and where it was taken, and what it looks like — the facts that decide
 * which photographs belong on a page together.
 */
function photoFactsOf(photos: PhotoAsset[]): PhotoLookup {
  return new Map(
    photos.map((photo) => [
      photo.id,
      {
        orientation: photo.orientation,
        capturedAt: photo.capturedAt,
        lat: photo.lat,
        lng: photo.lng,
        dHash: photo.dHash,
        qualityScore: photo.qualityScore,
      },
    ]),
  );
}

/** When and where each photograph was taken, as the page plan reads it. */
function plannableFactsOf(photos: PhotoAsset[]): Map<string, PlannablePhoto> {
  return new Map(photos.map((photo) => [photo.id, plannableOf(photo)]));
}

/**
 * The chapter with the opener the writer picked, when it may have it.
 *
 * The album can only judge a photograph by how sharp it is; the writer has
 * seen every one and can tell a dog filling the frame from one small behind
 * two people. Its pick is taken unless it is the cover or another chapter's
 * opener — the same picture twice in the book. The old opener joins the
 * pages where it falls in the chapter, and the new one leaves them.
 */
export function withOpener(
  chapter: Chapter,
  plan: Chapter["pagePlan"],
  opener: number | undefined,
  body: readonly string[],
  context: {
    cover: string | null;
    others: readonly Chapter[];
    facts?: ReadonlyMap<string, PlannablePhoto>;
  },
): Pick<Chapter, "heroPhotoId" | "pagePlan"> {
  const keep = { heroPhotoId: chapter.heroPhotoId, pagePlan: plan };
  const picked = opener ? body[opener - 1] : undefined;
  if (!picked || picked === chapter.heroPhotoId || picked === context.cover) return keep;
  if (context.others.some((other) => other.id !== chapter.id && other.heroPhotoId === picked)) return keep;
  // Out of the pages, and out of the set its page's line was written about,
  // or that line would no longer hold most of its page and be dropped.
  const without = (plan ?? [])
    .map((page) => ({
      ...page,
      photos: page.photos.filter((id) => id !== picked),
      ...(page.captionFor ? { captionFor: page.captionFor.filter((id) => id !== picked) } : {}),
    }))
    .filter((page) => page.photos.length > 0);
  const newBody = chapter.photoIds.filter((id) => id !== picked);
  const reconciled = reconcilePlan(without, newBody, context.facts);
  if (!reconciled) return keep;
  // The old opener joins the page it falls beside, and that page keeps its
  // line: anchored to the photographs it was written about alone, it would
  // no longer hold most of a page of two and was dropped.
  const old = chapter.heroPhotoId;
  return {
    heroPhotoId: picked,
    pagePlan: reconciled.map((page) =>
      old && page.caption && page.photos.includes(old) && !page.captionFor?.includes(old)
        ? { ...page, captionFor: [...(page.captionFor ?? page.photos.filter((id) => id !== old)), old] }
        : page,
    ),
  };
}

/**
 * Every chapter's title distinct from every other's.
 *
 * Two chapters are written at once and neither can see the other's title; the
 * writer is asked again when one comes back the same (`generateChapterStory`),
 * and what still clashes after that is settled here, on the chapter just
 * written: "…, Again" when it comes later in the book than the one it clashes
 * with, its dates when it comes earlier. A book never prints one title twice.
 *
 * A chapter with no date line has no dates to tell it apart — the file's own
 * date once made "Little Adventures, 2026" of a dog's whole life — so when it
 * comes earlier, the later chapter it clashes with becomes the "…, Again"
 * instead, as long as that title is still the writer's and not the owner's
 * (`ownerTitled`). Only if it is the owner's does the earlier one give way.
 */
export function withDistinctTitle(
  chapters: Chapter[],
  chapterId: string,
  ownerTitled: ReadonlySet<string> = new Set(),
): Chapter[] {
  const at = chapters.findIndex((chapter) => chapter.id === chapterId);
  const chapter = chapters[at];
  if (!chapter) return chapters;
  const others = chapters.filter((other, index) => index !== at && other.title.trim());
  const clashing = others.filter((other) => titlesClash(other.title, chapter.title));
  if (clashing.length === 0) return chapters;
  const later = clashing.every((other) => other.index < chapter.index);
  const undated = !chapter.dateLabel.trim();
  const after = clashing.filter((other) => other.index > chapter.index);
  if (!later && undated && after.every((other) => !ownerTitled.has(other.id))) {
    // This one keeps its title only when nothing before it has the same one.
    const before = clashing.filter((other) => other.index < chapter.index);
    let book = chapters;
    if (before.length > 0) {
      const title = distinctTitle(chapter.title, others.map((other) => other.title), "", true);
      book = book.map((entry) => (entry.id === chapterId ? { ...entry, title } : entry));
    }
    for (const next of [...after].sort((a, b) => a.index - b.index)) {
      const taken = book.filter((entry) => entry.id !== next.id && entry.title.trim()).map((entry) => entry.title);
      const title = distinctTitle(next.title, taken, "", true);
      book = book.map((entry) => (entry.id === next.id ? { ...entry, title } : entry));
    }
    return book;
  }
  const title = distinctTitle(
    chapter.title,
    others.map((other) => other.title),
    chapter.dateLabel,
    later,
  );
  return chapters.map((entry) => (entry.id === chapterId ? { ...entry, title } : entry));
}

/**
 * The book with its look settled (`themeSettled`), once.
 *
 * Settled as the cover is first shown. Before any chapter is written that is
 * the book's own first pick (`openingTheme`), from what the album and the
 * look at the pet say. A book with chapters already written and no look
 * pinned is one saved before looks were pinned: it keeps the look it has
 * been shown in all along, which is the one its chapters give it.
 */
function settledMeta(meta: BookMeta, chapters: readonly Chapter[], photos: readonly PhotoAsset[]): BookMeta {
  if (themeSettled(meta)) return meta;
  if (chapters.some((chapter) => chapter.aiStatus === "done")) {
    const shown = resolveTheme(meta, chapters);
    const suggestion = suggestTheme(meta, chapters);
    return pinTheme(meta, {
      id: shown,
      reason: suggestion.id === shown ? suggestion.reason : "Soft florals suit almost every book",
    });
  }
  return pinTheme(meta, openingTheme(meta, albumSignals(photos)));
}

/**
 * Chapters saved before only the camera's dates were put into words, with
 * the file's own dates taken off them: a chapter mostly without the camera's
 * dates has none (`knownDates`), and the date line worked out from the file's
 * dates goes with them. A date line the owner wrote is theirs and stays;
 * without the book as it was written to compare against, the line is kept
 * only when it names no year the chapter's own dates do not.
 */
export function withCameraDates(
  chapters: Chapter[],
  photos: readonly PhotoAsset[],
  original: readonly Chapter[] | null = null,
): Chapter[] {
  const byId = photoMapOf([...photos]);
  let changed = false;
  const next = chapters.map((chapter) => {
    const known = knownDates(chapter.candidateIds.map((id) => byId.get(id)));
    const startAt = known?.startAt ?? null;
    const endAt = known?.endAt ?? null;
    if (startAt === chapter.startAt && endAt === chapter.endAt) return chapter;
    changed = true;
    const written = original?.find((entry) => entry.id === chapter.id);
    const ownersLine = written ? chapter.dateLabel !== written.dateLabel : false;
    const allowed = new Set<string>();
    if (startAt !== null) {
      for (let year = new Date(startAt).getUTCFullYear(); year <= new Date(endAt ?? startAt).getUTCFullYear(); year += 1) {
        allowed.add(String(year));
      }
    }
    const named = chapter.dateLabel.match(/\b\d{4}\b/g) ?? [];
    const dateLabel =
      ownersLine || (startAt !== null && named.every((year) => allowed.has(year)))
        ? chapter.dateLabel
        : startAt === null
          ? ""
          : formatDateLabel(startAt, endAt);
    return { ...chapter, startAt, endAt, dateLabel };
  });
  return changed ? next : chapters;
}

/**
 * The chapters with none opening on `coverId`: a chapter not yet written that
 * does takes its next best photograph, never the previous chapter's opener.
 */
function reopenAround(chapters: Chapter[], coverId: string, photos: PhotoAsset[]): Chapter[] {
  if (!chapters.some((chapter) => chapter.heroPhotoId === coverId)) return chapters;
  const byId = photoMapOf(photos);
  const facts = plannableFactsOf(photos);
  return chapters.map((chapter, index) => {
    if (chapter.heroPhotoId !== coverId || chapter.aiStatus === "done") return chapter;
    const previous = chapters[index - 1]?.heroPhotoId;
    const hero = pickHero(
      chapter.photoIds.map((id) => byId.get(id)).filter((photo): photo is PhotoAsset => Boolean(photo)),
      { avoid: new Set([coverId]), previous: previous ? byId.get(previous) : undefined },
    );
    if (!hero || hero.id === coverId) return chapter;
    const plan = (chapter.pagePlan ?? [])
      .map((page) => ({
        ...page,
        photos: page.photos.filter((id) => id !== hero.id),
        ...(page.captionFor ? { captionFor: page.captionFor.filter((id) => id !== hero.id) } : {}),
      }))
      .filter((page) => page.photos.length > 0);
    return {
      ...chapter,
      heroPhotoId: hero.id,
      pagePlan: reconcilePlan(plan, chapter.photoIds.filter((id) => id !== hero.id), facts) ?? chapter.pagePlan,
    };
  });
}

/* ------------------------------ re-planning ------------------------------ */

/** A chapter's identity as a grouping: which part of the album it covers. */
function groupingKey(chapter: Pick<Chapter, "candidateIds">): string {
  return [...chapter.candidateIds].sort().join("|");
}

/**
 * The album grouped again at a new length, keeping every chapter that comes
 * out of it unchanged.
 *
 * Chapters are cut at the album's strongest breaks, strongest first, so a
 * longer book is mostly the shorter one with a few more cuts in it: the
 * chapters that no new cut falls inside come out covering exactly the same
 * photographs as before. Those are kept as they are — the words written for
 * them, the owner's edits, the layouts they chose — because rewriting a
 * chapter nobody asked to change would cost a paid model call and quietly
 * throw away whatever they did to it. Only the chapters that were actually
 * split are new, and only those are written.
 *
 * New chapters get ids no chapter has had before. Reusing `chapter-3` for a
 * different stretch of the album would let anything still keyed on the old
 * chapter — a panel, a page id, a placement — attach itself to the wrong one.
 */
export function replanChapters(
  current: Chapter[],
  photos: PhotoAsset[],
  chapterCount: number,
  /** The book's cover, which no new chapter may open on. */
  coverPhotoId?: string | null,
): Chapter[] {
  const proposed = proposeChapters(photos, chapterCount, { avoid: [coverPhotoId] });
  const byGrouping = new Map(current.map((chapter) => [groupingKey(chapter), chapter]));
  const taken = new Set(current.map((chapter) => chapter.id));

  return proposed.map((fresh, index) => {
    const kept = byGrouping.get(groupingKey(fresh));
    if (kept) {
      byGrouping.delete(groupingKey(fresh));
      return { ...kept, index };
    }
    let id = fresh.id;
    while (taken.has(id)) id = `chapter-${index + 1}-${newId().slice(0, 8)}`;
    taken.add(id);
    return { ...fresh, id, index };
  });
}

/**
 * The chapters a longer book would write again, and which of them the owner
 * has changed.
 *
 * Edited means different from the book as it was written (`originalBook`):
 * the words, the photographs, the layouts or the notes. Without that snapshot
 * only the things nobody but the owner ever sets — chosen layouts, notes, a
 * scene — count, which can miss a retitled chapter but never invents an edit.
 * The buy sheet says these out loud before anything is replaced: a longer
 * book is worth having, but not at the price of something they wrote.
 */
export function extensionImpact(
  state: Pick<State, "chapters" | "photos" | "originalBook">,
  chapterCount: number,
): { rewritten: Chapter[]; edited: Chapter[]; kept: number } {
  const next = replanChapters(state.chapters, state.photos, chapterCount);
  const keptIds = new Set(next.map((chapter) => chapter.id));
  const rewritten = state.chapters.filter((chapter) => !keptIds.has(chapter.id));
  const original = new Map(
    (state.originalBook?.chapters ?? []).map((chapter) => [chapter.id, chapter]),
  );
  const edited = rewritten.filter((chapter) => chapterWasEdited(chapter, original.get(chapter.id)));
  return { rewritten, edited, kept: state.chapters.length - rewritten.length };
}

function chapterWasEdited(chapter: Chapter, original: Chapter | undefined): boolean {
  const ownerOnly =
    Boolean(chapter.sceneOverride) ||
    (chapter.pageLayouts ?? []).some(Boolean) ||
    (chapter.pageNotes ?? []).some((notes) => (notes ?? []).some((note) => Boolean(note?.trim())));
  if (!original) return ownerOnly;
  return (
    ownerOnly ||
    chapter.title !== original.title ||
    chapter.blurb !== original.blurb ||
    chapter.dateLabel !== original.dateLabel ||
    chapter.heroPhotoId !== original.heroPhotoId ||
    chapter.photoIds.join("|") !== original.photoIds.join("|")
  );
}

/** `from` replaced by `to` everywhere the chapter places a photograph. */
function replacePhoto(chapter: Chapter, from: string, to: string): Chapter {
  const swap = (id: string): string => (id === from ? to : id);
  return {
    ...chapter,
    photoIds: chapter.photoIds.map(swap),
    candidateIds: chapter.candidateIds.includes(to)
      ? chapter.candidateIds
      : [...chapter.candidateIds, to],
    heroPhotoId: chapter.heroPhotoId === from ? to : chapter.heroPhotoId,
    // The plan is what decides which page a photograph prints on, so the
    // newcomer takes the outgoing one's place in it — the same page, not
    // whichever page the book would have dealt it onto.
    pagePlan: chapter.pagePlan?.map((page) => ({
      ...page,
      photos: page.photos.map(swap),
    })),
  };
}

/** Two photographs of one chapter trading places. */
function exchangePhotos(chapter: Chapter, a: string, b: string): Chapter {
  const swap = (id: string): string => (id === a ? b : id === b ? a : id);
  return {
    ...chapter,
    photoIds: chapter.photoIds.map(swap),
    heroPhotoId: chapter.heroPhotoId ? swap(chapter.heroPhotoId) : null,
    pagePlan: chapter.pagePlan?.map((page) => ({
      ...page,
      photos: page.photos.map(swap),
    })),
  };
}

/**
 * Puts `incomingId` where `outgoingId` is, wherever in the book either is.
 *
 * Returns the same array when nothing could be done, so a caller can tell.
 */
export function swapPhotosAcrossChapters(
  chapters: Chapter[],
  chapterId: string,
  outgoingId: string,
  incomingId: string,
): Chapter[] {
  const target = chapters.find((chapter) => chapter.id === chapterId);
  if (!target || !target.photoIds.includes(outgoingId) || outgoingId === incomingId) {
    return chapters;
  }
  const holder = chapters.find(
    (chapter) => chapter.photoIds.includes(incomingId) || chapter.heroPhotoId === incomingId,
  );
  return chapters.map((chapter) => {
    if (holder && holder.id === target.id && chapter.id === target.id) {
      return exchangePhotos(chapter, outgoingId, incomingId);
    }
    if (chapter.id === target.id) return replacePhoto(chapter, outgoingId, incomingId);
    if (holder && chapter.id === holder.id) return replacePhoto(chapter, incomingId, outgoingId);
    return chapter;
  });
}
