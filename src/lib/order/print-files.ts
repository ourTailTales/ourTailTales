import { renderCoverPdfWithReport, wrapImageAsCoverPdf } from "@/lib/book/cover-pdf";
import { printReadyCustomCoverPdf } from "@/lib/book/customCover";
import { getCustomCoverFile } from "@/lib/book/customCoverStore";
import { LOW_PPI_THRESHOLD, renderInteriorPdf } from "@/lib/book/interior-pdf";
import { bookFontsAvailable } from "@/lib/book/pdf-fonts";
import { onForegroundRender } from "@/lib/book/render-activity";
import * as assetStore from "@/lib/photo/assetStore";
import { postHogHeaders } from "@/lib/posthog-client";
import { orderedInteriorPages } from "@/lib/pricing";
import type { BookMeta, BookPage, Chapter, CustomCoverMeta } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { VideoMemoryPlacement } from "@/types/video-memory";

/**
 * The two print files for a book, made before there is an order, and made
 * ahead of time when they can be.
 *
 * Making them is the long part of ordering: every page drawn again at 300
 * ppi, every photograph decoded from its original. It used to start only
 * when "Order the hardcover" was tapped, and the customer watched it. Now,
 * while the buy sheet is open and the book has been left alone for a few
 * seconds, the same files are made in the background (`prerenderPrintFiles`)
 * and kept against a fingerprint of everything that prints (`printKey`).
 * The order then takes whichever matching file is finished or on its way
 * (`printFilesFor`), and only a book that has changed since is made again.
 *
 * Nothing is relaxed for it. The files made ahead are made by exactly the
 * same code, and checked the same way, as the ones made on the tap: a
 * missing photograph or typeface still stops the order before it exists.
 * Only one book is ever being made at a time, a background one gives way to
 * any other render (`render-activity.ts`), and a finished file is held as a
 * Blob and let go the moment the book changes or the order has it.
 */

export type PrintFilesInput = {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  chapterCount: number;
  photos: Map<string, PhotoAsset>;
  placements?: VideoMemoryPlacement[];
  /** A customer-uploaded print-ready cover, used instead of the in-app design when set. */
  customCover?: CustomCoverMeta | null;
};

export type PrintFiles = {
  totalPages: number;
  interior: Blob;
  cover: Blob;
  lowResPlacements: number;
  /** Pages with a photo below print resolution, 1-based, the cover as 0. */
  lowResPages: number[];
};

/**
 * A print file that must not be sent, found before anything was ordered.
 *
 * The book is laid out in full before an order is created, and this is
 * thrown rather than create one for a file that would print wrong:
 *
 * - `missing_photos`: photos that would print as empty placeholders, because
 *   the originals are no longer in this browser or could not be read.
 *   `pages` lists them, 1-based as the book numbers them; 0 is the cover.
 * - `fonts_not_embedded`: the book's typefaces could not be loaded, and the
 *   file would name fonts it does not carry, which the printer flags.
 * - `unwritten_chapters`: a chapter has no words yet, by the AI or the
 *   customer, and would print as photographs under "Chapter 3"
 *   (`lib/book/unwritten`). `pages` are where those chapters open.
 *
 * `message` is a plain sentence the customer can be shown as it is.
 */
export class PrintFileProblem extends Error {
  constructor(
    readonly kind: "missing_photos" | "fonts_not_embedded" | "unwritten_chapters",
    message: string, // customer-facing plain sentence
    readonly pages: number[] = [], // 1-based print page numbers affected (cover = 0)
  ) {
    super(message);
    this.name = "PrintFileProblem";
  }
}

const FONTS_NOT_EMBEDDED_MESSAGE =
  "The book's typefaces did not load, so the print file can't be made yet. Check your connection and try again. You have not been charged.";

type Status = (message: string) => void;

/* ------------------------------ the fingerprint ------------------------------ */

/** A number for each original, so a photo put back from the same file is told from a new one. */
const fileIds = new WeakMap<Blob, number>();
let nextFileId = 1;
function fileId(file: Blob | null | undefined): number {
  if (!file) return 0;
  let id = fileIds.get(file);
  if (!id) {
    id = nextFileId++;
    fileIds.set(file, id);
  }
  return id;
}

/**
 * Everything the print files are made from, as one string: the pages, the
 * chapters, the book's settings and theme, every photo's record and which
 * original this browser holds for it, the Video Memory placements and the
 * uploaded cover. Two books with the same key print the same files.
 */
export function printKey(input: PrintFilesInput): string {
  const photos = [...input.photos.values()].map((photo) => [
    photo.id,
    photo.width,
    photo.height,
    Boolean(photo.thumbUrl),
    fileId(assetStore.getFile(photo.id)),
  ]);
  return JSON.stringify([
    input.meta,
    input.chapters,
    input.pages,
    input.chapterCount,
    photos,
    input.placements ?? [],
    input.customCover ?? null,
    input.customCover ? fileId(getCustomCoverFile()) : 0,
  ]);
}

/* ------------------------------- making them ------------------------------- */

/**
 * Renders and checks both print files. Throws `PrintFileProblem` for a file
 * that would print wrong, and the signal's reason if it is stopped.
 */
async function makePrintFiles(
  input: PrintFilesInput,
  options: { onStatus: Status; signal?: AbortSignal; background: boolean },
): Promise<PrintFiles> {
  const { onStatus, signal, background } = options;
  // What this book actually came to, not what a fixed ten pages a chapter
  // would have been. Blank leaves are printed only to reach the binder's
  // minimum, and only at the back.
  const totalPages = orderedInteriorPages(input.pages.length, input.chapterCount);

  // Catch a stale upload (chapter count changed since it was checked) before
  // the expensive interior render even starts.
  if (input.customCover && input.customCover.validatedForPages !== totalPages) {
    throw new Error(
      "Your uploaded cover was sized for a different chapter count. Re-check it against the current size before ordering.",
    );
  }
  const customCoverFile = input.customCover ? getCustomCoverFile() : null;
  if (input.customCover && !customCoverFile) {
    throw new Error(
      "Your uploaded cover could not be found in this browser. Please re-upload it.",
    );
  }

  // A second's check before a minute's render: a book that cannot have its
  // fonts would only be refused at the end of it.
  onStatus("Getting the book's typefaces ready…");
  if (!(await bookFontsAvailable())) {
    throw new PrintFileProblem("fonts_not_embedded", FONTS_NOT_EMBEDDED_MESSAGE);
  }
  signal?.throwIfAborted();

  // The cover's size comes from Lulu and needs only the page count, so it
  // is asked for while the pages are drawn.
  const dimensions = postJson<{ width: number; height: number }>(
    "/api/lulu/cover-dimensions",
    { pageCount: totalPages },
  );
  // Settled here so a render that fails first does not leave it unhandled.
  dimensions.catch(() => {});

  onStatus(`Laying out ${totalPages} print pages. This can take a minute…`);
  const interior = await renderInteriorPdf({
    pages: input.pages,
    chapters: input.chapters,
    meta: input.meta,
    photos: input.photos,
    placements: input.placements ?? [],
    targetPpi: 300,
    padToPageCount: totalPages,
    signal,
    background,
    onProgress: (done, total) =>
      onStatus(`Rendering page ${done} of ${total} at print resolution…`),
  });

  // Lulu is not told the page count; it counts the file. A file of any other
  // length than the one priced is held after payment (`print-file-check`),
  // so it is stopped here, before there is a payment to hold.
  if (interior.pageCount !== totalPages) {
    throw new Error(
      `Your book came to ${interior.pageCount} pages, but ${totalPages} were priced. Please reopen the book and try again.`,
    );
  }

  if (interior.lowResWarnings.length > 0) {
    console.warn(
      `[ourTailTales] ${interior.lowResWarnings.length} placement(s) below print resolution`,
      interior.lowResWarnings,
    );
  }
  // Held as a Blob, which the browser can keep out of the page's own heap,
  // rather than as the bytes pdf-lib returned.
  const interiorBlob = new Blob([interior.bytes as unknown as BlobPart], {
    type: "application/pdf",
  });

  onStatus("Measuring your cover…");
  const size = await dimensions;
  signal?.throwIfAborted();

  onStatus("Printing the cover artwork…");
  let cover: Blob;
  let coverFontsEmbedded = true;
  let coverPhotoMissing = false;
  let coverPpi: number | null = null;
  if (customCoverFile) {
    cover =
      customCoverFile.type === "application/pdf" ||
      customCoverFile.name.toLowerCase().endsWith(".pdf")
        ? await printReadyCustomCoverPdf(customCoverFile, size)
        : await wrapImageAsCoverPdf({ file: customCoverFile, dimensions: size });
  } else {
    const rendered = await renderCoverPdfWithReport({
      meta: withCoverPhoto(input.meta, input.photos),
      dimensions: size,
      targetPpi: 300,
      photos: input.photos,
      // The theme and the back cover's places come from the chapters.
      chapters: input.chapters,
    });
    cover = rendered.blob;
    coverFontsEmbedded = rendered.fontsEmbedded;
    coverPhotoMissing = rendered.photoMissing;
    coverPpi = rendered.photoPpi;
  }

  // Everything that would print wrong, refused while there is still no
  // order: nothing has been created, uploaded or charged.
  if (!interior.fontsEmbedded || !coverFontsEmbedded) {
    throw new PrintFileProblem("fonts_not_embedded", FONTS_NOT_EMBEDDED_MESSAGE);
  }
  const missingPages = uniqueSorted([
    ...(coverPhotoMissing ? [0] : []),
    ...interior.failedPhotos.map((failed) => failed.pageNumber),
  ]);
  if (missingPages.length > 0) {
    const photoCount = interior.failedPhotos.length + (coverPhotoMissing ? 1 : 0);
    throw new PrintFileProblem(
      "missing_photos",
      missingPhotosMessage(missingPages, photoCount),
      missingPages,
    );
  }

  return {
    totalPages,
    interior: interiorBlob,
    cover,
    lowResPlacements: interior.lowResWarnings.length,
    lowResPages: uniqueSorted([
      ...(coverPpi !== null && coverPpi < LOW_PPI_THRESHOLD ? [0] : []),
      ...interior.lowResWarnings.map((warning) => warning.pageNumber),
    ]),
  };
}

/* ------------------------- the one book being made ------------------------- */

type Made = {
  key: string;
  /** Made ahead, with nobody waiting for it yet; it gives way to any other render. */
  background: boolean;
  controller: AbortController;
  files: Promise<PrintFiles>;
  /** Settled, and how. */
  state: "running" | "done" | "failed";
  /** The last thing it said, for whoever starts waiting part way through. */
  lastStatus: string | null;
  listeners: Set<Status>;
};

/** At most one: the files for one book, finished or on their way. */
let current: Made | null = null;

function start(input: PrintFilesInput, key: string, background: boolean): Made {
  const controller = new AbortController();
  const made: Made = {
    key,
    background,
    controller,
    state: "running",
    lastStatus: null,
    listeners: new Set(),
    files: Promise.resolve(null as unknown as PrintFiles),
  };
  made.files = makePrintFiles(input, {
    background,
    signal: controller.signal,
    onStatus: (message) => {
      made.lastStatus = message;
      for (const listener of made.listeners) listener(message);
    },
  });
  made.files.then(
    () => {
      made.state = "done";
    },
    () => {
      made.state = "failed";
      // A failure is not kept: the next ask makes the files again, and a
      // problem it finds is reported to someone who is there to see it.
      if (current === made) current = null;
    },
  );
  current = made;
  return made;
}

function drop(made: Made | null, reason: string): void {
  if (!made) return;
  if (current === made) current = null;
  if (made.state === "running") made.controller.abort(new DOMException(reason, "AbortError"));
}

/**
 * The print files for this book, for an order: the ones already made or
 * being made for exactly this book if there are any, otherwise made now.
 * `onStatus` hears how far along they are either way.
 */
export async function printFilesFor(
  input: PrintFilesInput,
  onStatus: Status,
): Promise<PrintFiles> {
  const key = printKey(input);
  let made = current;
  if (!made || made.key !== key || made.state === "failed") {
    drop(made, "The book changed.");
    made = start(input, key, false);
  } else {
    // Somebody is waiting for it now; nothing else may stop it.
    made.background = false;
  }
  if (made.state === "running" && made.lastStatus) onStatus(made.lastStatus);
  made.listeners.add(onStatus);
  try {
    return await made.files;
  } finally {
    made.listeners.delete(onStatus);
  }
}

/** Lets go of the files once the order has them, or the book has moved on. */
export function forgetPrintFiles(): void {
  const made = current;
  if (made && !made.background && made.state === "running") return;
  drop(made, "No longer needed.");
}

/**
 * Starts making the print files for this book in the background, unless
 * they are already made or being made. Stops on its own if any other
 * render starts.
 */
export function prerenderPrintFiles(input: PrintFilesInput): void {
  const key = printKey(input);
  if (current && current.key === key && current.state !== "failed") return;
  // Never two books at once, and never over one somebody is waiting for.
  if (current && !current.background && current.state === "running") return;
  drop(current, "The book changed.");
  const made = start(input, key, true);
  const unsubscribe = onForegroundRender(() => {
    if (made.background) drop(made, "Another render started.");
  });
  made.files.then(unsubscribe, unsubscribe);
  // Nobody may be waiting for it; its failure is not an error anyone sees.
  made.files.catch(() => {});
}

/**
 * Stops a background render, and lets go of finished files made ahead
 * unless `keepFinished`. Never touches files somebody is waiting for.
 */
export function cancelPrerender({ keepFinished = false }: { keepFinished?: boolean } = {}): void {
  if (!current?.background) return;
  if (keepFinished && current.state === "done") return;
  drop(current, "No longer wanted.");
}

/** Whether these exact files are finished or being made. */
export function printFilesKnown(input: PrintFilesInput): boolean {
  return Boolean(current && current.key === printKey(input) && current.state !== "failed");
}

/* --------------------------------- helpers --------------------------------- */

/**
 * The book with the photo its cover shows on screen.
 *
 * With no photo picked, the editor's cover shows the album's first photo
 * (`coverContext`); the print file used to print a flat blue panel instead.
 * The first photo whose original this browser still has stands in, the
 * same choice the screen makes. Every cover style shows the cover photo.
 */
function withCoverPhoto(meta: BookMeta, photos: Map<string, PhotoAsset>): BookMeta {
  if (meta.coverPhotoId) return meta;
  const first = [...photos.values()].find(
    (photo) => photo.thumbUrl && assetStore.getFile(photo.id),
  );
  return first ? { ...meta, coverPhotoId: first.id } : meta;
}

function uniqueSorted(pages: number[]): number[] {
  return [...new Set(pages)].sort((a, b) => a - b);
}

const MAX_PAGES_NAMED = 6;

/**
 * The sentence a customer is shown for photos that would print as empty
 * boxes: where they are ("the cover and pages 4 and 12") and what to do.
 */
export function missingPhotosMessage(pages: number[], photoCount = pages.length): string {
  const cover = pages.includes(0);
  const inside = pages.filter((page) => page > 0);
  // A whole album lost to a reload is every page; past a handful, the
  // sentence names the first few and counts the rest.
  const shown = inside.length > MAX_PAGES_NAMED ? inside.slice(0, MAX_PAGES_NAMED - 1) : inside;
  const rest = inside.length - shown.length;
  const listed =
    inside.length === 0
      ? ""
      : inside.length === 1
        ? `page ${inside[0]}`
        : rest > 0
          ? `pages ${shown.join(", ")} and ${rest} more`
          : `pages ${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
  const where = cover && listed ? `the cover and ${listed}` : cover ? "the cover" : listed;
  const one = photoCount <= 1;
  return `${one ? "A photo" : `${photoCount} photos`} on ${where} could not be read on this device, so ${one ? "it" : "they"} would print as ${one ? "an empty box" : "empty boxes"}. Add ${one ? "that photo" : "those photos"} again or choose others, then try again. You have not been charged.`;
}

export async function postJson<T>(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...postHogHeaders(),
      ...headers,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    // Named for the log; `customerMessage` keeps it off the screen.
    let message = `Request to ${url} failed (${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Keep the status-based message.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}
