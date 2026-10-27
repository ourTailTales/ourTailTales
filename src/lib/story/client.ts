import { MAX_PHOTO_PAGES, MIN_PHOTO_PAGES } from "@/lib/book/page-plan";
import { clusterCentroids, describeSeasons } from "@/lib/geo";
import * as assetStore from "@/lib/photo/assetStore";
import { postHogHeaders } from "@/lib/posthog-client";
import { cameraDate } from "@/lib/photo/dates";
import { renderAiThumbnail } from "@/lib/photo/pipeline";
import type { Chapter, PlaceLabel } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type {
  BookOutline,
  PetProfile,
  PhotoFacts,
  StoryDraft,
  StoryRequest,
} from "@/types/story";
import { SCENE_IDS, type SceneId } from "@/types/theme";
import { echoedFrames, sharedFiller, sharedRun, titlesClash, withoutSentencesHolding } from "@/lib/story/lines";

/**
 * The chapter's best photographs, after its opener: the pages that get a
 * layout with room for words wherever they fall (`PlannedPage.spotlight`).
 */
const AI_SAMPLES = 4;

/**
 * What the pictures of one chapter may weigh together, as data URLs.
 *
 * Every photograph on the chapter's pages is sent, as the small browsing
 * thumbnail the album already made of it (256px, ~10–25 KB), so each page's
 * line is written from what is on that page. Thirty of those and a 512px
 * opener come to well under a megabyte; this stops a chapter somebody has
 * crammed with photographs from ever reaching `/api/story`'s own cap
 * (3.5 MB), and the photographs past it are described by date and place.
 */
const PICTURE_BUDGET_CHARS = 3_000_000;

export type StoryContext = {
  petName: string;
  birthYear: string;
  deathYear: string;
  species?: string;
  stillHere?: boolean;
  notes?: string;
  profile?: PetProfile;
};

/**
 * Generates the title and blurb for one chapter.
 *
 * The larger AI thumbnails are rendered on demand here and dropped as soon as
 * the request resolves — they are never retained in state or stored server-side.
 */
export async function generateChapterStory(
  chapter: Chapter,
  photos: Map<string, PhotoAsset>,
  context: StoryContext,
  signal?: AbortSignal,
  position?: { chapterNumber: number; chapterCount: number },
  /** Titles and page captions other chapters of this same book have already used. */
  alreadyUsed?: { titles: string[]; captions: string[] },
): Promise<{ story: StoryDraft; places: PlaceLabel[]; spotlightIds: string[] }> {
  const pagePhotos = chapterBodyIds(chapter);
  const { hero, notable } = pickSamples(chapter, pagePhotos, photos);
  const { places, placeOf } = await resolvePlaces(chapter, photos, signal);
  // The best few still earn their pages room for words, as before.
  const spotlightIds = notable.map((photo) => photo.id);

  // The opener first, at the larger size, because it is printed beside the
  // introduction. Without it the pictures go unlabelled rather than
  // mislabelled: every number below counts on the opener being first.
  const thumbnails: string[] = [];
  const pictured: number[] = [];
  const opener = hero ? await aiPicture(hero.id) : null;
  if (opener) {
    thumbnails.push(opener);
    let weight = opener.length;
    // Then every photograph on the chapter's pages, by the number the page
    // plan uses, so a line is written about the page it lands on. A picture
    // that will not render is left out of both lists together — a number has
    // to name a photograph the model is really looking at.
    for (const [index, id] of pagePhotos.entries()) {
      const picture = await pagePicture(id);
      if (!picture) continue;
      if (weight + picture.length > PICTURE_BUDGET_CHARS) break;
      weight += picture.length;
      thumbnails.push(picture);
      pictured.push(index + 1);
    }
  }

  // Only the camera's dates are dates. A chapter whose dates are not known
  // (`startAt` is null: mostly copied, downloaded or exported files) sends
  // none at all, and says so, so the writer does not invent a season.
  const datesUnknown = chapter.startAt === null;
  const timestamps = datesUnknown
    ? []
    : chapter.candidateIds
        .map((id) => cameraDate(photos.get(id)))
        .filter((value): value is number => value !== null);
  // South of the equator July is winter: the seasons follow the photos' side.
  const latitude = chapter.candidateIds
    .map((id) => photos.get(id)?.lat)
    .find((value): value is number => typeof value === "number");

  const body: StoryRequest = {
    petName: context.petName,
    species: context.species,
    stillHere: context.stillHere,
    notes: context.notes,
    profile: context.profile
      ? {
          appearance: context.profile.appearance,
          accessories: context.profile.accessories,
          motifs: context.profile.motifs,
        }
      : undefined,
    lifespan: [context.birthYear, context.deathYear].filter(Boolean).join("–"),
    dateLabel: datesUnknown ? "" : chapter.dateLabel,
    ...(datesUnknown ? { datesUnknown: true } : {}),
    chapterNumber: position?.chapterNumber ?? chapter.index + 1,
    chapterCount: position?.chapterCount,
    photoCount: chapter.candidateIds.length,
    selectedCount: chapter.photoIds.length,
    places,
    seasons: describeSeasons(timestamps, latitude),
    thumbnails,
    // The pages are the model's to plan: which of these belong together, and
    // how many pages that makes — from their dates and places, and from the
    // small pictures of them attached above.
    photos: pagePhotos.map((id, index) => photoFacts(index, photos.get(id), placeOf, datesUnknown)),
    ...(pictured.length > 0 ? { pictured } : {}),
    pageBudget: { min: MIN_PHOTO_PAGES, max: MAX_PHOTO_PAGES },
    ...withinBounds(alreadyUsed),
    ...(await currentOutline(chapter.id)),
  };

  let story = await requestStory(body, signal);

  // Two chapters are written at once, and neither could see the other's
  // title or introduction when it was sent. Read the book again now: if a
  // chapter that finished meanwhile already has this title, or a run of its
  // words, ask once more with the book as it stands. Once only — what comes
  // back is kept, and the store makes a title that still clashes distinct.
  const clash = await clashWithFinished(chapter.id, story);
  if (clash?.run) story = { ...story, blurb: clash.run };
  if (clash?.ask && !signal?.aborted) {
    const fresh = await currentOutline(chapter.id);
    const used = await finishedLines(chapter.id);
    const again: StoryRequest = {
      ...body,
      ...fresh,
      ...withinBounds({
        titles: [...new Set([...(body.alreadyUsed?.titles ?? []), ...used.titles])],
        captions: [...new Set([...(body.alreadyUsed?.captions ?? []), ...used.captions])],
      }),
    };
    try {
      story = await requestStory(again, signal);
    } catch {
      // The first answer is still a written chapter.
    }
  }
  return { story, places, spotlightIds };
}

async function requestStory(body: StoryRequest, signal?: AbortSignal): Promise<StoryDraft> {
  const response = await fetch("/api/story", {
    method: "POST",
    headers: { ...postHogHeaders(), "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const detail = await safeMessage(response);
    throw new Error(detail);
  }

  return withKnownScene((await response.json()) as StoryDraft);
}

/**
 * What a chapter that finished while this one was being written already has
 * of it: its title, or a run of four or more words of its introduction.
 *
 * A shared run goes with its sentence when the rest of the introduction still
 * stands (`run`: the introduction without it), and is only worth asking again
 * for when it does not. A title another chapter has is asked for again — the
 * store would otherwise print it with "Again" on the end. Null when nothing
 * clashes.
 */
async function clashWithFinished(
  chapterId: string,
  story: StoryDraft,
): Promise<{ ask: boolean; run: string | null } | null> {
  const others = await finishedChapters(chapterId);
  const titleTaken = others.some(
    (other) => story.title && other.title && titlesClash(story.title, other.title),
  );
  const theirs = others.map((other) => other.blurb).filter(Boolean);
  const runs = [
    ...others
      .map((other) => (story.blurb && other.blurb ? sharedRun(story.blurb, other.blurb, 4) : null))
      .filter((run): run is string => run !== null),
    // The same sentence shape ("Felix took every…") and the same filler
    // ("from morning until night"), which chapters written side by side
    // could not see in each other.
    ...(story.blurb ? echoedFrames(story.blurb, theirs) : []),
    ...(story.blurb ? sharedFiller(story.blurb, theirs) : []),
  ];
  if (!titleTaken && runs.length === 0) return null;
  const trimmed = runs.length > 0 ? withoutSentencesHolding(story.blurb, runs) : null;
  const run = trimmed && trimmed !== story.blurb ? trimmed : null;
  return { ask: titleTaken || (runs.length > 0 && run === null), run };
}

/** The other chapters of the book that are written, read from the store now. */
async function finishedChapters(chapterId: string): Promise<Chapter[]> {
  try {
    const { useOurTailTalesStore } = await import("@/store/useOurTailTalesStore");
    return useOurTailTalesStore
      .getState()
      .chapters.filter((other) => other.id !== chapterId && other.aiStatus === "done");
  } catch {
    return [];
  }
}

/** The titles and captions the other written chapters hold now. */
async function finishedLines(chapterId: string): Promise<{ titles: string[]; captions: string[] }> {
  const others = await finishedChapters(chapterId);
  return {
    titles: others.map((other) => other.title).filter((title) => title.trim()),
    captions: others
      .flatMap((other) => other.pagePlan ?? [])
      .map((page) => page.caption ?? "")
      .filter((caption) => caption.trim()),
  };
}

/**
 * The draft with its scene kept only when it is one the designs know.
 *
 * The route already checks it (`parseStoryDraft`). Checked again here
 * because the scene picks the chapter's ornaments, and a page cached from a
 * deploy before or after a change to `SCENE_IDS` can meet a server that
 * answers in words this bundle has no ornaments for. A draft without one is
 * the ordinary case for older books; the book falls back to its place names.
 */
export function withKnownScene(story: StoryDraft): StoryDraft {
  const { scene, ...rest } = story;
  return typeof scene === "string" && (SCENE_IDS as readonly string[]).includes(scene)
    ? { ...rest, scene: scene as SceneId }
    : rest;
}

/**
 * The book's lines so far, cut to what `/api/story` accepts.
 *
 * The route caps this list because it comes from the browser, and a request
 * over a cap is refused outright — so one long caption in an earlier chapter
 * would otherwise cost every later chapter its writing. The most recent lines
 * are the ones kept.
 */
function withinBounds(
  alreadyUsed: { titles: string[]; captions: string[] } | undefined,
): Pick<StoryRequest, "alreadyUsed"> {
  if (!alreadyUsed) return {};
  const titles = alreadyUsed.titles.filter((title) => title.length <= 80).slice(-50);
  const captions = alreadyUsed.captions
    .filter((caption) => caption.length <= 120)
    .slice(-500);
  return titles.length > 0 || captions.length > 0
    ? { alreadyUsed: { titles, captions } }
    : {};
}

/**
 * The chapter's photographs less the one that opens it — the ones the model
 * is grouping onto pages, in the order the book holds them. Derived the same
 * way wherever the plan is read back (`paginateBook`, `applyChapterStory`).
 */
export function chapterBodyIds(chapter: Chapter): string[] {
  const hero = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;
  return chapter.photoIds.filter((id) => id !== hero);
}

/** The opening photograph, at the size the introduction is written from. */
async function aiPicture(id: string): Promise<string | null> {
  const file = assetStore.getFile(id);
  if (!file) return null;
  try {
    return await blobToDataUrl(await renderAiThumbnail(file));
  } catch {
    return null;
  }
}

/**
 * A page photograph as the small thumbnail the album already holds — nothing
 * is decoded or drawn again — or, for one whose thumbnail is gone, drawn at
 * the larger size.
 */
async function pagePicture(id: string): Promise<string | null> {
  const thumb = assetStore.getThumbBlob(id);
  if (thumb) {
    try {
      return await blobToDataUrl(thumb);
    } catch {
      // Fall through to drawing it again.
    }
  }
  return aiPicture(id);
}

/**
 * The book around this chapter, read from the store at the moment it is sent.
 *
 * Read live, like the lines already used, because chapters are written two at
 * a time: by the time this one goes out, others may have finished. Imported
 * lazily — the store imports this module — and best effort: without it the
 * chapter is written as it always was.
 */
async function currentOutline(chapterId: string): Promise<Pick<StoryRequest, "book">> {
  try {
    const { useOurTailTalesStore } = await import("@/store/useOurTailTalesStore");
    const chapters = useOurTailTalesStore.getState().chapters;
    if (!chapters.some((entry) => entry.id === chapterId)) return {};
    const book = bookOutline(chapters);
    return book.chapters.length > 1 ? { book } : {};
  } catch {
    return {};
  }
}

const DAY_MS = 86_400_000;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Every chapter of the book in a line: when, where, how many photographs,
 * how long the album was quiet before it, and — once written — its title and
 * the first sentence of its introduction. Cut to what `/api/story` accepts.
 */
export function bookOutline(chapters: readonly Chapter[]): BookOutline {
  const ordered = [...chapters].sort((a, b) => a.index - b.index).slice(0, 50);
  return {
    chapters: ordered.map((chapter, position) => {
      const previous = position > 0 ? ordered[position - 1] : undefined;
      const gap =
        previous?.endAt && chapter.startAt ? Math.round((chapter.startAt - previous.endAt) / DAY_MS) : null;
      const places = [
        ...new Set(
          chapter.places
            .map((place) => place.city || place.region || place.country)
            .filter((name): name is string => Boolean(name))
            .map((name) => name.slice(0, 80)),
        ),
      ].slice(0, 3);
      const written = chapter.aiStatus === "done";
      const title = written ? chapter.title.trim().slice(0, 80) : "";
      // The whole introduction, not its first line: a phrase from its second
      // sentence ("visitors came and went, but the routine stayed the same")
      // turned up again, word for word, in the next chapter.
      const opening = written ? chapter.blurb.trim().slice(0, MAX_OUTLINE_OPENING) : "";
      const angle = written ? chapter.angle?.trim().slice(0, 80) : "";
      return {
        n: chapter.index + 1,
        dates: outlineDates(chapter.startAt, chapter.endAt).slice(0, 60) || chapter.dateLabel.slice(0, 60),
        ...(places.length > 0 ? { places } : {}),
        photos: Math.min(1000, chapter.photoIds.length),
        ...(gap !== null && gap > 0 ? { gapDays: Math.min(100_000, gap) } : {}),
        ...(title ? { title } : {}),
        ...(opening ? { opening } : {}),
        ...(angle ? { angle } : {}),
        ...(written && chapter.otherAnimal ? { otherAnimal: true } : {}),
      };
    }),
  };
}

/** An introduction is 25 to 40 words; this is room for one that ran long. */
const MAX_OUTLINE_OPENING = 600;

/**
 * "March 2009", "March – August 2009", "October 2009 – June 2010", in UTC like
 * the labels the book prints, and in the date labels' own style: the writer
 * copies the outline's way of writing a date into the label it writes.
 */
export function outlineDates(startAt: number | null, endAt: number | null): string {
  if (!startAt) return "";
  const start = new Date(startAt);
  const end = new Date(endAt ?? startAt);
  const month = (date: Date): string => MONTHS[date.getUTCMonth()]!;
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  if (sameYear && start.getUTCMonth() === end.getUTCMonth()) {
    return `${month(start)} ${start.getUTCFullYear()}`;
  }
  if (sameYear) return `${month(start)} – ${month(end)} ${start.getUTCFullYear()}`;
  return `${month(start)} ${start.getUTCFullYear()} – ${month(end)} ${end.getUTCFullYear()}`;
}

function photoFacts(
  index: number,
  photo: PhotoAsset | undefined,
  placeOf: (photo: PhotoAsset | undefined) => PlaceLabel | undefined,
  /** The chapter's dates are not known: no photograph of it is given one. */
  datesUnknown = false,
): PhotoFacts {
  // The camera's date, never the file's: that is the day it was copied.
  const at = datesUnknown ? null : cameraDate(photo);
  const taken = at !== null ? new Date(at) : null;
  // Where this photograph was taken, not where most of the chapter was: the
  // one picture from a weekend away used to be described as "Washington"
  // along with everything around it.
  const place = placeOf(photo);
  return {
    // Counting from one, as the prompt says and as a model reads a list.
    i: index + 1,
    ...(taken && !Number.isNaN(taken.getTime())
      ? { on: taken.toISOString().slice(0, 10) }
      : {}),
    ...(place?.city || place?.region ? { place: place.city ?? place.region } : {}),
    orientation: photo?.orientation ?? "landscape",
  };
}

/**
 * The pictures the model gets to look at: the opener, and the best of what
 * comes after it.
 *
 * The rest of the chapter reaches the model as dates and places, which is all
 * a page's line could be written from. These few are the exception, and which
 * few it is now matters twice over — they are the evidence the introduction is
 * built on, and they are the pages that get a line about the animal rather
 * than about the calendar.
 *
 * So they are chosen rather than sampled. Evenly spaced slices of the chapter
 * as before, so the whole span is seen, but the best photograph in each slice
 * instead of whichever one the arithmetic landed on — the notable one, which
 * is the only kind worth writing "pleased with himself" under.
 */
function pickSamples(
  chapter: Chapter,
  body: readonly string[],
  photos: Map<string, PhotoAsset>,
): { hero: PhotoAsset | undefined; notable: PhotoAsset[] } {
  // Same fallback the book itself uses to pick the opener (`chapterBodyIds`,
  // `paginateBook`): a chapter without an explicit hero opens on its first
  // photograph, and the model must be shown the same one it will be judged
  // against, not just whichever `heroPhotoId` happens to say.
  const heroId = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;
  const hero = heroId ? photos.get(heroId) : undefined;
  const rest = body
    .map((id) => photos.get(id))
    .filter((photo): photo is PhotoAsset => photo !== undefined && photo.id !== hero?.id);
  const wanted = hero ? AI_SAMPLES - 1 : AI_SAMPLES;
  if (rest.length <= wanted) return { hero, notable: rest };

  const notable: PhotoAsset[] = [];
  for (let slice = 0; slice < wanted; slice += 1) {
    const from = Math.floor((slice * rest.length) / wanted);
    const to = Math.floor(((slice + 1) * rest.length) / wanted);
    const best = rest
      .slice(from, Math.max(to, from + 1))
      .reduce((winner, photo) => (photo.qualityScore > winner.qualityScore ? photo : winner));
    notable.push(best);
  }
  return { hero, notable };
}

type ResolvedPlaces = {
  places: PlaceLabel[];
  /** The named place a photograph was taken nearest to, or the chapter's main one. */
  placeOf: (photo: PhotoAsset | undefined) => PlaceLabel | undefined;
};

async function resolvePlaces(
  chapter: Chapter,
  photos: Map<string, PhotoAsset>,
  signal?: AbortSignal,
): Promise<ResolvedPlaces> {
  const points = chapter.candidateIds
    .map((id) => photos.get(id))
    .filter(
      (photo): photo is PhotoAsset =>
        photo?.lat !== undefined && photo?.lng !== undefined,
    )
    .map((photo) => ({ lat: photo.lat!, lng: photo.lng! }));

  const none: ResolvedPlaces = { places: [], placeOf: () => undefined };
  if (points.length === 0) return none;

  const clusters = clusterCentroids(points);
  if (clusters.length === 0) return none;
  const resolved = (places: PlaceLabel[]): ResolvedPlaces => ({
    places,
    placeOf: (photo) => {
      if (places.length === 0) return undefined;
      // The geocoder drops a point it cannot name, so the two lists only
      // line up when they are the same length; otherwise the main place.
      if (photo?.lat === undefined || photo.lng === undefined || places.length !== clusters.length) {
        return places[0];
      }
      let nearest = 0;
      let best = Infinity;
      clusters.forEach((cluster, index) => {
        const distance = Math.hypot(cluster.centroid.lat - photo.lat!, cluster.centroid.lng - photo.lng!);
        if (distance < best) {
          best = distance;
          nearest = index;
        }
      });
      return places[nearest];
    },
  });

  try {
    const response = await fetch("/api/geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        points: clusters.map((cluster) => cluster.centroid),
      }),
    });
    if (!response.ok) return none;
    // Each place also carries `kind` (village, town, city…) beside the
    // label. Kept as it came: it rides along on `chapter.places` for the
    // designs, and `/api/story` strips it from what reaches the prompt.
    const data = (await response.json()) as { places: PlaceLabel[] };
    const places = data.places ?? [];
    // Each place keeps where it is when the geocoder named every point, so a
    // page can say which of them its own photographs were taken in.
    return resolved(
      places.length === clusters.length
        ? places.map((place, index) => ({ ...place, lat: clusters[index]!.centroid.lat, lng: clusters[index]!.centroid.lng }))
        : places,
    );
  } catch {
    // The book still works with dates alone.
    return none;
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${blob.type || "image/jpeg"};base64,${btoa(binary)}`;
}

/**
 * What a failed chapter says.
 *
 * Our route answers with a sentence written for the customer and that is
 * passed on. Anything else — a gateway timeout, a proxy's own page — used to
 * become "Story generation failed (502)", and that is what a customer read
 * under the chapter that was not written.
 */
async function safeMessage(response: Response): Promise<string> {
  const fallback =
    response.status === 429 || response.status === 503
      ? "Our writer is very busy right now. Try this chapter again in a minute."
      : "This chapter could not be written just now. Try it again.";
  try {
    const data = (await response.json()) as { error?: string };
    return data.error?.trim() || fallback;
  } catch {
    return fallback;
  }
}

