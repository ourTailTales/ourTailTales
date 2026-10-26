import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storeChapters = vi.hoisted(() => ({ list: [] as unknown[] }));
const thumbs = vi.hoisted(() => ({ missing: new Set<string>(), size: 10 }));

vi.mock("@/lib/photo/assetStore", () => ({
  getFile: (id: string) => new File(["x"], `${id}.jpg`),
  getThumbBlob: (id: string) =>
    thumbs.missing.has(id) ? undefined : new Blob(["y".repeat(thumbs.size)], { type: "image/webp" }),
}));
vi.mock("@/lib/photo/pipeline", () => ({
  renderAiThumbnail: async () => new Blob(["x"], { type: "image/jpeg" }),
}));
vi.mock("@/store/useOurTailTalesStore", () => ({
  useOurTailTalesStore: { getState: () => ({ chapters: storeChapters.list }) },
}));

import {
  bookOutline,
  generateChapterStory,
  outlineDates,
  withKnownScene,
} from "@/lib/story/client";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { StoryDraft, StoryRequest } from "@/types/story";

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

describe("what a chapter shows the writer", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify(draft)));
    vi.stubGlobal("fetch", fetchMock);
    thumbs.missing.clear();
    thumbs.size = 10;
    storeChapters.list = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const ids = ["hero", "p1", "p2", "p3", "p4", "p5"];
  const photos = new Map<string, PhotoAsset>(
    ids.map((id, index) => [
      id,
      {
        id,
        capturedAt: Date.UTC(2010, 1, index + 1),
        orientation: "landscape",
        qualityScore: index / 10,
      } as PhotoAsset,
    ]),
  );
  const chapter = {
    id: "c2",
    index: 1,
    photoIds: ids,
    candidateIds: ids,
    heroPhotoId: "hero",
    dateLabel: "February 2010",
    places: [],
    startAt: Date.UTC(2010, 1, 1),
    endAt: Date.UTC(2010, 1, 6),
    title: "Chapter 2",
    blurb: "",
    aiStatus: "pending",
  } as unknown as Chapter;
  const context = { petName: "Biscuit", birthYear: "", deathYear: "" };

  const sent = (): StoryRequest =>
    JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string) as StoryRequest;

  it("attaches the opener and a picture of every photograph on the pages, numbered as the plan numbers them", async () => {
    await generateChapterStory(chapter, photos, context);
    const body = sent();
    expect(body.thumbnails).toHaveLength(1 + 5);
    expect(body.pictured).toEqual([1, 2, 3, 4, 5]);
    // The old few-best list is no longer how pictures are named.
    expect(body.spotlight).toBeUndefined();
    // The opener is drawn larger; the page photographs are the album's own thumbnails.
    expect(body.thumbnails[0]).toMatch(/^data:image\/jpeg;base64,/);
    expect(body.thumbnails[1]).toMatch(/^data:image\/webp;base64,/);
  });

  it("still names the best few for the layouts that keep room for words", async () => {
    const { spotlightIds } = await generateChapterStory(chapter, photos, context);
    expect(spotlightIds.length).toBeGreaterThan(0);
    expect(spotlightIds).not.toContain("hero");
  });

  it("draws a page photograph from its file when its thumbnail is gone, so the numbers stay true", async () => {
    thumbs.missing.add("p2");
    await generateChapterStory(chapter, photos, context);
    const body = sent();
    expect(body.pictured).toEqual([1, 2, 3, 4, 5]);
    expect(body.thumbnails[2]).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("stops attaching pictures at the request's weight budget, and says which were sent", async () => {
    thumbs.size = 1_000_000;
    await generateChapterStory(chapter, photos, context);
    const body = sent();
    const total = body.thumbnails.reduce((sum, thumbnail) => sum + thumbnail.length, 0);
    expect(total).toBeLessThanOrEqual(3_000_000);
    expect(body.pictured).toEqual([1, 2]);
    expect(body.thumbnails).toHaveLength(1 + 2);
  });

  it("sends the book around the chapter, with what the others are called and how they open", async () => {
    storeChapters.list = [
      {
        ...chapter,
        id: "c1",
        index: 0,
        startAt: Date.UTC(2009, 2, 15),
        endAt: Date.UTC(2009, 7, 23),
        title: "Small Feet, Long Halls",
        blurb: "Everything was new. The rest followed.",
        aiStatus: "done",
        places: [{ city: "Washington" }],
      },
      chapter,
    ];
    await generateChapterStory(chapter, photos, context, undefined, {
      chapterNumber: 2,
      chapterCount: 2,
    });
    const book = sent().book!;
    expect(book.chapters).toHaveLength(2);
    expect(book.chapters[0]).toMatchObject({
      n: 1,
      dates: "March – August 2009",
      places: ["Washington"],
      title: "Small Feet, Long Halls",
      opening: "Everything was new. The rest followed.",
    });
    // An unwritten chapter gives its dates and how long the album was quiet, not a title.
    expect(book.chapters[1]).toMatchObject({ n: 2, dates: "February 2010" });
    expect(book.chapters[1]!.title).toBeUndefined();
    expect(book.chapters[1]!.gapDays).toBeGreaterThan(150);
  });

  it("sends no outline for a book of one chapter", async () => {
    storeChapters.list = [chapter];
    await generateChapterStory(chapter, photos, context);
    expect(sent().book).toBeUndefined();
  });
});

describe("the book outline", () => {
  it("writes dates in the date labels' own style, which the writer copies", () => {
    expect(outlineDates(Date.UTC(2009, 2, 15), Date.UTC(2009, 2, 30))).toBe("March 2009");
    expect(outlineDates(Date.UTC(2009, 2, 15), Date.UTC(2009, 7, 23))).toBe("March – August 2009");
    expect(outlineDates(Date.UTC(2009, 9, 9), Date.UTC(2010, 11, 15))).toBe(
      "October 2009 – December 2010",
    );
    expect(outlineDates(null, null)).toBe("");
  });

  it("keeps the chapters in book order and leaves out the words of unwritten ones", () => {
    const base = { photoIds: ["a"], places: [], dateLabel: "x", blurb: "Done. More.", title: "T" };
    const outline = bookOutline([
      { ...base, id: "b", index: 1, startAt: 3, endAt: 4, aiStatus: "pending" },
      { ...base, id: "a", index: 0, startAt: 1, endAt: 2, aiStatus: "done" },
    ] as unknown as Chapter[]);
    expect(outline.chapters.map((entry) => entry.n)).toEqual([1, 2]);
    expect(outline.chapters[0]!.opening).toBe("Done. More.");
    expect(outline.chapters[1]!.opening).toBeUndefined();
  });
});

describe("a chapter that finished meanwhile with the same title or words", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const chapter = {
    id: "c2",
    index: 1,
    photoIds: ["h", "p"],
    candidateIds: ["h", "p"],
    heroPhotoId: "h",
    dateLabel: "x",
    places: [],
    startAt: null,
    endAt: null,
    title: "Chapter 2",
    blurb: "",
    aiStatus: "pending",
  } as unknown as Chapter;
  const photos = new Map<string, PhotoAsset>(
    ["h", "p"].map((id) => [id, { id, capturedAt: null, orientation: "landscape", qualityScore: 0.5 } as PhotoAsset]),
  );
  const finished = {
    ...chapter,
    id: "c1",
    index: 0,
    title: "Running the Halls",
    blurb: "Visitors came and went, but the routine stayed the same.",
    aiStatus: "done",
  };
  const context = { petName: "Biscuit", birthYear: "", deathYear: "" };

  it("asks once more, with the book as it stands, and takes the second answer", async () => {
    storeChapters.list = [finished, chapter];
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...draft, title: "Running the halls" })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...draft, title: "Parties and Patrol Cars" })));
    const { story } = await generateChapterStory(chapter, photos, context);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const again = JSON.parse(fetchMock.mock.calls[1]![1].body as string) as StoryRequest;
    expect(again.alreadyUsed?.titles).toContain("Running the Halls");
    expect(again.book?.chapters[0]?.title).toBe("Running the Halls");
    expect(story.title).toBe("Parties and Patrol Cars");
  });

  it("takes the sentence with another's words out, without asking again, when the rest stands", async () => {
    storeChapters.list = [finished, chapter];
    const rest =
      "Biscuit claimed the front step every morning that spring and barked at the mail van until it was out of sight. " +
      "Afternoons went to the long hallway and a tennis ball.";
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...draft, blurb: `Visitors came and went, but the routine stayed the same. ${rest}` })),
    );
    const { story } = await generateChapterStory(chapter, photos, context);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(story.blurb).toBe(rest);
  });

  it("asks once more when taking out the sentence with another's words would leave too little", async () => {
    storeChapters.list = [finished, chapter];
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...draft, blurb: "Snow fell. Visitors came and went, but the routine stayed the same." })))
      .mockResolvedValueOnce(new Response(JSON.stringify(draft)));
    await generateChapterStory(chapter, photos, context);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("asks only once, and not at all when nothing clashes", async () => {
    storeChapters.list = [finished, chapter];
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ...draft, title: "Running the Halls" })));
    await generateChapterStory(chapter, photos, context);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify(draft)));
    await generateChapterStory(chapter, photos, context);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("what the writer is told about dates", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify(draft)));
    vi.stubGlobal("fetch", fetchMock);
    thumbs.missing.clear();
    thumbs.size = 10;
    storeChapters.list = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const COPIED = Date.UTC(2026, 9, 14);
  const ids = ["hero", "p1", "p2", "p3", "p4", "p5"];
  const album = (dated: (index: number) => boolean) =>
    new Map<string, PhotoAsset>(
      ids.map((id, index) => [
        id,
        {
          id,
          capturedAt: dated(index) ? Date.UTC(2019, 6, index + 1) : COPIED + index * 60_000,
          dateSource: dated(index) ? "exif" : "lastModified",
          orientation: "landscape",
          qualityScore: index / 10,
        } as PhotoAsset,
      ]),
    );
  const chapterOf = (patch: Partial<Chapter>): Chapter =>
    ({
      id: "c1",
      index: 0,
      photoIds: ids,
      candidateIds: ids,
      heroPhotoId: "hero",
      places: [],
      title: "Chapter 1",
      blurb: "",
      aiStatus: "pending",
      ...patch,
    }) as unknown as Chapter;
  const context = { petName: "Biscuit", birthYear: "", deathYear: "" };
  const sent = (): StoryRequest => JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string) as StoryRequest;

  it("says the dates are unknown for copied files, and sends none of theirs", async () => {
    const photos = album(() => false);
    await generateChapterStory(chapterOf({ startAt: null, endAt: null, dateLabel: "" }), photos, context);
    const body = sent();
    expect(body.datesUnknown).toBe(true);
    expect(body.dateLabel).toBe("");
    expect(body.seasons).toEqual([]);
    expect(body.photos!.every((entry) => entry.on === undefined)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/2026/);
  });

  it("sends a mostly undated chapter as undated, even the camera's few dates in it", async () => {
    const photos = album((index) => index < 2);
    await generateChapterStory(chapterOf({ startAt: null, endAt: null, dateLabel: "" }), photos, context);
    const body = sent();
    expect(body.datesUnknown).toBe(true);
    expect(body.seasons).toEqual([]);
    expect(body.photos!.every((entry) => entry.on === undefined)).toBe(true);
  });

  it("sends a dated chapter the camera's dates only, and its seasons from them", async () => {
    const photos = album((index) => index !== 3);
    await generateChapterStory(
      chapterOf({ startAt: Date.UTC(2019, 6, 1), endAt: Date.UTC(2019, 6, 6), dateLabel: "July 2019" }),
      photos,
      context,
    );
    const body = sent();
    expect(body.datesUnknown).toBeUndefined();
    expect(body.dateLabel).toBe("July 2019");
    expect(body.seasons).toEqual(["summer (100% of photos)"]);
    // Photograph 3 on the pages is "p3", the copied one: no date for it.
    expect(body.photos!.map((entry) => entry.on)).toEqual(["2019-07-02", "2019-07-03", undefined, "2019-07-05", "2019-07-06"]);
    expect(JSON.stringify(body)).not.toMatch(/2026/);
  });

  it("gives an undated chapter no dates in the book's outline", () => {
    const outline = bookOutline([
      chapterOf({ id: "c1", index: 0, startAt: null, endAt: null, dateLabel: "" }),
      chapterOf({ id: "c2", index: 1, startAt: null, endAt: null, dateLabel: "" }),
    ]);
    expect(outline.chapters.map((entry) => entry.dates)).toEqual(["", ""]);
    expect(outline.chapters.some((entry) => entry.gapDays !== undefined)).toBe(false);
  });
});
