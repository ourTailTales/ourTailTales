import { describe, expect, it } from "vitest";

import {
  COVER_LAYOUTS,
  DEFAULT_COVER_LAYOUT,
  LEGACY_COVER_LAYOUTS,
  coverLayoutSpec,
  coverLayoutUnlocked,
  coverLetteringOf,
  coverStyleOf,
  isCoverLayoutId,
  migrateCoverMeta,
} from "@/lib/book/coverLayouts";
import type { BookMeta, CoverLayoutId } from "@/types/book";

const BOOK: BookMeta = { petName: "Biscuit", birthYear: "2014", deathYear: "", coverPhotoId: "p1" };

describe("the cover styles", () => {
  it("offers six compositions, each described", () => {
    expect(COVER_LAYOUTS.map((layout) => layout.id)).toEqual(["classic", "snapshot", "full-photo", "collage", "portrait", "monogram"]);
    for (const layout of COVER_LAYOUTS) {
      expect(layout.label).toBeTruthy();
      expect(layout.description).toBeTruthy();
    }
    expect(COVER_LAYOUTS.filter((layout) => layout.photos === "several").map((layout) => layout.id)).toEqual(["collage"]);
  });

  it("gives away exactly one, and locks the rest behind an account", () => {
    const free = COVER_LAYOUTS.filter((layout) => layout.free);
    expect(free.map((layout) => layout.id)).toEqual([DEFAULT_COVER_LAYOUT]);
    for (const layout of COVER_LAYOUTS) {
      expect(coverLayoutUnlocked(layout.id, true)).toBe(true);
      expect(coverLayoutUnlocked(layout.id, false)).toBe(layout.free);
    }
  });

  it("falls back to the classic cover for anything it does not know", () => {
    expect(isCoverLayoutId("snapshot")).toBe(true);
    expect(isCoverLayoutId("keepsake")).toBe(false);
    expect(isCoverLayoutId("nonsense")).toBe(false);
    expect(coverLayoutSpec("nonsense" as CoverLayoutId).id).toBe(DEFAULT_COVER_LAYOUT);
    expect(coverStyleOf({})).toBe("classic");
    expect(coverStyleOf({ coverLayoutId: "nonsense" as CoverLayoutId })).toBe("classic");
  });
});

describe("a book saved with the old cover styles", () => {
  it("reads each retired style as the style that replaced it", () => {
    expect(coverStyleOf({ coverLayoutId: "minimal" })).toBe("full-photo");
    expect(coverStyleOf({ coverLayoutId: "editorial" })).toBe("full-photo");
    expect(coverStyleOf({ coverLayoutId: "keepsake" })).toBe("monogram");
    expect(coverStyleOf({ coverLayoutId: "portrait" })).toBe("portrait");
    expect(coverStyleOf({ coverLayoutId: "monogram" })).toBe("monogram");
    expect(coverStyleOf({ coverLayoutId: "classic" })).toBe("classic");
    for (const successor of Object.values(LEGACY_COVER_LAYOUTS)) expect(isCoverLayoutId(successor)).toBe(true);
  });

  it("carries a font choice across as the theme's script or display lettering, where it ever showed", () => {
    // Handwriting becomes the theme's script; the serifs and the sans its display face.
    expect(coverLetteringOf({ coverLayoutId: "minimal", coverFontId: "caveat" })).toBe("script");
    expect(coverLetteringOf({ coverLayoutId: "editorial", coverFontId: "playfair" })).toBe("display");
    expect(coverLetteringOf({ coverLayoutId: "keepsake", coverFontId: "cover" })).toBe("display");
    expect(coverLetteringOf({ coverLayoutId: "portrait", coverFontId: "sans" })).toBe("display");
    // Merienda was where every old cover started: the style decides.
    expect(coverLetteringOf({ coverLayoutId: "minimal", coverFontId: "display" })).toBeNull();
    // A scrapbook theme's classic cover lettered its own name and never showed the setting.
    expect(coverLetteringOf({ coverLayoutId: "classic", coverFontId: "caveat", themeId: "garden" })).toBeNull();
    expect(coverLetteringOf({ coverFontId: "caveat" })).toBeNull();
    // Clean Classic's classic cover was the old editor's cover, where it did.
    expect(coverLetteringOf({ coverLayoutId: "classic", coverFontId: "caveat", themeId: "classic" })).toBe("script");
    // A choice made since wins.
    expect(coverLetteringOf({ coverLayoutId: "minimal", coverFontId: "caveat", coverLettering: "display" })).toBe("display");
  });

  it("is brought across whole: the style, the lettering, and the old position and size let go", () => {
    const old: BookMeta = {
      ...BOOK,
      coverLayoutId: "editorial",
      coverFontId: "caveat",
      coverNameAnchor: "top-left",
      coverNameSize: 9,
      coverNameBold: false,
      coverNameUnderline: true,
    };
    const migrated = migrateCoverMeta(old);
    expect(migrated).toEqual({ ...BOOK, coverLayoutId: "full-photo", coverLettering: "script" });
    // Nothing else about the book is touched, and migrating twice changes nothing.
    expect(migrateCoverMeta(migrated)).toBe(migrated);

    const keepsake = migrateCoverMeta({ ...BOOK, coverLayoutId: "keepsake", coverFontId: "display", coverNameAnchor: "middle-center" });
    expect(keepsake).toEqual({ ...BOOK, coverLayoutId: "monogram" });
  });

  it("leaves a book with nothing to bring across as it is", () => {
    expect(migrateCoverMeta(BOOK)).toBe(BOOK);
    const today: BookMeta = { ...BOOK, coverLayoutId: "collage", coverLettering: "display" };
    expect(migrateCoverMeta(today)).toBe(today);
  });
});
