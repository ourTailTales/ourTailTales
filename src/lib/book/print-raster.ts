import type { Placement } from "@/lib/photo/pipeline";

/**
 * Downsamples one original for one print placement, for the print files.
 *
 * The same centre crop and never-upscale rule as `rasterizeForPlacement` in
 * the photo pipeline, with two changes that matter across a 124-page book of
 * phone photos:
 *
 * - The original is decoded straight at the size the placement needs, when
 *   its size is known (`sourceSize`, from the photo's own record), by asking
 *   `createImageBitmap` to resize as it decodes. A 48-megapixel photo for a
 *   three-inch print used to be decoded whole first, nearly 200 MB of pixels,
 *   and a browser that ran out of memory there failed the photo, which the
 *   book then printed as an empty box. It is never decoded larger than it
 *   is, and the photo's EXIF orientation is applied as it is decoded.
 * - One canvas is reused for every photo and given back to the browser at
 *   the end (`releasePrintCanvas`), rather than one allocated and abandoned
 *   per photo for the garbage collector to find later.
 */

let canvas: OffscreenCanvas | null = null;

function canvasOf(width: number, height: number): OffscreenCanvas {
  if (!canvas) canvas = new OffscreenCanvas(width, height);
  // Resizing a canvas also clears it.
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Gives the shared canvas's memory back. Called when a render ends, however it ends. */
export function releasePrintCanvas(): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
  canvas = null;
}

export type PrintRasterRequest = {
  widthInches: number;
  heightInches: number;
  targetPpi: number;
  quality: number;
  /** The original's size, already turned upright, when it is known. */
  sourceSize?: { width: number; height: number };
};

/** The share of the source a centre crop to `aspect` keeps. */
function centreCrop(width: number, height: number, aspect: number) {
  let cropWidth = width;
  let cropHeight = height;
  if (width / height > aspect) cropWidth = height * aspect;
  else cropHeight = width / aspect;
  return { x: (width - cropWidth) / 2, y: (height - cropHeight) / 2, width: cropWidth, height: cropHeight };
}

export async function rasterizeForPrint(file: Blob, request: PrintRasterRequest): Promise<Placement> {
  const { widthInches, heightInches, targetPpi, quality, sourceSize } = request;
  const wantWidth = Math.max(1, Math.round(widthInches * targetPpi));
  const wantHeight = Math.max(1, Math.round(heightInches * targetPpi));
  const aspect = wantWidth / wantHeight;

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decode(file, aspect, wantWidth, sourceSize);

    const crop = centreCrop(bitmap.width, bitmap.height, aspect);
    // Never invent detail: if the crop is smaller than the target, keep it.
    const shrink = Math.min(1, crop.width / wantWidth);
    const width = Math.max(1, Math.round(wantWidth * shrink));
    const height = Math.max(1, Math.round(wantHeight * shrink));

    const target = canvasOf(width, height);
    const context = target.getContext("2d");
    if (!context) throw new Error("2D context unavailable");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);

    const blob = await target.convertToBlob({ type: "image/jpeg", quality });
    // A decode-time resize only ever stops at what the placement uses, so
    // this is still the resolution the original can give this print.
    return { blob, width, height, ppi: Math.round(width / widthInches) };
  } finally {
    bitmap?.close();
  }
}

/**
 * Decodes the original, at the size the placement needs when that is known.
 *
 * Only the width is given to the resize, so the browser keeps the aspect
 * itself; if the decoded picture still comes out a different shape from
 * the one the photo's record promised (a record taken before orientation
 * was applied), it is decoded again at full size rather than trusted.
 */
async function decode(
  file: Blob,
  aspect: number,
  wantWidth: number,
  sourceSize: PrintRasterRequest["sourceSize"],
): Promise<ImageBitmap> {
  if (sourceSize && sourceSize.width > 0 && sourceSize.height > 0) {
    const crop = centreCrop(sourceSize.width, sourceSize.height, aspect);
    const scale = Math.min(1, wantWidth / crop.width);
    if (scale < 1) {
      // Rounded up, so the crop never comes out a pixel short of the target.
      const resizeWidth = Math.max(1, Math.ceil(sourceSize.width * scale));
      const resized = await decodeWith(file, { resizeWidth, resizeQuality: "high" });
      if (resized) {
        const expected = sourceSize.width / sourceSize.height;
        if (Math.abs(resized.width / resized.height - expected) <= expected * 0.02) return resized;
        resized.close();
      }
    }
  }
  return (await decodeWith(file, {})) ?? createImageBitmap(file);
}

/**
 * `createImageBitmap` with `imageOrientation: "from-image"`, falling back to
 * the options a browser does understand. An older one throws on an option
 * value it does not know, and that must not cost the photo.
 */
async function decodeWith(file: Blob, options: ImageBitmapOptions): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { ...options, imageOrientation: "from-image" });
  } catch {
    try {
      return await createImageBitmap(file, options);
    } catch {
      return null;
    }
  }
}
