import { FACES, type FaceId } from "@/lib/book/design/faces";
import type { DesignContext } from "@/lib/book/design/primitives";
import { photoAspect } from "@/lib/book/design/themes/pieces";
import { FONT_FILES } from "@/lib/book/font-files";
import { faceCovers } from "@/lib/book/printable-text";

/** The cover photograph, as the book's cover context resolved it (`coverContext`). */
export function coverPhotoOf(context: DesignContext): string | undefined {
  return context.meta.coverPhotoId ?? undefined;
}

/** A photograph's width over its height: known, or guessed from which way it faces. */
export function aspectOf(context: DesignContext, photoId: string | undefined): number {
  return photoAspect(context, photoId);
}

/**
 * A window for a photograph inside `room`: its own shape, held between
 * `least` and `most` (a frame that will not be taller or wider than that),
 * as large as the room allows. Whatever the frame trims comes off the
 * photograph's edges, about its subject (`safeCrop`), never more than the
 * frame's own limits ask.
 */
export function windowFor(aspect: number, room: readonly [number, number], least = 0.72, most = 1.4): [number, number] {
  const target = Math.min(Math.max(aspect, least), most);
  const [w, h] = room;
  return target > w / h ? [w, w / target] : [h * target, h];
}

/**
 * The photographs a collage cover shows: the book's best, which is what
 * each chapter opens on (the photograph the book chose to lead it), in
 * chapter order — never the cover photograph, never one twice. A book with
 * too few chapters for that takes the next photographs of its chapters, a
 * chapter at a time, so the collage still comes from all of it. Three to
 * five: five for a long book, four as a rule, three when that is all there
 * is.
 */
export function collagePhotos(context: DesignContext): string[] {
  const chapters = [...(context.chapters ?? [])].sort((a, b) => a.index - b.index);
  const cover = context.meta.coverPhotoId ?? null;
  const chosen: string[] = [];
  const take = (id: string | null | undefined) => {
    if (id && id !== cover && !chosen.includes(id)) chosen.push(id);
  };
  for (const chapter of chapters) take(chapter.heroPhotoId ?? chapter.photoIds[0]);
  const want = chapters.length >= 8 ? 5 : 4;
  for (let depth = 0; chosen.length < want && depth < 24; depth += 1) {
    for (const chapter of chapters) {
      if (chosen.length >= want) break;
      take(chapter.photoIds[depth]);
    }
  }
  if (chosen.length >= 3) return pickSpread(chosen, want);
  // A book this small takes its cover photograph too, rather than a collage of one.
  if (cover && !chosen.includes(cover)) chosen.unshift(cover);
  return chosen.slice(0, want);
}

/** `count` of the photographs, spread across the book rather than all from its start. */
function pickSpread(ids: string[], count: number): string[] {
  if (ids.length <= count) return ids;
  return Array.from({ length: count }, (_, index) => ids[Math.round((index * (ids.length - 1)) / (count - 1))]!);
}

/**
 * The letter a monogram is set in: the first letter of the name that the
 * face can draw — or, for a name the face cannot spell at all, none.
 */
export function initialOf(name: string, face: FaceId): string | null {
  for (const character of name.trim()) {
    if (!/\p{L}/u.test(character)) continue;
    const upper = character.toLocaleUpperCase();
    if ([...upper].length === 1 && faceCovers(FONT_FILES[FACES[face].file], upper)) return upper;
    const plain = upper.normalize("NFD").replace(/\p{M}/gu, "");
    if (/^[A-Z]$/.test(plain) && faceCovers(FONT_FILES[FACES[face].file], plain)) return plain;
  }
  return null;
}
