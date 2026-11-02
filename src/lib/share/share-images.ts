import { brand } from "@/lib/brand";

/**
 * The two images a buyer gets to share their book: a phone wallpaper and a
 * square cover image, both made in the browser from the book's cover photo.
 *
 * Drawn on a canvas on the buyer's own device, so they cost no server time
 * (the site runs on Vercel's free plan) and the photo never makes another
 * trip. Layout and file names are plain functions so they can be tested
 * without a browser; `drawShareImage` takes anything that draws like a 2D
 * canvas context.
 */

export type ShareKind = "wallpaper" | "square";

export const SHARE_IMAGES: Record<ShareKind, { width: number; height: number; label: string; slug: string }> = {
  /** iPhone lock screen size; Android phones crop it to fit. */
  wallpaper: { width: 1170, height: 2532, label: "Phone wallpaper", slug: "wallpaper" },
  square: { width: 1080, height: 1080, label: "Square cover image", slug: "square" },
};

type Rect = { x: number; y: number; w: number; h: number };

export type ShareLayout = {
  width: number;
  height: number;
  /** The white mat the photo sits on, like a print. */
  mat: Rect;
  /** The photo itself, square. */
  photo: Rect;
  /** Where the title's baseline sits, centred. */
  title: { x: number; y: number; size: number; maxWidth: number };
  /** Where the brand's baseline sits, centred. */
  brand: { x: number; y: number; size: number };
};

/**
 * Where everything goes. The wallpaper keeps the photo in the middle band, clear
 * of the lock screen's clock at the top and its buttons at the bottom.
 */
export function shareLayout(kind: ShareKind): ShareLayout {
  const { width, height } = SHARE_IMAGES[kind];
  if (kind === "square") {
    const matSize = 760;
    const mat = { x: (width - matSize) / 2, y: 90, w: matSize, h: matSize };
    const photo = inset(mat, 30);
    return {
      width,
      height,
      mat,
      photo,
      title: { x: width / 2, y: mat.y + mat.h + 92, size: 64, maxWidth: width - 160 },
      brand: { x: width / 2, y: height - 44, size: 28 },
    };
  }
  const matSize = 930;
  const mat = { x: (width - matSize) / 2, y: 880, w: matSize, h: matSize };
  const photo = inset(mat, 36);
  return {
    width,
    height,
    mat,
    photo,
    title: { x: width / 2, y: mat.y + mat.h + 150, size: 80, maxWidth: width - 180 },
    brand: { x: width / 2, y: mat.y + mat.h + 230, size: 34 },
  };
}

function inset(rect: Rect, by: number): Rect {
  return { x: rect.x + by, y: rect.y + by, w: rect.w - by * 2, h: rect.h - by * 2 };
}

/** The centred square of a photo, so the cover fills its frame without stretching. */
export function centreSquare(width: number, height: number): Rect {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, w: side, h: side };
}

/** "Biscuit’s story", or "Their story" without a name. */
export function shareTitle(petName: string): string {
  const name = petName.trim();
  if (!name) return "Their story";
  return /s$/i.test(name) ? `${name}’ story` : `${name}’s story`;
}

/** "biscuit-ourtailtales-wallpaper.jpg" */
export function shareFileName(petName: string, kind: ShareKind): string {
  const slug = petName
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${slug ? `${slug}-` : ""}ourtailtales-${SHARE_IMAGES[kind].slug}.jpg`;
}

/** What `drawShareImage` needs from a canvas context. */
export type ShareCanvas = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "shadowColor"
  | "shadowBlur"
  | "shadowOffsetY"
  | "fillRect"
  | "fillText"
  | "drawImage"
  | "measureText"
  | "save"
  | "restore"
  | "createRadialGradient"
  | "imageSmoothingQuality"
>;

/** A drawable photo and its size. */
export type ShareSource = { image: CanvasImageSource; width: number; height: number };

/**
 * Draws one share image: cream paper with soft washes, the cover photo on a
 * white mat, the title in the display face, and the brand under it.
 */
export function drawShareImage(
  context: ShareCanvas,
  source: ShareSource,
  args: { kind: ShareKind; petName: string; displayFont: string; bodyFont: string },
): void {
  const layout = shareLayout(args.kind);
  const { colors } = brand;

  context.fillStyle = colors.cream;
  context.fillRect(0, 0, layout.width, layout.height);
  wash(context, layout.width * 0.85, layout.height * 0.12, layout.width * 0.7, "rgba(244,199,195,0.55)");
  wash(context, layout.width * 0.1, layout.height * 0.8, layout.width * 0.6, "rgba(180,200,166,0.35)");

  context.save();
  context.shadowColor = "rgba(59,42,49,0.22)";
  context.shadowBlur = 40;
  context.shadowOffsetY = 18;
  context.fillStyle = colors.white;
  context.fillRect(layout.mat.x, layout.mat.y, layout.mat.w, layout.mat.h);
  context.restore();

  const crop = centreSquare(source.width, source.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source.image,
    crop.x,
    crop.y,
    crop.w,
    crop.h,
    layout.photo.x,
    layout.photo.y,
    layout.photo.w,
    layout.photo.h,
  );

  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.fillStyle = colors.periwinkle;
  const title = shareTitle(args.petName);
  let size = layout.title.size;
  context.font = `700 ${size}px ${args.displayFont}`;
  while (size > 28 && context.measureText(title).width > layout.title.maxWidth) {
    size -= 4;
    context.font = `700 ${size}px ${args.displayFont}`;
  }
  context.fillText(title, layout.title.x, layout.title.y);

  context.fillStyle = colors.inkSoft;
  context.font = `600 ${layout.brand.size}px ${args.bodyFont}`;
  context.fillText(brand.name, layout.brand.x, layout.brand.y);
}

function wash(context: ShareCanvas, x: number, y: number, radius: number, color: string): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "rgba(252,247,242,0)");
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** A font stack from one of the page's next/font variables, for the canvas. */
function fontFrom(variable: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const family = getComputedStyle(document.body).getPropertyValue(variable).trim();
  return family ? `${family}, ${fallback}` : fallback;
}

/**
 * Makes one share image from the cover photo at `coverUrl`, as a JPEG.
 * Browser only.
 */
export async function renderShareImage(args: {
  coverUrl: string;
  petName: string;
  kind: ShareKind;
}): Promise<Blob> {
  const response = await fetch(args.coverUrl, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Cover could not be loaded (${response.status})`);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const { width, height } = SHARE_IMAGES[args.kind];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D context unavailable");

    const displayFont = fontFrom("--font-display-face", "Georgia, 'Times New Roman', serif");
    const bodyFont = fontFrom("--font-body-face", "Helvetica, Arial, sans-serif");
    // A canvas draws with whatever is loaded; make sure the faces are.
    await Promise.all([
      document.fonts?.load(`700 64px ${displayFont}`),
      document.fonts?.load(`600 28px ${bodyFont}`),
    ]).catch(() => undefined);

    drawShareImage(context, { image: bitmap, width: bitmap.width, height: bitmap.height }, {
      kind: args.kind,
      petName: args.petName,
      displayFont,
      bodyFont,
    });

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("The image could not be made"))),
        "image/jpeg",
        0.92,
      ),
    );
  } finally {
    bitmap.close();
  }
}
