import { beforeEach, describe, expect, it } from "vitest";

import {
  albumSignals,
  openingTheme,
  resolveTheme,
  themeOffer,
  type AlbumPhoto,
} from "@/lib/book/design";
import { setElementEdit } from "@/lib/book/page-edits";
import { paginateBook } from "@/lib/book/pagination";
import { proposeChapters } from "@/lib/photo/cluster";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { PetProfile, StoryDraft } from "@/types/story";
import type { SceneId, ThemeId } from "@/types/theme";

/**
 * The book settles on one look as its cover is first shown and keeps it:
 * the chapters arriving afterwards with their places and scenes only ever
 * offer another look, and the owner's pick always wins.
 */

const DAY = 86_400_000;

let serial = 0;
function photo(at: number | null, place?: { lat: number; lng: number }, dateSource: PhotoAsset["dateSource"] = "exif"): PhotoAsset {
  serial += 1;
  return {
    id: `photo-${serial}`,
    fileName: `${serial}.jpg`,
    fileSize: 2_000_000,
    capturedAt: at,
    dateSource: at === null ? "unknown" : dateSource,
    ...(place ? { lat: place.lat, lng: place.lng } : {}),
    width: 4032,
    height: 3024,
    orientation: "landscape",
    qualityScore: 0.7,
    dHash: serial.toString(16).padStart(16, "0"),
    fingerprint: `f-${serial}`,
    isDuplicate: false,
    usable: true,
    thumbUrl: "",
  };
}

const PORTLAND = { lat: 45.523, lng: -122.676 };
const CANNON_BEACH = { lat: 45.891, lng: -123.961 };
const MOUNT_HOOD = { lat: 45.373, lng: -121.696 };
const SEATTLE = { lat: 47.606, lng: -122.332 };
const CARMEL = { lat: 36.555, lng: -121.923 };
const MAUI = { lat: 20.8, lng: -156.33 };

/** Photographs in runs: `count` of them at a place, a few days apart, from `start`. */
function runs(groups: [{ lat: number; lng: number } | undefined, number, number][], dateSource: PhotoAsset["dateSource"] = "exif"): PhotoAsset[] {
  return groups.flatMap(([place, start, count]) =>
    Array.from({ length: count }, (_, index) => photo(start + index * 4 * DAY, place, dateSource)),
  );
}

/** The walk's GPS album: a dog's six years at home in Portland, with trips. */
const lifeWithTrips = (): PhotoAsset[] =>
  runs([
    [PORTLAND, Date.UTC(2016, 3, 2), 9],
    [CANNON_BEACH, Date.UTC(2017, 6, 8), 8],
    [MOUNT_HOOD, Date.UTC(2018, 11, 20), 8],
    [SEATTLE, Date.UTC(2020, 4, 3), 8],
    [CARMEL, Date.UTC(2022, 7, 14), 9],
  ]);

/** Three weeks down the coast: four stops, none of them home. */
const roadTrip = (): PhotoAsset[] =>
  runs([
    [SEATTLE, Date.UTC(2023, 6, 1), 6],
    [PORTLAND, Date.UTC(2023, 6, 5), 6],
    [CANNON_BEACH, Date.UTC(2023, 6, 9), 6],
    [CARMEL, Date.UTC(2023, 6, 14), 6],
  ]).map((entry, index) => ({ ...entry, capturedAt: Date.UTC(2023, 6, 1) + index * 0.8 * DAY }));

const META: BookMeta = {
  petName: "Biscuit",
  birthYear: "",
  deathYear: "",
  coverPhotoId: null,
  species: "dog",
  stillHere: true,
};

function profile(vibe: NonNullable<PetProfile["vibe"]> = { personality: "sweet", energy: "lively", suggestedTheme: "garden" }): PetProfile {
  return { appearance: "a golden pup", accessories: [], motifs: [], palettes: [], vibe };
}

const metaWith = (patch: Partial<BookMeta>): BookMeta => ({ ...META, ...patch });
const signals = (photos: AlbumPhoto[]) => albumSignals(photos);

describe("the book's first look, from what is known before any chapter", () => {
  it("is Garden Party for a life at home with holidays in it, however far the holidays went", () => {
    const album = signals(lifeWithTrips());
    expect(album.places).toBe(5);
    expect(album.spreadKm).toBeGreaterThan(900);
    expect(openingTheme(metaWith({ petProfile: profile() }), album)).toEqual({
      id: "garden",
      reason: "Soft florals suit almost every book",
    });
  });

  it("is Road Trip for a few weeks spent in four far-apart places, none of them home", () => {
    const album = signals(roadTrip());
    expect(album.spanDays).toBeLessThanOrEqual(60);
    expect(openingTheme(metaWith({ petProfile: profile() }), album)).toEqual({
      id: "roadtrip",
      reason: "4 different places, one very good traveller",
    });
  });

  it("is Forget-Me-Not for a pet who has died, whatever the album says", () => {
    expect(openingTheme(metaWith({ stillHere: false, petProfile: profile() }), signals(roadTrip())).id).toBe("forgetmenot");
  });

  it("takes the AI's look at the photographs when it saw something particular", () => {
    const sea = profile({ personality: "playful", energy: "lively", suggestedTheme: "seaside" });
    expect(openingTheme(metaWith({ petProfile: sea }), signals(lifeWithTrips()))).toEqual({
      id: "seaside",
      reason: "There's water and sand in the photos",
    });
    // A beach in the tropics is the tropical look.
    const hawaii = runs([[MAUI, Date.UTC(2021, 1, 1), 12]]);
    expect(openingTheme(metaWith({ petProfile: sea }), signals(hawaii)).id).toBe("tropical");
  });

  it("waits for the chapters before dressing a book in trails, fields or town", () => {
    // Two golden retrievers' albums of flowers and beaches, and Felix's of
    // trails and snow, all opened in brown-and-orange Woodland from one
    // glance at four photographs. The brand look until the chapters say so.
    for (const suggestedTheme of ["woodland", "meadow", "cafe"] as const) {
      const outdoors = profile({ personality: "adventurous", energy: "lively", suggestedTheme });
      expect(openingTheme(metaWith({ petProfile: outdoors }), signals(lifeWithTrips())).id, suggestedTheme).toBe("garden");
    }
  });

  it("is Cozy Winter for a few weeks of winter, by the camera's dates", () => {
    const winter = runs([[PORTLAND, Date.UTC(2021, 11, 10), 12]]);
    expect(openingTheme(metaWith({ petProfile: profile() }), signals(winter)).id).toBe("winter");
    // The same files copied in December say nothing about the season.
    const copied = runs([[PORTLAND, Date.UTC(2021, 11, 10), 12]], "lastModified");
    expect(signals(copied).spanDays).toBeNull();
    expect(openingTheme(metaWith({ petProfile: profile() }), signals(copied)).id).toBe("garden");
  });

  it("goes by the pet's character when nothing else points anywhere", () => {
    const calm = profile({ personality: "cozy", energy: "calm", suggestedTheme: "garden" });
    expect(openingTheme(metaWith({ petProfile: calm }), signals(lifeWithTrips())).id).toBe("dreams");
  });
});

describe("pinning the look as the cover is first shown", () => {
  const store = () => useOurTailTalesStore.getState();
  let photos: PhotoAsset[];
  let chapters: Chapter[];

  beforeEach(() => {
    photos = lifeWithTrips();
    chapters = proposeChapters(photos, 5);
    useOurTailTalesStore.setState({
      funnelState: "ai_generating",
      meta: META,
      photos,
      chapters,
      pages: paginateBook(META, chapters),
      editsNotice: null,
      originalBook: null,
      coverPickedByOwner: false,
    });
  });

  const scenes: SceneId[] = ["home", "beach", "snow", "city", "beach"];
  const cities = ["Portland", "Cannon Beach", "Mount Hood", "Seattle", "Carmel-by-the-Sea"];
  const writeAll = (): ThemeId[] => {
    const seen: ThemeId[] = [];
    store().chapters.forEach((chapter, index) => {
      store().setChapterPlaces(chapter.id, [{ city: cities[index], region: "Oregon" }]);
      const story: StoryDraft = { title: `Title ${index + 1}`, dateLabel: "", blurb: "Words.", scene: scenes[index] };
      store().applyChapterStory(chapter.id, story);
      seen.push(resolveTheme(store().meta, store().chapters));
    });
    return seen;
  };

  it("pins the book's own look the moment the look at the pet lands, and never moves it after", () => {
    expect(store().meta.themeId).toBeUndefined();
    store().applyPetProfile(profile(), []);
    expect(store().meta.themeId).toBe("garden");
    expect(store().meta.themePick).toEqual({ id: "garden", reason: "Soft florals suit almost every book" });

    // Beaches, snow, a city and five places arrive: the book stays put.
    expect(writeAll()).toEqual(["garden", "garden", "garden", "garden", "garden"]);
    store().settleTheme();
    store().finishStoryGeneration();
    expect(store().meta.themeId).toBe("garden");
    expect(resolveTheme(store().meta, store().chapters)).toBe("garden");
    // What they would once have switched to is only offered now.
    expect(themeOffer(store().meta, store().chapters)).toMatchObject({
      id: "roadtrip",
      line: "5 different places in here, want to try Road Trip?",
    });
    expect(store().editsNotice).toBeNull();
  });

  it("pins the book's look even when the look at the pet never came back", () => {
    store().settleTheme();
    const pinned = store().meta;
    expect(pinned.themeId).toBe("garden");
    // Settling again changes nothing, not even the object.
    store().settleTheme();
    expect(store().meta).toBe(pinned);
    store().applyPetProfile(profile({ personality: "cozy", energy: "calm", suggestedTheme: "garden" }), []);
    expect(store().meta.themeId).toBe("garden");
  });

  it("leaves a look the owner chose by hand alone, before the cover and after it", () => {
    useOurTailTalesStore.setState({ meta: metaWith({ themeId: "winter" }) });
    store().applyPetProfile(profile({ personality: "playful", energy: "lively", suggestedTheme: "seaside" }), []);
    store().settleTheme();
    expect(store().meta.themeId).toBe("winter");
    expect(store().meta.themePick).toBeUndefined();
    writeAll();
    expect(resolveTheme(store().meta, store().chapters)).toBe("winter");
    // Nothing is offered over the owner's own choice.
    expect(themeOffer(store().meta, store().chapters)).toBeNull();
  });

  it("offers the seaside look for a book mostly of beach days, and only offers it", () => {
    store().applyPetProfile(profile(), []);
    const beaches: SceneId[] = ["beach", "beach", "home", "beach", "lake"];
    store().chapters.forEach((chapter, index) => {
      store().applyChapterStory(chapter.id, { title: `T${index}`, dateLabel: "", blurb: "Words.", scene: beaches[index] });
      expect(store().meta.themeId).toBe("garden");
    });
    expect(themeOffer(store().meta, store().chapters)).toMatchObject({
      id: "seaside",
      line: "Lots of days by the water in here, want to try Seaside Summer?",
    });
  });

  it("lets the owner change it in the picker, and that wins over the book's pick", () => {
    store().applyPetProfile(profile(), []);
    writeAll();
    store().setTheme("woodland");
    expect(store().meta.themeId).toBe("woodland");
    store().settleTheme();
    store().finishStoryGeneration();
    expect(resolveTheme(store().meta, store().chapters)).toBe("woodland");
    expect(themeOffer(store().meta, store().chapters)).toBeNull();
    // Handing it back returns the book's own pick, not whatever the chapters say.
    store().setTheme(null);
    expect(store().meta.themeId).toBe("garden");
  });

  it("never tells the owner their changes were reset when it pins the look", () => {
    const moved = setElementEdit(undefined, "t:title", { dx: 0.1 }, "garden");
    const edited = store().chapters.map((chapter, index) => (index === 0 ? { ...chapter, openerEdits: moved } : chapter));
    useOurTailTalesStore.setState({ chapters: edited });
    store().settleTheme();
    expect(store().meta.themeId).toBe("garden");
    expect(store().editsNotice).toBeNull();
    expect(store().chapters[0]!.openerEdits).toBe(moved);
  });

  it("stops offering a look once the owner has said no to it", () => {
    store().applyPetProfile(profile(), []);
    writeAll();
    store().finishStoryGeneration();
    expect(themeOffer(store().meta, store().chapters)?.id).toBe("roadtrip");
    store().declineThemeOffer("roadtrip");
    expect(themeOffer(store().meta, store().chapters)).toBeNull();
    expect(store().meta.themeId).toBe("garden");
  });

  it("pins a book saved before looks were pinned in the look it has been shown in", () => {
    useOurTailTalesStore.setState({ funnelState: "editing" });
    writeAll();
    const shown = resolveTheme(store().meta, store().chapters);
    store().settleTheme();
    expect(store().meta.themeId).toBe(shown);
  });
});
