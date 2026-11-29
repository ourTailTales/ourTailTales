import type { SceneId, ThemeId } from "@/types/theme";
import type { PetProfile } from "@/types/story";

/**
 * What kind of place a label names, as the geocoder classed it: from a city
 * down to a hamlet, or only a county, state or country when no settlement was
 * named. Lets the book say "near" a hamlet and "in" a city.
 */
export type PlaceKind =
  | "city"
  | "town"
  | "village"
  | "hamlet"
  | "municipality"
  | "county"
  | "state"
  | "country";

export type PlaceLabel = {
  city?: string;
  region?: string;
  country?: string;
  /** Absent from labels made before the geocoder reported it. */
  kind?: PlaceKind;
  /**
   * Roughly where it is (the middle of the photographs it names), so a page
   * can say which of a chapter's places its own photographs were taken in.
   * Absent from labels made before it was kept.
   */
  lat?: number;
  lng?: number;
};

export type AiStatus = "idle" | "pending" | "done" | "error";

export type Chapter = {
  id: string;
  /**
   * Where this chapter mostly happened, from the model's look at its photos
   * (or the place names when it gave none). Drives the chapter's ornaments
   * and place badge. `sceneOverride` is the owner's choice and wins.
   */
  scene?: SceneId;
  sceneOverride?: SceneId;
  /** Zero-based position in the book. */
  index: number;
  /** Selected photos, in placement order. */
  photoIds: string[];
  /** Every photo inside this chapter's date range, for swaps. */
  candidateIds: string[];
  startAt: number | null;
  endAt: number | null;
  title: string;
  dateLabel: string;
  blurb: string;
  places: PlaceLabel[];
  heroPhotoId: string | null;
  aiStatus: AiStatus;
  aiError?: string;
  /**
   * Layouts the customer chose for this chapter's photo pages, by page
   * (0 is the first page after the opener). Null or missing means "let the
   * book decide". Kept on the chapter rather than on the page because pages
   * are rebuilt from chapters on every edit, and a chosen layout has to
   * survive that.
   */
  pageLayouts?: (PhotoLayoutId | null)[];
  /**
   * The owner's words for this chapter's photo pages, by page and then by the
   * layout's note slot (at most two). Kept beside `pageLayouts`, and for the
   * same reason: pages are rebuilt from chapters on every edit, so anything
   * written on a page has to live on the chapter to survive.
   *
   * A missing or empty entry is not a missing caption — a `caption-*` layout
   * falls back to what the book already knows about the page (see
   * `pageNotes` in `lib/book/design/common`).
   */
  pageNotes?: ((string | null)[] | null)[];
  /**
   * How this chapter's photographs are grouped onto pages: one entry per
   * page, in book order, holding the photo ids that share it.
   *
   * Written once, when the chapter is written — by the model that reads the
   * chapter's own dates, places and pictures, and falls back to grouping by
   * when they were taken (see `lib/book/page-plan`). Kept on the chapter
   * because pages are rebuilt from chapters on every edit, and re-grouping
   * the whole chapter every time a photo is swapped would rearrange pages
   * the customer is looking at.
   *
   * Photos that arrive later, or leave, are reconciled against it rather
   * than throwing it away.
   */
  pagePlan?: PlannedPage[];
  /**
   * The owner's own changes to each photo page — words moved, a sticker
   * added, a photograph cropped — by page, beside `pageLayouts` and
   * `pageNotes` and for the same reason: pages are rebuilt from chapters on
   * every edit (see `lib/book/design/overrides`).
   */
  pageEdits?: (PageEdits | null)[];
  /** The same, for the chapter's opening page. */
  openerEdits?: PageEdits;
  /** What the writer said this chapter is about ("snow", "a second dog"), so no other chapter takes the same angle. */
  angle?: string;
  /** The writer saw another animal with the pet in several of this chapter's pictures. */
  otherAnimal?: boolean;
};

/**
 * One page of a chapter as it was planned: the photographs that share it,
 * and the line written about them.
 *
 * The caption is the model's, written when the chapter was — a few words
 * about what that page holds, printed under the date wherever the page's
 * layout keeps room for words. Anything the owner writes themselves takes
 * its place; nothing overwrites what they wrote.
 *
 * A planned page is what the book is paginated from. Pages are not dealt out
 * of the chapter's photo list and then captioned from a plan running beside
 * it — the plan *is* the page list, so a line and the photographs it was
 * written about cannot come apart on the way to the paper.
 */
export type PlannedPage = {
  photos: string[];
  caption?: string;
  /**
   * The photographs the caption was written about, as they stood when it was
   * written.
   *
   * The caption travels with this set rather than with the page it happens to
   * sit on, because the page moves: a chosen layout takes more photographs
   * than the plan gave it, one is swapped out, more arrive from an upload.
   * Carrying the set means the book can always ask the only question that
   * matters before printing a line — are these still the pictures it was
   * written about? — instead of guessing from a page number. Absent on plans
   * saved before it was kept, where the page's own photographs stand in.
   */
  captionFor?: string[];
  /**
   * This page holds one of the few photographs the writer was actually shown,
   * so its line is about the animal in it rather than about the month.
   *
   * It decides one thing: the page is given a layout that keeps room for
   * words. Every page has a line written for it, but only some layouts print
   * one, and a line worth reading — "Ears up, entirely sure of himself" —
   * losing that coin toss is the one case where it matters which.
   */
  spotlight?: boolean;
  /**
   * Lines written about single photographs on the page, each anchored to the
   * photograph it is about — on a page of two, the second one's sentence.
   *
   * A layout that gives each photograph its own words prints a line beside
   * the photograph it names, wherever the layout puts it, and nowhere else:
   * a line whose photograph has left the page simply goes with it.
   */
  notes?: PhotoNote[];
};

/** A line written about one photograph, by id. */
export type PhotoNote = { photo: string; text: string };

/**
 * The photo-page layouts every design offers (see `lib/book/layouts`).
 *
 * Ten are photographs alone. The twelve `caption-*` layouts keep room for the
 * owner's own words beside, before, or under the pictures — one note per
 * photo, never more than two on a page.
 */
export type PhotoLayoutId =
  | "full-bleed"
  | "single-framed"
  | "two-vertical"
  | "two-horizontal"
  | "one-large-two-small"
  | "three-editorial"
  | "four-grid"
  | "one-large-three-small"
  | "five-mosaic"
  | "six-grid"
  | "caption-right-1"
  | "caption-right-2"
  | "caption-right-3"
  | "caption-right-4"
  | "caption-left-1"
  | "caption-left-2"
  | "caption-left-3"
  | "caption-left-4"
  | "caption-below-1"
  | "caption-below-2"
  | "caption-below-3"
  | "caption-below-4";

export type LayoutId = PhotoLayoutId | "chapter-opener";

/** The look of the whole book's pages (see `lib/book/design`). */
export type DesignId = "scrapbook" | "classic" | "modern" | "vintage";

export type PageKind =
  | "title"
  | "chapter-opener"
  | "photos"
  | "closing"
  | "imprint";

/** A rectangle in normalized page space (0..1 of the full bleed page). */
export type Slot = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type SlotShape = "portrait" | "landscape" | "square" | "any";

export type BookPage = {
  id: string;
  kind: PageKind;
  /** 1-based position in the interior PDF. */
  pageNumber: number;
  /**
   * Inches added to this page's margin on the side bound into the spine, by
   * how thick the printed book is (`lib/book/gutter`). Odd pages are bound on
   * the left, even pages on the right. Missing on pages from before it was
   * set; read as none.
   */
  gutter?: number;
  layoutId: LayoutId | null;
  photoIds: string[];
  chapterId?: string;
  chapterIndex?: number;
  /** Which of its chapter's photo pages this is, from 0 — photo pages only. */
  chapterPageIndex?: number;
  /**
   * The words for each note slot in this page's layout, carried over from the
   * chapter so a design never has to go looking for them: the owner's own
   * where they wrote some, otherwise the line written for the photograph in
   * that slot when the chapter was written (`PlannedPage.notes`). Null where
   * there is neither, and the slot falls back to the caption or its date.
   * `aiNotes` marks which entries are written-for-you rather than the owner's.
   */
  notes?: (string | null)[];
  /** True at each slot of `notes` that holds a written-for-you line, not the owner's words. */
  aiNotes?: boolean[];
  /** The line the book wrote about this page, under anything the owner wrote. */
  caption?: string;
};

/**
 * The front cover's composition (`lib/book/coverLayouts`). The style picks
 * the composition; the book's theme dresses it — its paper, type, flowers
 * and frames — so every style is drawn in every theme by the design engine
 * (`lib/book/design/covers`).
 */
export type CoverLayoutId =
  | "classic"
  | "snapshot"
  | "full-photo"
  | "collage"
  | "portrait"
  | "monogram";

/**
 * Styles a book saved before the covers were redesigned may still name.
 * Read as today's styles (`coverStyleOf`): never drawn as they were.
 */
export type LegacyCoverLayoutId = "minimal" | "editorial" | "keepsake";

/** How the pet's name is lettered on the cover: in the theme's script, or in its display face. */
export type CoverLettering = "script" | "display";

/** The old cover editor's name fonts. Only read, to bring an old book's choice across (`migrateCoverMeta`). */
export type LegacyCoverFontId = "cover" | "display" | "playfair" | "caveat" | "sans";

/** Where the old cover editor put the name: a 3×3 grid. Only read, as above. */
export type LegacyCoverNameAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "middle-center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

/**
 * A print-ready front+spine+back cover the customer uploaded themselves,
 * sized to Lulu's exact requirement for the book's current chapter count —
 * used in place of the in-app designed cover when set. The binary lives in
 * `lib/book/customCoverStore` (module-level, like photo/video assets); this
 * is just the metadata that travels through state and the local draft.
 */
export type CustomCoverMeta = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Interior page count this file's dimensions were checked against — if the
   * chapter count changes afterward, this no longer matches and needs a re-check. */
  validatedForPages: number;
  widthPt: number;
  heightPt: number;
};

export type BookMeta = {
  petName: string;
  birthYear: string;
  deathYear: string;
  coverPhotoId: string | null;
  /**
   * What kind of animal they are, in the owner's own word — "dog", "cat",
   * "rabbit". The writer cannot tell a whippet from a greyhound from four
   * compressed thumbnails, and guessing wrong in a book about someone's pet is
   * unforgivable, so it is asked rather than inferred.
   */
  species?: string;
  /**
   * Whether the pet is alive. Decides whether the book reads as a life being
   * celebrated or a life being remembered — the single biggest lever on tone,
   * and not something an empty death year can be trusted to imply.
   */
  stillHere?: boolean;
  /**
   * One line the owner wanted us to know. The only piece of the book that
   * comes from them rather than from the photographs, and usually the piece
   * that makes it sound like their pet.
   */
  notes?: string;
  /**
   * The page design. Optional — falls back to Scrapbook, which is also what
   * every free preview is printed in; the other designs are for account
   * holders to switch to.
   */
  designId?: DesignId;
  /**
   * The book's look. Pinned once, as the cover is first shown: the owner's
   * pick if they had made one, otherwise the book's own (`themePick`). From
   * then on only the owner changes it. Unset only before that moment, and in
   * books saved before looks were pinned, which work it out from the pet's
   * vibe and the chapters' scenes (see `lib/book/design/theme`).
   */
  themeId?: ThemeId;
  /**
   * The look the book chose for itself when it was pinned, and why — kept
   * after the owner chooses another, so the picker can still say which one
   * the book suggested. `themeId` equal to its `id` means the book's own pick
   * is the one in force.
   */
  themePick?: { id: ThemeId; reason: string };
  /**
   * A look the chapters offered once the book was written, which the owner
   * said no to. Never offered again (`themeOffer`).
   */
  themeDeclined?: ThemeId;
  /**
   * The cover's style. Optional — falls back to DEFAULT_COVER_LAYOUT. Older
   * books may hold a retired style here; read it with `coverStyleOf`.
   */
  coverLayoutId?: CoverLayoutId | LegacyCoverLayoutId;
  /** The theme's script or display face for the name on the cover; unset, the style's own choice. */
  coverLettering?: CoverLettering;
  /**
   * The old cover editor's settings: its font, the name's place on a 3×3
   * grid, its size, bold and underline. The covers are now designed by the
   * theme and the name is moved and restyled on the cover itself, so these
   * are only read to bring an old book across (`migrateCoverMeta`).
   */
  coverFontId?: LegacyCoverFontId;
  coverNameAnchor?: LegacyCoverNameAnchor;
  coverNameSize?: number;
  coverNameBold?: boolean;
  coverNameUnderline?: boolean;
  /**
   * What the pet looks like and the palettes proposed for their book, from
   * one look at their photos before the chapters were written.
   */
  petProfile?: PetProfile;
  /**
   * A line for the closing page, written with the book's last chapter, about
   * this animal and in the book's own tense. Absent until then, and for books
   * written before it existed; the closing page then prints its standing line.
   */
  closingLine?: string;
  /**
   * Which of `petProfile.palettes` the book uses: 0 by default, -1 for the
   * classic ourTailTales colors.
   */
  paletteIndex?: number;
  /**
   * The photograph on the closing page, when the owner chose one. Unset (or
   * no longer in the book), it is the last photograph of the last chapter.
   */
  closingPhotoId?: string | null;
  /**
   * The owner's changes to the pages that belong to the whole book rather
   * than to a chapter: the title page, the closing page, the imprint, and
   * the front and back of the cover (see `lib/book/design/overrides`).
   */
  pageEdits?: Partial<Record<BookPageKey, PageEdits>>;
};

/* ------------------------------ the owner's edits ------------------------------ */

/** The pages whose edits live on the book rather than on a chapter. */
export type BookPageKey = "title" | "closing" | "imprint" | "cover" | "back";

/**
 * What the owner changed about one element of a page — a block of words, a
 * photograph, an ornament — relative to where the design put it.
 *
 * Everything is a change *to* the design, never a copy of it: the page is
 * still drawn by its theme every time, and these are applied on top, the
 * same way on screen and in print. Positions are in the page's own 0..1
 * space, and the element is found again by its id
 * (`lib/book/design/overrides`).
 */
export type ElementEdit = {
  /** Moved by, as a share of the page. */
  dx?: number;
  dy?: number;
  /** Grown or shrunk by: 1 is the design's own size. */
  scale?: number;
  /** Turned by, degrees clockwise. */
  rotate?: number;
  /** Taken off the page. */
  hidden?: boolean;
  /** Words: what each paragraph of the block says instead; null keeps the design's. */
  text?: (string | null)[];
  /** Words: the face they are set in (a `FaceId`). */
  font?: string;
  /** Words: their colour, `#rrggbb`. */
  color?: string;
  align?: "left" | "center" | "right";
  /** A photograph: the point kept in the middle of its frame, 0..1 across and down the picture. */
  focus?: { x: number; y: number };
  /** A photograph: how far it is zoomed into its frame, 1 to 4. */
  zoom?: number;
  /** The photograph a crop was made for: another photograph in the frame starts uncropped. */
  photoId?: string;
};

/** A sticker or ornament from the theme's kit that the owner put on a page. */
export type AddedOrnament = {
  id: string;
  art: string;
  cx: number;
  cy: number;
  /** Width, as a share of the page. */
  size: number;
  rotation: number;
  flip?: boolean;
  /** Drawn with the white die-cut edge. */
  sticker?: boolean;
  /**
   * How large the page's own content was drawn when this was put where it
   * is (`EditedPage.contentScale`): below 1 on a page made room for the
   * binding (`withGutterSpace`) or the hinge (`withSpineSpace`). Absent
   * means 1, before either existed. If the page is later drawn at another
   * scale (the book grew past 60 or 150 pages), this moves with it.
   */
  placedScale?: number;
};

/** Everything the owner changed on one page. */
export type PageEdits = {
  /**
   * The theme the changes were made in. Positions, sizes, faces and colours
   * belong to one theme's composition, so in another theme only the words
   * are kept.
   */
  theme?: ThemeId;
  elements?: Record<string, ElementEdit>;
  added?: AddedOrnament[];
};
