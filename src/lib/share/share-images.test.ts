import { describe, expect, it } from "vitest";

import {
  SHARE_IMAGES,
  centreSquare,
  drawShareImage,
  shareFileName,
  shareLayout,
  shareTitle,
  type ShareCanvas,
  type ShareKind,
} from "@/lib/share/share-images";

const KINDS: ShareKind[] = ["wallpaper", "square"];

/** Records what is drawn, measuring text at half its font size a letter. */
function recordingCanvas() {
  const calls: { op: string; args: unknown[]; font?: string }[] = [];
  const context = {
    fillStyle: "" as unknown,
    font: "10px serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    imageSmoothingQuality: "low",
    fillRect: (...args: unknown[]) => calls.push({ op: "fillRect", args }),
    fillText(...args: unknown[]) {
      calls.push({ op: "fillText", args, font: this.font });
    },
    drawImage: (...args: unknown[]) => calls.push({ op: "drawImage", args }),
    measureText(text: string) {
      const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 10);
      return { width: text.length * size * 0.5 } as TextMetrics;
    },
    save: () => calls.push({ op: "save", args: [] }),
    restore: () => calls.push({ op: "restore", args: [] }),
    createRadialGradient: () => ({ addColorStop: () => undefined }) as unknown as CanvasGradient,
  };
  return { context: context as unknown as ShareCanvas, calls };
}

describe("share image sizes", () => {
  it("are a phone wallpaper and a square", () => {
    expect(SHARE_IMAGES.wallpaper).toMatchObject({ width: 1170, height: 2532 });
    expect(SHARE_IMAGES.square).toMatchObject({ width: 1080, height: 1080 });
  });

  it("keep everything inside the image, the photo square and inside its mat", () => {
    for (const kind of KINDS) {
      const layout = shareLayout(kind);
      const { mat, photo } = layout;
      expect(photo.w, kind).toBe(photo.h);
      expect(mat.x).toBeGreaterThanOrEqual(0);
      expect(mat.y).toBeGreaterThanOrEqual(0);
      expect(mat.x + mat.w).toBeLessThanOrEqual(layout.width);
      expect(photo.x).toBeGreaterThan(mat.x);
      expect(photo.x + photo.w).toBeLessThan(mat.x + mat.w);
      expect(layout.title.y).toBeGreaterThan(mat.y + mat.h);
      expect(layout.brand.y).toBeGreaterThan(layout.title.y);
      expect(layout.brand.y).toBeLessThan(layout.height);
    }
  });

  it("keeps the wallpaper's photo clear of the lock screen clock and buttons", () => {
    const layout = shareLayout("wallpaper");
    expect(layout.mat.y).toBeGreaterThan(layout.height * 0.3);
    expect(layout.brand.y).toBeLessThan(layout.height * 0.88);
  });
});

describe("centreSquare", () => {
  it("crops the middle of a wide or a tall photo", () => {
    expect(centreSquare(4000, 3000)).toEqual({ x: 500, y: 0, w: 3000, h: 3000 });
    expect(centreSquare(900, 1600)).toEqual({ x: 0, y: 350, w: 900, h: 900 });
    expect(centreSquare(500, 500)).toEqual({ x: 0, y: 0, w: 500, h: 500 });
  });
});

describe("shareTitle and shareFileName", () => {
  it("names the story after the pet", () => {
    expect(shareTitle("Biscuit")).toBe("Biscuit’s story");
    expect(shareTitle("Gus")).toBe("Gus’ story");
    expect(shareTitle("  ")).toBe("Their story");
  });

  it("makes a tidy file name", () => {
    expect(shareFileName("Biscuit", "wallpaper")).toBe("biscuit-ourtailtales-wallpaper.jpg");
    expect(shareFileName("Señor Fluff!", "square")).toBe("senor-fluff-ourtailtales-square.jpg");
    expect(shareFileName("", "square")).toBe("ourtailtales-square.jpg");
  });
});

describe("drawShareImage", () => {
  it("draws the cover photo's centre into the frame, the title and the brand", () => {
    for (const kind of KINDS) {
      const { context, calls } = recordingCanvas();
      drawShareImage(context, { image: {} as CanvasImageSource, width: 4000, height: 3000 }, {
        kind,
        petName: "Biscuit",
        displayFont: "Merienda, serif",
        bodyFont: "sans-serif",
      });
      const layout = shareLayout(kind);
      const draw = calls.find((call) => call.op === "drawImage")!;
      expect(draw.args.slice(1)).toEqual([500, 0, 3000, 3000, layout.photo.x, layout.photo.y, layout.photo.w, layout.photo.h]);
      const texts = calls.filter((call) => call.op === "fillText").map((call) => call.args[0]);
      expect(texts).toEqual(["Biscuit’s story", "ourTailTales"]);
      // Paper first, over the whole image.
      expect(calls[0]).toEqual({ op: "fillRect", args: [0, 0, layout.width, layout.height] });
    }
  });

  it("shrinks a long name until it fits", () => {
    const { context, calls } = recordingCanvas();
    drawShareImage(context, { image: {} as CanvasImageSource, width: 100, height: 100 }, {
      kind: "square",
      petName: "Sir Reginald Barkington the Third of Maple Lane",
      displayFont: "serif",
      bodyFont: "sans-serif",
    });
    const title = calls.find((call) => call.op === "fillText")!;
    const size = Number(/(\d+)px/.exec(title.font!)![1]);
    expect(size).toBeLessThan(shareLayout("square").title.size);
  });
});
