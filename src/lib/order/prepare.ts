import { unwrittenChapters } from "@/lib/book/unwritten";
import {
  PrintFileProblem,
  forgetPrintFiles,
  postJson,
  printFilesFor,
  printKey,
  type PrintFilesInput,
} from "@/lib/order/print-files";
import { printUploadRegistered, startPrintUpload } from "@/lib/order/print-upload";
import type { VideoMemoryPlacement } from "@/types/video-memory";

export {
  PrintFileProblem,
  missingPhotosMessage,
  prerenderPrintFiles,
  printFilesFor,
} from "@/lib/order/print-files";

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
  /**
   * Settles when both print files are in storage. The order is usually
   * returned before then, so the customer can go on to the address while
   * they upload (`print-upload.ts`); nothing can be paid for until it has.
   */
  uploaded: Promise<void>;
};

/**
 * Turns the on-screen book into the two print files Lulu needs, creates the
 * order, and hands the files to Supabase through short-lived signed upload
 * URLs.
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
 *
 * The files themselves come from `print-files.ts`, which usually has them
 * made, or nearly, by the time the button is tapped, and the upload carries
 * on behind the checkout pages (`print-upload.ts`): what this returns is the
 * order, with `uploaded` to say when its files are stored.
 */
export async function prepareOrder(args: PrintFilesInput & {
  email: string | null;
  draftId?: string | null;
  draftSecret?: string | null;
  placements?: VideoMemoryPlacement[];
  onStatus: (message: string) => void;
}): Promise<PreparedOrder> {
  // A chapter with no words would print as photographs under "Chapter 3".
  // The order button asks first (`Funnel`); this is the same rule where every
  // order passes, before anything is rendered, created or uploaded.
  const unwritten = unwrittenChapters(args.chapters, args.pages);
  if (unwritten) {
    throw new PrintFileProblem("unwritten_chapters", unwritten.message, unwritten.pages);
  }

  // Usually already made, or under way, while the buy sheet was open
  // (`prerenderPrintFiles`); made now if the book has changed since.
  const files = await printFilesFor(args, args.onStatus);
  const { totalPages } = files;

  args.onStatus("Setting up your order…");
  const key = printKey(args);
  const withVideos = (args.placements ?? []).length > 0;
  // The same book, back from the checkout pages to Order again, goes on with
  // the order it already has. Each tap used to open a new one, leaving the
  // last with its half-uploaded files and an open payment until the nightly
  // cleanup. A Video Memory book is frozen against its order, so it always
  // starts afresh.
  const order =
    (withVideos ? null : await reusableOrder(key)) ??
    (await postJson<{ orderId: string; orderToken: string }>("/api/orders", {
      petName: args.meta.petName,
      chapterCount: args.chapterCount,
      interiorPages: totalPages,
      email: args.email,
      draftId: args.draftId ?? undefined,
    }, args.draftId && args.draftSecret
      ? { "x-draft-id": args.draftId, authorization: `Bearer ${args.draftSecret}` }
      : {}));
  if (!withVideos) rememberOpenOrder({ key, ...order });

  // Uploading waits on the customer's connection, which can take minutes,
  // so it carries on behind the checkout pages rather than in front of
  // them. Payment waits for it, here and on the server.
  const uploaded = startPrintUpload({
    orderId: order.orderId,
    orderToken: order.orderToken,
    interior: files.interior,
    cover: files.cover,
  });
  // Once the order has them, the files made for it are let go.
  void uploaded.then(forgetPrintFiles, () => {});

  // The checkout pages open only once the order is recorded as having its
  // files, which happens when the upload links are issued: a second, not
  // the upload. A failure there is shown here, as before.
  args.onStatus("Opening checkout…");
  await printUploadRegistered(order.orderId);

  if ((args.placements ?? []).length > 0 && args.draftSecret && args.draftId) {
    // Freezing a book with Video Memories records the files the order holds,
    // so here they are waited for, as they always were.
    args.onStatus("Uploading your print files…");
    await uploaded;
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
    lowResPlacements: files.lowResPlacements,
    lowResPages: files.lowResPages,
    uploaded,
  };
}

/* ------------------------- an order to come back to ------------------------- */

const OPEN_ORDER_STORAGE = "ott.openOrder";

/** Long enough to come back to tomorrow; well inside the week an unpaid order lives. */
const OPEN_ORDER_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

type OpenOrder = { key: string; orderId: string; orderToken: string; savedAt: number };

function rememberOpenOrder(order: Omit<OpenOrder, "savedAt">): void {
  try {
    localStorage.setItem(OPEN_ORDER_STORAGE, JSON.stringify({ ...order, savedAt: Date.now() }));
  } catch {
    // Private windows and full storage: the next tap opens a new order, as before.
  }
}

function forgetOpenOrder(): void {
  try {
    localStorage.removeItem(OPEN_ORDER_STORAGE);
  } catch {
    // Nothing to forget.
  }
}

/**
 * The order last opened in this browser for exactly these print files, if
 * the server says nobody has paid it or closed it since. Anything else, a
 * network failure included, is a new order: that is only untidy, while
 * reusing the wrong one would not be.
 */
export async function reusableOrder(key: string): Promise<{ orderId: string; orderToken: string } | null> {
  let saved: OpenOrder | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(OPEN_ORDER_STORAGE) ?? "null") as OpenOrder | null;
  } catch {
    return null;
  }
  if (
    !saved ||
    saved.key !== key ||
    typeof saved.orderId !== "string" ||
    typeof saved.orderToken !== "string" ||
    !(Date.now() - saved.savedAt < OPEN_ORDER_MAX_AGE_MS)
  ) {
    return null;
  }
  try {
    const response = await fetch(`/api/orders/payable?orderId=${encodeURIComponent(saved.orderId)}&reuse=1`, {
      headers: { "x-order-token": saved.orderToken },
      cache: "no-store",
    });
    const body = response.ok ? ((await response.json()) as { open?: boolean }) : null;
    if (body?.open === true) return { orderId: saved.orderId, orderToken: saved.orderToken };
  } catch {
    return null;
  }
  forgetOpenOrder();
  return null;
}
