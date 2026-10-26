import { describe, expect, it } from "vitest";

import { parsePetProfile, parseStoryDraft } from "@/lib/ai/provider";

const palette = {
  name: "Red collar, golden coat",
  reason: "Picks up his red collar.",
  paper: "#FBF6EE",
  ink: "#2b1d16",
  accent: "a33b2f",
  tape: ["#f2c9a0", "#e8a598", "#c9d8c0", "#f5e0b8"],
  scraps: ["#f7e6d4", "#f3dcd6", "#e6eee0"],
  doodle: "#a33b2f",
};

describe("parsePetProfile", () => {
  it("normalises hex and keeps up to three palettes", () => {
    const profile = parsePetProfile(
      JSON.stringify({
        appearance: " a caramel dog ",
        accessories: [{ item: "collar", color: "red" }],
        motifs: ["tennis ball"],
        palettes: [palette, palette, palette, palette],
      }),
      "test",
    );
    expect(profile.appearance).toBe("a caramel dog");
    expect(profile.palettes).toHaveLength(3);
    expect(profile.palettes[0]!.accent).toBe("#a33b2f");
    expect(profile.palettes[0]!.paper).toBe("#fbf6ee");
  });

  it("drops a broken palette rather than the whole profile", () => {
    const profile = parsePetProfile(
      JSON.stringify({
        appearance: "a grey cat",
        accessories: [],
        motifs: [],
        palettes: [{ ...palette, ink: "dark brown" }, palette],
      }),
      "test",
    );
    expect(profile.palettes).toHaveLength(1);
  });

  it("refuses something that is not JSON", () => {
    expect(() => parsePetProfile("not json", "test")).toThrow();
  });
});

describe("parseStoryDraft", () => {
  const draftWith = (captions: string[]) =>
    JSON.stringify({
      title: "Big Wide World",
      dateLabel: "Summer 2026",
      blurb: "The lawn was his, and he took it one roll at a time.",
      pages: captions.map((caption, index) => ({ photos: [index], caption })),
    });

  it("drops a line about the photograph and keeps its page", () => {
    const draft = parseStoryDraft(
      draftWith(["Right up close to the lens", "Back at the lake by June"]),
      "test",
    );
    // The page is still there, and still has its photograph: only the line
    // goes, and the page falls back to the month it was taken.
    expect(draft.pages).toHaveLength(2);
    expect(draft.pages?.[0]).toEqual({ photos: [0] });
    expect(draft.pages?.[1]?.caption).toBe("Back at the lake by June");
  });

  it("holds a page's note and the closing line to the same rule, and drops empty ones", () => {
    const draft = parseStoryDraft(
      JSON.stringify({
        title: "T",
        dateLabel: "D",
        blurb: "B",
        pages: [
          { photos: [1, 2], caption: "Hat on", note: "Posing for the camera again." },
          { photos: [3, 4], caption: "", note: "  Soaked to the ears and delighted.  " },
        ],
        closingLine: "Somebody's best picture yet",
      }),
      "test",
    );
    expect(draft.pages).toEqual([
      { photos: [1, 2], caption: "Hat on" },
      { photos: [3, 4], note: "Soaked to the ears and delighted." },
    ]);
    expect(draft).not.toHaveProperty("closingLine");
  });

  it("keeps the angle, the other animal and the opener pick only when they are what was asked", () => {
    const draft = parseStoryDraft(
      JSON.stringify({ title: "T", dateLabel: "D", blurb: "B", angle: " deep snow ", otherAnimal: true, opener: 4 }),
      "test",
    );
    expect(draft).toMatchObject({ angle: "deep snow", otherAnimal: true, opener: 4 });
    const odd = parseStoryDraft(
      JSON.stringify({ title: "T", dateLabel: "D", blurb: "B", angle: 3, otherAnimal: "yes", opener: 0 }),
      "test",
    );
    expect(odd).not.toHaveProperty("angle");
    expect(odd).not.toHaveProperty("otherAnimal");
    expect(odd).not.toHaveProperty("opener");
  });

  it("keeps a draft with no pages at all", () => {
    const draft = parseStoryDraft(
      JSON.stringify({ title: "T", dateLabel: "D", blurb: "B" }),
      "test",
    );
    expect(draft.pages).toBeUndefined();
  });
});

describe("the profile's vibe and cover pick", () => {
  const base = {
    appearance: "a grey cat",
    accessories: [],
    motifs: [],
    palettes: [palette],
  };
  const parse = (extra: Record<string, unknown>, imageCount = 4) =>
    parsePetProfile(JSON.stringify({ ...base, ...extra }), "test", { imageCount });

  it("keeps a vibe made of the shared words, and the cover pick as a 0-based index", () => {
    const profile = parse({
      vibe: { personality: "playful", energy: "lively", suggestedTheme: "seaside" },
      coverPhoto: 3,
    });
    expect(profile.vibe).toEqual({
      personality: "playful",
      energy: "lively",
      suggestedTheme: "seaside",
    });
    expect(profile.coverIndex).toBe(2);
  });

  it("forgives case and spaces, not other words", () => {
    expect(
      parse({ vibe: { personality: " Goofy ", energy: "CALM", suggestedTheme: "Woodland" } }).vibe,
    ).toEqual({ personality: "goofy", energy: "calm", suggestedTheme: "woodland" });
    expect(
      parse({ vibe: { personality: "cheeky", energy: "calm", suggestedTheme: "garden" } }).vibe,
    ).toBeUndefined();
  });

  it("drops the vibe without its personality or energy, and keeps everything else", () => {
    for (const vibe of [
      { personality: "sweet" },
      { energy: "calm" },
      { personality: "sweet", energy: "sleepy" },
      "sweet",
      null,
      42,
    ]) {
      const profile = parse({ vibe, coverPhoto: 1 });
      expect(profile.vibe).toBeUndefined();
      expect(profile.appearance).toBe("a grey cat");
      expect(profile.palettes).toHaveLength(1);
      expect(profile.coverIndex).toBe(0);
    }
  });

  it("takes back every scrapbook theme the model may suggest", () => {
    for (const suggestedTheme of ["meadow", "winter", "cafe", "desert", "garden"]) {
      expect(parse({ vibe: { personality: "regal", energy: "calm", suggestedTheme } }).vibe?.suggestedTheme).toBe(
        suggestedTheme,
      );
    }
  });

  it("drops only the theme when it is not one the model may suggest", () => {
    for (const suggestedTheme of ["classic", "bold", "forgetmenot", "jungle", 3, undefined]) {
      expect(parse({ vibe: { personality: "regal", energy: "calm", suggestedTheme } }).vibe).toEqual({
        personality: "regal",
        energy: "calm",
      });
    }
  });

  it("treats 0, a number past the last photograph or a non-integer as no pick", () => {
    for (const coverPhoto of [0, -1, 5, 2.5, "first", null, true, undefined]) {
      expect(parse({ coverPhoto }, 4).coverIndex, String(coverPhoto)).toBeUndefined();
    }
    expect(parse({ coverPhoto: "2" }, 4).coverIndex).toBe(1);
    expect(parse({ coverPhoto: 4 }, 4).coverIndex).toBe(3);
  });

  it("keeps no cover pick when it cannot be checked against what was sent", () => {
    const profile = parsePetProfile(JSON.stringify({ ...base, coverPhoto: 1 }), "test");
    expect(profile.coverIndex).toBeUndefined();
  });

  it("still reads an older answer with neither", () => {
    const profile = parse({});
    expect(profile).not.toHaveProperty("vibe");
    expect(profile).not.toHaveProperty("coverIndex");
  });
});

describe("the chapter's scene", () => {
  const draft = (scene: unknown) =>
    parseStoryDraft(JSON.stringify({ title: "T", dateLabel: "D", blurb: "B", scene }), "test");

  it("keeps a scene from the shared list", () => {
    expect(draft("beach").scene).toBe("beach");
    expect(draft(" Forest ").scene).toBe("forest");
  });

  it("drops anything else and keeps the words", () => {
    for (const scene of ["seaside", "the beach", 3, null, ["beach"], undefined]) {
      const result = draft(scene);
      expect(result).not.toHaveProperty("scene");
      expect(result.title).toBe("T");
      expect(result.blurb).toBe("B");
    }
  });
});
