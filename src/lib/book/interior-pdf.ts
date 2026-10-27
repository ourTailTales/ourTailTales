import {
  PDFDocument,
  degrees,
  rgb,
  type RGB,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import { drawFrontCoverPage, drawPreviewKeptNote } from "@/lib/book/cover-pdf";
import { designContext, designPage } from "@/lib/book/design";
import { photoPlacement } from "@/lib/book/design/geometry";
import { type PageDesign, type Print } from "@/lib/book/design/primitives";
import { drawDesign, hex } from "@/lib/book/design-pdf";
import { BLEED_INCHES, PAGE_INCHES, TRIM_INCHES } from "@/lib/book/layouts";
import { resolvePalette, type BookPalette } from "@/lib/book/palette";
import { drawable, loadBookFonts, type BookFonts } from "@/lib/book/pdf-fonts";
import { possessivePetName } from "@/lib/book/pagination";
import { noteBookRender } from "@/lib/book/render-activity";
import { printConcurrency, rasterizeForPrint, releasePrintCanvas } from "@/lib/book/print-raster";
import type { Placement } from "@/lib/photo/pipeline";
import { brand, hexToRgb01 } from "@/lib/brand";
import * as assetStore from "@/lib/photo/assetStore";
import type { BookMeta, BookPage, Chapter, Slot } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { VideoMemoryPlacement } from "@/types/video-memory";

const PT_PER_INCH = 72;
const PAGE_PT = PAGE_INCHES * PT_PER_INCH; // 630pt for an 8.75in bleed page
const TRIM_PT = TRIM_INCHES * PT_PER_INCH; // 612pt — the finished 8.5in page
const BLEED_PT = BLEED_INCHES * PT_PER_INCH; // 9pt trimmed off each edge

function brandRgb(hex: string) {
  const { r, g, b } = hexToRgb01(hex);
  return rgb(r, g, b);
}

const PAPER = brandRgb(brand.colors.white);
const INK = brandRgb(brand.colors.ink);
const INK_SOFT = brandRgb(brand.colors.inkSoft);
const ACCENT = brandRgb(brand.colors.periwinkle);

/** Below this effective resolution a placement is flagged to the customer. */
export const LOW_PPI_THRESHOLD = 180;

export type LowResWarning = {
  pageNumber: number;
  photoId: string;
  fileName: string;
  ppi: number;
};

/**
 * A photo the page asks for that is not in the file: its original is no
 * longer in this browser, or it could not be decoded. The page carries a flat
 * placeholder in its place, which a preview can show and a print must not.
 */
export type FailedPhoto = {
  pageNumber: number;
  photoId: string;
  fileName: string | null;
};

export type InteriorRenderOptions = {
  pages: BookPage[];
  chapters: Chapter[];
  meta: BookMeta;
  photos: Map<string, PhotoAsset>;
  /** 300 for print, ~110 for the emailed sample. */
  targetPpi?: number;
  jpegQuality?: number;
  /** Diagonal watermark text, used only for the free sample. */
  watermark?: string;
  /** Render only the first N pages, used only for the free sample. */
  pageLimit?: number;
  /**
   * Crop every page to the 8.5in trim.
   *
   * The print file carries 0.125in of bleed on each edge that the binder cuts
   * away. On a screen nothing cuts it, so an uncropped preview shows a ragged
   * extra margin the finished book does not have. Set for anything a customer
   * reads rather than anything a printer receives.
   */
  cropToTrim?: boolean;
  /** Open on the front cover, drawn from `meta`, before the first interior page. */
  frontCover?: boolean;
  /** Close on a page saying what the rest of the book holds. */
  lockedNotice?: LockedNotice;
  /**
   * Print one small line at the top of the front cover saying how long the
   * preview is kept. Free previews only: the file is the one copy of the
   * book many people keep, so it says plainly when the link stops working.
   */
  expiresAt?: Date;
  /**
   * Pad with blank leaves up to exactly this many interior pages, at the
   * back of the book.
   *
   * The print order is sized from the chapter count alone
   * (`luluInteriorPages`) while the book itself is only as long as the
   * album fills, so the two rarely match exactly. Lulu requires the uploaded
   * interior to carry exactly the page count that was ordered.
   */
  padToPageCount?: number;
  placements?: VideoMemoryPlacement[];
  onProgress?: (completed: number, total: number) => void;
  /**
   * Stops the render between pages; it then rejects with the signal's
   * reason. For a render nobody is waiting for yet (`print-files.ts`).
   */
  signal?: AbortSignal;
  /**
   * Made ahead of being asked for, in the background. Every other render
   * is in the foreground, and one starting tells background ones to stop
   * (`render-activity.ts`), so two whole books are never decoded at once.
   */
  background?: boolean;
  /** Photos decoded at once. Defaults to what the device can afford (`printConcurrency`). */
  concurrency?: number;
};

export type LockedNotice = {
  /** Interior pages this file leaves out. */
  hiddenPages: number;
  /** Chapters this file leaves out. */
  hiddenChapters: number;
};

export type InteriorRenderResult = {
  bytes: Uint8Array;
  pageCount: number;
  lowResWarnings: LowResWarning[];
  /** Every photo that printed as a placeholder, page by page. */
  failedPhotos: FailedPhoto[];
  /**
   * False when the book's typefaces could not be loaded and the file is set
   * in standard fonts it names but does not carry (see `pdf-fonts.ts`).
   */
  fontsEmbedded: boolean;
};

/**
 * Renders the interior PDF one page at a time.
 *
 * Each placed photo is downsampled for its own slot, embedded, and released
 * before the next one is touched, so a 124-page book never holds more than a
 * single decoded image at a time.
 *
 * A photo that cannot be placed does not stop the render: the page gets a
 * placeholder and the photo is listed in `failedPhotos`, so a preview still
 * opens and checkout can refuse to send the print file.
 */
export async function renderInteriorPdf(
  options: InteriorRenderOptions,
): Promise<InteriorRenderResult> {
  const ended = noteBookRender({ background: options.background ?? false });
  try {
    return await renderPages(options);
  } finally {
    ended();
    // The canvases every photo was drawn through.
    releasePrintCanvas();
  }
}

async function renderPages(options: InteriorRenderOptions): Promise<InteriorRenderResult> {
  const {
    pages,
    chapters,
    meta,
    photos,
    targetPpi = 300,
    jpegQuality = 0.9,
    watermark,
    pageLimit,
    cropToTrim = false,
    frontCover = false,
    lockedNotice,
    expiresAt,
    padToPageCount,
    placements = [],
    onProgress,
    signal,
    concurrency = printConcurrency(),
  } = options;
  signal?.throwIfAborted();

  const pdf = await PDFDocument.create();
  pdf.setTitle(meta.petName ? `${meta.petName}, ourTailTales` : "ourTailTales");
  pdf.setProducer("ourTailTales");
  pdf.setCreator("ourTailTales");

  const fonts = await loadBookFonts(pdf);
  const palette = resolvePalette(meta);
  const colors = pageColors(palette);

  const chaptersById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const selected: (BookPage | null)[] = pageLimit
    ? pages.slice(0, pageLimit)
    : [...pages];
  if (padToPageCount && selected.length < padToPageCount) {
    // At the back, where a printed book puts its blank leaves. They used to
    // go on the back of the title page, which put the padding of a short
    // book between its title and its first chapter.
    selected.push(...Array(padToPageCount - selected.length).fill(null));
  }
  const lowResWarnings: LowResWarning[] = [];
  const failedPhotos: FailedPhoto[] = [];

  /** Every page is laid out on the full bleed page; cropping only changes what a reader sees. */
  const addPage = (): PDFPage => {
    const page = pdf.addPage([PAGE_PT, PAGE_PT]);
    if (cropToTrim) page.setCropBox(BLEED_PT, BLEED_PT, TRIM_PT, TRIM_PT);
    return page;
  };

  if (frontCover) {
    const page = addPage();
    await drawFrontCoverPage(pdf, page, { meta, targetPpi, photos, chapters });
    if (expiresAt) {
      await drawPreviewKeptNote(pdf, page, {
        expiresAt,
        // Inside the trim, so cropping never cuts the line in half.
        top: PAGE_PT - (cropToTrim ? BLEED_PT : 0),
        left: cropToTrim ? BLEED_PT : 0,
        width: cropToTrim ? TRIM_PT : PAGE_PT,
      });
    }
    await nextTick();
  }

  // Every page's design, worked out before any is drawn, so the photographs
  // the next pages hold can be decoded while this one is drawn.
  const designs = selected.map((bookPage) =>
    bookPage
      ? designPage(
          bookPage,
          designContext({
            meta,
            chapter: bookPage.chapterId ? chaptersById.get(bookPage.chapterId) : undefined,
            chapters,
            photos,
          }),
        )
      : null,
  );
  const rasters = new PhotoQueue(
    designs.flatMap((design) => design?.prints.filter((print) => print.photoId) ?? []),
    (print) => rasterizePrint(print, { photos, targetPpi, jpegQuality }),
    Math.max(1, Math.floor(concurrency)),
  );
  try {
    for (const [index, bookPage] of selected.entries()) {
      signal?.throwIfAborted();
      const page = addPage();
      page.drawRectangle({ x: 0, y: 0, width: PAGE_PT, height: PAGE_PT, color: PAPER });

      const design = designs[index];
      if (bookPage && design) {
        await drawPage({
          pdf,
          page,
          bookPage,
          design,
          photos,
          fonts,
          rasters,
          lowResWarnings,
          failedPhotos,
        });

        const onPage = placements.filter((placement) => placement.pageId === bookPage.id);
        if (onPage.length > 0) {
          await fonts.load(["sans"]);
          drawVideoMemoryPlaceholders(page, fonts.sans, onPage);
        }
      }

      if (watermark) {
        await fonts.load(["sans"]);
        drawWatermark(page, fonts.sans, watermark);
      }
      onProgress?.(index + 1, selected.length);

      // Give the browser a frame between pages so the UI keeps painting.
      await nextTick();
    }
  } finally {
    // Nothing still drawing on a canvas when the canvases are given back.
    await rasters.settle();
  }
  signal?.throwIfAborted();

  if (lockedNotice) {
    await fonts.load(["serifBold", "serifItalic", "sans"]);
    const page = addPage();
    page.drawRectangle({ x: 0, y: 0, width: PAGE_PT, height: PAGE_PT, color: hex(palette.paper) });
    drawLockedPage(page, fonts, colors, meta, lockedNotice);
  }

  return {
    bytes: await pdf.save(),
    pageCount: pdf.getPageCount(),
    lowResWarnings,
    failedPhotos,
    fontsEmbedded: fonts.embedded,
  };
}

/**
 * The last page of the teaser: what is still behind the account.
 *
 * Deliberately a page of the book rather than an advert — same paper, same
 * type — so closing the file feels like reaching a door, not an ad break.
 */
function drawLockedPage(
  page: PDFPage,
  fonts: Fonts,
  colors: PageColors,
  meta: BookMeta,
  notice: LockedNotice,
): void {
  const name = meta.petName.trim();

  drawCentered(page, name ? `${possessivePetName(name)} story` : "Their story", {
    font: fonts.serifBold,
    size: 30,
    color: colors.ink,
    baseline: PAGE_PT * 0.62,
  });

  drawCentered(page, "continues", {
    font: fonts.serifItalic,
    size: 30,
    color: colors.ink,
    baseline: PAGE_PT * 0.555,
  });

  page.drawRectangle({
    x: PAGE_PT * 0.42,
    y: PAGE_PT * 0.5,
    width: PAGE_PT * 0.16,
    height: 1,
    color: colors.accent,
    opacity: 0.5,
  });

  const chapters =
    notice.hiddenChapters === 1 ? "1 more chapter" : `${notice.hiddenChapters} more chapters`;
  const pagesLine =
    notice.hiddenPages === 1 ? "1 more page" : `${notice.hiddenPages} more pages`;

  drawCentered(page, `${chapters} and ${pagesLine} are written and waiting.`, {
    font: fonts.sans,
    size: 12,
    color: colors.inkSoft,
    baseline: PAGE_PT * 0.44,
  });

  drawCentered(page, "Open the link in your email to read the rest.", {
    font: fonts.sans,
    size: 12,
    color: colors.inkSoft,
    baseline: PAGE_PT * 0.405,
  });

  drawCentered(page, brand.domain, {
    font: fonts.sans,
    size: 9,
    color: colors.inkFaint,
    baseline: PAGE_PT * 0.16,
  });
}

type Fonts = BookFonts;

type DrawContext = {
  pdf: PDFDocument;
  page: PDFPage;
  bookPage: BookPage;
  design: PageDesign;
  photos: Map<string, PhotoAsset>;
  fonts: Fonts;
  rasters: PhotoQueue;
  lowResWarnings: LowResWarning[];
  failedPhotos: FailedPhoto[];
};

/** The palette's text colors, as pdf-lib colors. */
type PageColors = { ink: RGB; inkSoft: RGB; inkFaint: RGB; accent: RGB };

function pageColors(palette: BookPalette): PageColors {
  return {
    ink: hex(palette.ink),
    inkSoft: hex(palette.inkSoft),
    inkFaint: hex(palette.inkFaint),
    accent: hex(palette.accent),
  };
}

/**
 * Every page is drawn from the book's design (`lib/book/design`), the same
 * design that draws it on screen, so the two agree.
 */
async function drawPage(context: DrawContext): Promise<void> {
  await drawDesign({ page: context.page, pagePt: PAGE_PT }, context.design, {
    fonts: context.fonts,
    imageFor: (print) => embedPrintPhoto(context, print),
  });
}

/** One print's photograph, downsampled for its window, or why it is not there. */
type Raster =
  | { kind: "placed"; placement: Placement }
  | { kind: "missing" }
  | { kind: "failed" };

/**
 * Downsamples the photo for exactly one print's window. Pure work on the
 * photograph, with nothing written into the PDF, so it can run ahead of the
 * page that draws it (`PhotoQueue`).
 */
async function rasterizePrint(
  print: Print,
  context: { photos: Map<string, PhotoAsset>; targetPpi: number; jpegQuality: number },
): Promise<Raster> {
  const photoId = print.photoId;
  if (!photoId) return { kind: "missing" };
  const photo = context.photos.get(photoId);
  const file = assetStore.getFile(photoId);
  if (!photo || !file) return { kind: "missing" };

  // The window — or, when the print is cropped round its subject, the whole
  // photograph at the size it is drawn (`photoPlacement`).
  const window = photoPlacement(print);
  const widthInches = (window.w * PAGE_PT) / PT_PER_INCH;
  const heightInches = (window.h * PAGE_PT) / PT_PER_INCH;

  try {
    const placement = await rasterizeForPrint(file, {
      widthInches,
      heightInches,
      targetPpi: context.targetPpi,
      quality: context.jpegQuality,
      // Decoded straight at the size this window needs.
      sourceSize: { width: photo.width, height: photo.height },
    });
    return { kind: "placed", placement };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * The book's photographs, decoded a few at a time ahead of the pages that
 * draw them.
 *
 * Decoding and resampling a photograph is most of a render, and it waits on
 * the browser rather than on this code. Done strictly one after another, the
 * render sat idle for most of its time. Here up to `concurrency` photos are
 * in hand at once, in book order and never more than a couple of pages
 * ahead, while each page still takes its photos one by one, in the same
 * order as before, so the file comes out the same.
 */
class PhotoQueue {
  private next = 0;
  private running = 0;
  private taken = 0;
  private readonly started = new Map<Print, Promise<Raster>>();
  private readonly pending = new Set<Promise<Raster>>();

  constructor(
    private readonly prints: Print[],
    private readonly work: (print: Print) => Promise<Raster>,
    private readonly concurrency: number,
  ) {
    this.pump();
  }

  /** The photo for this print, waiting for it if it is still being made. */
  async take(print: Print): Promise<Raster> {
    const raster = this.started.get(print) ?? this.start(print);
    this.started.delete(print);
    try {
      return await raster;
    } finally {
      this.taken += 1;
      this.pump();
    }
  }

  /** Waits for every photo already started, however each ends. */
  async settle(): Promise<void> {
    this.next = this.prints.length;
    await Promise.all(this.pending);
  }

  private pump(): void {
    // A finished photograph waits in memory for its page, so only a few
    // are made ahead of the page being drawn.
    const ahead = this.taken + this.concurrency * 2;
    while (this.running < this.concurrency && this.next < this.prints.length && this.next < ahead) {
      const print = this.prints[this.next++]!;
      if (!this.started.has(print)) this.started.set(print, this.start(print));
    }
  }

  private start(print: Print): Promise<Raster> {
    this.running += 1;
    const raster = this.work(print).catch((): Raster => ({ kind: "failed" }));
    this.pending.add(raster);
    void raster.finally(() => {
      this.running -= 1;
      this.pending.delete(raster);
      this.pump();
    });
    return raster;
  }
}

/**
 * Embeds exactly one photo, sized for exactly one print's window. The
 * rasterized JPEG is dropped as soon as pdf-lib has copied it.
 *
 * A photo that cannot be placed is recorded against its page rather than
 * silently left as a placeholder: an original that is no longer in this
 * browser (a reload drops them) or one that will not decode.
 */
async function embedPrintPhoto(
  context: DrawContext,
  print: Print,
): Promise<PDFImage | null> {
  const photoId = print.photoId;
  if (!photoId) return null;

  const photo = context.photos.get(photoId);
  const failed = (): null => {
    context.failedPhotos.push({
      pageNumber: context.bookPage.pageNumber,
      photoId,
      fileName: photo?.fileName ?? null,
    });
    return null;
  };

  const raster = await context.rasters.take(print);
  if (raster.kind !== "placed" || !photo) return failed();
  const { placement } = raster;

  try {
    const embedded = await context.pdf.embedJpg(
      new Uint8Array(await placement.blob.arrayBuffer()),
    );

    if (placement.ppi < LOW_PPI_THRESHOLD) {
      context.lowResWarnings.push({
        pageNumber: context.bookPage.pageNumber,
        photoId,
        fileName: photo.fileName,
        ppi: placement.ppi,
      });
    }
    return embedded;
  } catch {
    // A single unreadable original must not abandon the whole book.
    return failed();
  }
}

function drawVideoMemoryPlaceholders(
  page: PDFPage,
  font: PDFFont,
  placements: VideoMemoryPlacement[],
): void {
  for (const placement of placements) {
    const rect = slotRect({
      x: placement.x,
      y: placement.y,
      w: placement.width,
      h: placement.height,
    });
    page.drawRectangle({
      ...rect,
      color: brandRgb(brand.colors.memoryBlue),
    });
    page.drawRectangle({
      x: rect.x + 4,
      y: rect.y + 4,
      width: rect.width - 8,
      height: rect.height - 8,
      borderColor: INK_SOFT,
      borderWidth: 1,
    });
    const label = drawable(font, "Watch this memory");
    const size = 7;
    const width = font.widthOfTextAtSize(label, size);
    page.drawText(label, {
      x: rect.x + (rect.width - width) / 2,
      y: rect.y + 8,
      font,
      size,
      color: INK,
    });
  }
}

function slotRect(slot: Slot): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return {
    x: slot.x * PAGE_PT,
    y: PAGE_PT - (slot.y + slot.h) * PAGE_PT,
    width: slot.w * PAGE_PT,
    height: slot.h * PAGE_PT,
  };
}

/* --------------------------------- typography -------------------------------- */

/**
 * One centred line. Through `drawable`, like every line the book prints: the
 * locked page sets the pet's name, and an emoji in it used to throw under
 * the standard-font fallback and print as a box in the real faces.
 */
function drawCentered(
  page: PDFPage,
  text: string,
  options: { font: PDFFont; size: number; color: ReturnType<typeof rgb>; baseline: number },
): void {
  text = drawable(options.font, text).trim();
  if (!text) return;
  const width = options.font.widthOfTextAtSize(text, options.size);
  page.drawText(text, {
    x: (PAGE_PT - width) / 2,
    y: options.baseline,
    font: options.font,
    size: options.size,
    color: options.color,
  });
}

function drawWatermark(page: PDFPage, font: PDFFont, text: string): void {
  page.drawText(drawable(font, text), {
    x: PAGE_PT * 0.12,
    y: PAGE_PT * 0.28,
    font,
    size: 46,
    color: ACCENT,
    opacity: 0.16,
    rotate: degrees(38),
  });
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
