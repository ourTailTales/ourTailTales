import * as assetStore from "@/lib/photo/assetStore";
import { newId } from "@/lib/photo/id";
import { adoptLegacyDraft, setDraftBook } from "@/lib/video-memory/client";
import {
  clearCustomCoverFile,
  getCustomCoverFile,
  setCustomCoverFile,
} from "@/lib/book/customCoverStore";
import {
  getStoredVideoPreview,
  restoreVideoPreview,
} from "@/lib/photo/videoPreview";
import type { BookSnapshot, OurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, BookPage, Chapter, CustomCoverMeta } from "@/types/book";
import type { PhotoAsset, ProcessingProgressState } from "@/types/photo";

const DATABASE = "ourtailtales-local";
const STORE = "drafts";
/**
 * The photographs themselves, one record each.
 *
 * They used to sit inside the draft record, so every autosave, 800 ms after
 * any keystroke, wrote every original file in the album back to disk: hundreds
 * of megabytes for a caption edit, with the old copy held until the new one
 * committed. A photograph never changes once it is in the album, so it is now
 * written once, here, and the draft record carries only what does change.
 */
const PHOTO_STORE = "photos";
const PHOTO_INDEX = "draftKey";
/** The database layout. 2 added the photo store. */
const DATABASE_VERSION = 2;
/** The shape of a draft record. Unchanged: a record's photos may or may not carry their files. */
const VERSION = 1;

/** Pre-2026-09 records all lived under this one shared key. Migrated on first read. */
const LEGACY_ACTIVE_KEY = "active";
/** Bucket for a session with no known email yet — shared like an anonymous cart. */
const ANONYMOUS_KEY = "anon";
/** Every book's own record, since 2026-10. */
const BOOK_PREFIX = "book:";

/**
 * Which address a book belongs to, as the records name it.
 *
 * Until an email is known, work is filed under a single "anonymous" address
 * (the same trade-off as any pre-login cart), and it moves to the address the
 * moment one is captured. This used to be the record's key as well, which
 * gave each address exactly one book: a second book made under the same
 * address — "Create another book" opens a fresh editor, and typing the same
 * address into it is the obvious next step — was written straight over the
 * first, and the first book's photographs were deleted from the disk as
 * "taken out of the album". The address is now only how a book is looked up.
 */
function keyForEmail(email: string | null | undefined): string {
  const normalized = email?.trim().toLowerCase();
  return normalized ? `email:${normalized}` : ANONYMOUS_KEY;
}

/** A book's own record. Two books can share an address; never a key. */
export function keyForBook(localDraftId: string): string {
  return `${BOOK_PREFIX}${localDraftId}`;
}

/** A record still filed the old way, under its address. */
function isAddressKey(key: string): boolean {
  return key === ANONYMOUS_KEY || key.startsWith("email:");
}

/** The address an address-keyed record was filed under, or null for the anonymous one. */
function emailOfAddressKey(key: string): string | null {
  return key.startsWith("email:") ? key.slice("email:".length) : null;
}

/**
 * A photograph as the draft record names it. `file` and `thumbBlob` are only
 * present on records written before the photo store existed; those are read
 * as they are and moved across by the next save.
 */
type StoredPhoto = Omit<PhotoAsset, "thumbUrl"> & {
  file?: File;
  thumbBlob?: Blob;
};

/** One photograph's files, kept under the draft it belongs to. */
type StoredPhotoFile = {
  /** `photoFileKey(draftKey, id)`. */
  key: string;
  draftKey: string;
  id: string;
  /** Bytes when this browser would not store the file itself (`StoredBytes`). */
  file: File | StoredBytes;
  thumbBlob: Blob | StoredBytes;
};

function photoFileKey(draftKey: string, photoId: string): string {
  return `${draftKey}|${photoId}`;
}

type StoredVideo = {
  id: string;
  fileName: string;
  file: File | StoredBytes;
  posterBlob: Blob | StoredBytes;
};

type StoredCustomCover = CustomCoverMeta & { file: File | StoredBytes };

type StoredDraft = {
  /** `keyForBook(localDraftId)`, or an address key on a record not yet moved across. */
  key: string;
  version: 1;
  localDraftId: string;
  /**
   * Which address the book belongs to (`keyForEmail`), so the books under one
   * address can be found. Absent on a record still filed under its address,
   * where the key itself says.
   */
  emailKey?: string;
  /**
   * Which key this book's photographs are filed under in the photo store.
   * A book moved across from the old layout keeps its photographs exactly
   * where they were — rewriting hundreds of originals just to rename them
   * is the kind of write that fails on a full disk — so this can be its old
   * address key. Absent means the record's own key.
   */
  photoKey?: string;
  savedAt: number;
  funnelState: "album_ready" | "editing";
  progress: ProcessingProgressState;
  meta: BookMeta;
  chapterCount: number;
  chapters: Chapter[];
  pages: BookPage[];
  leadEmail: string | null;
  photos: StoredPhoto[];
  videos: StoredVideo[];
  customCover?: StoredCustomCover;
  previewPdf?: Blob | StoredBytes;
  /** The book as generated, so "reset to original" survives a reload. */
  originalBook?: BookSnapshot;
  /**
   * When the banked free preview expires, and its link. Kept here so the
   * expiry banner is still on screen after a reload — the upload that
   * returns them only runs once, when the story is first written.
   */
  bookExpiresAt?: string | null;
  bookUrl?: string | null;
  /** When the book was saved to an account. Absent until it has been. */
  claimedAt?: string | null;
};

export type LocalSaveResult = {
  localDraftId: string;
  /**
   * Photos whose binary was not in the asset store when this ran, and so are
   * not in the saved record. Their references are pruned on the way back out.
   */
  missingPhotos: number;
};

export type RestoredLocalDraft = Pick<
  StoredDraft,
  | "localDraftId"
  | "savedAt"
  | "funnelState"
  | "progress"
  | "meta"
  | "chapterCount"
  | "chapters"
  | "pages"
  | "leadEmail"
  | "bookExpiresAt"
  | "bookUrl"
  | "claimedAt"
> & {
  photos: PhotoAsset[];
  albumVideos: {
    id: string;
    fileName: string;
    posterUrl: string;
    previewUrl: string;
  }[];
  customCover: CustomCoverMeta | null;
  previewPdf?: Blob;
  originalBook: BookSnapshot | null;
  /** Photos the record referred to but did not contain. */
  missingPhotos: number;
};


/** The book on screen: its id, and where its photographs are filed. */
let activeDraftId: string | null = null;
let activePhotoKey: string | null = null;
/**
 * The address-keyed record the book on screen was read from, when it could
 * not be moved across to its own key. Its next save writes the book's own
 * record and removes this one, in the same transaction.
 */
let activeLegacyKey: string | null = null;
/** The address the last restore was asked for, to tell a new visitor from the same one. */
let activeEmailKey: string | null = null;
let activePreviewPdf: Blob | null = null;

/**
 * Which book this module is saving for, counted up every time that changes.
 *
 * A save takes its snapshot of the book when it is asked for and runs when the
 * queue reaches it. If a restore or a "start over" ran in between, the
 * snapshot is of a book that is no longer on screen, and writing it — under
 * whichever id is current by then — is how one book's content ended up in
 * another's record, or a deleted book came back. A save from an earlier
 * generation is dropped instead.
 */
let generation = 0;

/**
 * Told whenever a save gives the book on screen its id.
 *
 * The id is the book's identity everywhere else (it is `book_projects.id`),
 * and a book made in this tab only gets one at its first save, well after
 * anything that restored it has finished. The store listens here so that
 * moment is something a component can react to, rather than a value it has
 * to remember to come back and read.
 */
let draftIdListener: ((localDraftId: string | null) => void) | null = null;

export function onLocalDraftIdChange(
  listener: ((localDraftId: string | null) => void) | null,
): void {
  draftIdListener = listener;
}

/**
 * One queue for every read and write, because the pointers above are module
 * state and two callers can be in here at once.
 *
 * The landing page navigates client side, so submitting a second address, or
 * going back and forward between two of them, starts a second restore while
 * the first is still running. Interleaved, they could leave the store holding
 * one address's book while the pointer named the other's. Running them in
 * order makes the last one asked for the one that wins, which is what the
 * caller meant.
 */
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  // The queue must not inherit a rejection, or every later operation fails.
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/**
 * Points this module, and the server-draft credentials, at one book.
 *
 * The server draft is filed under the same id (`setDraftBook`), so a new book
 * is banked onto a draft of its own rather than onto whichever one this
 * address happened to have — which is how a second book used to replace the
 * first behind its emailed link.
 */
function setActive(localDraftId: string | null): void {
  if (activeDraftId && activeDraftId !== localDraftId) releaseBook(activeDraftId);
  activeDraftId = localDraftId;
  setDraftBook(localDraftId);
  if (localDraftId) void claimBook(localDraftId);
}

/* ---------------------------- one tab per book ---------------------------- */

/** Whether this tab may write a book, or another tab already is. */
export type BookOwnership = "mine" | "elsewhere";

/** Thrown by a save for a book another tab is writing. Nothing was written. */
export class BookOpenElsewhereError extends Error {
  constructor() {
    super(
      "This book is open in another tab or window, so changes made here are not being saved.",
    );
    this.name = "BookOpenElsewhereError";
  }
}

const ownership = new Map<string, Promise<BookOwnership>>();
const settledOwnership = new Map<string, BookOwnership>();
const releases = new Map<string, () => void>();
const ownershipListeners = new Set<(localDraftId: string, status: BookOwnership) => void>();

/**
 * Told when this tab finds a book it has open is being written by another.
 *
 * Two tabs on one book used to take turns overwriting it, and because a save
 * deletes from the disk every photograph that is not in its own tab's memory,
 * each tab's save deleted the photographs the other had just added. Only the
 * first tab to open a book writes it now, and the other is told so.
 */
export function onBookOwnershipChange(
  listener: (localDraftId: string, status: BookOwnership) => void,
): () => void {
  ownershipListeners.add(listener);
  return () => ownershipListeners.delete(listener);
}

/** What is already known about a book in this tab, without waiting. */
export function bookOwnership(localDraftId: string | null): BookOwnership | null {
  return localDraftId ? (settledOwnership.get(localDraftId) ?? null) : null;
}

function claimBook(localDraftId: string): Promise<BookOwnership> {
  const known = ownership.get(localDraftId);
  if (known) return known;
  const claim = acquireBook(localDraftId).then((status) => {
    // Released in the meantime: whatever was found no longer applies.
    if (ownership.get(localDraftId) !== claim) return status;
    settledOwnership.set(localDraftId, status);
    for (const listener of ownershipListeners) listener(localDraftId, status);
    return status;
  });
  ownership.set(localDraftId, claim);
  return claim;
}

function releaseBook(localDraftId: string): void {
  releases.get(localDraftId)?.();
  releases.delete(localDraftId);
  ownership.delete(localDraftId);
  settledOwnership.delete(localDraftId);
}

/**
 * Takes the book for this tab, if nobody else has it.
 *
 * A Web Lock where there is one: held for as long as the book is open here,
 * and let go by the browser the moment the tab closes or crashes, so it can
 * never be left stuck. Older Safari has no Web Locks, and asks the other
 * tabs instead over a BroadcastChannel. A browser with neither has only ever
 * had one way to behave, and keeps it.
 */
function acquireBook(localDraftId: string): Promise<BookOwnership> {
  const locks =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { locks?: LockManager }).locks
      : undefined;
  if (locks && typeof locks.request === "function") {
    return new Promise((resolve) => {
      locks
        .request(`ourtailtales-book:${localDraftId}`, { ifAvailable: true }, (lock) => {
          if (!lock) {
            resolve("elsewhere");
            return undefined;
          }
          resolve("mine");
          // Held until this tab moves to another book or goes away.
          return new Promise<void>((release) => {
            releases.set(localDraftId, release);
          });
        })
        .catch(() => resolve("mine"));
    });
  }
  return acquireByAsking(localDraftId);
}

const CHANNEL_NAME = "ourtailtales-books";
/** How long the other tabs have to say a book is theirs. */
const ASK_TIMEOUT_MS = 200;
let channel: BroadcastChannel | null = null;
const heldHere = new Set<string>();

function bookChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
    channel.addEventListener("message", (event: MessageEvent) => {
      const message = event.data as { type?: string; localDraftId?: string } | null;
      if (
        message?.type === "who-has" &&
        message.localDraftId &&
        heldHere.has(message.localDraftId)
      ) {
        channel?.postMessage({ type: "have", localDraftId: message.localDraftId });
      }
    });
  }
  return channel;
}

function acquireByAsking(localDraftId: string): Promise<BookOwnership> {
  const open = bookChannel();
  if (!open) return Promise.resolve("mine");
  return new Promise((resolve) => {
    const onReply = (event: MessageEvent): void => {
      const message = event.data as { type?: string; localDraftId?: string } | null;
      if (message?.type !== "have" || message.localDraftId !== localDraftId) return;
      cleanup();
      resolve("elsewhere");
    };
    const timer = setTimeout(() => {
      cleanup();
      heldHere.add(localDraftId);
      releases.set(localDraftId, () => heldHere.delete(localDraftId));
      resolve("mine");
    }, ASK_TIMEOUT_MS);
    const cleanup = (): void => {
      clearTimeout(timer);
      open.removeEventListener("message", onReply);
    };
    open.addEventListener("message", onReply);
    open.postMessage({ type: "who-has", localDraftId });
  });
}

/* ------------------------------ keeping it ------------------------------ */

let persistenceAsked = false;

/**
 * Asks the browser not to clear this site's storage on its own.
 *
 * The book exists only here until it is ordered or saved to an account, and
 * by default a browser short of space — or Safari, after a week without a
 * visit — may delete it without asking anybody. Once, when there is a book
 * worth keeping; the answer changes nothing else.
 */
function askToKeepStorage(): void {
  if (persistenceAsked) return;
  persistenceAsked = true;
  try {
    const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!storage || typeof storage.persist !== "function") return;
    void (async () => {
      const already =
        typeof storage.persisted === "function" ? await storage.persisted() : false;
      if (!already) await storage.persist();
    })().catch(() => undefined);
  } catch {
    // A browser that will not say is a browser that will not keep it, which
    // is where everybody was before this.
  }
}

async function withDatabase<T>(
  work: (database: IDBDatabase) => Promise<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await work(database);
  } finally {
    // Missing on the failure paths before, so a browser under storage
    // pressure — exactly when these fail — accumulated open connections.
    database.close();
  }
}

/**
 * Resolves when the data is actually on disk.
 *
 * A request's `onsuccess` fires while the transaction is still open; the
 * commit can still abort afterwards, and on quota pressure it does. Waiting
 * on the request alone is what let the interface say "Saved" over a write
 * that never landed.
 */
function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Local draft storage is full."));
    // The request that failed is the one that knows why. `transaction.error`
    // is still empty while its error event is passing through here, so
    // reading only that reported every refusal as the same generic line and
    // hid what Safari was actually saying.
    transaction.onerror = (event?: Event) =>
      reject(
        (event?.target as IDBRequest | null | undefined)?.error ??
          transaction.error ??
          new Error("Local draft storage failed."),
      );
  });
}

/**
 * A file's bytes, for a browser whose IndexedDB will not take a Blob.
 *
 * Safari in a Private Browsing tab refuses every Blob and File put into
 * IndexedDB ("UnknownError: Error preparing Blob/File data to be stored in
 * object store", WebKit bug 268037). The photographs are written in the same
 * transaction as the book, so one refused photograph meant not one save ever
 * landed: every edit came up "Not saved", the book could not be saved to an
 * account ("no local draft to save"), and it was gone when the tab closed.
 * An ArrayBuffer is kept inside the record itself, which that browser takes.
 */
type StoredBytes = {
  bytes: ArrayBuffer;
  type: string;
  /** Present when it was a File, so it comes back as one. */
  name?: string;
  lastModified?: number;
};

/** Set once this browser has refused a Blob: every save after writes bytes instead. */
let blobsRefused = false;

/** Whether a failed write was the browser refusing Blob or File data, rather than anything else. */
function refusesBlobs(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  return (
    (name === "UnknownError" || name === "DataCloneError") &&
    /blob|file/i.test(String(message ?? ""))
  );
}

function isStoredBytes(value: unknown): value is StoredBytes {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.prototype.toString.call((value as { bytes?: unknown }).bytes) ===
      "[object ArrayBuffer]"
  );
}

/**
 * The book's own files — preview PDF, video clips, custom cover — are written
 * again with every save, so in bytes mode each is read once and the bytes
 * reused. Photographs are not kept here: each is written once and never
 * again, and holding a copy of every one for the life of the tab is memory a
 * phone does not have.
 */
const recordBytes = new WeakMap<Blob, StoredBytes>();

async function bytesOf(blob: Blob, keep = false): Promise<StoredBytes> {
  const cached = recordBytes.get(blob);
  if (cached) return cached;
  const stored: StoredBytes = {
    bytes: await blob.arrayBuffer(),
    type: blob.type,
    ...(typeof File !== "undefined" && blob instanceof File
      ? { name: blob.name, lastModified: blob.lastModified }
      : {}),
  };
  if (keep) recordBytes.set(blob, stored);
  return stored;
}

/** A stored Blob, or stored bytes made into one again. */
function blobFrom(value: Blob | StoredBytes): Blob {
  return isStoredBytes(value) ? new Blob([value.bytes], { type: value.type }) : value;
}

/** A stored File, or stored bytes made into one again under the name it had. */
function fileFrom(value: File | Blob | StoredBytes, fallbackName: string): File {
  if (!isStoredBytes(value)) {
    return typeof File !== "undefined" && value instanceof File
      ? value
      : new File([value], fallbackName, { type: value.type });
  }
  return new File([value.bytes], value.name ?? fallbackName, {
    type: value.type,
    lastModified: value.lastModified,
  });
}

/** How many photographs go to disk per transaction in bytes mode. */
const BYTES_BATCH = 6;

/**
 * Bytes mode: the photographs not on disk yet, a few at a time, ahead of the
 * book's record.
 *
 * Reading a file is not something an IndexedDB transaction can wait for — it
 * commits underneath the wait — so the bytes are read first and written in
 * small transactions of their own, which also keeps a large album from
 * sitting in memory twice at once. A photograph that lands without its record
 * is harmless: the next save finds it already on disk and the record names it.
 */
async function writePhotoBytes(
  database: IDBDatabase,
  photoKey: string,
  inMemory: { metadata: { id: string }; file?: File; thumbBlob?: Blob }[],
): Promise<void> {
  const onDisk = new Set(
    (await requestPromise(
      database
        .transaction(PHOTO_STORE, "readonly")
        .objectStore(PHOTO_STORE)
        .index(PHOTO_INDEX)
        .getAllKeys(photoKey),
    )) as string[],
  );
  const pending = inMemory.filter(
    ({ metadata, file, thumbBlob }) =>
      file && thumbBlob && !onDisk.has(photoFileKey(photoKey, metadata.id)),
  );
  for (let start = 0; start < pending.length; start += BYTES_BATCH) {
    const rows = await Promise.all(
      pending.slice(start, start + BYTES_BATCH).map(async ({ metadata, file, thumbBlob }) => ({
        key: photoFileKey(photoKey, metadata.id),
        draftKey: photoKey,
        id: metadata.id,
        file: await bytesOf(file!),
        thumbBlob: await bytesOf(thumbBlob!),
      })),
    );
    const transaction = database.transaction(PHOTO_STORE, "readwrite");
    const done = committed(transaction);
    const photoStore = transaction.objectStore(PHOTO_STORE);
    for (const row of rows) photoStore.put(row satisfies StoredPhotoFile);
    await done;
  }
}

export async function persistLocalDraft(
  state: OurTailTalesStore,
  previewPdf?: Blob,
): Promise<LocalSaveResult | null> {
  if (
    typeof indexedDB === "undefined" ||
    (state.photos.length === 0 && state.albumVideos.length === 0)
  ) {
    return null;
  }

  // Which book this snapshot is of. See `generation`.
  const askedIn = generation;

  // What this session holds in memory for each photograph. Which of them
  // still need writing is decided inside the transaction, against what is
  // already on disk.
  const inMemory = state.photos.map((photo) => {
    const { thumbUrl: _thumbUrl, ...metadata } = photo;
    void _thumbUrl;
    return {
      metadata,
      file: assetStore.getFile(photo.id),
      thumbBlob: assetStore.getThumbBlob(photo.id),
    };
  });

  const videos: (StoredVideo & { file: File; posterBlob: Blob })[] = [];
  for (const video of state.albumVideos) {
    const stored = getStoredVideoPreview(video.id);
    if (!stored) continue;
    videos.push({
      id: video.id,
      fileName: video.fileName,
      file: stored.file,
      posterBlob: stored.posterBlob,
    });
  }

  const customCoverFile = state.customCover ? getCustomCoverFile() : null;
  const customCover: (StoredCustomCover & { file: File }) | undefined =
    state.customCover && customCoverFile
      ? { ...state.customCover, file: customCoverFile }
      : undefined;

  const emailKey = keyForEmail(state.leadEmail);

  return serialize(async () => {
  // A restore or a start-over has run since this was asked for. The book in
  // the snapshot is no longer the one on screen, and has nowhere to go.
  if (askedIn !== generation) return null;
  // Belt and braces: a snapshot that names a book is only ever saved as that
  // book. Never a different id under the same key, never another book's key.
  if (state.localDraftId && activeDraftId && state.localDraftId !== activeDraftId) {
    return null;
  }

  // Everything that touches the module pointers happens in here. Read
  // outside the queue, they can be the values a restore is halfway through
  // changing.
  const localDraftId = activeDraftId ?? newId();
  if ((await claimBook(localDraftId)) === "elsewhere") {
    throw new BookOpenElsewhereError();
  }

  const key = keyForBook(localDraftId);
  const photoKey = activePhotoKey ?? key;
  const legacyKey = activeLegacyKey;
  if (previewPdf) activePreviewPdf = previewPdf;
  const bookPdf = previewPdf ?? activePreviewPdf ?? undefined;

  /**
   * One attempt at the save, returning how many photographs it had to leave
   * out. `asBytes` is the Private Browsing way (see `StoredBytes`): the book's
   * own files go in as their bytes, and the photographs are written ahead of
   * the record by `writePhotoBytes`.
   */
  const write = async (asBytes: boolean): Promise<number> => {
    const draft: StoredDraft = {
      key,
      version: VERSION,
      localDraftId,
      emailKey,
      photoKey,
      savedAt: Date.now(),
      funnelState: state.funnelState === "editing" ? "editing" : "album_ready",
      progress: { ...state.progress, phase: "done" },
      meta: state.meta,
      chapterCount: state.chapterCount,
      chapters: state.chapters,
      pages: state.pages,
      leadEmail: state.leadEmail,
      photos: [],
      videos: asBytes
        ? await Promise.all(
            videos.map(async (video) => ({
              ...video,
              file: await bytesOf(video.file, true),
              posterBlob: await bytesOf(video.posterBlob, true),
            })),
          )
        : videos,
      customCover:
        asBytes && customCover
          ? { ...customCover, file: await bytesOf(customCover.file, true) }
          : customCover,
      previewPdf: asBytes && bookPdf ? await bytesOf(bookPdf, true) : bookPdf,
      originalBook: state.originalBook ?? undefined,
      bookExpiresAt: state.bookExpiresAt?.toISOString() ?? null,
      bookUrl: state.bookUrl,
      claimedAt: state.claimedAt,
    };

    let missingPhotos = 0;

    await withDatabase(async (database) => {
      if (asBytes) await writePhotoBytes(database, photoKey, inMemory);

      // One transaction over both stores: the record and the files it names
      // land together or not at all. (In bytes mode the photographs are
      // already down, and this only names them.)
      const transaction = database.transaction([STORE, PHOTO_STORE], "readwrite");
      const done = committed(transaction);
      const objectStore = transaction.objectStore(STORE);
      const photoStore = transaction.objectStore(PHOTO_STORE);

      // Asked of the disk each time, not remembered: keys only, so it is cheap,
      // and it cannot drift from what is really there. Only this book's: the
      // photographs of every other book stay exactly where they are.
      const onDisk = new Set(
        (await requestPromise(
          photoStore.index(PHOTO_INDEX).getAllKeys(photoKey),
        )) as string[],
      );

      const wanted = new Set<string>();
      for (const { metadata, file, thumbBlob } of inMemory) {
        const fileKey = photoFileKey(photoKey, metadata.id);
        if (onDisk.has(fileKey)) {
          // Already written, and a photograph does not change. This is the
          // whole saving: nothing is rewritten for an edit to the book.
          wanted.add(fileKey);
          draft.photos.push(metadata);
          continue;
        }
        // Counted rather than passed over in silence. The chapters and pages
        // still name this photo, so a record saved without it restores a book
        // with a hole in it and a PDF that cannot resolve what it points at.
        // In bytes mode everything that could be written already was.
        if (!file || !thumbBlob || asBytes) {
          missingPhotos += 1;
          continue;
        }
        photoStore.put({
          key: fileKey,
          draftKey: photoKey,
          id: metadata.id,
          file,
          thumbBlob,
        } satisfies StoredPhotoFile);
        wanted.add(fileKey);
        draft.photos.push(metadata);
      }

      // A photograph taken out of the album is taken off the disk.
      for (const fileKey of onDisk) {
        if (!wanted.has(fileKey)) photoStore.delete(fileKey);
      }

      objectStore.put(draft);

      // The same book's record under its old address key, when it could not be
      // moved across on the way in. Same id, same book: it is this record now.
      if (legacyKey && legacyKey !== key) objectStore.delete(legacyKey);

      await done;
    });

    return missingPhotos;
  };

  let missingPhotos: number;
  try {
    missingPhotos = await write(blobsRefused);
  } catch (error) {
    if (blobsRefused || !refusesBlobs(error)) throw error;
    // Safari's Private Browsing: the same save again as bytes, and every
    // save after it. Nothing of the refused attempt landed — it was one
    // transaction — so this is a clean second try, not a repair.
    blobsRefused = true;
    missingPhotos = await write(true);
  }

  setActive(localDraftId);
  activePhotoKey = photoKey;
  activeLegacyKey = null;
  activeEmailKey = emailKey;
  if (state.chapters.length > 0) askToKeepStorage();
  draftIdListener?.(localDraftId);
  return { localDraftId, missingPhotos };
  });
}

/** The parts of a record that say which book it is and whose. */
export type BookRecordSummary = Pick<
  StoredDraft,
  "key" | "localDraftId" | "savedAt" | "emailKey" | "version"
>;

/** The address a record belongs to, whichever layout it was written in. */
function emailKeyOfRecord(record: Pick<StoredDraft, "key" | "emailKey">): string {
  return record.emailKey ?? (isAddressKey(record.key) ? record.key : ANONYMOUS_KEY);
}

/**
 * Which of the records on this device to open for an address.
 *
 * The one asked for by id, when it belongs to that address; otherwise the one
 * worked on most recently. A record still filed the old way, under its
 * address, counts as that address's book — which is what keeps every book
 * saved before this layout readable even if moving it across never worked.
 */
export function pickBookRecord<T extends BookRecordSummary>(
  records: T[],
  emailKey: string,
  localDraftId?: string | null,
): T | null {
  const theirs = records.filter(
    (record) =>
      record.version === VERSION &&
      record.key !== LEGACY_ACTIVE_KEY &&
      emailKeyOfRecord(record) === emailKey,
  );
  if (localDraftId) {
    const asked = theirs.find((record) => record.localDraftId === localDraftId);
    if (asked) return asked;
  }
  return theirs.reduce<T | null>(
    (latest, record) =>
      !latest || (record.savedAt ?? 0) > (latest.savedAt ?? 0) ? record : latest,
    null,
  );
}

/**
 * The same record filed under its own book's key, its photographs left where
 * they are. See `migrateAddressRecords`.
 */
export function movedToBookKey(record: StoredDraft): StoredDraft {
  return {
    ...record,
    key: keyForBook(record.localDraftId),
    emailKey: emailKeyOfRecord(record),
    photoKey: record.photoKey ?? record.key,
  };
}

export async function restoreLocalDraft(
  knownEmail?: string | null,
  localDraftId?: string | null,
): Promise<RestoredLocalDraft | null> {
  if (typeof indexedDB === "undefined") return null;

  const emailKey = keyForEmail(knownEmail);

  return serialize(async () => {
  // Any save asked for while this runs is of the book being replaced, and is
  // dropped: see `generation`. Counted at the end as well as the start, so a
  // save asked for halfway through a slow read cannot land on the book that
  // read brings back.
  generation += 1;
  try {
    return await readBook(emailKey, localDraftId);
  } finally {
    generation += 1;
  }
  });
}

async function readBook(
  emailKey: string,
  localDraftId: string | null | undefined,
): Promise<RestoredLocalDraft | null> {
  // Let go of the book before anything here can fail.
  //
  // Doing it after the read meant a read that threw left the pointer on the
  // previous address's book while the caller cleared the screen for the new
  // one, and that person's first save went into the previous person's
  // record. Asking for the same address again (a reload, the second mount
  // of the editor) keeps it: the caller leaves the book on screen in that
  // case, and its saves must still land.
  const changing =
    activeEmailKey !== emailKey ||
    (Boolean(localDraftId) && localDraftId !== activeDraftId);
  activeEmailKey = emailKey;
  if (changing) {
    // The cached preview belongs to whoever we were reading for. Held on to,
    // it ends up written into the next person's record and handed to their
    // book as if it were theirs.
    setActive(null);
    activePhotoKey = null;
    activeLegacyKey = null;
    activePreviewPdf = null;
  }

  // Throws rather than returning null when storage itself fails. The two mean
  // completely different things to the caller: nothing saved under this
  // address is a reason to clear the screen, and "the database would not open
  // just now" is a reason to leave the book exactly where it is. Treating the
  // second as the first is how an intact record gets written straight over.
  const { stored, files } = await withDatabase(async (database) => {
    await migrateLegacyRecord(database);
    await migrateAddressRecords(database);
    const transaction = database.transaction([STORE, PHOTO_STORE], "readonly");
    const records = (await requestPromise(
      transaction.objectStore(STORE).getAll(),
    )) as StoredDraft[];
    const record = pickBookRecord(records, emailKey, localDraftId);
    const photoFiles = record
      ? ((await requestPromise(
          transaction
            .objectStore(PHOTO_STORE)
            .index(PHOTO_INDEX)
            .getAll(record.photoKey ?? record.key),
        )) as StoredPhotoFile[])
      : [];
    return { stored: record, files: photoFiles };
  });

  if (!stored) {
    setActive(null);
    activePhotoKey = null;
    activeLegacyKey = null;
    activePreviewPdf = null;
    return null;
  }

  // Still under its address: moving it across did not work this time. It is
  // read where it is, and its next save moves it.
  const stillUnderAddress = isAddressKey(stored.key);
  if (stillUnderAddress) {
    adoptLegacyDraft(emailOfAddressKey(stored.key), stored.localDraftId);
  }
  setActive(stored.localDraftId);
  activePhotoKey = stored.photoKey ?? stored.key;
  activeLegacyKey = stillUnderAddress ? stored.key : null;
  // Bytes, when it was saved in a Private Browsing tab (`StoredBytes`).
  const storedPdf = stored.previewPdf ? blobFrom(stored.previewPdf) : undefined;
  activePreviewPdf = storedPdf ?? null;
  // Nothing has been changed yet, so nothing is asked of the browser; but a
  // book that is coming back is one worth keeping.
  if (stored.chapters.length > 0) askToKeepStorage();

  // A photograph's files come from the photo store, or, for a record saved
  // before that store existed, from the record itself. One with neither is
  // left out here and its references are pruned below.
  const fileById = new Map(files.map((entry) => [entry.id, entry]));
  const photos: PhotoAsset[] = [];
  for (const { file: inlineFile, thumbBlob: inlineThumb, ...metadata } of stored.photos) {
    const kept = fileById.get(metadata.id);
    const file = kept?.file ?? inlineFile;
    const thumbBlob = kept?.thumbBlob ?? inlineThumb;
    if (!file || !thumbBlob) continue;
    photos.push({
      ...metadata,
      thumbUrl: assetStore.putAsset(
        metadata.id,
        fileFrom(file, metadata.fileName),
        blobFrom(thumbBlob),
      ),
    });
  }
  const albumVideos = stored.videos.map((video) => ({
    id: video.id,
    fileName: video.fileName,
    ...restoreVideoPreview(
      video.id,
      fileFrom(video.file, video.fileName),
      blobFrom(video.posterBlob),
    ),
  }));

  let customCover: CustomCoverMeta | null = null;
  if (stored.customCover) {
    const { file, ...meta } = stored.customCover;
    setCustomCoverFile(fileFrom(file, "custom-cover"));
    customCover = meta;
  } else {
    clearCustomCoverFile();
  }

  // A record can name photos it does not contain: the binary was missing from
  // the asset store when it was written. Left in place, those names are
  // blank slots in the book and a print render that cannot resolve what it
  // points at, so they come out here rather than being discovered later.
  const present = new Set(photos.map((photo) => photo.id));
  const named = new Set<string>();
  for (const chapter of stored.chapters) {
    for (const id of chapter.photoIds) named.add(id);
  }
  for (const page of stored.pages) {
    for (const id of page.photoIds) named.add(id);
  }
  const missingPhotos = [...named].filter((id) => !present.has(id)).length;
  const keep = (ids: string[]): string[] => ids.filter((id) => present.has(id));

  if (missingPhotos > 0) {
    console.warn(
      `[ourTailTales] ${missingPhotos} photo(s) were missing from the saved book.`,
    );
  }

  return {
    localDraftId: stored.localDraftId,
    savedAt: stored.savedAt,
    funnelState: stored.funnelState,
    progress: stored.progress,
    meta: stored.meta,
    chapterCount: stored.chapterCount,
    chapters:
      missingPhotos === 0
        ? stored.chapters
        : stored.chapters.map((chapter) => ({
            ...chapter,
            photoIds: keep(chapter.photoIds),
          })),
    pages:
      missingPhotos === 0
        ? stored.pages
        : stored.pages.map((page) => ({
            ...page,
            photoIds: keep(page.photoIds),
          })),
    leadEmail: stored.leadEmail,
    photos,
    albumVideos,
    customCover,
    previewPdf: storedPdf,
    originalBook: stored.originalBook ?? null,
    bookExpiresAt: stored.bookExpiresAt ?? null,
    bookUrl: stored.bookUrl ?? null,
    claimedAt: stored.claimedAt ?? null,
    missingPhotos,
  };
}

/** Another book this device holds for an address, to offer instead of the one on screen. */
export type OtherLocalBook = {
  localDraftId: string;
  petName: string;
  savedAt: number;
};

/**
 * The book this device already holds for an address, other than this one.
 *
 * Asked when somebody gives an address while making a book: if that address
 * already has a book here, they are offered the choice of opening it or
 * keeping the new one, rather than either quietly winning.
 */
export async function findOtherLocalBook(
  email: string | null | undefined,
  excludingId: string | null,
): Promise<OtherLocalBook | null> {
  if (typeof indexedDB === "undefined" || !email?.trim()) return null;
  const emailKey = keyForEmail(email);
  return serialize(() =>
    withDatabase(async (database) => {
      const records = (await requestPromise(
        database.transaction(STORE, "readonly").objectStore(STORE).getAll(),
      )) as StoredDraft[];
      const others = records.filter(
        (record) => record.localDraftId !== excludingId && record.photos.length > 0,
      );
      const found = pickBookRecord(others, emailKey);
      return found
        ? {
            localDraftId: found.localDraftId,
            petName: found.meta.petName,
            savedAt: found.savedAt,
          }
        : null;
    }),
  );
}

/**
 * The address a book on this device is filed under, found by its id alone.
 *
 * For a book opened from the account's library, whose link may carry an
 * address the book was not saved under (it was changed along the way, or the
 * server never recorded one). `undefined` when this device does not hold the
 * book at all; `null` when it was made without an address.
 */
export async function localBookEmail(localDraftId: string): Promise<string | null | undefined> {
  if (typeof indexedDB === "undefined") return undefined;
  return serialize(() =>
    withDatabase(async (database) => {
      const records = (await requestPromise(
        database.transaction(STORE, "readonly").objectStore(STORE).getAll(),
      )) as StoredDraft[];
      const found = records.find(
        (record) =>
          record.version === VERSION &&
          record.key !== LEGACY_ACTIVE_KEY &&
          record.localDraftId === localDraftId,
      );
      if (!found) return undefined;
      const emailKey = emailKeyOfRecord(found);
      return emailKey === ANONYMOUS_KEY ? null : emailOfAddressKey(emailKey);
    }),
  );
}

/**
 * One-time upgrade: before drafts were split per email, everyone shared the
 * single `LEGACY_ACTIVE_KEY` record. Move it into its rightful bucket (the
 * email it was saved under, or the anonymous one) so nobody's in-progress
 * book vanished the day this shipped. No-ops once it's been moved, and
 * `migrateAddressRecords` then gives it its own key like any other.
 */
async function migrateLegacyRecord(database: IDBDatabase): Promise<void> {
  const legacy = (await requestPromise(
    database
      .transaction(STORE, "readonly")
      .objectStore(STORE)
      .get(LEGACY_ACTIVE_KEY),
  ).catch(() => undefined)) as StoredDraft | undefined;
  if (!legacy) return;

  const targetKey = keyForEmail(legacy.leadEmail);
  const existingTarget = (await requestPromise(
    database.transaction(STORE, "readonly").objectStore(STORE).get(targetKey),
  ).catch(() => undefined)) as StoredDraft | undefined;

  if (!existingTarget) {
    // The delete only runs if the copy actually committed. It used to run
    // either way, so a browser that refused the write — out of space, which
    // is the likeliest reason it refused — lost the record instead of moving
    // it, and that was somebody's only copy of their book.
    try {
      const transaction = database.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).put({ ...legacy, key: targetKey });
      await committed(transaction);
    } catch (error) {
      console.error("[ourTailTales] Could not move the legacy draft", error);
      return;
    }
  }

  try {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(LEGACY_ACTIVE_KEY);
    await committed(transaction);
  } catch {
    // Harmless: the record now exists in both places and the next read finds
    // the bucketed one.
  }
}

/**
 * Second upgrade: from one book per address to one record per book.
 *
 * Each record still filed under its address is written again under its own
 * book's id, carrying the address it belongs to, and the old record removed
 * — both in one transaction, so a refused write leaves it exactly where it
 * was rather than nowhere. Its photographs are not touched: the new record
 * names the key they are already filed under. The server-draft credentials
 * this browser kept for the address move to the book in the same breath, so
 * its emailed link and its banked PDF are still its own.
 *
 * A record whose book already has a record of its own is left alone; reading
 * prefers whichever was saved last, and its next save tidies it away.
 */
async function migrateAddressRecords(database: IDBDatabase): Promise<void> {
  let moved: StoredDraft[] = [];
  try {
    const transaction = database.transaction(STORE, "readwrite");
    const done = committed(transaction);
    const objectStore = transaction.objectStore(STORE);
    const records = (await requestPromise(objectStore.getAll())) as StoredDraft[];
    const taken = new Set(records.map((record) => record.key));
    for (const record of records) {
      if (!isAddressKey(record.key) || record.version !== VERSION) continue;
      if (!record.localDraftId) continue;
      const next = movedToBookKey(record);
      if (taken.has(next.key)) continue;
      objectStore.put(next);
      objectStore.delete(record.key);
      taken.add(next.key);
      moved.push(record);
    }
    await done;
  } catch (error) {
    // Read where they are instead; see `pickBookRecord`.
    console.error("[ourTailTales] Could not move drafts to their own keys", error);
    moved = [];
  }
  for (const record of moved) {
    adoptLegacyDraft(emailOfAddressKey(record.key), record.localDraftId);
  }
}

export function getLocalPreviewPdf(): Blob | null {
  return activePreviewPdf;
}

export function getLocalDraftId(): string | null {
  return activeDraftId;
}

export async function clearLocalDraft(): Promise<void> {
  const localDraftId = activeDraftId;
  const photoKey = activePhotoKey;
  const legacyKey = activeLegacyKey;
  // Asked before the book is let go: a book another tab is writing is that
  // tab's to delete, and this one only stops showing it.
  const owned = localDraftId ? claimBook(localDraftId) : null;
  generation += 1;
  setActive(null);
  activePhotoKey = null;
  activeLegacyKey = null;
  activePreviewPdf = null;
  if (!localDraftId || typeof indexedDB === "undefined") return;
  if ((await owned) === "elsewhere") return;
  const key = keyForBook(localDraftId);
  const filesUnder = photoKey ?? key;
  await serialize(() =>
    withDatabase(async (database) => {
      const transaction = database.transaction([STORE, PHOTO_STORE], "readwrite");
      const done = committed(transaction);
      const objectStore = transaction.objectStore(STORE);
      objectStore.delete(key);
      if (legacyKey) objectStore.delete(legacyKey);
      const photoStore = transaction.objectStore(PHOTO_STORE);
      const fileKeys = (await requestPromise(
        photoStore.index(PHOTO_INDEX).getAllKeys(filesUnder),
      )) as string[];
      for (const fileKey of fileKeys) photoStore.delete(fileKey);
      await done;
    }),
  );
}

/** Long enough for a slow disk, short enough that nothing waits on it forever. */
const OPEN_TIMEOUT_MS = 10_000;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, DATABASE_VERSION);
    let settled = false;

    const finish = (
      outcome: "resolve" | "reject",
      value: IDBDatabase | Error,
    ): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (outcome === "resolve") resolve(value as IDBDatabase);
      else reject(value as Error);
    };

    // Every operation queues behind this one, so an open that never settles
    // stops the app saving for the rest of the session with the indicator
    // still reading "Saving…". A version upgrade pending in another tab does
    // exactly that, and fires `onblocked` rather than either handler below.
    const timer = setTimeout(
      () => finish("reject", new Error("Local draft storage did not open.")),
      OPEN_TIMEOUT_MS,
    );

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "key" });
      }
      // Added in layout 2. Existing draft records are left exactly as they
      // are: they still carry their photographs, are read that way, and are
      // moved across by their next save.
      if (!database.objectStoreNames.contains(PHOTO_STORE)) {
        database
          .createObjectStore(PHOTO_STORE, { keyPath: "key" })
          .createIndex(PHOTO_INDEX, "draftKey");
      }
    };
    request.onblocked = () =>
      finish("reject", new Error("Another tab is holding local draft storage."));
    request.onsuccess = () => finish("resolve", request.result);
    request.onerror = () =>
      finish(
        "reject",
        request.error ?? new Error("Local draft storage failed."),
      );
  });
}

function requestPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local draft storage failed."));
  });
}
