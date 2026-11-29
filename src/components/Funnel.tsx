"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { AuthGate } from "@/components/auth/AuthGate";
import { EmailSampleModal, type SampleDelivery } from "@/components/EmailSampleModal";
import { BookOnAnotherDevice } from "@/components/create/BookOnAnotherDevice";
import { OtherBookOffer } from "@/components/create/OtherBookOffer";
import { SaveStatusIndicator } from "@/components/create/SaveStatusIndicator";
import { isLikelyEmail } from "@/components/editor/email-shape";
import { BookFlow } from "@/components/studio/BookFlow";
import { PrintCheck, type PrintCheckState } from "@/components/studio/PrintCheck";
import { editedLayoutFindings, type LayoutFinding } from "@/lib/book/edit-check";
import { unwrittenChapters } from "@/lib/book/unwritten";
import { SiteHeader } from "@/components/SiteHeader";
import { captureClientException, identifyLead, track } from "@/lib/analytics";
import { previewFileName, teaserFileName } from "@/lib/book/pdf-file-names";
import { summarizeTeaser } from "@/lib/book/teaser";
import { newId } from "@/lib/photo/id";
import {
  describeLeftOut,
  describeUnreadable,
  partitionMedia,
  startIngestion,
  type Ingestion,
} from "@/lib/photo/process";
import { makeVideoPreview } from "@/lib/photo/videoPreview";
import { previewExpiryFrom } from "@/lib/drafts/expiry";
import {
  BookOpenElsewhereError,
  bookOwnership,
  findOtherLocalBook,
  getLocalDraftId,
  localBookEmail,
  onBookOwnershipChange,
  persistLocalDraft,
  type OtherLocalBook,
} from "@/lib/drafts/local";
import { saveBookProject } from "@/lib/books/cloud";
import {
  bookFingerprint,
  nextSyncDelay,
  readSyncedFingerprint,
  writeSyncedFingerprint,
} from "@/lib/books/library-sync";
import { bankBook, type BankedBook } from "@/lib/drafts/upload";
import { recordRebuild } from "@/lib/book/rebuild-limit";
import {
  DESIGN_PARAM,
  SPECIES_PARAM,
  hasStartPresetParams,
  isNewBook,
  parseStartPreset,
  presetPatch,
  stashStartPreset,
  takeStartPreset,
} from "@/lib/book/startPreset";
import { generateChapterStory } from "@/lib/story/client";
import { withoutUsedCaptions } from "@/lib/story/lines";
import { lookAtPet } from "@/lib/story/profile";
import { clearPdfOwed, markPdfOwed, pdfIsOwed } from "@/lib/drafts/pdf-owed";
import { bookSpec } from "@/lib/pricing";
import { placedMemoriesReadyForCheckout } from "@/lib/video-memory/checkout-ready";
import {
  draftHeaders,
  ensureDraftForBook,
  loadAddressDraft,
  loadStoredDraft,
} from "@/lib/video-memory/client";
import { VideoMemoriesFlagProvider } from "@/lib/video-memory/flag-context";
import {
  bookIsWritten,
  exhaustedPartialClaims,
  photoMapOf,
  STORY_STOPPED_MESSAGE,
  storyProgress,
  useOurTailTalesStore,
  type ClaimOutcome,
} from "@/store/useOurTailTalesStore";
import { shouldAutoClaim } from "@/components/auth/auto-claim";
import { useSessionEmail } from "@/components/auth/useSessionEmail";
import { useIsAuthenticated } from "@/hooks/useIsAuthenticated";
import { holdScreenAwake } from "@/hooks/screen-wake-lock";
import { authConfigured, createAuthBrowserClient } from "@/lib/supabase/auth-browser";
import { customerMessage } from "@/lib/customer-message";
import { useShallow } from "zustand/react/shallow";

/*
 * The PDF renderer, and the two flows built on it, are loaded when they are
 * first needed. Together they are about a megabyte of script (the PDF library
 * and the font engine), and the editor used to download all of it before
 * anything could be seen.
 */
const loadSamplePdf = () => import("@/lib/book/sample-pdf");
const loadClaim = () => import("@/lib/drafts/claim");
const loadPrepare = () => import("@/lib/order/prepare");

/** How long after leaving for checkout the finish page stops saying "preparing". */
const CHECKOUT_SETTLE_MS = 8_000;


/** Chapters written at once. Keeps the AI endpoint from being hammered. */
const STORY_CONCURRENCY = 2;

/**
 * How long one chapter may take before we give up on it.
 *
 * `generateChapterStory` accepts an `AbortSignal` and nothing ever passed
 * one, so a request that never answered never failed either: the progress bar
 * stopped where it was and the screen waited for the rest of somebody's life
 * indefinitely. Generously above what the route itself allows, so this only
 * catches a request that is genuinely lost rather than one that is slow.
 */
const STORY_TIMEOUT_MS = 90_000;

/** The profile look is worth waiting a little for, not a lot. */
const PROFILE_TIMEOUT_MS = 25_000;

/**
 * The breath taken before the chapters that failed are tried once more.
 *
 * Most failures are the writer being briefly busy or a phone dropping a
 * request; a second go a few seconds later gets most of them, and nobody has
 * to find a button for it. Once only: past that it is an outage, and the
 * customer is told so rather than kept waiting on a loop.
 */
const STORY_RETRY_DELAY_MS = 5_000;

/** How long a downloaded file's link is kept for the browser to finish with it. */
const DOWNLOAD_URL_LIFETIME_MS = 60_000;

const BOOK_ELSEWHERE_NOTICE =
  "This book is open in another tab or window, so changes made here are not being saved. Carry on in the other one, or close it and reload this page.";

/** How a teaser send ended: whether the server said it went, and to whom. */
type TeaserOutcome = {
  sent: boolean;
  /** The address it went to, lower-cased, or null when there was none. */
  to: string | null;
  /** The server's own words when it did not go. */
  message?: string;
};

/** Where the book is: still being edited, or being looked at before ordering. */
export type FunnelStep = "edit" | "finish";

/** The address the book already in memory was restored for, or null. */
let hydratedFor: string | null = null;

const LEADS_KEY = "ott.leadsCaptured";

/**
 * Records an address as a lead: once per address, wherever it was given.
 *
 * The landing page used to do this the moment somebody typed their address
 * there. It no longer asks, so the address now first arrives inside this
 * flow — on the assembling screen, in the email dialog, or in the link — and
 * every one of those has to keep the lead list whole. Remembered for the tab
 * session as well as in memory, so a reload does not count somebody twice.
 */
const leadsCaptured = new Set<string>();
function captureLead(
  email: string,
  source: string,
  details: { petName?: string; chapterCount?: number; photoCount?: number } = {},
): void {
  const key = email.trim().toLowerCase();
  if (!key || !isLikelyEmail(key)) return;
  let seen: string[] = [];
  try {
    const raw = window.sessionStorage.getItem(LEADS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    seen = Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    // Storage refused. Memory alone still stops a double count in this page.
  }
  if (leadsCaptured.has(key) || seen.includes(key)) return;
  leadsCaptured.add(key);
  try {
    window.sessionStorage.setItem(LEADS_KEY, JSON.stringify([...seen, key].slice(-20)));
  } catch {
    // As above.
  }
  identifyLead(email.trim());
  track("lead_captured", { source });
  // Not awaited: a slow or failed save must never hold up making the book.
  void fetch("/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), ...details }),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Whether this tab has already counted a look at the create flow.
 *
 * Finishing a book is a client-side navigation to another route, which mounts
 * a second `Funnel`. Without this, going to the price list and back counted
 * as two more people arriving at the editor.
 */
let viewTracked = false;

/**
 * A save to the account that has been asked for and not yet announced.
 *
 * The save itself is tracked in the store (`claim`), which both mounts of
 * this component read: the editor and the finish step. This only covers the
 * moment before that, while a book that has never been saved locally is
 * given an id, so two callers cannot both start one.
 */
let claimStarting = false;

const CLAIM_SAVING_NOTICE = "Saving the whole book to your library…";
const CLAIM_FAILED_NOTICE =
  "Your book is open, but saving it to your library did not work. It is still here in this browser. Try reloading.";

export function Funnel({
  embedded = false,
  step = "edit",
  videoMemoriesEnabled = false,
}: {
  embedded?: boolean;
  step?: FunnelStep;
  /**
   * The server-side `VIDEO_MEMORIES_ENABLED` flag, read by the page that
   * renders this. Off means videos are treated as absent everywhere below.
   */
  videoMemoriesEnabled?: boolean;
}) {
  const router = useRouter();
  // Only what this component renders from, compared field by field. It used
  // to subscribe to the whole store, so every progress tick while photographs
  // were read and both "saving" flips of every autosave re-rendered the whole
  // editor beneath it.
  const store = useOurTailTalesStore(
    useShallow((state) => ({
      meta: state.meta,
      chapters: state.chapters,
      pages: state.pages,
      customCover: state.customCover,
      photos: state.photos,
      albumVideos: state.albumVideos,
      leadEmail: state.leadEmail,
      bookExpiresAt: state.bookExpiresAt,
      bookUrl: state.bookUrl,
      funnelState: state.funnelState,
      localDraftId: state.localDraftId,
      claimedAt: state.claimedAt,
      claim: state.claim,
      claimAttemptedFor: state.claimAttemptedFor,
      // Actions. Their identity never changes.
      startProcessing: state.startProcessing,
      addProcessedPhotos: state.addProcessedPhotos,
      noteFailures: state.noteFailures,
      failProcessing: state.failProcessing,
      addAlbumVideos: state.addAlbumVideos,
      advanceProcessing: state.advanceProcessing,
      setProgressPhase: state.setProgressPhase,
      finishProcessing: state.finishProcessing,
      addPhotosToPage: state.addPhotosToPage,
      reset: state.reset,
    })),
  );

  const searchParams = useSearchParams();
  const ingestion = useRef<Ingestion | null>(null);
  const [askEmail, setAskEmail] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Which address the album in memory was loaded for. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const isAuthenticated = useIsAuthenticated();
  const sessionEmail = useSessionEmail();

  // Supabase Auth with no keys in this environment means there is nothing to
  // sign in to, and a wall nobody can climb is worse than no wall.
  const unlocked = isAuthenticated || !authConfigured();

  useEffect(() => {
    if (viewTracked) return;
    viewTracked = true;
    track("create_page_viewed");
  }, []);

  /**
   * Loads the book for whichever address the visitor arrived as.
   *
   * Keyed on the address rather than run once on mount, because the landing
   * page navigates here client side: a second address submitted there changes
   * the query string without remounting anything, and this component used to
   * never look again. The book already in memory stayed on screen, so a
   * different person saw the previous person's pet.
   */
  //
  // Only a real-looking address is taken from the link. `?email=garbage`
  // used to be stored as the address the book would be sent to, and since
  // there then was one, the "Email me my book" button never appeared.
  const rawEmail = searchParams.get("email")?.trim() || null;
  const emailParam = rawEmail && isLikelyEmail(rawEmail) ? rawEmail : null;
  // One particular book of this address's, when the browser holds more than
  // one. Without it the book worked on last is opened.
  const bookParam = searchParams.get("book")?.trim() || null;
  const emailKey = identityOf(emailParam, bookParam);
  // Derived rather than set: the moment the address changes this is false
  // again, without an effect having to remember to say so. `hydratedFor`
  // outlives the component, so a book restored on the editor route is ready
  // on the first render of the one after it.
  const localReady = loadedFor === emailKey || hydratedFor === emailKey;

  useEffect(() => {
    // Already in memory for this person, and `localReady` says so without
    // waiting. Restoring again would read the whole album back off disk over
    // edits the autosave has not written yet — which is exactly what
    // finishing a book does, since that is a client-side navigation to
    // another route and so a second mount of this component.
    if (hydratedFor === emailKey) return;

    let current = true;
    void useOurTailTalesStore
      .getState()
      .restoreLocalBook(emailParam, bookParam)
      .finally(() => {
        hydratedFor = emailKey;
        if (!current) return;
        // A restored book keeps the address it was saved under; a fresh one
        // takes the address that asked for it.
        const state = useOurTailTalesStore.getState();
        if (emailParam && !state.leadEmail) {
          state.setLeadEmail(emailParam);
          captureLead(emailParam, "link");
        }
        setLoadedFor(emailKey);
        openFromLibrary.current();
      });
    return () => {
      current = false;
    };
  }, [emailParam, bookParam, emailKey]);

  // The address in the URL is what a reload restores the book by. Somebody
  // who arrived with none and gave their address inside the editor had their
  // book saved under that address while the URL still named nobody, so a
  // reload opened an empty editor. The URL is brought into line here, and
  // `hydratedFor` is moved with it so the change is not mistaken for a
  // different person arriving, which would read the old copy back off disk
  // over what is on screen.
  const pathname = usePathname();
  const givenEmail = store.leadEmail?.trim() || null;
  const leadEmailNow = givenEmail;
  useEffect(() => {
    if (embedded || !localReady || !givenEmail) return;
    if (givenEmail === emailParam) return;
    if (!isLikelyEmail(givenEmail)) return;
    hydratedFor = identityOf(givenEmail, bookParam);
    router.replace(pathFor(pathname, givenEmail, bookParam), {
      scroll: false,
    });
  }, [embedded, emailParam, bookParam, givenEmail, localReady, pathname, router]);

  /**
   * A new book that starts in the design the visitor came for: the search
   * pages link here as `?design=meadow` (and `&species=cat`). See
   * `lib/book/startPreset` for the whole story.
   *
   * Read on arrival and kept for the visit, because the book it is for does
   * not exist yet: the restore above may still be running, and may open a
   * book the visitor already had. A link to one particular book (`?book=`) is
   * a book being resumed, so nothing is kept for it. The words are taken off
   * the address either way, as `view` is, so a reload does not ask again.
   */
  const presetInLink = hasStartPresetParams(searchParams);
  useEffect(() => {
    if (embedded || !presetInLink) return;
    const preset = parseStartPreset(searchParams);
    if (preset && !bookParam) stashStartPreset(preset);
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete(DESIGN_PARAM);
    rest.delete(SPECIES_PARAM);
    const search = rest.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }, [embedded, presetInLink, searchParams, bookParam, pathname, router]);

  // Applied once, the first time the editor holds a new, empty book: pinned as
  // the owner's own pick, exactly as if it had been chosen in the picker, so
  // the book's suggestion never replaces it. A restored book has photographs
  // or an id, so it is never this; the preset waits for "Start over" instead.
  const newBookOnScreen = localReady && isNewBook(store);
  useEffect(() => {
    if (embedded || !newBookOnScreen) return;
    const preset = takeStartPreset();
    if (!preset) return;
    const state = useOurTailTalesStore.getState();
    const patch = presetPatch(state.meta, preset);
    if (!patch) return;
    if (patch.themeId) state.setTheme(patch.themeId);
    if (patch.species) state.setMeta({ species: patch.species });
  }, [embedded, newBookOnScreen]);

  /**
   * A book opened from the library (`?view=book`): shown as it was first
   * revealed, with the editor and the order button under it, rather than
   * dropped straight into the editor.
   *
   * The library lists every book the account has saved, from any device, but
   * the photographs live only in the browser that made the book. When this
   * one does not hold it, the restore above has found nothing (or another of
   * its books), and the saved copy's own page is the way to read it here.
   * The `view` is taken off the address either way, so a reload opens the
   * editor as it always has.
   */
  //
  // Run the moment the restore above finishes (and straight away when the
  // book was already in memory), not from an effect watching `localReady`.
  const viewParam = searchParams.get("view");
  const openFromLibrary = useRef(() => {});
  openFromLibrary.current = () => {
    if (embedded || viewParam !== "book" || !bookParam) return;
    const state = useOurTailTalesStore.getState();
    if (state.localDraftId !== bookParam || state.pages.length === 0) {
      // Not found under the address in the link. If this device holds it
      // under another one, it is opened under that; otherwise the saved
      // copy's page says where it is. Full navigations both: a client-side
      // one can be overtaken by the address being brought into line with the
      // signed-in email (above), which left the visitor on an empty start
      // page instead.
      const asked = emailParam?.trim().toLowerCase() ?? null;
      void localBookEmail(bookParam)
        .catch(() => undefined)
        .then((filedUnder) => {
          if (filedUnder !== undefined && filedUnder !== asked) {
            window.location.replace(pathFor(pathname, filedUnder, bookParam) + "&view=book");
          } else {
            window.location.replace(`/book/${encodeURIComponent(bookParam)}?elsewhere=1`);
          }
        });
      return;
    }
    state.revisitBook();
    track("library_book_opened", { pages: state.pages.length + 2 });
    router.replace(pathFor(pathname, emailParam, bookParam), { scroll: false });
  };
  const viewAsked = viewParam === "book";
  useEffect(() => {
    // Already in memory, so the restore above did not run.
    if (viewAsked && hydratedFor === emailKey) openFromLibrary.current();
  }, [viewAsked, emailKey]);

  // Autosave: anything the customer types or picks — pet name, cover style,
  // chapter text, photo order, a custom cover upload — lands in
  // the local draft a moment after they stop editing, and the header's save
  // indicator flips to "saving" for that moment. Skips the very first render
  // after restore, since that's a read, not an edit.
  // Which identity the autosave has already seen. A plain boolean was set
  // once for the life of the tab, so after a second restore the "this is a
  // read, not an edit" skip stopped working and every arrival wrote the whole
  // album back out again.
  const autosaveHydrated = useRef<string | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Writes the draft and says what actually happened.
   *
   * This used to swallow every rejection and then flip the pill to "Saved"
   * regardless. A hundred-photo album plus a whole-book PDF rewritten on
   * every pause is exactly the shape that makes a browser refuse, so the one
   * case the indicator existed for was the one it lied about: the customer
   * read "Saved", closed the tab, and the book was gone.
   */
  const save = useCallback(async (previewPdf?: Blob): Promise<boolean> => {
    try {
      const result = await persistLocalDraft(
        useOurTailTalesStore.getState(),
        previewPdf,
      );
      useOurTailTalesStore.getState().setSaveStatus("saved");
      if (result && result.missingPhotos > 0) {
        captureClientException(
          new Error(`Saved without ${result.missingPhotos} photo(s).`),
        );
      }
      return true;
    } catch (error) {
      useOurTailTalesStore.getState().setSaveStatus("error");
      // Expected, and already said on screen: another tab has this book.
      if (!(error instanceof BookOpenElsewhereError)) captureClientException(error);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!localReady) return;
    if (autosaveHydrated.current !== emailKey) {
      autosaveHydrated.current = emailKey;
      return;
    }
    useOurTailTalesStore.getState().setSaveStatus("saving");
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = null;
      void save();
    }, 800);
    // No cleanup that clears the timer: the next run of this effect replaces
    // it, which is the debounce, and leaving the page is handled below.
    // The album belongs in here as much as the text does. Without it, adding
    // photos or capturing an address did not re-key the draft until some
    // unrelated edit happened to come along.
  }, [
    localReady,
    emailKey,
    save,
    store.meta,
    store.chapters,
    store.pages,
    store.customCover,
    store.photos,
    store.albumVideos,
    store.leadEmail,
    store.bookExpiresAt,
  ]);

  // Leaving the editor inside the debounce window — finishing the book,
  // following a link, the back button — saves now rather than never. The
  // cleanup that ran on the way out used to clear the pending save instead,
  // so the last edit before any navigation was thrown away.
  useEffect(
    () => () => {
      if (!autosaveTimer.current) return;
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
      void save();
    },
    [save],
  );

  // An edit followed by a close inside the debounce window was simply lost,
  // with the pill still reading "Saved". `visibilitychange` is the one that
  // actually fires when a phone browser is dismissed; `beforeunload` does not.
  useEffect(() => {
    const flush = (): void => {
      if (!autosaveTimer.current) return;
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
      void save();
    };
    const onHide = (): void => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [save]);

  const handleFiles = useCallback(
    (
      files: File[],
      target?: { chapterId: string; pageIndex: number },
      options?: { rebuild?: boolean },
    ) => {
      const media = partitionMedia(files);
      const images = media.images;
      // With Video Memories off a video has nowhere to go, so it is left out
      // here, at the one place every upload path passes through.
      const videos = videoMemoriesEnabled ? media.videos : [];
      // Files that were neither, in a drop or a pick that had some photos in
      // it too. They used to vanish without a word.
      const leftOut = files.length - media.images.length - media.videos.length;
      if (images.length === 0 && videos.length === 0) {
        // Dropping a folder of PDFs or raw files used to do nothing at all,
        // silently, which looks exactly like a broken page.
        if (files.length > 0) {
          setNotice(
            videoMemoriesEnabled
              ? "Those files are not photos or videos, so there was nothing to add."
              : "Those files are not photos, so there was nothing to add.",
          );
        }
        return;
      }
      // Everything worth saying about this batch, said once at the end along
      // with whatever reading it turned up.
      const said: string[] = [];
      if (!videoMemoriesEnabled && media.videos.length > 0) {
        said.push(
          media.videos.length === 1
            ? "We could not use 1 video. Only photos go in the book."
            : `We could not use ${media.videos.length} videos. Only photos go in the book.`,
        );
      }
      const leftOutNote = describeLeftOut(leftOut, videoMemoriesEnabled);
      if (leftOutNote) said.push(leftOutNote);
      if (said.length > 0) setNotice(said.join(" "));

      // Only while the book is sitting still.
      //
      // Two separate failures live here. A second batch started while the
      // first is still being read overwrote the running ingestion without
      // cancelling it, and whichever finished first declared the album ready,
      // so chapters were built from half of it and never rebuilt. And a drop
      // during writing is worse: finishing the batch sets the state back to
      // `album_ready` while chapters are still being written, which reopens
      // the generation step and pays for the unwritten chapters a second
      // time. The drop zone covers the waiting screen, so this is one
      // mis-aimed file away at any point in the wait.
      const busy = useOurTailTalesStore.getState().funnelState;
      if (busy !== "idle" && busy !== "album_ready" && busy !== "editing") {
        setNotice(
          busy === "ai_generating"
            ? "We are still writing the chapters. Add more photos once the book opens."
            : "Still reading the last batch. Try again in a moment.",
        );
        return;
      }

      track("album_selected", { count: images.length + videos.length });
      store.startProcessing(images.length + videos.length);
      track("album_processing_started", {
        count: images.length + videos.length,
      });
      // How long an album actually takes to read, on the machines customers
      // actually have. Reading four thousand photographs is the difference
      // between this product working and not, and until this was measured the
      // only evidence was somebody saying it felt slow.
      const readingFrom = Date.now();

      // What arrived, when these files were chosen for one page rather than
      // for the album at large.
      const arrived: string[] = [];
      // What could not be opened at all, so the customer is told which and
      // why. It used to be a number in the progress state that nothing read.
      const unreadable: File[] = [];

      const photosDone = new Promise<void>((resolve) => {
        if (images.length === 0) {
          resolve();
          return;
        }
        ingestion.current = startIngestion(images, {
          onBatch: (batch) => {
            store.addProcessedPhotos(batch);
            if (target) {
              // A picture too small to print is not put on a page; it stays in
              // the album, where it can still be looked at and chosen.
              for (const photo of batch) if (photo.usable) arrived.push(photo.id);
            }
          },
          onFailures: (count, failed) => {
            store.noteFailures(count);
            unreadable.push(...failed);
          },
          onDone: resolve,
          onError: (message) => {
            store.failProcessing(message);
            resolve();
          },
        });
      });

      const videosDone = (async () => {
        for (const file of videos) {
          const id = newId();
          try {
            const preview = await makeVideoPreview(id, file);
            store.addAlbumVideos([{ id, fileName: file.name, ...preview }]);
            store.advanceProcessing();
          } catch {
            store.noteFailures(1);
          }
        }
      })();

      void Promise.all([photosDone, videosDone]).then(() => {
        store.setProgressPhase("deduplicating");
        store.finishProcessing();

        // The owner asked for the whole book again, with these in it, and
        // agreed to lose their edits for it. Only once the new photographs
        // are safely in: a read that failed leaves the book they have alone,
        // rather than trading it for one made without the photos it was for.
        if (options?.rebuild && !useOurTailTalesStore.getState().processingError) {
          recordRebuild(useOurTailTalesStore.getState().localDraftId);
          useOurTailTalesStore.getState().rebuildBook();
          track("book_rebuilt", {
            added: images.length + videos.length,
            photos: useOurTailTalesStore.getState().photos.length,
          });
        }

        // Chosen while looking at a page, so that is where they go — and the
        // editor turns to whichever page the last of them landed on, which is
        // a new one when the page they were meant for was already full.
        if (target && arrived.length > 0) {
          store.addPhotosToPage(target.chapterId, target.pageIndex, arrived);
        } else if (
          target &&
          // Not when none of them could be opened: that is said below, and
          // "too small to print" would be untrue.
          (images.length === 0 || unreadable.length < images.length)
        ) {
          said.push(
            images.length > 0
              ? "Those pictures are too small to print, so they were kept in the album rather than put on the page."
              : videoMemoriesEnabled
                ? "Only photos can go on a page. Videos are added in the Videos tab."
                : "Only photos can go on a page.",
          );
        }
        const unreadableNote = describeUnreadable(unreadable);
        if (unreadableNote) said.push(unreadableNote);
        if (said.length > 0) setNotice(said.join(" "));

        useOurTailTalesStore.getState().setSaveStatus("saving");
        void save().then((ok) => {
          if (!ok) {
            setNotice(
              "This browser could not save the album for later. Keep this tab open while creating your book.",
            );
          }
        });
        const seconds = Math.round((Date.now() - readingFrom) / 100) / 10;
        const read = images.length + videos.length;
        track("album_processing_completed", {
          count: read,
          seconds,
          per_photo_ms: read > 0 ? Math.round((seconds * 1000) / read) : 0,
        });
      });
    },
    [store, save, videoMemoriesEnabled],
  );

  /** Set while chapters are being written, so the customer can stop it. */
  const storyRun = useRef<AbortController | null>(null);
  /**
   * A chapter failed while the page was hidden.
   *
   * iOS suspends a page whose screen locks or whose tab is put away, and kills
   * whatever it had in flight, so a chapter that fails then failed because
   * nobody was looking. Those are written again the moment the page is back.
   */
  const failedWhileHidden = useRef(false);

  /**
   * Writes the chapters named, two at a time.
   *
   * `run` is the customer's Stop. It used to be listened to with an abort
   * listener added per chapter, which never fires on a signal that has
   * already been aborted, and the loop took the next chapter without asking:
   * pressing "Stop and open what is written" stopped the chapter in flight
   * and then carried on writing every other one before opening anything.
   * Now the loop asks before each chapter and before each request, and on a
   * stop every chapter not yet started is marked as stopped — which can be
   * written again later — rather than left saying it is being written.
   */
  const runStories = useCallback(async (chapterIds: string[], run?: AbortSignal) => {
    const state = useOurTailTalesStore.getState();
    const photoMap = photoMapOf(state.photos);
    const context = {
      petName: state.meta.petName,
      birthYear: state.meta.birthYear,
      deathYear: state.meta.deathYear,
      species: state.meta.species,
      stillHere: state.meta.stillHere,
      notes: state.meta.notes,
      profile: state.meta.petProfile,
    };

    const queue = [...chapterIds];
    const stopTheRest = (): void => {
      const actions = useOurTailTalesStore.getState();
      for (const chapterId of queue.splice(0)) {
        actions.setChapterAiStatus(chapterId, "error", STORY_STOPPED_MESSAGE);
      }
    };

    const worker = async (): Promise<void> => {
      for (;;) {
        if (run?.aborted) {
          stopTheRest();
          return;
        }
        const chapterId = queue.shift();
        if (!chapterId) return;

        const chapter = useOurTailTalesStore
          .getState()
          .chapters.find((entry) => entry.id === chapterId);
        if (!chapter) continue;

        const actions = useOurTailTalesStore.getState();
        actions.setChapterAiStatus(chapterId, "pending");

        // One deadline per chapter, plus whatever the customer decides.
        const chapterAbort = new AbortController();
        const timer = setTimeout(
          () => chapterAbort.abort(),
          STORY_TIMEOUT_MS,
        );
        const stopAll = (): void => chapterAbort.abort();
        if (run?.aborted) chapterAbort.abort();
        else run?.addEventListener("abort", stopAll, { once: true });

        try {
          if (chapterAbort.signal.aborted) throw new Error("Stopped.");
          const { story, places, spotlightIds } = await generateChapterStory(
            chapter,
            photoMap,
            context,
            chapterAbort.signal,
            {
              chapterNumber: chapter.index + 1,
              chapterCount: useOurTailTalesStore.getState().chapters.length,
            },
            // Read fresh, right before the request goes out, so a chapter
            // that finished writing moments ago is already on the list —
            // the two workers running alongside each other mean this can
            // never be complete, but it catches the common case: most
            // repeats are between chapters that did not run at the exact
            // same moment.
            usedPhrasesSoFar(chapterId),
          );
          // Kept even if Stop was pressed while it arrived: it is written,
          // and throwing it away to honour a stop would only cost the
          // customer a chapter they have already waited for.
          actions.setChapterPlaces(chapterId, places);
          // Read again now that it is written: the chapter being written
          // alongside this one may have finished in the meantime, and neither
          // could see the other's lines. Whichever finishes second gives up
          // the captions the book already has; its title is left alone.
          actions.applyChapterStory(
            chapterId,
            withoutUsedCaptions(story, usedPhrasesSoFar(chapterId).captions),
            spotlightIds,
          );
        } catch (error) {
          const stopped = run?.aborted === true;
          if (!stopped && document.visibilityState === "hidden") {
            failedWhileHidden.current = true;
          }
          actions.setChapterAiStatus(
            chapterId,
            "error",
            stopped
              ? STORY_STOPPED_MESSAGE
              : chapterAbort.signal.aborted
                ? "This chapter took too long to write. Try it again."
                : customerMessage(
                    error,
                    "This chapter could not be written. Try it again.",
                  ),
          );
        } finally {
          clearTimeout(timer);
          run?.removeEventListener("abort", stopAll);
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(STORY_CONCURRENCY, queue.length) }, worker),
    );
  }, []);

  /**
   * One teaser at a time: the reload check and a fresh book can race.
   *
   * The second caller used to be turned away with nothing — `undefined`, which
   * the email dialog read as success — so somebody who typed their address
   * while the first send was still going was told "On its way" and nothing
   * ever went to them. A second caller now waits for the first, and sends
   * again if the first did not reach the address it is asking for.
   */
  const teaserRun = useRef<Promise<TeaserOutcome> | null>(null);
  const deliverTeaser = useCallback(async (): Promise<TeaserOutcome> => {
    for (;;) {
      const running = teaserRun.current;
      if (!running) break;
      const outcome = await running.catch(() => null);
      if (teaserRun.current === running) teaserRun.current = null;
      const wanted = normalizedEmail(useOurTailTalesStore.getState().leadEmail);
      if (outcome?.sent && outcome.to === wanted) return outcome;
      if (outcome && !wanted) return outcome;
    }
    if (useOurTailTalesStore.getState().pages.length === 0) {
      return { sent: false, to: null };
    }
    const run = deliverTeaserOnce();
    teaserRun.current = run;
    try {
      return await run;
    } finally {
      if (teaserRun.current === run) teaserRun.current = null;
    }
  }, []);

  /**
   * The customer would rather have the book with its gaps than wait for the
   * missing chapters. Which book that was said for, so a different book does
   * not inherit the choice.
   */
  const [keptAsIsFor, setKeptAsIsFor] = useState<string | null>(null);
  const keptAsIs = useRef<string | null>(null);
  useEffect(() => {
    keptAsIs.current = keptAsIsFor;
  }, [keptAsIsFor]);

  /**
   * Whether the emailed copy may go out on its own.
   *
   * Only for a book with words in every chapter, or one the customer has said
   * to send as it is. An AI outage used to produce a book of empty chapters
   * and mail the first ten of them straight to the customer's inbox, which
   * is the one copy of it they keep.
   */
  const teaserMayGo = useCallback((): boolean => {
    const state = useOurTailTalesStore.getState();
    if (bookIsWritten(state.chapters)) return true;
    return (
      storyProgress(state.chapters).written > 0 &&
      keptAsIs.current !== null &&
      keptAsIs.current === state.localDraftId
    );
  }, []);

  /**
   * The expiry banner must be on every preview, including one reopened after
   * a reload. A book saved before the browser kept the expiry has none, so
   * ask the server once; a book that was never banked at all (the upload
   * failed, or the tab closed first) is banked now, which starts its clock.
   */
  const expiryChecked = useRef<string | null>(null);
  useEffect(() => {
    if (!localReady || expiryChecked.current === emailKey) return;
    expiryChecked.current = emailKey;

    const state = useOurTailTalesStore.getState();
    if (state.bookExpiresAt || state.pages.length === 0) return;
    if (state.funnelState !== "editing") return;

    const draft = loadStoredDraft(state.leadEmail);
    void (async () => {
      if (draft) {
        const response = await fetch("/api/drafts/status", {
          headers: draftHeaders(draft.draftId, draft.secret),
        });
        const data = (await response.json().catch(() => ({}))) as {
          banked?: boolean;
          expiresAt?: string | null;
        };
        if (!response.ok) return;
        if (data.expiresAt) {
          useOurTailTalesStore
            .getState()
            .setBookExpiresAt(new Date(data.expiresAt));
          return;
        }
        // Banked with no expiry: bought, or kept by an account. Nothing
        // is running out.
        if (data.banked) return;
      }
      // Not a book with gaps in it. It goes once they are written, or once
      // the customer says to send it as it is.
      if (!teaserMayGo()) return;
      await deliverTeaser();
    })().catch((error: unknown) => captureClientException(error));
  }, [localReady, emailKey, deliverTeaser, teaserMayGo]);

  const handleCreateStory = useCallback(async () => {
    // One writing run at a time. The retry button, the step effect and the
    // page coming back into view can all ask for one.
    if (storyRun.current) return;
    const state = useOurTailTalesStore.getState();

    // Only what is still unwritten. A draft picked up after a reload or a
    // failed chapter comes back with most of the book already written, and
    // rewriting those would both pay for them twice and throw away anything
    // the customer had already changed.
    const pending = state.chapters
      .filter((chapter) => chapter.aiStatus !== "done")
      .map((chapter) => chapter.id);
    const firstWrite =
      pending.length === state.chapters.length && state.chapters.length > 0;

    const run = new AbortController();
    storyRun.current = run;
    failedWhileHidden.current = false;
    state.beginStoryGeneration();
    const letScreenSleep = holdScreenAwake();
    try {
      await lookAtThePet(run.signal);
      // The cover is shown from here on, so the book's look is settled now
      // and kept: the look at the pet usually settled it as it landed; this
      // is for one that failed, timed out or was not needed. The chapters
      // written next can only offer another look, never switch to one.
      useOurTailTalesStore.getState().settleTheme();
      await runStories(pending, run.signal);

      // One more go at what failed, after a breath, and only while somebody
      // can see the page: a retry fired into a suspended phone fails for the
      // same reason the first try did.
      const failed = retryableChapterIds();
      if (failed.length > 0 && !run.signal.aborted) {
        await pause(STORY_RETRY_DELAY_MS, run.signal);
        await untilVisible(run.signal);
        if (!run.signal.aborted) await runStories(failed, run.signal);
      }
    } finally {
      letScreenSleep();
      if (storyRun.current === run) storyRun.current = null;
    }

    useOurTailTalesStore.getState().finishStoryGeneration();
    const completed = useOurTailTalesStore.getState();
    const story = storyProgress(completed.chapters);
    track("story_generated", {
      chapters: story.total,
      written: story.written,
      missing: story.missing,
    });

    completed.setSaveStatus("saving");
    const saved = await save();

    // Not one chapter written. There is no book: nothing is counted as
    // made, banked, or mailed, and the screen says what happened and offers
    // to try again (`StoryNotWritten`).
    if (story.written === 0) {
      track("free_book_generation_failed", {
        chapters: story.total,
        stopped: story.stopped,
      });
      return;
    }

    // The top of the book → order funnel: counted once, when a book is first
    // written, not again for a chapter retried later.
    if (firstWrite) {
      track("book_created", {
        chapters: completed.chapters.length,
        photos: completed.photos.length,
        missing: story.missing,
      });
    }

    if (!saved) {
      setNotice(
        "This browser could not save the finished book. Keep this tab open to read it.",
      );
    }

    // Once per book, and only a book with its words in it. A retry that
    // fills the last gap sends it then; until then the notice on the book
    // offers to send it as it is.
    if (!completed.bookUrl && teaserMayGo()) {
      void deliverTeaser().catch((error: unknown) =>
        captureClientException(error),
      );
    }
  }, [runStories, deliverTeaser, save, teaserMayGo]);

  /** Writes one chapter again, from the editor's chapter panel. */
  const regenerateChapter = useCallback(
    async (chapterId: string) => {
      await runStories([chapterId]);
      const state = useOurTailTalesStore.getState();
      // That was the last gap. The emailed copy was waiting for it.
      if (!state.bookUrl && bookIsWritten(state.chapters)) {
        void deliverTeaser().catch((error: unknown) =>
          captureClientException(error),
        );
      }
    },
    [runStories, deliverTeaser],
  );

  /** "Keep the book as it is": send it now, gaps and all. */
  const keepBookAsIs = useCallback(() => {
    const state = useOurTailTalesStore.getState();
    setKeptAsIsFor(state.localDraftId);
    keptAsIs.current = state.localDraftId;
    void deliverTeaser().catch((error: unknown) => captureClientException(error));
  }, [deliverTeaser]);

  // Back from a locked screen or another app: whatever failed while nobody
  // was looking is written now. Only those — a chapter that failed in plain
  // view failed for another reason, and keeps its button.
  useEffect(() => {
    const onVisible = (): void => {
      if (document.visibilityState !== "visible") return;
      if (!failedWhileHidden.current || storyRun.current) return;
      if (useOurTailTalesStore.getState().funnelState !== "editing") return;
      if (retryableChapterIds().length === 0) return;
      failedWhileHidden.current = false;
      void handleCreateStory();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [handleCreateStory]);

  /**
   * Stop writing and open whatever is finished.
   *
   * The wait had no exit at all: no cancel, and the only retry lived behind a
   * button on a screen you could not reach from here. A hung request was
   * therefore a dead end at the most expensive moment in the funnel. Stopping
   * marks the rest as stopped rather than losing them, and every one of them
   * can be written again from the notice on the book.
   */
  const stopStory = useCallback(() => {
    storyRun.current?.abort();
  }, []);

  /**
   * Renders the whole book, keeps it in the local draft and banks it, so the
   * emailed link and a later PDF purchase both resolve to a complete file.
   *
   * Shared by the first save to the account and every later refresh of the
   * library copy. `"abandoned"` when the book on screen stopped being this
   * one partway through; null when banking failed.
   */
  const renderAndBank = useCallback(
    async (draftId: string): Promise<BankedBook | null | "abandoned"> => {
      const state = useOurTailTalesStore.getState();

      // Everything below is slow, and the customer is free to start over or
      // open another address while it runs. Re-reading the store afterwards
      // and trusting it used to save an empty or different book and mark the
      // new one as kept. So the book is named once, here, and nothing is
      // written unless the book on screen is still that one.
      const stillThisBook = (): boolean => {
        const now = useOurTailTalesStore.getState();
        return (
          now.localDraftId === draftId &&
          getLocalDraftId() === draftId &&
          now.pages.length > 0
        );
      };
      if (!stillThisBook()) return "abandoned";

      const pdf = await (await loadSamplePdf()).renderCleanBookPdf({
        pages: state.pages,
        chapters: state.chapters,
        meta: state.meta,
        photos: photoMapOf(state.photos),
      });
      if (!stillThisBook()) return "abandoned";

      // Best effort, deliberately. This is a local cache of the rendered book,
      // and it now rejects when the browser refuses the write. Awaited bare, a
      // full disk aborted this function before the book was banked, so the
      // emailed link never resolved and the PDF could not be sold: a cache
      // failure took out the sale.
      await save(pdf);
      if (!stillThisBook()) return "abandoned";

      const banked = await bankBook({
        pdf,
        petName: state.meta.petName,
        chapterCount: state.chapterCount,
        kind: "full",
        email: state.leadEmail,
      }).catch((error: unknown) => {
        captureClientException(error);
        return null;
      });
      if (!stillThisBook()) return "abandoned";
      if (banked) useOurTailTalesStore.getState().setBookUrl(banked.url);
      return banked;
    },
    [save],
  );

  /**
   * Writes the book as it now stands into the account's library, and records
   * that this version is the one the library has (`lib/books/library-sync`).
   */
  const writeLibraryCopy = useCallback(
    async (draftId: string, banked: BankedBook): Promise<void> => {
      const saved = useOurTailTalesStore.getState();
      const book = { meta: saved.meta, chapters: saved.chapters, pages: saved.pages };
      await saveBookProject({ ...book, photos: saved.photos }, banked);
      writeSyncedFingerprint(draftId, bookFingerprint(book));
    },
    [],
  );

  /**
   * What the account actually buys.
   *
   * The whole book is rendered and banked (`renderAndBank`) — banking has to
   * happen before anyone can buy the clean PDF, the checkout route refuses
   * until it has — and written into their library.
   */
  const claimBook = useCallback(
    async (draftId: string): Promise<ClaimOutcome> => {
      const banked = await renderAndBank(draftId);
      if (banked === "abandoned") return "abandoned";
      // The library copy is made on the server from the banked book, so a
      // book that did not bank has nothing to put in the library yet. It is
      // tried again when it is next opened signed in, and only once more:
      // see `exhaustedPartialClaims`.
      if (!banked) return "partial";

      await writeLibraryCopy(draftId, banked);
      track("free_book_saved", { chapters: useOurTailTalesStore.getState().chapterCount });
      if (useOurTailTalesStore.getState().localDraftId !== draftId) return "abandoned";

      useOurTailTalesStore.getState().setClaimedAt(new Date().toISOString());
      await save();
      return "claimed";
    },
    [renderAndBank, writeLibraryCopy, save],
  );

  /**
   * Saves the book on screen to the account, once.
   *
   * Asked for from two places: the sign-in dialog the moment it succeeds, and
   * the effect below for anyone who arrives already signed in. Whichever comes
   * second finds the first already running and leaves it to it.
   *
   * What is happening is kept in the store, not here. Every page is readable
   * the instant the session exists; rendering and banking the whole book
   * takes longer and happens behind them, usually across the move from the
   * editor to the finish step, which is a second mount of this component. A
   * failure reported to the first mount's state was never seen.
   */
  const runClaim = useCallback((): void => {
    const start = useOurTailTalesStore.getState();
    if (start.pages.length === 0 || start.claimedAt) return;
    if (claimStarting || start.claim?.phase === "saving") return;
    claimStarting = true;

    void (async () => {
      let draftId: string | null = null;
      let outcome: ClaimOutcome = "failed";
      try {
        // A book that has never been written to this browser has no id yet,
        // and the id is what the save is recorded against. One local save
        // gives it one. With an id already there, nothing is awaited before
        // the store is told, so a second caller cannot slip in between.
        if (!useOurTailTalesStore.getState().localDraftId) await save();
        draftId = useOurTailTalesStore.getState().localDraftId;
        if (!draftId) throw new Error("The book has no local draft to save.");

        useOurTailTalesStore.getState().beginClaim(draftId);
        claimStarting = false;
        outcome = await claimBook(draftId);
      } catch (error) {
        captureClientException(error);
        outcome = "failed";
      }
      claimStarting = false;
      if (draftId) {
        useOurTailTalesStore.getState().endClaim(draftId, outcome);
      } else {
        // Never got as far as the store. This mount is all there is to tell.
        setNotice(CLAIM_FAILED_NOTICE);
      }
    })();
  }, [claimBook, save]);

  // Signed in or up from inside the book with no address on it yet — the
  // landing page no longer asks — so the account's address becomes the book's,
  // and it counts as the lead it is.
  useEffect(() => {
    if (!localReady || !sessionEmail || leadEmailNow) return;
    useOurTailTalesStore.getState().setLeadEmail(sessionEmail);
    captureLead(sessionEmail, "account");
  }, [localReady, sessionEmail, leadEmailNow]);

  const handleAuthenticated = useCallback(() => {
    setAuthOpen(false);
    // They signed in from this book, on purpose, so it is saved to the
    // account they chose even if the book was made under another address.
    runClaim();
  }, [runClaim]);

  /**
   * A session and a finished book that was never saved to it: save it now.
   *
   * Saving used to happen only in the callback of the sign-in dialog. Anyone
   * who signed in somewhere else (the page the welcome email links to, a
   * confirmation link, a password reset) arrived here signed in with their
   * book on screen and nothing ever kept it, so it still expired.
   *
   * It reacts to the book, not only to arriving: a book made while already
   * signed in reaches the editor long after this first ran. And it is once
   * per book, by the book's own id, so a second book made after starting
   * over is saved as well. `shouldAutoClaim` has the rest of the rules,
   * including whose book it has to be.
   *
   * With no local book there is nothing to save and the normal start shows:
   * that is what another device looks like, since photos never leave the
   * browser that made the book.
   */
  const {
    funnelState,
    leadEmail,
    localDraftId,
    claimedAt,
    claim,
    claimAttemptedFor,
  } = store;
  const pageCount = store.pages.length;

  /**
   * Finishes a PDF copy that a checkout left unsaved.
   *
   * `handleCheckout` leaves a note in this browser when it starts saving the
   * clean PDF for a hardcover and takes it away when the save lands. A note
   * still here when the book is opened again means that save was cut off, and
   * this browser is the only place it can be redone. Once per page load. The
   * order page unlocks the file the next time it is opened.
   */
  /**
   * Coming back from checkout.
   *
   * A successful checkout leaves the store saying "exporting" and moves to
   * another page. The store outlives the page, so the Back button brought the
   * customer to a finish page whose button said "Preparing your book…" for
   * good. On arrival, an export nobody in this component started is over.
   */
  /**
   * Keeps the library copy of a book already saved to the account in step
   * with the book (`lib/books/library-sync`).
   *
   * Only while the book sits open in the editor, signed in: not while it is
   * being written, made again or ordered, each of which ends back here and
   * is sent then. The send itself is the first save's render and bank,
   * without the parts that only happen once.
   */
  const bookContent = useMemo(
    () => ({ meta: store.meta, chapters: store.chapters, pages: store.pages }),
    [store.meta, store.chapters, store.pages],
  );
  const librarySentAt = useRef<number | null>(null);
  const librarySending = useRef(false);
  const [libraryRetry, setLibraryRetry] = useState(0);
  useEffect(() => {
    if (!localReady || !isAuthenticated) return;
    if (!claimedAt || !localDraftId || funnelState !== "editing") return;
    if (bookContent.pages.length === 0) return;
    const bookId = localDraftId;
    const fingerprint = bookFingerprint(bookContent);
    const synced = readSyncedFingerprint(bookId);
    // Saved to the account before this browser kept a record: take the book
    // as it is now to be the library's, and send changes from here on.
    if (synced === null) {
      writeSyncedFingerprint(bookId, fingerprint);
      return;
    }
    const delay = nextSyncDelay({
      fingerprint,
      synced,
      lastSentAt: librarySentAt.current,
      now: Date.now(),
    });
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      if (librarySending.current) {
        setLibraryRetry((count) => count + 1);
        return;
      }
      librarySending.current = true;
      librarySentAt.current = Date.now();
      void (async () => {
        try {
          const banked = await renderAndBank(bookId);
          if (banked && banked !== "abandoned") {
            await writeLibraryCopy(bookId, banked);
            track("library_copy_synced", { chapters: useOurTailTalesStore.getState().chapterCount });
          }
        } catch (error) {
          captureClientException(error);
        } finally {
          librarySending.current = false;
          // Edits made while it was sending are sent next. A send that failed
          // with nothing changed waits for the next edit rather than retrying
          // on a timer for as long as the tab is open.
          const now = useOurTailTalesStore.getState();
          const changed =
            bookFingerprint({ meta: now.meta, chapters: now.chapters, pages: now.pages }) !== fingerprint;
          if (changed) setLibraryRetry((count) => count + 1);
        }
      })();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    localReady,
    isAuthenticated,
    claimedAt,
    localDraftId,
    funnelState,
    bookContent,
    libraryRetry,
    renderAndBank,
    writeLibraryCopy,
  ]);

  const checkoutRunning = useRef(false);
  useEffect(() => {
    if (!localReady || checkoutRunning.current) return;
    if (useOurTailTalesStore.getState().funnelState !== "exporting") return;
    useOurTailTalesStore.getState().setExporting(null);
    useOurTailTalesStore.getState().goToEditing();
  }, [localReady]);

  const pdfRetryStarted = useRef(false);
  useEffect(() => {
    if (!localReady || pdfRetryStarted.current) return;
    if (funnelState !== "editing" || pageCount === 0) return;
    const owedKey = leadEmail ?? "";
    if (!pdfIsOwed(owedKey)) return;
    pdfRetryStarted.current = true;
    void loadClaim()
            .then((claim) => claim.bankCleanBookForOrder())
            .then(
      () => clearPdfOwed(owedKey),
      (error: unknown) => captureClientException(error),
    );
  }, [localReady, funnelState, pageCount, leadEmail]);

  useEffect(() => {
    if (!localReady || !isAuthenticated) return;
    // A save for another book is still finishing. This runs again when it
    // ends, because `claim` changes.
    if (claim?.phase === "saving") return;
    if (
      !shouldAutoClaim({
        sessionEmail,
        leadEmail,
        funnelState,
        pageCount,
        draftId: localDraftId,
        claimedAt,
        attemptedFor: [...claimAttemptedFor, ...exhaustedPartialClaims()],
      })
    ) {
      return;
    }
    runClaim();
  }, [
    localReady,
    isAuthenticated,
    sessionEmail,
    leadEmail,
    funnelState,
    pageCount,
    localDraftId,
    claimedAt,
    claim,
    claimAttemptedFor,
    runClaim,
  ]);

  // Derived from the store rather than set as a notice: it shows on whichever
  // mount is on screen, only for the book it is about, and ending the save
  // cannot wipe an unrelated notice that arrived while it ran.
  const claimNotice =
    claim && claim.draftId === localDraftId
      ? claim.phase === "saving"
        ? CLAIM_SAVING_NOTICE
        : CLAIM_FAILED_NOTICE
      : null;

  const handleUnlock = useCallback(() => {
    if (unlocked) return;
    track("auth_gate_viewed");
    setAuthOpen(true);
  }, [unlocked]);

  /**
   * The download button. Signed out it hands over the free pages; signed in it
   * hands over the whole book. Same button, and what it produces matches
   * exactly what is readable on screen at the time.
   */
  const handleDownload = useCallback(async () => {
    const state = useOurTailTalesStore.getState();
    if (state.pages.length === 0) return;
    setDownloadingPdf(true);
    setNotice(null);
    try {
      const photos = photoMapOf(state.photos);
      const args = {
        pages: state.pages,
        chapters: state.chapters,
        meta: state.meta,
        photos,
      };
      const blob = unlocked
        ? await (await loadSamplePdf()).renderFullPreviewPdf(args)
        : await (await loadSamplePdf()).renderTeaserPdf({
            ...args,
            expiresAt: state.bookExpiresAt ?? previewExpiryFrom(),
          });

      downloadBlob(
        blob,
        unlocked
          ? previewFileName(state.meta.petName)
          : teaserFileName(state.meta.petName),
      );
      track("free_pdf_downloaded", {
        chapters: state.chapterCount,
        whole: unlocked,
      });
    } catch (error) {
      captureClientException(error);
      setNotice("Your PDF could not be prepared. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  }, [unlocked]);

  /** Someone reached the book without ever giving us an address. */
  const handleEmailSubmit = useCallback(
    async (email: string): Promise<SampleDelivery> => {
      const state = useOurTailTalesStore.getState();
      state.setLeadEmail(email);
      captureLead(email, "email_dialog", {
        petName: state.meta.petName,
        chapterCount: state.chapterCount,
        photoCount: state.photos.length,
      });

      // Whether there was a book to send. Before the book is written there
      // is nothing to mail yet; the address is kept and the pages go out by
      // themselves once it is, and the dialog says that and not "on its way".
      // A book whose chapters all failed is not written either.
      const now = useOurTailTalesStore.getState();
      if (now.pages.length === 0 || storyProgress(now.chapters).written === 0) {
        return { status: "later" } satisfies SampleDelivery;
      }
      // Asked for by name, so a book with a chapter still missing goes as it
      // is: that is the customer's choice to make, and they just made it.
      if (!bookIsWritten(now.chapters)) {
        setKeptAsIsFor(now.localDraftId);
        keptAsIs.current = now.localDraftId;
      }
      try {
        const outcome = await deliverTeaser();
        return outcome.sent
          ? ({ status: "sent" } satisfies SampleDelivery)
          : ({ status: "failed", message: outcome.message } satisfies SampleDelivery);
      } catch (error) {
        captureClientException(error);
        return {
          status: "failed",
          message: customerMessage(error, "Your book is still here, on this screen."),
        } satisfies SampleDelivery;
      }
    },
    [deliverTeaser],
  );

  /** What checking the print files found, while it is on screen. */
  const [printCheck, setPrintCheck] = useState<PrintCheckState | null>(null);
  /** The answer the checkout is waiting for, while the soft-pages question is open. */
  const softPagesAnswer = useRef<((choice: "continue" | "back") => void) | null>(null);

  const askAboutSoftPages = useCallback(
    (pages: number[]): Promise<"continue" | "back"> =>
      new Promise((resolve) => {
        softPagesAnswer.current = resolve;
        setPrintCheck({ kind: "soft", pages });
      }),
    [],
  );

  /** The same question, about pages the owner rearranged by hand or words that do not fit. */
  const askAboutEditedPages = useCallback(
    (findings: LayoutFinding[]): Promise<"continue" | "back"> =>
      new Promise((resolve) => {
        softPagesAnswer.current = resolve;
        setPrintCheck({
          kind: "layout",
          pages: findings.map((finding) => finding.pageNumber),
          messages: findings.map((finding) => finding.problem.message),
        });
      }),
    [],
  );

  const answerPrintCheck = useCallback((choice: "continue" | "back") => {
    setPrintCheck(null);
    const answer = softPagesAnswer.current;
    softPagesAnswer.current = null;
    answer?.(choice);
  }, []);

  /** Back to the book, with the order button ready again. */
  const endCheckout = useCallback(() => {
    useOurTailTalesStore.getState().setExporting(null);
    useOurTailTalesStore.getState().goToEditing();
    checkoutRunning.current = false;
  }, []);

  const handleCheckout = useCallback(async () => {
    setNotice(null);
    checkoutRunning.current = true;
    const state = useOurTailTalesStore.getState();

    // A chapter with no words yet, by the AI or by the customer, would print
    // as photographs under "Chapter 3". Said before anything is rendered,
    // with the pages to go to; `prepareOrder` holds the same line.
    const unwritten = unwrittenChapters(state.chapters, state.pages);
    if (unwritten) {
      endCheckout();
      setPrintCheck({ kind: "problem", message: unwritten.message, pages: unwritten.pages });
      return;
    }

    // The print files take minutes to render on a phone, longer than most
    // screens stay on untouched. A locked screen suspends the page and the
    // render with it, so the order never reaches checkout.
    const letScreenSleep = holdScreenAwake();

    // With Video Memories off, anything a draft still holds is treated as
    // absent: no readiness gate, no codes in the print file, and no call to
    // `/api/orders/freeze`, which `prepareOrder` only makes for placements.
    const placements = videoMemoriesEnabled ? state.placements : [];

    try {
      if (placements.length > 0 && (!state.draftId || !state.draftSecret)) {
        throw new Error(
          "Your Video Memories could not be saved. Please try again.",
        );
      }
      if (!placedMemoriesReadyForCheckout(placements, state.videoAssets)) {
        throw new Error(
          "Every placed Video Memory must be ready before checkout. Unused videos can keep preparing.",
        );
      }

      // Every page looked at again through the same layer that prints it,
      // before the minute-long render: on pages the owner rearranged by hand,
      // words moved over a photograph or a sticker over words; on any page,
      // words too long to fit, which would print cut short. Theirs to decide.
      const edited = editedLayoutFindings({
        meta: state.meta,
        chapters: state.chapters,
        pages: state.pages,
        photos: photoMapOf(state.photos),
      });
      if (edited.length > 0) {
        const choice = await askAboutEditedPages(edited);
        if (choice !== "continue") {
          endCheckout();
          return;
        }
      }

      // The clean PDF comes with the hardcover. It is banked onto the draft
      // this order is tied to, and whichever of the payment webhook and the
      // order page sees it first unlocks it.
      //
      // The draft is settled first, because the order has to name the same
      // one the bank writes to. The bank itself then runs after the print
      // files rather than beside them: each one renders the whole book, and
      // two whole-book renders at once is twice the photographs decoded at
      // once, which is what made an iPhone reload the tab halfway through
      // checkout. It finishes behind the checkout pages, which are the same
      // tab; a payment page that redirects to a bank would cut it off, but
      // the address and shipping steps come first. If it has not finished,
      // or it failed, this browser remembers that the PDF is owed and the
      // editor finishes the job the next time the book is opened here. A
      // failure costs the PDF copy for now, never the printed book.
      let draftId = state.draftId;
      let draftSecret = state.draftSecret;
      let bankable = false;
      const owedKey = state.leadEmail ?? "";

      // The print files: usually made already, or nearly, while the buy
      // sheet was open; otherwise begun now, while the draft is settled
      // below. `prepareOrder` waits for these same files.
      const prepare = await loadPrepare();
      const printInput = {
        meta: state.meta,
        chapters: state.chapters,
        pages: state.pages,
        chapterCount: state.chapterCount,
        photos: photoMapOf(state.photos),
        placements,
        customCover: state.customCover,
      };
      const onStatus = (message: string) => state.setExporting(message);
      state.setExporting("Setting up your order…");
      void prepare.printFilesFor(printInput, onStatus).catch(() => {
        // Reported by `prepareOrder`, which waits for the same files.
      });

      if (placements.length === 0) {
        try {
          // The button goes busy before the first wait, so a second tap
          // cannot start a second order.
          state.setExporting("Setting up your order…");
          const draft = await ensureDraftForBook(state.leadEmail, {
            petName: state.meta.petName,
            chapterCount: state.chapterCount,
          });
          draftId = draft.draftId;
          draftSecret = draft.secret;
          bankable = true;
        } catch (draftError) {
          captureClientException(draftError);
        }
      }

      let prepared: Awaited<ReturnType<typeof prepare.prepareOrder>>;
      try {
        prepared = await prepare.prepareOrder({
          ...printInput,
          email: state.leadEmail,
          draftId,
          draftSecret,
          onStatus,
        });
      } catch (error) {
        // Found before anything was ordered: a photograph this browser no
        // longer has, a font that would not embed. The customer is shown
        // which pages and can go straight to them, rather than reading a
        // sentence about a print file and being left to find them.
        if (error instanceof prepare.PrintFileProblem) {
          endCheckout();
          setPrintCheck({ kind: "problem", message: error.message, pages: error.pages });
          return;
        }
        throw error;
      }

      // Pages that will print, only not as sharply as they should. Said
      // before anybody pays rather than discovered when the book arrives,
      // and theirs to decide: it is a warning, not a wall.
      const softPages = prepared.lowResPages ?? [];
      if (softPages.length > 0) {
        const choice = await askAboutSoftPages(softPages);
        if (choice !== "continue") {
          endCheckout();
          return;
        }
      }
      const { orderId, orderToken } = prepared;

      if (bankable) {
        // Not waited for. It renders the whole book again, and the customer
        // used to sit through up to twenty seconds of it before the address
        // form; it finishes behind the checkout pages instead, which keep
        // this tab and its memory. Until it has, the PDF is marked as owed.
        // After the print files are stored, so it never takes their share
        // of a slow connection.
        markPdfOwed(owedKey);
        void prepared.uploaded
          .catch(() => {})
          .then(loadClaim)
          .then((claim) => claim.bankCleanBookForOrder())
          .then(
            () => clearPdfOwed(owedKey),
            (bankError: unknown) => captureClientException(bankError),
          );
      }

      track("checkout_started", { chapters: state.chapterCount });
      router.push(
        `/checkout?order=${orderId}&t=${encodeURIComponent(orderToken)}`,
      );
      // The store outlives this page. Once the move to checkout has had time
      // to happen, the export is over, wherever the customer is by then.
      window.setTimeout(() => {
        checkoutRunning.current = false;
        const later = useOurTailTalesStore.getState();
        if (later.funnelState === "exporting") {
          later.setExporting(null);
          later.goToEditing();
        }
      }, CHECKOUT_SETTLE_MS);
    } catch (error) {
      captureClientException(error);
      useOurTailTalesStore.getState().setExporting(null);
      useOurTailTalesStore.getState().goToEditing();
      setNotice(
        customerMessage(
          error,
          "Your book could not be prepared for printing. Check your connection and try again.",
        ),
      );
      checkoutRunning.current = false;
    } finally {
      letScreenSleep();
    }
  }, [router, videoMemoriesEnabled, askAboutSoftPages, askAboutEditedPages, endCheckout]);

  // A failed confirmation link lands back here with ?authError=. Derived
  // rather than stored: the parameter was previously set by the auth callback
  // and read by nothing, so a broken link looked exactly like a working one.
  const authErrorNotice = searchParams.get("authError")
    ? "That sign-in link did not work. It may have already been used or expired. You can sign in again from your book."
    : null;

  /**
   * Whichever address this page was asked for follows the customer between
   * the two steps, so the editor and the price list read the same book.
   */
  const withEmail = useCallback(
    (path: string): string => pathFor(path, emailParam, bookParam),
    [emailParam, bookParam],
  );

  /**
   * Takes the customer to a page the print check named.
   *
   * Print pages count the cover as 0 and the interior from 1, which is the
   * book's own `pageNumber`. Checkout starts from the finish step, so this is
   * a move back to the editor, which turns to the page when it opens.
   */
  const goToPrintPage = useCallback(
    (printPage: number) => {
      answerPrintCheck("back");
      const state = useOurTailTalesStore.getState();
      const page =
        printPage > 0
          ? state.pages.find((entry) => entry.pageNumber === printPage)
          : undefined;
      state.revealPage(page?.id ?? null);
      if (step === "finish") router.push(withEmail("/create"));
    },
    [answerPrintCheck, router, step, withEmail],
  );

  const goFinish = useCallback(() => {
    const state = useOurTailTalesStore.getState();
    track("book_finished", {
      chapters: state.chapterCount,
      price: bookSpec(state.chapterCount).price,
    });
    // The teaser banked its draft id/secret to storage the moment the story
    // was written, but that never reaches this session's live state on its
    // own — only a page load re-reads storage. Without this, the clean-PDF
    // button on the finish screen is missing until the customer refreshes.
    // Read again every time, not only when missing: saving a second book in a
    // browser whose stored draft was a bought one starts a new draft, and the
    // PDF button must point at that one, not the book already paid for.
    useOurTailTalesStore.getState().hydrateDraft();
    router.push(withEmail("/create/finish"));
  }, [router, withEmail]);

  /**
   * Nothing to finish.
   *
   * Somebody who types the address, reloads after starting over, or follows a
   * stale link lands on a price list for a book that does not exist. There is
   * exactly one thing they can do next, so it is done for them rather than
   * shown to them as an empty screen.
   */
  const nothingToFinish = step === "finish" && localReady && store.pages.length === 0;
  useEffect(() => {
    if (!nothingToFinish) return;
    router.replace(withEmail("/create"));
  }, [nothingToFinish, router, withEmail]);

  /**
   * Another tab already has this book open, and is the one writing it.
   * Kept for the book it is about, so opening another book clears it.
   */
  const [elsewhereFor, setElsewhereFor] = useState<string | null>(null);
  useEffect(
    () =>
      onBookOwnershipChange((bookId, status) => {
        setElsewhereFor((current) =>
          status === "elsewhere" ? bookId : current === bookId ? null : current,
        );
      }),
    [],
  );
  const bookElsewhere =
    Boolean(localDraftId) &&
    (elsewhereFor === localDraftId || bookOwnership(localDraftId) === "elsewhere");

  /**
   * The book that brought them here is somewhere else.
   *
   * Two ways to know: this browser holds server credentials for the address
   * but no book to go with them (it made one, and the photographs have since
   * been cleared away), or the account has books in its library and none of
   * them is here. The second is the emailed link opened on another device,
   * which used to land on an empty editor as if the book had never existed.
   */
  const [startedFresh, setStartedFresh] = useState(false);
  const emptyHere =
    localReady &&
    !embedded &&
    !startedFresh &&
    store.photos.length === 0 &&
    store.funnelState === "idle";
  // Read from this browser's own storage, so it can be known on the spot.
  const leftBehind = useMemo(
    () => (emptyHere && emailParam ? loadAddressDraft(emailParam) !== null : false),
    [emptyHere, emailParam],
  );
  /** The account's latest book, asked once per signed-in visit. */
  const [libraryBook, setLibraryBook] = useState<
    { petName: string | null } | null | undefined
  >(undefined);
  const askLibrary = emptyHere && !leftBehind && isAuthenticated && libraryBook === undefined;
  useEffect(() => {
    if (!askLibrary) return;
    let current = true;
    void (async () => {
      try {
        const { data } = await createAuthBrowserClient()
          .from("book_projects")
          .select("pet_name")
          .order("updated_at", { ascending: false })
          .limit(1);
        const latest = (data as { pet_name: string | null }[] | null)?.[0];
        if (current) setLibraryBook(latest ? { petName: latest.pet_name } : null);
      } catch {
        // Not knowing is not worth a message.
        if (current) setLibraryBook(null);
      }
    })();
    return () => {
      current = false;
    };
  }, [askLibrary]);
  const elsewhereBook = !emptyHere
    ? null
    : leftBehind
      ? { petName: null }
      : isAuthenticated
        ? (libraryBook ?? null)
        : null;

  /**
   * The address on this book already has another book on this device.
   *
   * Asked whenever the book on screen and its address change, and answered
   * once per pair for the length of the visit: "keep this new one" is not
   * asked again until the next one.
   */
  const hasAlbum = store.photos.length > 0 || store.pages.length > 0;
  const offerFor =
    localReady && !embedded && givenEmail && isLikelyEmail(givenEmail)
      ? `${normalizedEmail(givenEmail)}|${localDraftId ?? ""}|${hasAlbum}`
      : null;
  const [offerFound, setOfferFound] = useState<{
    key: string;
    book: OtherLocalBook | null;
    /** Another book for this address is on this device, offered or not. */
    exists: boolean;
  } | null>(null);
  useEffect(() => {
    if (!offerFor || !givenEmail) return;
    let current = true;
    void findOtherLocalBook(givenEmail, localDraftId)
      .then((found) => {
        if (!current) return;
        setOfferFound({
          key: offerFor,
          book:
            found && !offerDismissed(found.localDraftId, localDraftId) ? found : null,
          exists: Boolean(found),
        });
      })
      .catch(() => {
        // Storage would not say. Nothing is offered, and nothing is lost.
      });
    return () => {
      current = false;
    };
  }, [offerFor, givenEmail, localDraftId]);
  // Asked before a book is made, never over one: once this book has pages
  // the customer has chosen it, and both books are kept either way.
  const otherBook =
    offerFor && offerFound?.key === offerFor && store.pages.length === 0
      ? offerFound.book
      : null;
  const otherBookHere = Boolean(offerFor && offerFound?.key === offerFor && offerFound.exists);

  const openOtherBook = useCallback(
    (book: OtherLocalBook) => {
      // Whatever is pending for the book on screen is written before it goes:
      // it stays on this device under its own id.
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
        autosaveTimer.current = null;
      }
      void save().finally(() => {
        setOfferFound(null);
        router.push(pathFor("/create", givenEmail, book.localDraftId));
      });
    },
    [givenEmail, router, save],
  );

  const keepThisBook = useCallback(
    (book: OtherLocalBook) => {
      dismissOffer(book.localDraftId, localDraftId);
      setOfferFound((found) => (found ? { ...found, book: null } : found));
    },
    [localDraftId],
  );

  /**
   * The server draft the clean PDF is sold against, made on the first tap of
   * "Get the PDF" when the book has none yet. The buy sheet now follows the
   * reveal directly, which is usually before the emailed copy has banked one.
   */
  const prepareDraft = useCallback(async (): Promise<{ draftId: string; secret: string } | null> => {
    const state = useOurTailTalesStore.getState();
    state.hydrateDraft();
    const known = useOurTailTalesStore.getState();
    if (known.draftId && known.draftSecret) {
      return { draftId: known.draftId, secret: known.draftSecret };
    }
    try {
      const draft = await ensureDraftForBook(state.leadEmail, {
        petName: state.meta.petName,
        chapterCount: state.chapterCount,
      });
      useOurTailTalesStore.getState().setDraft(draft.draftId, draft.secret);
      return { draftId: draft.draftId, secret: draft.secret };
    } catch (error) {
      captureClientException(error);
      return null;
    }
  }, []);

  /**
   * The longer book, chosen on the buy sheet. The store re-groups the album
   * and keeps every chapter that did not change; the flow then sees chapters
   * with nothing in them and writes exactly those, on the same assembling
   * screen as the first time, and comes back to the buy sheet when done.
   */
  const extendBook = useCallback(
    (chapters: number) => {
      const state = useOurTailTalesStore.getState();
      const from = state.chapters.length;
      state.extendBook(chapters);
      track("book_size_confirmed", {
        chapters,
        price: bookSpec(chapters).price,
        from,
      });
      if (step === "finish") router.push(withEmail("/create"));
      window.scrollTo({ top: 0 });
    },
    [router, step, withEmail],
  );

  /** The address, given on the assembling screen in case they step away. */
  const rememberEmail = useCallback((email: string) => {
    const state = useOurTailTalesStore.getState();
    state.setLeadEmail(email);
    captureLead(email, "assembling", {
      petName: state.meta.petName,
      chapterCount: state.chapterCount,
      photoCount: state.photos.length,
    });
  }, []);

  const storyState = storyProgress(store.chapters);
  // While the emailed copy is waiting on missing chapters, the customer can
  // say to send it as it is. Once it has gone there is nothing to hold.
  const canKeepAsIs =
    storyState.missing > 0 &&
    storyState.written > 0 &&
    !store.bookUrl &&
    keptAsIsFor !== localDraftId;

  const stage = !localReady || nothingToFinish ? (
    <div className="flex min-h-[calc(100dvh-5rem)] items-center justify-center">
      <span
        className="size-10 animate-spin rounded-full border-[3px] border-periwinkle/25 border-t-periwinkle"
        role="status"
        aria-label="Restoring your book"
      />
    </div>
  ) : (
    <BookFlow
      onFiles={handleFiles}
      onStartOver={() => {
        ingestion.current?.cancel();
        store.reset();
      }}
      onCreateStory={() => void handleCreateStory()}
      onStopStory={stopStory}
      onRetryStory={() => void handleCreateStory()}
      onKeepBook={canKeepAsIs ? keepBookAsIs : null}
      onRegenerate={(chapterId) => void regenerateChapter(chapterId)}
      onUnlock={handleUnlock}
      onDownload={() => void handleDownload()}
      onCheckout={() => void handleCheckout()}
      finishing={step === "finish"}
      onFinish={goFinish}
      onKeepEditing={() => router.push(withEmail("/create"))}
      unlocked={unlocked}
      downloading={downloadingPdf}
      prepareDraft={prepareDraft}
      onExtend={extendBook}
      onEmail={rememberEmail}
      notice={
        (bookElsewhere ? BOOK_ELSEWHERE_NOTICE : null) ??
        notice ??
        claimNotice ??
        authErrorNotice
      }
    />
  );

  // Above the book, where they are the first thing read.
  const banners = (
    <>
      {elsewhereBook && !otherBook && !otherBookHere && store.pages.length === 0 ? (
        <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8">
          <BookOnAnotherDevice
            petName={elsewhereBook.petName}
            signedIn={isAuthenticated}
            onStartNew={() => setStartedFresh(true)}
          />
        </div>
      ) : null}
      {otherBook && givenEmail ? (
        <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8">
          <OtherBookOffer
            email={givenEmail}
            petName={otherBook.petName}
            onOpen={() => openOtherBook(otherBook)}
            onKeep={() => keepThisBook(otherBook)}
          />
        </div>
      ) : null}
    </>
  );

  return (
    <VideoMemoriesFlagProvider enabled={videoMemoriesEnabled}>
      {embedded ? (
        <section
          id="create-free-book"
          aria-label="Create your free pet story"
          className="w-full scroll-mt-4"
        >
          {banners}
          {stage}
        </section>
      ) : (
        <main id="create-free-book" className="w-full flex-1 pb-0">
          <div className="brand-atmosphere py-5">
            <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8">
              <SiteHeader
                status={
                  // Only while someone can actually edit the book. A
                  // signed-out reader of the free preview has nothing to
                  // save, so "Saved" meant nothing to them.
                  unlocked &&
                  (store.funnelState === "editing" ||
                    store.funnelState === "exporting") ? (
                    <SaveStatusIndicator />
                  ) : null
                }
                right={
                  store.leadEmail ? null : (
                    <button
                      type="button"
                      onClick={() => setAskEmail(true)}
                      className="rounded-full border border-page-line bg-white px-4 py-2 text-sm font-semibold text-page-ink shadow-sm hover:border-periwinkle"
                    >
                      <span className="sm:hidden">Email it to me</span>
                      <span className="hidden sm:inline">Email me my book</span>
                    </button>
                  )
                }
              />
            </div>
          </div>
          {banners}
          {stage}
        </main>
      )}

      {authOpen && (
        <AuthGate
          initialEmail={store.leadEmail}
          onClose={() => setAuthOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {printCheck && (
        <PrintCheck
          check={printCheck}
          onGoToPage={goToPrintPage}
          onContinue={() => answerPrintCheck("continue")}
          onClose={() => answerPrintCheck("back")}
        />
      )}

      {askEmail && (
        <EmailSampleModal
          onClose={() => setAskEmail(false)}
          onSubmit={handleEmailSubmit}
          initialEmail={store.leadEmail}
        />
      )}
    </VideoMemoriesFlagProvider>
  );
}

/**
 * Renders the free ten pages, banks them, and mails them.
 *
 * Everything here is best effort and none of it is awaited by the customer:
 * the book is already on their screen by the time this runs, so a failed
 * upload costs them the email copy, not the book. The email exists for the
 * person who closes the tab — it is the way back in, not the way through.
 */
/**
 * One look at the pet before the chapters are written: what they look like
 * and wear (so every chapter describes the same dog) and the book's colors.
 * Best effort and time-boxed — without it the chapters are still written and
 * the book keeps its classic colors.
 */
async function lookAtThePet(stop: AbortSignal): Promise<void> {
  const state = useOurTailTalesStore.getState();
  if (state.meta.petProfile || stop.aborted) return;

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), PROFILE_TIMEOUT_MS);
  const onStop = (): void => timeout.abort();
  stop.addEventListener("abort", onStop);
  try {
    const look = await lookAtPet(
      { meta: state.meta, chapters: state.chapters, photos: state.photos },
      timeout.signal,
    );
    // The look also says which of the photographs it was shown makes the
    // best cover. The store takes it only if the owner has not chosen one —
    // the book always has *a* cover by now (the first chapter's opener), so
    // "nobody chose" is the store's own record, not an empty field.
    useOurTailTalesStore.getState().applyPetProfile(look.profile, look.sentPhotoIds);
  } catch (error) {
    if (!timeout.signal.aborted) captureClientException(error);
  } finally {
    clearTimeout(timer);
    stop.removeEventListener("abort", onStop);
  }
}

/**
 * The titles and page captions every other chapter has already settled on,
 * read live off the store rather than accumulated as the run goes — two
 * chapters are being written at once, and a snapshot taken when the run
 * started would miss whatever either of them has finished since.
 */
function usedPhrasesSoFar(excludingChapterId: string): {
  titles: string[];
  captions: string[];
} {
  const chapters = useOurTailTalesStore
    .getState()
    .chapters.filter((chapter) => chapter.id !== excludingChapterId && chapter.aiStatus === "done");
  return {
    titles: chapters.map((chapter) => chapter.title).filter((title) => title.trim()),
    captions: chapters
      .flatMap((chapter) => chapter.pagePlan ?? [])
      .map((page) => page.caption)
      .filter((caption): caption is string => Boolean(caption?.trim())),
  };
}

async function deliverTeaserOnce(): Promise<TeaserOutcome> {
  const state = useOurTailTalesStore.getState();
  if (state.pages.length === 0) return { sent: false, to: null };

  const teaser = summarizeTeaser(state.pages, state.chapters);
  const pdf = await (await loadSamplePdf()).renderTeaserPdf({
    pages: state.pages,
    chapters: state.chapters,
    meta: state.meta,
    photos: photoMapOf(state.photos),
    // The server starts the same clock when this lands, a moment from now.
    expiresAt: state.bookExpiresAt ?? previewExpiryFrom(),
  });

  const banked = await bankBook({
    pdf,
    petName: state.meta.petName,
    chapterCount: state.chapterCount,
    kind: "teaser",
    email: state.leadEmail,
  });
  useOurTailTalesStore.getState().setBookUrl(banked.url);
  useOurTailTalesStore
    .getState()
    .setBookExpiresAt(banked.expiresAt ? new Date(banked.expiresAt) : null);
  track("free_pdf_stored", { chapters: state.chapterCount });

  const email = useOurTailTalesStore.getState().leadEmail;
  const to = normalizedEmail(email);
  if (!email || !to) return { sent: false, to: null };

  const draft = loadStoredDraft(email);
  if (!draft) return { sent: false, to };

  const response = await fetch("/api/email/send-sample", {
    method: "POST",
    headers: {
      ...draftHeaders(draft.draftId, draft.secret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      petName: state.meta.petName,
      hiddenChapters: teaser.hiddenChapters,
      hiddenPages: teaser.hiddenPages,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    sent?: boolean;
    reason?: string;
    error?: string;
  };
  if (!response.ok || data.sent !== true) {
    captureClientException(
      new Error(data.error ?? data.reason ?? "The book email was not sent."),
    );
    // The server's sentence when it wrote one for the customer; a `reason`
    // is ours ("not configured"), and means nothing to them.
    return { sent: false, to, message: response.ok ? undefined : data.error };
  }
  track("teaser_email_sent", { chapters: state.chapterCount });
  return { sent: true, to };
}

/**
 * Hands a file to the browser to save.
 *
 * The link is let go of a minute later rather than straight after the
 * click. Safari on iOS opens the file asynchronously, after the click has
 * returned, and a link revoked in the same tick downloaded nothing at all —
 * the button spun, stopped, and no PDF appeared.
 */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

/** Chapters that failed for a reason worth trying again: not the ones the customer stopped. */
function retryableChapterIds(): string[] {
  return useOurTailTalesStore
    .getState()
    .chapters.filter(
      (chapter) =>
        chapter.aiStatus === "error" && chapter.aiError !== STORY_STOPPED_MESSAGE,
    )
    .map((chapter) => chapter.id);
}

/** Waits, unless the customer stops first. */
function pause(ms: number, stop: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (stop.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      stop.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    stop.addEventListener("abort", done, { once: true });
  });
}

/** Resolves once the page is in front of somebody again, or the customer stops. */
function untilVisible(stop: AbortSignal): Promise<void> {
  if (document.visibilityState === "visible" || stop.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      if (document.visibilityState !== "visible" && !stop.aborted) return;
      document.removeEventListener("visibilitychange", done);
      stop.removeEventListener("abort", done);
      resolve();
    };
    document.addEventListener("visibilitychange", done);
    stop.addEventListener("abort", done, { once: true });
  });
}

function normalizedEmail(email: string | null | undefined): string | null {
  return email?.trim().toLowerCase() || null;
}

/** Which book a mount of the editor is for: the address, and the book when one was named. */
function identityOf(email: string | null, bookId: string | null): string {
  return `${email ?? ""}#${bookId ?? ""}`;
}

/** A path on this flow that carries the address, and the book when one was named. */
function pathFor(path: string, email: string | null, bookId: string | null): string {
  const query = new URLSearchParams();
  if (email) query.set("email", email);
  if (bookId) query.set("book", bookId);
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

const OFFER_DISMISSED_KEY = "ott.otherBookKept";

function offerKey(otherId: string, thisId: string | null): string {
  return `${otherId}>${thisId ?? "new"}`;
}

/** "Keep this new one", remembered for the visit so it is not asked again. */
function offerDismissed(otherId: string, thisId: string | null): boolean {
  try {
    const raw = window.sessionStorage.getItem(OFFER_DISMISSED_KEY);
    const kept = raw ? (JSON.parse(raw) as unknown) : [];
    // "Keep this new one" is usually said before the new book has an id (it
    // gets one when its photos are saved), so a keep recorded for "new"
    // still counts once that book has its id.
    return (
      Array.isArray(kept) &&
      (kept.includes(offerKey(otherId, thisId)) || kept.includes(offerKey(otherId, null)))
    );
  } catch {
    return false;
  }
}

function dismissOffer(otherId: string, thisId: string | null): void {
  try {
    const raw = window.sessionStorage.getItem(OFFER_DISMISSED_KEY);
    const kept = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(kept) ? kept.filter((entry) => typeof entry === "string") : [];
    list.push(offerKey(otherId, thisId));
    window.sessionStorage.setItem(OFFER_DISMISSED_KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // Asked again next time, which is all this costs.
  }
}
