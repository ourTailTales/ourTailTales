import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The browser-only pieces: which photos have files, and how a thumbnail is
// rendered. A photo id containing "broken" fails to render, and one
// containing "gone" has no file, like a photo released mid-session.
vi.mock("@/lib/photo/assetStore", () => ({
  getFile: (id: string) => (id.includes("gone") ? undefined : new File(["x"], `${id}.jpg`)),
}));
vi.mock("@/lib/photo/pipeline", () => ({
  renderAiThumbnail: async (file: File) => {
    if (file.name.includes("broken")) throw new Error("decode failed");
    return new Blob([file.name], { type: "image/jpeg" });
  },
}));

import { coverPhotoIdFrom, generatePetProfile, lookAtPet } from "@/lib/story/profile";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { PetProfile } from "@/types/story";

const profile: PetProfile = {
  appearance: "a grey cat",
  accessories: [],
  motifs: [],
  palettes: [],
};

describe("coverPhotoIdFrom", () => {
  const sent = ["p1", "p2", "p3"];

  it("maps the 0-based pick to the photo sent in that position", () => {
    expect(coverPhotoIdFrom({ coverIndex: 0 }, sent)).toBe("p1");
    expect(coverPhotoIdFrom({ coverIndex: 2 }, sent)).toBe("p3");
  });

  it("is null for no pick, or a pick that names nothing sent", () => {
    for (const coverIndex of [undefined, -1, 3, 1.5, Number.NaN]) {
      expect(coverPhotoIdFrom({ coverIndex }, sent), String(coverIndex)).toBeNull();
    }
    expect(coverPhotoIdFrom(null, sent)).toBeNull();
    expect(coverPhotoIdFrom(undefined, sent)).toBeNull();
    expect(coverPhotoIdFrom({ coverIndex: 0 }, [])).toBeNull();
  });
});

describe("lookAtPet", () => {
  const photo = (id: string): PhotoAsset =>
    ({ id, usable: true, isDuplicate: false, qualityScore: 0.5 }) as PhotoAsset;
  const chapterOf = (index: number, ids: string[]): Chapter =>
    ({ id: `c${index}`, index, photoIds: ids, candidateIds: ids, heroPhotoId: ids[0] }) as Chapter;
  const meta = { petName: "Biscuit", coverPhotoId: null } as unknown as BookMeta;

  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const answer = (body: PetProfile) =>
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

  it("returns the sent ids in the order sent, skipping a photo that did not render", async () => {
    answer({ ...profile, coverIndex: 1 });
    const look = await lookAtPet({
      meta,
      chapters: [chapterOf(0, ["a"]), chapterOf(1, ["b-broken"]), chapterOf(2, ["c"])],
      photos: [photo("a"), photo("b-broken"), photo("c")],
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.thumbnails).toHaveLength(2);
    expect(look.sentPhotoIds).toEqual(["a", "c"]);
    // The model's second picture is "c", not the broken "b" that was never sent.
    expect(look.coverPhotoId).toBe("c");
    expect(look.profile.coverIndex).toBe(1);
  });

  it("skips a photo whose file is gone without shifting the pick", async () => {
    answer({ ...profile, coverIndex: 0 });
    const look = await lookAtPet({
      meta,
      chapters: [chapterOf(0, ["a-gone"]), chapterOf(1, ["b"])],
      photos: [photo("a-gone"), photo("b")],
    });
    expect(look.sentPhotoIds).toEqual(["b"]);
    expect(look.coverPhotoId).toBe("b");
  });

  it("reports no cover when the model picked none", async () => {
    answer(profile);
    const look = await lookAtPet({
      meta,
      chapters: [chapterOf(0, ["a"])],
      photos: [photo("a")],
    });
    expect(look.coverPhotoId).toBeNull();
  });

  it("keeps generatePetProfile returning the profile alone", async () => {
    answer({ ...profile, coverIndex: 0 });
    const result = await generatePetProfile({
      meta,
      chapters: [chapterOf(0, ["a"])],
      photos: [photo("a")],
    });
    expect(result).toEqual({ ...profile, coverIndex: 0 });
  });
});
