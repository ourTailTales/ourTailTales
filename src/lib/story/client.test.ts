import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/photo/assetStore", () => ({
  getFile: (id: string) => new File(["x"], `${id}.jpg`),
}));
vi.mock("@/lib/photo/pipeline", () => ({
  renderAiThumbnail: async () => new Blob(["x"], { type: "image/jpeg" }),
}));

import { generateChapterStory, withKnownScene } from "@/lib/story/client";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { StoryDraft } from "@/types/story";

const draft: StoryDraft = { title: "T", dateLabel: "D", blurb: "B" };

describe("withKnownScene", () => {
  it("keeps a scene from the shared list", () => {
    expect(withKnownScene({ ...draft, scene: "mountains" })).toEqual({
      ...draft,
      scene: "mountains",
    });
  });

  it("drops a scene this bundle has no ornaments for", () => {
    const unknown = { ...draft, scene: "volcano" } as unknown as StoryDraft;
    expect(withKnownScene(unknown)).toEqual(draft);
    expect(withKnownScene(draft)).toEqual(draft);
  });
});

describe("generateChapterStory", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const photos = new Map<string, PhotoAsset>(
    ["a", "b", "c"].map((id) => [
      id,
      { id, capturedAt: null, orientation: "landscape", qualityScore: 0.5 } as PhotoAsset,
    ]),
  );
  const chapter = {
    id: "c1",
    index: 0,
    photoIds: ["a", "b", "c"],
    candidateIds: ["a", "b", "c"],
    heroPhotoId: "a",
    dateLabel: "Summer",
  } as unknown as Chapter;

  it("passes the scene through in the returned story", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ...draft, scene: "beach", pages: [{ photos: [1, 2] }] })),
    );
    const { story } = await generateChapterStory(chapter, photos, {
      petName: "Biscuit",
      birthYear: "",
      deathYear: "",
    });
    expect(story.scene).toBe("beach");
    expect(story.pages).toEqual([{ photos: [1, 2] }]);
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/story");
  });

  it("returns the story without a scene the server gave none for", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(draft)));
    const { story } = await generateChapterStory(chapter, photos, {
      petName: "Biscuit",
      birthYear: "",
      deathYear: "",
    });
    expect(story).toEqual(draft);
  });
});
