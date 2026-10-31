import { describe, expect, it } from "vitest";

import { SCRAPBOOK_THEMES } from "@/lib/book/design/designs/registry";
import { kitFor, petKind } from "@/lib/book/design/themes/kits";
import { SCENE_IDS } from "@/types/theme";

describe("pieces drawn for one animal", () => {
  it("reads the kind of animal from what the owner typed", () => {
    expect(petKind("Dog")).toBe("dog");
    expect(petKind(" puppy ")).toBe("dog");
    expect(petKind("cat")).toBe("cat");
    expect(petKind("Kitten")).toBe("cat");
    expect(petKind("bearded dragon")).toBe("other");
    expect(petKind("")).toBeUndefined();
    expect(petKind(undefined)).toBeUndefined();
  });

  it("gives every theme's dog book, and every book that never said, exactly the pieces it had before", () => {
    for (const theme of Object.values(SCRAPBOOK_THEMES)) {
      for (const scene of SCENE_IDS) {
        for (const memorial of [false, true]) {
          const base = { theme, scene, season: null, memorial };
          const before = kitFor({ ...base, pet: "dog" });
          expect(kitFor(base)).toEqual(before);
          // No cat-only piece ever reaches a dog's page.
          const all = Object.values(before).flat();
          expect(all.every((item) => !item.pets || item.pets.includes("dog"))).toBe(true);
        }
      }
    }
  });

  it("swaps Sweet Treats' bone cookie and balloon dog for a fish cookie and a balloon cat", () => {
    const arts = (pet: "dog" | "cat" | "other", scene: "home" | "park" = "home") =>
      Object.values(kitFor({ theme: SCRAPBOOK_THEMES.treats, scene, season: null, memorial: false, pet }))
        .flat()
        .map((item) => item.art);
    expect(arts("dog")).toEqual(expect.arrayContaining(["treats-bone-cookie", "treats-balloon-dog"]));
    expect(arts("cat")).toEqual(expect.arrayContaining(["treats-fish-cookie", "treats-balloon-cat"]));
    expect(arts("cat").some((art) => art === "treats-bone-cookie" || art === "treats-balloon-dog")).toBe(false);
    expect(arts("cat", "park")).toContain("treats-balloon-cat");
    expect(arts("other").some((art) => /bone|fish|balloon-(dog|cat)/.test(art))).toBe(false);
  });
});
