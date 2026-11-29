import {
  MAX_NOTES_PER_PAGE,
  assignToSlots,
  chooseLayout,
  isPhotoLayout,
  layoutForCount,
  layoutNoteCount,
  layoutPhotoCount,
  maxPhotosOnPage,
} from "@/lib/book/layouts";
import {
  MAX_PHOTO_NOTE_LENGTH,
  MAX_PHOTO_PAGES,
  fitPlanToPages,
  planPages,
  reconcilePlan,
  type ChapterLayout,
  type PlannablePhoto,
} from "@/lib/book/page-plan";
import type {
  BookMeta,
  BookPage,
  Chapter,
  LayoutId,
  PhotoLayoutId,
  PageEdits,
  PhotoNote,
  PlannedPage,
} from "@/types/book";
import type { Orientation } from "@/types/photo";
import { withGutters } from "@/lib/book/gutter";
import { keepWordsOnly, withPageEditsList } from "@/lib/book/page-edits";
import { hammingHex } from "@/lib/photo/dedupe";

/**
 * The most photo pages a chapter can run to. The opener is the first of its
 * story pages, and a chapter is at most `MAX_STORY_PAGES_PER_CHAPTER` long.
 */
export const PHOTO_PAGES_PER_CHAPTER = MAX_PHOTO_PAGES;

/**
 * What pagination needs to know about a photograph: which way it faces, and
 * enough about when and where it was taken to group it with the ones it
 * belongs beside.
 */
export type PagePhoto = {
  orientation: Orientation;
  capturedAt?: number | null;
  lat?: number;
  lng?: number;
  /** The perceptual hash, so grouping can tell one scene from another. */
  dHash?: string;
  /** Sharpness, exposure and resolution, 0..1. How a page earns a photo to itself. */
  qualityScore?: number;
};

export type PhotoLookup = Map<string, PagePhoto>;

/**
 * Builds the complete interior page list:
 * title, then 10 pages per chapter, then closing and imprint.
 *
 * Page count is therefore at most `chapters * 10 + 3`; the print file pads
 * back to the ordered count (`padToPageCount` in the interior renderer).
 */
export function paginateBook(
  meta: BookMeta,
  chapters: Chapter[],
  photos: PhotoLookup = new Map(),
): BookPage[] {
  const pages: BookPage[] = [];
  let pageNumber = 1;

  const push = (page: Omit<BookPage, "pageNumber">): void => {
    pages.push({ ...page, pageNumber });
    pageNumber += 1;
  };

  const firstHero = chapters[0]?.heroPhotoId ?? null;
  const titlePhoto = meta.coverPhotoId ?? firstHero;

  push({
    id: "page-title",
    kind: "title",
    layoutId: null,
    photoIds: titlePhoto ? [titlePhoto] : [],
  });

  // Carried across chapters, not reset with each one: a book whose every
  // chapter opens with the same three layouts is the same template twice.
  const recent: LayoutId[] = [];
  /** Pages so far that had a line written for them: the alternation counts these. */
  let wordPages = 0;

  for (const chapter of chapters) {
    const hero = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;

    push({
      id: `page-opener-${chapter.id}`,
      kind: "chapter-opener",
      layoutId: "chapter-opener",
      photoIds: hero ? [hero] : [],
      chapterId: chapter.id,
      chapterIndex: chapter.index,
    });

    const body = chapter.photoIds.filter((id) => id !== hero);
    const chosen = chapterPageLayouts(chapter);
    const notes = chapterPageNotes(chapter);
    // The chapter's pages, photographs and lines together. Nothing below
    // regroups them: a page prints the group it was given, which is why the
    // line on it can only ever be the one written about those photographs.
    const { pages: planned } = layOutChapter(chapter, body, chosen, photos);
    // Whether this chapter's pages were written for at all. One that was not
    // (written before captions existed, or by a writer that failed) keeps the
    // old rhythm, where a page with no line prints its date in the room kept
    // for words.
    const chapterHasLines = planned.some((page) => Boolean(page.caption));

    for (let index = 0; index < planned.length; index += 1) {
      const slice = planned[index]!.photos;
      // A chapter is only as long as its photographs: a page with none left
      // for it is not printed at all.
      if (slice.length === 0) continue;
      const wanted = chosen[index];
      const pageId = `page-${chapter.id}-${index}`;

      const layoutId: PhotoLayoutId =
        wanted && layoutPhotoCount(wanted) === slice.length
          ? wanted
          : chooseLayout(
              slice.map((id) => photos.get(id)?.orientation ?? "landscape"),
              {
                recent,
                seed: pageId,
                // Every other page keeps room for words, and a page holding
                // one of the chapter's best photographs keeps it wherever it
                // falls — counted among the pages that have words to print.
                // Counted among all of them, the room was as often kept on a
                // page with no line, which prints its date large, while the
                // page beside it, which had a line, got none.
                wantsWords:
                  wordEligible(planned[index]!, chapterHasLines) &&
                  (wantsWords(wordPages) || planned[index]!.spotlight === true),
              },
            );

      recent.push(layoutId);
      if (recent.length > RECENT_MEMORY) recent.shift();
      if (wordEligible(planned[index]!, chapterHasLines)) wordPages += 1;

      const ordered =
        slice.length > 1
          ? assignToSlots(
              layoutId,
              slice.map((id) => ({
                id,
                orientation: photos.get(id)?.orientation ?? "landscape",
              })),
            )
          : slice;

      // The line written about exactly these photographs when the chapter was
      // written — it came off the same planned page they did. Printed only
      // where the page's layout keeps room for words, and only where the owner
      // has not written something of their own.
      const caption = planned[index]!.caption;
      const { notes: pageNotes, written } = notesForPage(
        notes[index],
        layoutNoteCount(layoutId),
        ordered,
        planned[index]!.notes,
        caption,
      );

      push({
        id: pageId,
        kind: "photos",
        layoutId,
        photoIds: ordered,
        chapterId: chapter.id,
        chapterIndex: chapter.index,
        chapterPageIndex: index,
        ...(pageNotes ? { notes: pageNotes } : {}),
        ...(written ? { aiNotes: written } : {}),
        ...(caption ? { caption } : {}),
      });
    }
  }

  // The owner's choice, while the book still has that photograph to give it;
  // otherwise the last photograph of the last chapter.
  const chosenClosing =
    meta.closingPhotoId &&
    (photos.size === 0 || photos.has(meta.closingPhotoId))
      ? meta.closingPhotoId
      : null;
  const printedLast = pages.at(-1)?.kind === "photos" ? pages.at(-1)!.photoIds : [];
  const closingPhoto = chosenClosing ?? closingPhotoOf(chapters, meta.coverPhotoId, printedLast, photos);

  push({
    id: "page-closing",
    kind: "closing",
    layoutId: null,
    photoIds: closingPhoto ? [closingPhoto] : [],
  });

  push({
    id: "page-imprint",
    kind: "imprint",
    layoutId: null,
    photoIds: [],
  });

  // How much more inside margin the bound edge of each page needs, by how
  // thick the printed book will be.
  return withGutters(pages, chapters.length);
}

/** Bits of perceptual hash under which two photographs are the same picture to a reader. */
const SAME_PICTURE_BITS = 10;

/**
 * The photograph under the book's last words, when the owner has not chosen
 * one.
 *
 * It used to be the last photograph of the last chapter, which is always the
 * one printed on the page before: every book ended on the same picture twice
 * in a row. Now, in order: a photograph of the last chapter that is printed
 * nowhere else in the book and is not a near copy of one that is (the
 * sharpest of them, the latest on a tie); then the last chapter's opening
 * photograph, pages back; and only then the last photograph, for a chapter
 * with nothing else.
 */
function closingPhotoOf(
  chapters: readonly Chapter[],
  cover: string | null,
  printedLast: readonly string[],
  photos: PhotoLookup,
): string | null {
  const last = chapters.at(-1);
  if (!last) return null;
  const printed = new Set(chapters.flatMap((chapter) => [...chapter.photoIds, chapter.heroPhotoId ?? ""]));
  if (cover) printed.add(cover);
  const printedHashes = [...printed]
    .map((id) => photos.get(id)?.dHash)
    .filter((hash): hash is string => Boolean(hash));
  const spare = last.candidateIds
    .map((id, order) => ({ id, order, photo: photos.get(id) }))
    .filter(({ id, photo }) => {
      if (printed.has(id) || !photo?.dHash) return false;
      if ((photo.qualityScore ?? 0) < 0.5) return false;
      return printedHashes.every((hash) => hammingHex(hash, photo.dHash!) > SAME_PICTURE_BITS);
    })
    .sort((a, b) => (b.photo!.qualityScore ?? 0) - (a.photo!.qualityScore ?? 0) || b.order - a.order)[0];
  if (spare) return spare.id;
  const hero = last.heroPhotoId;
  if (hero && hero !== cover && !printedLast.includes(hero)) return hero;
  return last.photoIds.at(-1) ?? hero ?? null;
}

/**
 * Pages the book means to give room for words: every other one of the pages
 * that have words to print, plus any page the chapter marked (see
 * `PlannedPage.spotlight`).
 *
 * The question is only how often a page's layout makes room to print the
 * line written for it. Every other page reads like an album somebody wrote
 * in; every page reads like a diary, and none like a catalogue.
 */
function wantsWords(wordPagesSoFar: number): boolean {
  return wordPagesSoFar % 2 === 1;
}

/** A page that counts towards the every-other-page rhythm of words. */
function wordEligible(page: PlannedPage, chapterHasLines: boolean): boolean {
  return Boolean(page.caption) || !chapterHasLines;
}

/** How many layout choices back the book remembers when reaching for variety. */
const RECENT_MEMORY = 8;

/** The most a note can run to. Longer than this stops being a caption. */
export const MAX_NOTE_LENGTH = MAX_PHOTO_NOTE_LENGTH;

/** A chapter's chosen layouts, one entry per photo page, unknown ids dropped. */
export function chapterPageLayouts(chapter: Pick<Chapter, "pageLayouts">): (PhotoLayoutId | null)[] {
  return Array.from({ length: PHOTO_PAGES_PER_CHAPTER }, (_, index) => {
    const id = chapter.pageLayouts?.[index];
    return isPhotoLayout(id) ? id : null;
  });
}

/** A chapter's written notes, one entry per photo page. */
export function chapterPageNotes(
  chapter: Pick<Chapter, "pageNotes">,
): ((string | null)[] | null)[] {
  return Array.from({ length: PHOTO_PAGES_PER_CHAPTER }, (_, index) => {
    const entry = chapter.pageNotes?.[index];
    return Array.isArray(entry) ? entry.slice(0, MAX_NOTES_PER_PAGE) : null;
  });
}

/**
 * The notes a page carries, one per slot its layout has room for.
 *
 * The owner's own words first, always. Where they wrote nothing, a slot that
 * belongs to one photograph — on a page of two, each photograph has its own —
 * takes the line written about that photograph when the chapter was written
 * (`PlannedPage.notes`), so the second photograph of a pair is no longer left
 * with only its month. The first slot is left to the page's caption, which
 * the design prints there already, unless that slot's photograph has a line
 * of its own and the caption is printed nowhere else.
 *
 * `written` marks the slots holding a written-for-you line rather than the
 * owner's. Both are null when there is nothing to say: the design then falls
 * back to what the book already knows about the page rather than a blank.
 */
function notesForPage(
  owners: (string | null)[] | null,
  slots: number,
  photoIds: readonly string[],
  lines: readonly PhotoNote[] | undefined,
  caption: string | undefined,
): { notes: (string | null)[] | null; written: boolean[] | null } {
  if (slots === 0) return { notes: null, written: null };
  const own = (index: number): string | null => {
    const text = owners?.[index];
    return typeof text === "string" && text.trim() ? text.trim() : null;
  };
  // A slot speaks for one photograph only when the layout gives each its own.
  const lineFor = (index: number): string | null => {
    const photo = slots === photoIds.length ? photoIds[index] : undefined;
    const text = photo ? lines?.find((entry) => entry.photo === photo)?.text.trim() : undefined;
    return text ? text.slice(0, MAX_NOTE_LENGTH) : null;
  };
  // The layout may seat the pair the other way round from how they were
  // planned. Then the photograph with its own line sits in the first slot,
  // and the caption, written about the other one, goes to the other slot
  // with it rather than staying beside the wrong picture.
  const swapped = Boolean(caption) && slots === 2 && lineFor(0) !== null && !own(0);

  const written: boolean[] = [];
  const notes = Array.from({ length: slots }, (_, index) => {
    const mine = own(index);
    if (mine) {
      written.push(false);
      return mine;
    }
    const line = lineFor(index);
    // The first slot already prints the caption; a photograph's own line goes
    // there only on a page with no caption, or with the caption moved over.
    if (line && (index > 0 || !caption || swapped)) {
      written.push(true);
      return line;
    }
    if (swapped && index === 1 && caption) {
      written.push(true);
      return caption;
    }
    written.push(false);
    return null;
  });
  if (!notes.some((note) => note !== null)) return { notes: null, written: null };
  return { notes, written: written.some(Boolean) ? written : null };
}

/** One of a chapter's pages gains, changes or loses a written note. */
export function applyPageNote(
  chapter: Chapter,
  pageIndex: number,
  slot: number,
  text: string,
): Chapter {
  if (pageIndex < 0 || pageIndex >= PHOTO_PAGES_PER_CHAPTER) return chapter;
  if (slot < 0 || slot >= MAX_NOTES_PER_PAGE) return chapter;

  const pages = chapterPageNotes(chapter);
  const page = [...(pages[pageIndex] ?? [])];
  while (page.length <= slot) page.push(null);
  page[slot] = text.trim() ? text.slice(0, MAX_NOTE_LENGTH) : null;
  pages[pageIndex] = page.some((note) => note && note.trim()) ? page : null;

  // Trailing empties carry no information, and an all-empty list is no list.
  while (pages.length > 0 && pages.at(-1) === null) pages.pop();

  return { ...chapter, pageNotes: pages.length > 0 ? pages : undefined };
}

/**
 * The chapter's pages as they were planned, brought in line with the
 * photographs it holds now — or a fresh grouping for a chapter saved before
 * the book kept one.
 */
function chapterPlan(
  chapter: Pick<Chapter, "pagePlan">,
  body: readonly string[],
  photos: PhotoLookup,
): PlannedPage[] {
  const kept = reconcilePlan(chapter.pagePlan, body);
  if (kept) return kept;
  if (body.length === 0) return [];
  return planPages(body.map((id) => plannable(id, photos)));
}

/**
 * How a chapter's photographs actually fall on its pages.
 *
 * The one place that answers it, so the editor and the printed book can never
 * hold different opinions about which photographs share a page — and
 * therefore about which line belongs on it.
 */
function layOutChapter(
  chapter: Pick<Chapter, "pagePlan">,
  body: readonly string[],
  chosen: readonly (PhotoLayoutId | null)[],
  photos: PhotoLookup,
): ChapterLayout {
  return fitPlanToPages(chapterPlan(chapter, body, photos), capacitiesOf(chosen));
}

/** What each page must hold, for the pages whose owner chose a layout. */
function capacitiesOf(chosen: readonly (PhotoLayoutId | null)[]): (number | null)[] {
  return chosen.map((id) => (id ? layoutPhotoCount(id) : null));
}

function plannable(id: string, photos: PhotoLookup): PlannablePhoto {
  const photo = photos.get(id);
  return {
    id,
    capturedAt: photo?.capturedAt,
    lat: photo?.lat,
    lng: photo?.lng,
    dHash: photo?.dHash,
    qualityScore: photo?.qualityScore,
  };
}

/**
 * Which of its chapter's photo pages a page is. Pages saved before the index
 * was stored carry it only in their id, `page-<chapter>-<index>`.
 */
export function photoPageIndex(page: BookPage): number | null {
  if (page.kind !== "photos") return null;
  if (page.chapterPageIndex !== undefined) return page.chapterPageIndex;
  const match = /-(\d+)$/.exec(page.id);
  return match ? Number(match[1]) : null;
}

/** Photos from the chapter's date range that are not in the book, in album order. */
export function sparePhotos(chapter: Pick<Chapter, "candidateIds" | "photoIds">): string[] {
  const used = new Set(chapter.photoIds);
  return chapter.candidateIds.filter((id) => !used.has(id));
}

/**
 * The chapter's unused photos taken closest in time to a page's own, so a
 * page that grows gains photos from the same afternoon rather than from the
 * start of the chapter. `candidateIds` is in album order; a page with no
 * photos yet is placed by how far through the chapter it falls.
 */
function nearestSpares(
  chapter: Chapter,
  onPage: string[],
  pageIndex: number,
  count: number,
): string[] {
  const order = new Map(chapter.candidateIds.map((id, index) => [id, index]));
  const positions = onPage.map((id) => order.get(id)).filter((at): at is number => at !== undefined);
  const centre =
    positions.length > 0
      ? positions.reduce((sum, at) => sum + at, 0) / positions.length
      : ((pageIndex + 0.5) / PHOTO_PAGES_PER_CHAPTER) * chapter.candidateIds.length;
  return sparePhotos(chapter)
    .map((id) => ({ id, distance: Math.abs(order.get(id)! - centre) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count)
    .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
    .map((entry) => entry.id);
}

/**
 * The most photos one of a chapter's pages could be given: everything the
 * chapter has, plus its spares, less what the other chosen layouts claim.
 */
export function maxPhotosForPage(chapter: Chapter, pageIndex: number): number {
  const hero = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;
  const body = chapter.photoIds.filter((id) => id !== hero).length;
  const claimed = chapterPageLayouts(chapter).reduce(
    (sum, id, index) => (id && index !== pageIndex ? sum + layoutPhotoCount(id) : sum),
    0,
  );
  return Math.max(0, body + sparePhotos(chapter).length - claimed);
}

/**
 * Puts new photographs onto one of a chapter's pages.
 *
 * What somebody means by adding a photograph while looking at a page is that
 * it belongs on *that* page. Before this, an upload from the editor joined the
 * album and nothing else: it was not in the chapter, not on the page, and not
 * even offered as a swap, because the chapter's candidates were settled when
 * it was written.
 *
 * So the page grows to hold it. A page of pictures alone takes up to six, a
 * page that also keeps room for words up to four — the catalogue's own limits,
 * the same in every design — and the layout is replaced with one of the new
 * size that keeps the page's mind about words. Anything past that ceiling is
 * not crammed in: it stays in the chapter, in order, right behind the page it
 * was meant for, and pagination deals it onto the pages that follow, which is
 * where the customer is then sent.
 */
export function addPhotosToPage(
  chapter: Chapter,
  pageIndex: number,
  incoming: readonly string[],
  page: { photoIds: readonly string[]; layoutId: PhotoLayoutId | null },
): { chapter: Chapter; placedHere: number; overflow: number } {
  const fresh = incoming.filter(
    (id) => id && !chapter.photoIds.includes(id),
  );
  if (fresh.length === 0 || pageIndex < 0) {
    return { chapter, placedHere: 0, overflow: 0 };
  }

  // Behind the last photograph already on the page, so the new ones read as
  // having joined that page rather than the end of the chapter.
  const last = page.photoIds.at(-1);
  const at = last ? chapter.photoIds.indexOf(last) + 1 : chapter.photoIds.length;
  const photoIds = [...chapter.photoIds];
  photoIds.splice(at < 1 ? photoIds.length : at, 0, ...fresh);

  const withWords = layoutNoteCount(page.layoutId) > 0;
  const ceiling = maxPhotosOnPage(withWords);
  const placedHere = Math.max(
    0,
    Math.min(fresh.length, ceiling - page.photoIds.length),
  );

  const chosen = chapterPageLayouts(chapter);
  if (placedHere > 0 && pageIndex < chosen.length) {
    const grown = layoutForCount(page.photoIds.length + placedHere, withWords);
    if (grown) chosen[pageIndex] = grown;
  }

  return {
    chapter: {
      ...chapter,
      photoIds,
      // Added to the chapter's candidates as well, or a photograph put on a
      // page could never afterwards be swapped for another.
      candidateIds: [
        ...chapter.candidateIds,
        ...fresh.filter((id) => !chapter.candidateIds.includes(id)),
      ],
      pageLayouts: withoutTrailingDefaults(chosen),
    },
    placedHere,
    overflow: fresh.length - placedHere,
  };
}

/**
 * Gives one of a chapter's photo pages a layout (or hands it back to the
 * book, with `null`), and makes the chapter's photos fit.
 *
 * A layout with room for more photos than the page has takes them from the
 * chapter's unused photos first, placed on this page, so the other pages keep
 * theirs; only once those run out does it draw on photos from later pages.
 * A layout with fewer lets the extras flow onto the following pages, and if
 * every page is spoken for, the extras go back to the chapter's unused photos
 * rather than disappearing.
 */
export function applyPageLayout(
  chapter: Chapter,
  pageIndex: number,
  layoutId: PhotoLayoutId | null,
): Chapter {
  if (pageIndex < 0 || pageIndex >= PHOTO_PAGES_PER_CHAPTER) return chapter;
  const hero = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;
  const before = chapterPageLayouts(chapter);
  const chosen = [...before];
  chosen[pageIndex] = layoutId;

  const body = chapter.photoIds.filter((id) => id !== hero);
  // The chapter's grouping, read once and then edited — not read, edited, and
  // read again from a photo list that has changed underneath it. Re-deriving
  // it the second time is how a page that was about to gain four photographs
  // ends up somewhere else in the chapter entirely.
  const plan = chapterPlan(chapter, body, new Map()).map((page) => ({
    ...page,
    photos: [...page.photos],
  }));
  // Laid out exactly as the book lays it out, so what this reads off the page
  // is what is actually on it.
  const onPage =
    fitPlanToPages(plan, capacitiesOf(before)).pages[pageIndex]?.photos ?? [];

  if (layoutId) {
    const need = layoutPhotoCount(layoutId) - onPage.length;
    if (need > 0) {
      const spares = nearestSpares(chapter, onPage, pageIndex, need).filter(
        (id) => id !== hero,
      );
      // Onto the page they were chosen for, in the grouping itself. Dropped
      // into the chapter's photo list and left to be regrouped, they landed
      // wherever the regrouping felt like putting them — which on a chapter
      // already at its full length was a different page.
      const target = plan[pageIndex];
      if (target) target.photos.push(...spares);
      else plan.push({ photos: [...spares] });
      // Beside the page's own photographs in the chapter, so the book reads
      // in the order the pages do.
      const at = onPage.length > 0 ? body.indexOf(onPage.at(-1)!) + 1 : body.length;
      body.splice(Math.max(0, Math.min(at, body.length)), 0, ...spares);
    }
  }

  // A page laid out anew starts from its new design: where things had been
  // moved to belonged to the old one. What the owner wrote on it stays.
  const edits = [...(chapter.pageEdits ?? [])];
  if (before[pageIndex] !== layoutId && edits[pageIndex]) {
    edits[pageIndex] = keepWordsOnly(edits[pageIndex] ?? undefined) ?? null;
  }
  return settleChapter(chapter, plan, body, chosen, chapterPageNotes(chapter), hero, edits);
}

/**
 * Writes a chapter's pages back onto it: the grouping, the layouts chosen for
 * it, the words written on it, and the photographs that are actually placed.
 *
 * The grouping is kept rather than thrown away and guessed at again, and that
 * is the point. A chapter whose grouping is re-derived on every edit has no
 * stable pages at all: add four photographs and the whole chapter regroups
 * around them, which moves every line onto photographs it was not written
 * about and moves every chosen layout onto a page its owner never picked it
 * for. Kept, the grouping only ever changes where this edit changed it, and
 * a line stays with its own photographs because they stay together.
 *
 * Pages left with nothing on them are dropped, and the layouts and notes are
 * dropped with them in the same pass — they are all indexed by page, so they
 * have to be cut in step or a page inherits the layout meant for another.
 */
function settleChapter(
  chapter: Chapter,
  plan: readonly PlannedPage[],
  body: readonly string[],
  chosen: readonly (PhotoLayoutId | null)[],
  notes: readonly ((string | null)[] | null)[],
  hero: string | null,
  edits: readonly (PageEdits | null | undefined)[] = chapter.pageEdits ?? [],
): Chapter {
  const laid = fitPlanToPages(plan, capacitiesOf(chosen));
  const kept = laid.pages
    .map((page, index) => ({
      page,
      layout: chosen[index] ?? null,
      note: notes[index] ?? null,
      edit: edits[index] ?? null,
    }))
    .filter((entry) => entry.page.photos.length > 0);

  const dropped = new Set(laid.leftover);
  const photoIds = body.filter((id) => !dropped.has(id));
  const heroAt = hero ? chapter.photoIds.indexOf(hero) : -1;
  if (hero && heroAt !== -1) photoIds.splice(Math.min(heroAt, photoIds.length), 0, hero);

  return withPageEditsList(
    {
      ...chapter,
      photoIds,
      pagePlan: kept.map((entry) => entry.page),
      pageLayouts: withoutTrailingDefaults(kept.map((entry) => entry.layout)),
      pageNotes: withoutTrailingNotes(kept.map((entry) => entry.note)),
    },
    kept.map((entry) => entry.edit),
  );
}

/** Trailing "let the book decide" entries carry no information. */
function withoutTrailingDefaults(
  layouts: (PhotoLayoutId | null)[],
): (PhotoLayoutId | null)[] | undefined {
  const kept = [...layouts];
  while (kept.length > 0 && kept.at(-1) === null) kept.pop();
  return kept.length > 0 ? kept : undefined;
}

/** The same, for pages nobody has written anything on. */
function withoutTrailingNotes(
  notes: ((string | null)[] | null)[],
): ((string | null)[] | null)[] | undefined {
  const kept = [...notes];
  while (kept.length > 0 && kept.at(-1) === null) kept.pop();
  return kept.length > 0 ? kept : undefined;
}

export const CLOSING_LINE = "Always part of the story.";

/** "Biscuit" -> "Biscuit's", "Gus" -> "Gus'", unnamed -> "their". */
export function possessivePetName(petName: string): string {
  const name = petName.trim();
  if (!name) return "their";
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/**
 * Drops the dedication page from a saved page list.
 *
 * Books saved while the book still had a dedication page carry one, and
 * re-paginating them from scratch would throw away every layout the customer
 * picked — so the page is removed and the rest renumbered in place.
 */
export function withoutDedicationPages(pages: BookPage[]): BookPage[] {
  const isDedication = (page: BookPage): boolean =>
    (page.kind as string) === "dedication";
  if (!pages.some(isDedication)) return pages;
  return pages
    .filter((page) => !isDedication(page))
    .map((page, index) => ({ ...page, pageNumber: index + 1 }));
}

/** The title page's heading: "For Biscuit". */
export function titlePageHeading(petName: string): string {
  const name = petName.trim();
  return name ? `For ${name}` : "Their Story";
}

/* ------------------------------ whole pages ------------------------------ */

/**
 * A chapter's photo pages as the book prints them, for moving whole pages
 * about: each page's photographs, and the layout, words and edits that go
 * with it.
 */
function chapterPages(chapter: Chapter): {
  hero: string | null;
  body: string[];
  pages: PlannedPage[];
  chosen: (PhotoLayoutId | null)[];
  notes: ((string | null)[] | null)[];
  edits: (PageEdits | null)[];
} {
  const hero = chapter.heroPhotoId ?? chapter.photoIds[0] ?? null;
  const body = chapter.photoIds.filter((id) => id !== hero);
  const chosen = chapterPageLayouts(chapter);
  const laid = fitPlanToPages(chapterPlan(chapter, body, new Map()), capacitiesOf(chosen));
  const pages = laid.pages.filter((page) => page.photos.length > 0);
  const count = pages.length;
  return {
    hero,
    body,
    pages,
    chosen: chosen.slice(0, count),
    notes: chapterPageNotes(chapter).slice(0, count),
    edits: Array.from({ length: count }, (_, index) => chapter.pageEdits?.[index] ?? null),
  };
}

/** How many photo pages a chapter prints. */
export function photoPageCount(chapter: Chapter): number {
  return chapterPages(chapter).pages.length;
}

/** The fewest photo pages a chapter keeps: below this a page cannot be taken out. */
export const MIN_PHOTO_PAGES_KEPT = 2;

/** The chapter's photographs, put back in the order its pages now run. */
function bodyInPageOrder(pages: readonly PlannedPage[], body: readonly string[]): string[] {
  const placed = pages.flatMap((page) => page.photos);
  const seen = new Set(placed);
  return [...placed, ...body.filter((id) => !seen.has(id))];
}

function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/**
 * One of a chapter's photo pages moved to another place in the chapter, with
 * its photographs, layout, words and edits. Pages follow the order of their
 * photographs in the chapter, so the photographs are reordered to match.
 */
export function movePhotoPage(chapter: Chapter, from: number, to: number): Chapter {
  const { hero, body, pages, chosen, notes, edits } = chapterPages(chapter);
  if (from < 0 || from >= pages.length) return chapter;
  const target = Math.max(0, Math.min(to, pages.length - 1));
  if (target === from) return chapter;
  const nextPages = move(pages, from, target);
  return settleChapter(
    chapter,
    nextPages,
    bodyInPageOrder(nextPages, body),
    move(chosen, from, target),
    move(notes, from, target),
    hero,
    move(edits, from, target),
  );
}

/**
 * One of a chapter's photo pages taken out of the book. Its photographs go
 * back to the chapter's unused ones, where any page can take them again, and
 * the chapter keeps at least `MIN_PHOTO_PAGES_KEPT` pages.
 */
export function removePhotoPage(chapter: Chapter, index: number): Chapter {
  const { hero, body, pages, chosen, notes, edits } = chapterPages(chapter);
  if (index < 0 || index >= pages.length || pages.length <= MIN_PHOTO_PAGES_KEPT) return chapter;
  const leaving = new Set(pages[index]!.photos);
  const without = <T,>(list: readonly T[]) => list.filter((_, at) => at !== index);
  const nextPages = without(pages);
  // Still the chapter's to swap back in, whatever happens to the page.
  const candidateIds = [...chapter.candidateIds, ...[...leaving].filter((id) => !chapter.candidateIds.includes(id))];
  return settleChapter(
    { ...chapter, candidateIds },
    nextPages,
    bodyInPageOrder(nextPages, body.filter((id) => !leaving.has(id))),
    without(chosen),
    without(notes),
    hero,
    without(edits),
  );
}

/** Whether a page can be added after this one: room in the chapter, and an unused photograph to put on it. */
export function canAddPhotoPage(chapter: Chapter): boolean {
  return photoPageCount(chapter) < PHOTO_PAGES_PER_CHAPTER && sparePhotos(chapter).length > 0;
}

/**
 * A new photo page after one of a chapter's pages, holding up to `count` of
 * the chapter's unused photographs taken nearest to that page. Nothing
 * happens when the chapter has all the pages it may have or nothing spare
 * to put on one — the price is per chapter, and a chapter's pages never run
 * past what its chapter was priced at.
 */
export function addPhotoPage(chapter: Chapter, after: number, count = 1): Chapter {
  const { hero, body, pages, chosen, notes, edits } = chapterPages(chapter);
  if (pages.length >= PHOTO_PAGES_PER_CHAPTER) return chapter;
  const at = Math.max(-1, Math.min(after, pages.length - 1));
  const spares = nearestSpares(chapter, pages[at]?.photos ?? [], Math.max(0, at), Math.max(1, Math.min(count, 4))).filter(
    (id) => id !== hero,
  );
  if (spares.length === 0) return chapter;
  const insert = <T,>(list: readonly T[], item: T) => [...list.slice(0, at + 1), item, ...list.slice(at + 1)];
  const nextPages = insert(pages, { photos: spares });
  return settleChapter(
    chapter,
    nextPages,
    bodyInPageOrder(nextPages, body),
    insert(chosen, null),
    insert(notes, null),
    hero,
    insert(edits, null),
  );
}
