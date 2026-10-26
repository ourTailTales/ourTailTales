import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContent };
    },
  };
});

import { MediaResolution, ThinkingLevel } from "@google/genai";

import { createGeminiProvider } from "@/lib/ai/gemini";
import { SUGGESTED_THEMES } from "@/lib/ai/themes";
import type { StoryRequest } from "@/types/story";
import { SCENE_IDS } from "@/types/theme";

const chapter: StoryRequest = {
  petName: "Rocket",
  lifespan: "",
  dateLabel: "Spring 2016",
  photoCount: 10,
  selectedCount: 8,
  places: [],
  seasons: [],
  thumbnails: ["data:image/jpeg;base64,AAAA"],
  chapterNumber: 1,
  chapterCount: 5,
};

const story = JSON.stringify({
  title: "The Lawn Was His",
  dateLabel: "Spring 2016",
  blurb: "Spring meant one thing: the lawn.",
});

function reply(text: string) {
  return {
    text,
    usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 90, thoughtsTokenCount: 0 },
  };
}

describe("the Gemini provider's cost settings", () => {
  beforeEach(() => {
    generateContent.mockReset();
    process.env.GEMINI_API_KEY = "test";
    delete process.env.AI_MODEL;
  });

  it("uses Flash-Lite with minimal thinking and low media resolution", async () => {
    generateContent.mockResolvedValue(reply(story));
    const usage = vi.fn();
    const provider = createGeminiProvider();
    await provider.generateStory(chapter, undefined, { onUsage: usage });

    const request = generateContent.mock.calls[0]![0];
    expect(request.model).toBe("gemini-flash-lite-latest");
    expect(request.config.thinkingConfig).toEqual({ thinkingLevel: ThinkingLevel.MINIMAL });
    expect(request.config.mediaResolution).toBe(MediaResolution.MEDIA_RESOLUTION_LOW);
    // Copy, the page grouping, a line for each page and a note for each page
    // of two; still a cap.
    expect(request.config.maxOutputTokens).toBeLessThanOrEqual(3000);
    expect(usage).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "chapter", inputTokens: 1200, outputTokens: 90, images: 1 }),
    );
  });

  it("asks again without the thinking setting when a model rejects it", async () => {
    generateContent
      .mockRejectedValueOnce(new Error("400 INVALID_ARGUMENT: thinking level is not supported"))
      .mockResolvedValueOnce(reply(story));
    const provider = createGeminiProvider();
    const draft = await provider.generateStory(chapter);

    expect(draft.title).toBe("The Lawn Was His");
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent.mock.calls[1]![0].config.thinkingConfig).toBeUndefined();
  });

  it("does not hide other failures behind the retry", async () => {
    generateContent.mockRejectedValue(new Error("503 overloaded"));
    await expect(createGeminiProvider().generateStory(chapter)).rejects.toThrow("503");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

describe("the Gemini profile call", () => {
  beforeEach(() => {
    generateContent.mockReset();
    process.env.GEMINI_API_KEY = "test";
    delete process.env.AI_MODEL;
  });

  const answer = (extra: Record<string, unknown>) =>
    reply(
      JSON.stringify({
        appearance: "a caramel dog",
        accessories: [],
        motifs: [],
        palettes: [],
        ...extra,
      }),
    );

  const request = (thumbnails: string[]) => ({ petName: "Biscuit", thumbnails });

  it("asks for the vibe and the cover pick, with the shared vocabulary", async () => {
    generateContent.mockResolvedValue(answer({}));
    await createGeminiProvider().generateProfile(request(["data:image/jpeg;base64,AAAA"]));

    const schema = generateContent.mock.calls[0]![0].config.responseSchema;
    expect(schema.required).toEqual(expect.arrayContaining(["vibe", "coverPhoto"]));
    expect(schema.properties.vibe.properties.personality.enum).toEqual([
      "sweet",
      "playful",
      "adventurous",
      "cozy",
      "gentle",
      "goofy",
      "regal",
    ]);
    expect(schema.properties.vibe.properties.energy.enum).toEqual(["calm", "lively"]);
    // Every theme the profile may suggest (`lib/ai/themes`), the newer ones among them.
    expect(schema.properties.vibe.properties.suggestedTheme.enum).toEqual([...SUGGESTED_THEMES]);
    expect(schema.properties.vibe.properties.suggestedTheme.enum).toEqual(
      expect.arrayContaining(["garden", "seaside", "woodland", "meadow", "winter", "cafe", "desert"]),
    );
  });

  it("labels each photograph so the cover pick names the one it means", async () => {
    generateContent.mockResolvedValue(answer({}));
    await createGeminiProvider().generateProfile(
      request(["data:image/jpeg;base64,AAAA", "data:image/png;base64,BBBB"]),
    );
    const parts = generateContent.mock.calls[0]![0].contents[0].parts;
    expect(parts.slice(1)).toEqual([
      { text: "Photograph 1:" },
      { inlineData: { mimeType: "image/jpeg", data: "AAAA" } },
      { text: "Photograph 2:" },
      { inlineData: { mimeType: "image/png", data: "BBBB" } },
    ]);
  });

  it("returns the pick in the browser's numbering when a thumbnail was refused", async () => {
    // The second thumbnail is not an image the model is sent, so the model's
    // "Photograph 2" is the browser's third thumbnail.
    generateContent.mockResolvedValue(
      answer({ vibe: { personality: "sweet", energy: "calm", suggestedTheme: "garden" }, coverPhoto: 2 }),
    );
    const profile = await createGeminiProvider().generateProfile(
      request([
        "data:image/jpeg;base64,AAAA",
        "data:image/gif;base64,R0lG",
        "data:image/jpeg;base64,CCCC",
      ]),
    );
    expect(profile.coverIndex).toBe(2);
    expect(profile.vibe).toEqual({ personality: "sweet", energy: "calm", suggestedTheme: "garden" });
  });

  it("drops a pick of a photograph the model was never shown", async () => {
    generateContent.mockResolvedValue(answer({ coverPhoto: 3 }));
    const profile = await createGeminiProvider().generateProfile(
      request(["data:image/jpeg;base64,AAAA", "not a data url", "data:image/jpeg;base64,CCCC"]),
    );
    expect(profile.coverIndex).toBeUndefined();
  });

  it("keeps the description and colors when the vibe comes back wrong", async () => {
    generateContent.mockResolvedValue(
      answer({ vibe: { personality: "majestic", energy: "medium" }, coverPhoto: "best" }),
    );
    const profile = await createGeminiProvider().generateProfile(
      request(["data:image/jpeg;base64,AAAA"]),
    );
    expect(profile.appearance).toBe("a caramel dog");
    expect(profile).not.toHaveProperty("vibe");
    expect(profile).not.toHaveProperty("coverIndex");
  });
});

describe("the Gemini chapter call's scene", () => {
  beforeEach(() => {
    generateContent.mockReset();
    process.env.GEMINI_API_KEY = "test";
  });

  it("asks for one of the shared scenes, and returns it", async () => {
    generateContent.mockResolvedValue(
      reply(JSON.stringify({ ...JSON.parse(story), scene: "lake" })),
    );
    const draft = await createGeminiProvider().generateStory(chapter);

    const schema = generateContent.mock.calls[0]![0].config.responseSchema;
    expect(schema.required).toContain("scene");
    expect(schema.properties.scene.enum).toEqual([...SCENE_IDS]);
    expect(draft.scene).toBe("lake");
  });

  it("returns the chapter without a scene the designs do not know", async () => {
    generateContent.mockResolvedValue(
      reply(JSON.stringify({ ...JSON.parse(story), scene: "volcano" })),
    );
    const draft = await createGeminiProvider().generateStory(chapter);
    expect(draft.title).toBe("The Lawn Was His");
    expect(draft).not.toHaveProperty("scene");
  });
});

describe("the Gemini chapter call's pictures", () => {
  beforeEach(() => {
    generateContent.mockReset();
    process.env.GEMINI_API_KEY = "test";
  });

  const image = "data:image/webp;base64,AAAA";
  const photos = [1, 2, 3].map((i) => ({ i, orientation: "landscape" as const }));

  it("labels the opener and every page picture with its photograph number", async () => {
    generateContent.mockResolvedValue(reply(story));
    await createGeminiProvider().generateStory({
      ...chapter,
      photos,
      thumbnails: [image, image, image, image],
      pictured: [1, 2, 3],
    });
    const parts = generateContent.mock.calls[0]![0].contents[0].parts as { text?: string }[];
    const labels = parts.filter((part) => part.text && part.text.length < 40).map((part) => part.text);
    expect(labels).toEqual(["Opening photograph:", "Photograph 1:", "Photograph 2:", "Photograph 3:"]);
  });

  it("keeps each label on its own picture when one is refused on the way out", async () => {
    generateContent.mockResolvedValue(reply(story));
    await createGeminiProvider().generateStory({
      ...chapter,
      photos,
      thumbnails: [image, "not a picture", image, image],
      pictured: [1, 2, 3],
    });
    const parts = generateContent.mock.calls[0]![0].contents[0].parts as { text?: string }[];
    const labels = parts.filter((part) => part.text && part.text.length < 40).map((part) => part.text);
    expect(labels).toEqual(["Opening photograph:", "Photograph 2:", "Photograph 3:"]);
  });

  it("asks for a note on each page and a closing line, and returns them", async () => {
    generateContent.mockResolvedValue(
      reply(
        JSON.stringify({
          ...JSON.parse(story),
          pages: [{ photos: [1, 2], caption: "Hat on", note: "Rocket has eaten the decorations." }],
          closingLine: "Rocket, first to every door",
        }),
      ),
    );
    const draft = await createGeminiProvider().generateStory(chapter);
    const schema = generateContent.mock.calls[0]![0].config.responseSchema;
    expect(schema.properties.pages.items.required).toContain("note");
    expect(schema.properties).toHaveProperty("closingLine");
    expect(draft.pages![0]!.note).toBe("Rocket has eaten the decorations.");
    expect(draft.closingLine).toBe("Rocket, first to every door");
  });
});
