import { renderCoverPdfWithReport, wrapImageAsCoverPdf } from "@/lib/book/cover-pdf";
import { coverUsesPhoto, DEFAULT_COVER_LAYOUT } from "@/lib/book/coverLayouts";
import { printReadyCustomCoverPdf } from "@/lib/book/customCover";
import { getCustomCoverFile } from "@/lib/book/customCoverStore";
import { LOW_PPI_THRESHOLD, renderInteriorPdf } from "@/lib/book/interior-pdf";
import { bookFontsAvailable } from "@/lib/book/pdf-fonts";
import * as assetStore from "@/lib/photo/assetStore";
import { postHogHeaders } from "@/lib/posthog-client";
import { orderedInteriorPages } from "@/lib/pricing";
import type { BookMeta, BookPage, Chapter, CustomCoverMeta } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { VideoMemoryPlacement } from "@/types/video-memory";

export type PreparedOrder = {
  orderId: string;
  /**
   * The credential for this order. Every route that changes the order wants
   * it, so it travels with the id from here to the checkout page.
   */
  orderToken: string;
  totalPages: number;
  lowResPlacements: number;
  /**
   * The pages with a photo below print resolution, 1-based as the book
   * numbers them, the cover as 0; each page once, in order. For the
   * customer to look at, not a reason to refuse.
   */
  lowResPages: number[];
};

/**
 * A print file that must not be sent, found before anything was ordered.
 *
 * `prepareOrder` lays the book out in full before it creates an order, and
 * throws this rather than create one for a file that would print wrong:
 *
 * - `missing_photos`: photos that would print as empty placeholders, because
 *   the originals are no longer in this browser or could not be read.
 *   `pages` lists them, 1-based as the book numbers them; 0 is the cover.
 * - `fonts_not_embedded`: the book's typefaces could not be loaded, and the
 *   file would name fonts it does not carry, which the printer flags.
 *
 * `message` is a plain sentence the customer can be shown as it is.
 */
export class PrintFileProblem extends Error {
  constructor(
    readonly kind: "missing_photos" | "fonts_not_embedded",
    message: string, // customer-facing plain sentence
    readonly pages: number[] = [], // 1-based print page numbers affected (cover = 0)
  ) {
    super(message);
    this.name = "PrintFileProblem";
  }
}

const FONTS_NOT_EMBEDDED_MESSAGE =
  "The book's typefaces did not load, so the print file can't be made yet. Check your connection and try again. You have not been charged.";

type SignedUpload = { path: string; signedUrl: string };

/**
 * Turns the on-screen book into the two print files Lulu needs, then hands them
 * to Supabase through short-lived signed upload URLs.
 *
 * Runs entirely in the browser: originals never leave the device except as the
 * downsampled placements baked into the PDFs.
 *
 * Both files are made and checked before the order exists. This used to
 * create the order first and render after, so a file that came out wrong (a
 * photo the browser had lost, the fonts not loading) was already an order on
 * its way to payment. The cover's size comes from Lulu, which needs only the
 * page count, not an order. Only once both files are fit to print is the
 * order created and the files uploaded against it.
 */
export async function prepareOrder(args: {
  meta: BookMeta;
  chapters: Chapter[];
  pages: BookPage[];
  chapterCount: number;
  photos: Map<string, PhotoAsset>;
  email: string | null;
  draftId?: string | null;
  draftSecret?: string | null;
  placements?: VideoMemoryPlacement[];
  /** A customer-uploaded print-ready cover, used instead of the in-app design when set. */
  customCover?: CustomCoverMeta | null;
  onStatus: (message: string) => void;
}): Promise<PreparedOrder> {
  // What this book actually came to, not what a fixed ten pages a chapter
  // would have been. Blank leaves are printed only to reach the binder's
  // minimum, and only at the back.
  const totalPages = orderedInteriorPages(args.pages.length, args.chapterCount);

  // Catch a stale upload (chapter count changed since it was checked) before
  // the expensive interior render even starts.
  if (args.customCover && args.customCover.validatedForPages !== totalPages) {
    throw new Error(
      "Your uploaded cover was sized for a different chapter count. Re-check it against the current size before ordering.",
    );
  }
  const customCoverFile = args.customCover ? getCustomCoverFile() : null;
  if (args.customCover && !customCoverFile) {
    throw new Error(
      "Your uploaded cover could not be found in this browser. Please re-upload it.",
    );
  }

  // A second's check before a minute's render: a book that cannot have its
  // fonts would only be refused at the end of it.
  args.onStatus("Getting the book's typefaces ready…");
  if (!(await bookFontsAvailable())) {
    throw new PrintFileProblem("fonts_not_embedded", FONTS_NOT_EMBEDDED_MESSAGE);
  }

  args.onStatus(`Laying out ${totalPages} print pages. This can take a minute…`);
  const interior = await renderInteriorPdf({
    pages: args.pages,
    chapters: args.chapters,
    meta: args.meta,
    photos: args.photos,
    placements: args.placements ?? [],
    targetPpi: 300,
    padToPageCount: totalPages,
    onProgress: (done, total) =>
      args.onStatus(`Rendering page ${done} of ${total} at print resolution…`),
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

  args.onStatus("Measuring your cover…");
  const dimensions = await postJson<{ width: number; height: number }>(
    "/api/lulu/cover-dimensions",
    { pageCount: totalPages },
  );

  args.onStatus("Printing the cover artwork…");
  let cover: Blob;
  let coverFontsEmbedded = true;
  let coverPhotoMissing = false;
  let coverPpi: number | null = null;
  if (customCoverFile) {
    cover =
      customCoverFile.type === "application/pdf" ||
      customCoverFile.name.toLowerCase().endsWith(".pdf")
        ? await printReadyCustomCoverPdf(customCoverFile, dimensions)
        : await wrapImageAsCoverPdf({ file: customCoverFile, dimensions });
  } else {
    const rendered = await renderCoverPdfWithReport({
      meta: withCoverPhoto(args.meta, args.photos),
      dimensions,
      targetPpi: 300,
      photos: args.photos,
      // The theme and the back cover's places come from the chapters.
      chapters: args.chapters,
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

  const lowResPages = uniqueSorted([
    ...(coverPpi !== null && coverPpi < LOW_PPI_THRESHOLD ? [0] : []),
    ...interior.lowResWarnings.map((warning) => warning.pageNumber),
  ]);

  args.onStatus("Setting up your order…");
  const order = await postJson<{ orderId: string; orderToken: string }>("/api/orders", {
    petName: args.meta.petName,
    chapterCount: args.chapterCount,
    interiorPages: totalPages,
    email: args.email,
    draftId: args.draftId ?? undefined,
  }, args.draftId && args.draftSecret
    ? { "x-draft-id": args.draftId, authorization: `Bearer ${args.draftSecret}` }
    : {});

  args.onStatus("Uploading your print files…");
  const uploads = await postJson<{
    interior: SignedUpload;
    cover: SignedUpload;
  }>(
    "/api/order-assets",
    { orderId: order.orderId },
    { "x-order-token": order.orderToken },
  );

  const interiorBlob = new Blob([interior.bytes as unknown as BlobPart], {
    type: "application/pdf",
  });

  await Promise.all([
    upload(uploads.interior.signedUrl, interiorBlob),
    upload(uploads.cover.signedUrl, cover),
  ]);

  if ((args.placements ?? []).length > 0 && args.draftSecret && args.draftId) {
    args.onStatus("Saving your Video Memories…");
    await postJson("/api/orders/freeze", {
      orderId: order.orderId,
      pages: args.pages.map((page) => ({
        id: page.id,
        pageNumber: page.pageNumber,
        kind: page.kind,
      })),
      placements: args.placements,
    }, {
      "x-order-token": order.orderToken,
      "x-draft-id": args.draftId,
      authorization: `Bearer ${args.draftSecret}`,
    });
  }

  return {
    orderId: order.orderId,
    orderToken: order.orderToken,
    totalPages,
    lowResPlacements: interior.lowResWarnings.length,
    lowResPages,
  };
}

/**
 * The book with the photo its cover shows on screen.
 *
 * With no photo picked, the editor's cover shows the album's first photo
 * (`coverImageUrl`); the print file used to print a flat blue panel instead.
 * The first photo whose original this browser still has stands in, the
 * same choice the screen makes. A cover made of type and paper is left as
 * it is.
 */
function withCoverPhoto(meta: BookMeta, photos: Map<string, PhotoAsset>): BookMeta {
  const layoutId = meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT;
  if (meta.coverPhotoId || !coverUsesPhoto(layoutId)) return meta;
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

async function upload(signedUrl: string, blob: Blob): Promise<void> {
  const response = await fetch(signedUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf", "x-upsert": "true" },
    body: blob,
  });
  if (!response.ok) {
    throw new Error(
      "Your print files could not be uploaded. Please try again in a moment.",
    );
  }
}

async function postJson<T>(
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
