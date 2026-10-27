import { describe, expect, it } from "vitest";

import { newId } from "@/lib/photo/id";
import {
  describeLeftOut,
  describeUnreadable,
  isCustomerFile,
  isHeic,
} from "@/lib/photo/process";

const file = (name: string, type = "") => ({ name, type });

describe("photos that could not be read", () => {
  it("says nothing when everything was read", () => {
    expect(describeUnreadable([])).toBeNull();
  });

  it("knows an iPhone photo by its name or its type", () => {
    expect(isHeic(file("IMG_0001.HEIC"))).toBe(true);
    expect(isHeic(file("IMG_0001.heif"))).toBe(true);
    expect(isHeic(file("photo", "image/heic"))).toBe(true);
    expect(isHeic(file("IMG_0001.jpg", "image/jpeg"))).toBe(false);
  });

  it("names HEIC and what to do about it", () => {
    const message = describeUnreadable([file("a.HEIC"), file("b.heic"), file("c.heic")]);
    expect(message).toMatch(/^3 photos couldn’t be read\./);
    expect(message).toMatch(/HEIC/);
    expect(message).toMatch(/Safari/);
    expect(message).toMatch(/JPEG/);
  });

  it("names HEIC when most of them are", () => {
    expect(describeUnreadable([file("a.heic"), file("b.heic"), file("c.jpg")])).toMatch(
      /Most are HEIC/,
    );
  });

  it("names TIFF", () => {
    expect(describeUnreadable([file("scan.tif")])).toMatch(/^1 photo couldn’t be read\. It is a TIFF file/);
  });

  it("falls back to damaged or unsupported", () => {
    expect(describeUnreadable([file("broken.jpg")])).toMatch(/damaged/);
  });
});

describe("files that are not photos", () => {
  it("says how many were left out, and why", () => {
    expect(describeLeftOut(0, false)).toBeNull();
    expect(describeLeftOut(1, false)).toBe("We left out 1 file because it isn’t a photo.");
    expect(describeLeftOut(3, true)).toBe(
      "We left out 3 files because they aren’t photos or videos.",
    );
  });

  it("does not count the hidden files a folder carries", () => {
    expect(isCustomerFile(file(".DS_Store"))).toBe(false);
    expect(isCustomerFile(file("notes.pdf"))).toBe(true);
  });
});

describe("ids on browsers without randomUUID", () => {
  it("makes a version 4 shaped id either way", () => {
    const shape = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(newId()).toMatch(shape);

    const original = globalThis.crypto.randomUUID;
    try {
      Object.defineProperty(globalThis.crypto, "randomUUID", {
        value: undefined,
        configurable: true,
      });
      const ids = new Set(Array.from({ length: 50 }, () => newId()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(shape);
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", {
        value: original,
        configurable: true,
      });
    }
  });
});
