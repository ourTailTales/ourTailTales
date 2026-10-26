import * as assetStore from "@/lib/photo/assetStore";
import { postHogHeaders } from "@/lib/posthog-client";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { renderAiThumbnail } from "@/lib/photo/pipeline";
import { blobToDataUrl } from "@/lib/story/client";
import type { BookMeta, Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";
import type { PetProfile } from "@/types/story";

/**
 * Photographs the profile look gets: the cover plus three across the album.
 * Enough to see the coat and what they wear; each extra picture is paid for.
 */
const PROFILE_SAMPLES = 4;

/**
 * What one profile look came back with, and which photographs it was of.
 *
 * `sentPhotoIds` is the photo id of each thumbnail that was actually sent, in
 * the order sent — the numbering `profile.coverIndex` counts in. It is not
 * the sample list: a photograph whose file is gone or will not render is
 * skipped on the way out, and every pick after it would otherwise name its
 * neighbour.
 */
export type PetProfileLook = {
  profile: PetProfile;
  sentPhotoIds: string[];
  /** The model's cover pick as a photo id, or null when it made none. */
  coverPhotoId: string | null;
};

/**
 * Looks at the pet once, before the chapters are written.
 *
 * The cover photo leads (the owner picked it, so the pet is surely in it),
 * then each chapter's opening photo, spread across the whole album so a
 * collar worn one summer and a sweater worn one winter are both seen.
 *
 * HOW TO USE THE COVER PICK. `coverPhotoId` is the photograph the model
 * thinks makes the best cover. Use it only while the owner has not chosen
 * one (`meta.coverPhotoId` is null) — and read `meta` again at the moment
 * the answer lands, not from before the request, since the owner may have
 * picked a cover while it was out:
 *
 *     const look = await lookAtPet(args, signal);
 *     const meta = store.getState().meta;
 *     store.getState().setMeta({
 *       petProfile: look.profile,
 *       ...(meta.coverPhotoId === null && look.coverPhotoId
 *         ? { coverPhotoId: look.coverPhotoId }
 *         : {}),
 *     });
 *
 * Do not keep `profile.coverIndex` around to resolve later: it counts
 * thumbnails in one request's order, and means nothing once that request is
 * gone. The photo id is the durable answer.
 */
export async function lookAtPet(
  args: {
    meta: BookMeta;
    chapters: Chapter[];
    photos: PhotoAsset[];
  },
  signal?: AbortSignal,
): Promise<PetProfileLook> {
  const samples = pickProfileSamples(args);

  const thumbnails: string[] = [];
  const sentPhotoIds: string[] = [];
  for (const photo of samples) {
    const file = assetStore.getFile(photo.id);
    if (!file) continue;
    try {
      thumbnails.push(await blobToDataUrl(await renderAiThumbnail(file)));
      // Pushed together, after the render succeeded, so the two lists can
      // never drift apart.
      sentPhotoIds.push(photo.id);
    } catch {
      // One unreadable photo should not cost the book its colors.
    }
  }
  if (thumbnails.length === 0) throw new Error("No photos could be read for the profile.");

  const response = await fetch("/api/profile", {
    method: "POST",
    headers: { ...postHogHeaders(), "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      petName: args.meta.petName,
      species: args.meta.species,
      notes: args.meta.notes,
      thumbnails,
    }),
  });
  if (!response.ok) throw new Error("The book's colors could not be chosen.");
  const profile = (await response.json()) as PetProfile;
  return { profile, sentPhotoIds, coverPhotoId: coverPhotoIdFrom(profile, sentPhotoIds) };
}

/**
 * The profile alone, for callers that have no use for the cover pick.
 * Unchanged from before `lookAtPet` existed.
 */
export async function generatePetProfile(
  args: {
    meta: BookMeta;
    chapters: Chapter[];
    photos: PhotoAsset[];
  },
  signal?: AbortSignal,
): Promise<PetProfile> {
  return (await lookAtPet(args, signal)).profile;
}

/**
 * The photo id the profile's cover pick names, or null.
 *
 * `sentPhotoIds` must be the ids of the thumbnails in the order they were
 * sent (`PetProfileLook.sentPhotoIds`). Anything that does not name one of
 * them — no pick, a fraction, a number past the end — is no pick: a cover is
 * the one picture on the outside of the book, and a guess at which one was
 * meant is worse than leaving the owner's album to choose.
 */
export function coverPhotoIdFrom(
  profile: Pick<PetProfile, "coverIndex"> | null | undefined,
  sentPhotoIds: readonly string[],
): string | null {
  const index = profile?.coverIndex;
  if (typeof index !== "number" || !Number.isInteger(index)) return null;
  if (index < 0 || index >= sentPhotoIds.length) return null;
  return sentPhotoIds[index] ?? null;
}

export function pickProfileSamples(args: {
  meta: BookMeta;
  chapters: Chapter[];
  photos: PhotoAsset[];
}): PhotoAsset[] {
  const byId = new Map(args.photos.map((photo) => [photo.id, photo]));
  const picked: PhotoAsset[] = [];
  const add = (id: string | null | undefined): void => {
    const photo = id ? byId.get(id) : undefined;
    if (photo && !picked.includes(photo) && picked.length < PROFILE_SAMPLES) {
      picked.push(photo);
    }
  };

  add(args.meta.coverPhotoId);

  const heroes = args.chapters.map((chapter) => chapter.heroPhotoId ?? chapter.photoIds[0]);
  const step = Math.max(1, heroes.length / (PROFILE_SAMPLES - picked.length || 1));
  for (let index = 0; index < heroes.length && picked.length < PROFILE_SAMPLES; index += step) {
    add(heroes[Math.floor(index)]);
  }

  // A short album: fill from whatever is left.
  for (const photo of selectablePhotos(args.photos)) {
    if (picked.length >= PROFILE_SAMPLES) break;
    add(photo.id);
  }
  return picked;
}
