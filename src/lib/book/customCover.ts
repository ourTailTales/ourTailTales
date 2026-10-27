import type { CoverDimensionsPt } from "@/lib/book/cover-pdf";

const PT_PER_INCH = 72;

/** A PDF's page box is exact; only round-trip rounding should ever separate it from the target. */
const PDF_TOLERANCE_PT = 3;

/** A flat image's pixel size is compared against the target at the print resolution, with a little slack for export rounding. */
const IMAGE_TOLERANCE_FRACTION = 0.015;

export type CustomCoverKind = "pdf" | "image";

export type CustomCoverValidation =
  | {
      ok: true;
      kind: CustomCoverKind;
      widthPt: number;
      heightPt: number;
      /**
       * Something the customer should know about a file that was accepted —
       * today only that a PDF had more than one page and only its first is
       * printed. Absent when there is nothing to say.
       */
      notice?: string;
    }
  | { ok: false; message: string };

export function customCoverKindFor(file: File): CustomCoverKind | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    /\.(png|jpe?g)$/.test(name)
  ) {
    return "image";
  }
  return null;
}

/**
 * Checks an uploaded file against Lulu's exact required cover size for this
 * book. Rejects outright rather than auto-scaling — a mismatched cover would
 * either leave white space or crop into the spine/back, and neither should
 * happen silently.
 */
export async function validateCustomCoverFile(
  file: File,
  target: CoverDimensionsPt,
  targetPpi = 300,
): Promise<CustomCoverValidation> {
  const kind = customCoverKindFor(file);
  if (!kind) {
    return { ok: false, message: "Upload a PNG, JPG, or PDF file." };
  }

  if (kind === "pdf") {
    const checked = await checkCoverPdf(new Uint8Array(await file.arrayBuffer()), target);
    if (!checked.ok) return checked;
    return {
      ok: true,
      kind,
      widthPt: checked.widthPt,
      heightPt: checked.heightPt,
      ...(checked.pageCount > 1
        ? {
            notice: `That PDF has ${checked.pageCount} pages. Only the first is printed as the cover: it must be the whole cover, front, spine, and back on one flat page.`,
          }
        : {}),
    };
  }

  const targetWidthPx = Math.round((target.width / PT_PER_INCH) * targetPpi);
  const targetHeightPx = Math.round((target.height / PT_PER_INCH) * targetPpi);
  const size = await imagePixelSize(file);
  if (!size) {
    return { ok: false, message: "That image could not be read." };
  }
  const widthOk =
    Math.abs(size.width - targetWidthPx) <= targetWidthPx * IMAGE_TOLERANCE_FRACTION;
  const heightOk =
    Math.abs(size.height - targetHeightPx) <= targetHeightPx * IMAGE_TOLERANCE_FRACTION;
  if (!widthOk || !heightOk) {
    return {
      ok: false,
      message: `That image is ${size.width}×${size.height}px. At ${targetPpi} DPI this book needs ${targetWidthPx}×${targetHeightPx}px (${inches(target.width)}″ × ${inches(target.height)}″).`,
    };
  }
  return { ok: true, kind, widthPt: target.width, heightPt: target.height };
}

type CoverPdfCheck =
  | { ok: true; widthPt: number; heightPt: number; pageCount: number }
  | { ok: false; message: string };

/**
 * Reads a cover PDF's first page and checks everything about it the printer
 * will hold it to, not only its size.
 *
 * - Only the first page is ever printed. Lulu takes the cover as one page,
 *   so a file with more is not refused, but the customer is told
 *   (`notice`) and the copy sent is that page alone
 *   (`printReadyCustomCoverPdf`).
 * - A page with `/Rotate` set displays turned, so a sheet of exactly the
 *   right size can print sideways; it is refused.
 * - A crop or trim box smaller than the page (the way many design tools
 *   export with bleed) means the page that shows, and the one a printer
 *   trims to, is not the one measured; it is refused too.
 */
async function checkCoverPdf(bytes: Uint8Array, target: CoverDimensionsPt): Promise<CoverPdfCheck> {
  let pdf;
  try {
    // Loaded only when a PDF cover is actually checked: the PDF library is
    // large and the editor does not need it to open.
    const { PDFDocument } = await import("pdf-lib");
    pdf = await PDFDocument.load(bytes);
  } catch {
    return {
      ok: false,
      message: "That PDF could not be read. Export it again and upload it.",
    };
  }
  const pageCount = pdf.getPageCount();
  if (pageCount < 1) {
    return { ok: false, message: "That PDF has no pages." };
  }
  const page = pdf.getPage(0);
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  if (rotation !== 0) {
    return {
      ok: false,
      message: `That PDF's page is set to display rotated ${rotation}°. Export it again without rotation, as one flat landscape page: back, spine, and front from left to right.`,
    };
  }
  const { width, height } = page.getSize();
  if (
    Math.abs(width - target.width) > PDF_TOLERANCE_PT ||
    Math.abs(height - target.height) > PDF_TOLERANCE_PT
  ) {
    return {
      ok: false,
      message: `That PDF is ${inches(width)}″ × ${inches(height)}″. This book needs exactly ${inches(target.width)}″ × ${inches(target.height)}″ (one flat page: front, spine, and back).`,
    };
  }
  const media = page.getMediaBox();
  for (const [label, box] of [
    ["crop box", page.getCropBox()],
    ["trim box", page.getTrimBox()],
  ] as const) {
    // pdf-lib reports the media box for a box the page does not set.
    const differs = (["x", "y", "width", "height"] as const).some(
      (side) => Math.abs(box[side] - media[side]) > PDF_TOLERANCE_PT,
    );
    if (differs) {
      return {
        ok: false,
        message: `That PDF's ${label} is ${inches(box.width)}″ × ${inches(box.height)}″, smaller than its page. Export it with the page itself at ${inches(target.width)}″ × ${inches(target.height)}″ (bleed included, no crop or trim marks).`,
      };
    }
  }
  return { ok: true, widthPt: width, heightPt: height, pageCount };
}

/**
 * The customer's cover PDF as it is sent to the printer: checked again, then
 * its first page copied alone into a fresh file.
 *
 * Checked again because the file was validated in the editor, possibly
 * against a different page count, and nothing since has looked at it; copied
 * because Lulu prints a cover file's first page and expects it to be the
 * only one. Throws the same message the editor would show.
 */
export async function printReadyCustomCoverPdf(
  file: File,
  target: CoverDimensionsPt,
): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = await checkCoverPdf(bytes, target);
  if (!checked.ok) throw new Error(checked.message);

  const { PDFDocument } = await import("pdf-lib");
  const source = await PDFDocument.load(bytes);
  const single = await PDFDocument.create();
  single.setProducer("ourTailTales");
  const [first] = await single.copyPages(source, [0]);
  single.addPage(first);
  const out = await single.save();
  return new Blob([out as unknown as BlobPart], { type: "application/pdf" });
}

function inches(pt: number): string {
  return (pt / PT_PER_INCH).toFixed(2);
}

function imagePixelSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}
