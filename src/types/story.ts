import type { PetVibe, SceneId } from "@/types/theme";
import type { PlaceLabel } from "@/types/book";

/**
 * The contract between the browser and `POST /api/story`.
 *
 * Both sides import these types, so changing the AI provider can never quietly
 * change the shape the editor and the printed page depend on.
 */

/** What the browser sends for one chapter. */
export type StoryRequest = {
  petName: string;
  /** Owner-supplied: "dog", "cat", "rabbit". Never inferred from the photos. */
  species?: string;
  /** Owner-supplied. False means the book is a memorial. */
  stillHere?: boolean;
  /** One owner-supplied line about the pet. Evidence, like the photographs. */
  notes?: string;
  /** Owner-supplied years, e.g. "2017–2024". Never inferred. */
  lifespan: string;
  /** What the pet looks like and wears, from the one-off profile look. */
  profile?: Pick<PetProfile, "appearance" | "accessories" | "motifs">;
  dateLabel: string;
  /**
   * When these photographs were taken is not known: the files carry no
   * camera dates (copied, downloaded, exported), only the day they were
   * copied, which is never sent. The writer names no season, month or year,
   * and the date label comes back empty.
   */
  datesUnknown?: boolean;
  /** 1-based position of this period in the book, and how many there are. */
  chapterNumber?: number;
  chapterCount?: number;
  photoCount: number;
  selectedCount: number;
  /** Coarse city/region/country clusters only. */
  places: PlaceLabel[];
  seasons: string[];
  /**
   * Compressed images as data URLs, forwarded to the model and never written
   * to disk or to Supabase. The first is always the chapter's opening
   * photograph. What follows depends on the sender: a current browser sends
   * a small one of every photograph on the chapter's pages (`pictured` says
   * which number each one is); a page cached from before that sends the
   * three best (`spotlight`).
   */
  thumbnails: string[];
  /**
   * Every photograph in the chapter, in book order, as the facts needed to
   * group them onto pages: when it was taken, roughly where, and which way
   * it faces. No pixels — the model groups by what the pictures have in
   * common, and a date and a place say most of that for a fraction of the
   * cost of sending thirty images.
   */
  photos?: PhotoFacts[];
  /**
   * Which of those photographs the model is actually looking at: the numbers
   * of the ones attached as `thumbnails` after the opening photograph.
   *
   * Everything else in `photos` is a date, a place and an orientation, so the
   * line written for it can only ever be about the calendar. These few are
   * pictures, and a page holding one gets a line about the animal in it —
   * which is the difference between "The first warm week of June" and "Ears
   * up, entirely certain of himself".
   */
  spotlight?: number[];
  /**
   * The photographs attached as pictures after the opening one, by number,
   * in the order of `thumbnails[1..]` — every photograph on the chapter's
   * pages, whenever the browser could read it.
   *
   * Supersedes `spotlight`, which named only the few best: with that, most
   * pages were captioned from a date and a place, and a model shown three
   * unlabelled pictures miscounted which page each was on and printed a line
   * about a flower garland under four photographs with no garland in them.
   * Each attached picture is now labelled with its number, so a line is
   * written about the page it lands on, from the photographs actually on it.
   */
  pictured?: number[];
  /**
   * The whole book in outline, so this chapter is written as one of a set
   * rather than on its own: where every chapter falls, and what the ones
   * already written are called and how they open.
   */
  book?: BookOutline;
  /** How many pages this chapter's photographs may be spread over. */
  pageBudget?: { min: number; max: number };
  /**
   * Titles and page captions this book has already used, in chapters
   * written before this one. Sent so a phrase that fit one period is not
   * reached for again in the next — each chapter is written in its own
   * call, with no other memory of what the rest of the book already said.
   */
  alreadyUsed?: { titles: string[]; captions: string[] };
};

/** The book around one chapter: every chapter's dates and places and, once written, its words. */
export type BookOutline = {
  chapters: OutlineChapter[];
};

export type OutlineChapter = {
  /** 1-based, as the book numbers them. */
  n: number;
  /** "Mar–Aug 2009": when its photographs were taken. */
  dates: string;
  /** City or region names, most photographed first, once known. */
  places?: string[];
  photos: number;
  /** Days since the previous chapter's last photograph: a long silence is a turn in the story. */
  gapDays?: number;
  /** Its title and its whole introduction, once written. */
  title?: string;
  opening?: string;
  /** What it was about, in a few words, once written: "snow", "a second dog". */
  angle?: string;
  /** Another animal is plainly with the pet in its pictures, once written. */
  otherAnimal?: boolean;
};

export type PhotoFacts = {
  /**
   * Which photograph this is, counting from 1 — the number `pages` refers
   * back to. One rather than zero because that is how a list reads and how a
   * model counts; `planFromIndexes` works out which base came back regardless.
   */
  i: number;
  /** The day it was taken, `YYYY-MM-DD`, when the file says. */
  on?: string;
  /** City or region, when known. */
  place?: string;
  orientation: "portrait" | "landscape" | "square";
};

/** One page as the model planned it. */
export type PlannedStoryPage = {
  /** Positions in `StoryRequest.photos`, in the order they go on the page. */
  photos: number[];
  /** A few words about the page, for the layouts that keep room for words. */
  caption?: string;
  /**
   * On a page of two photographs, a sentence or two about the second one.
   * The layouts that give each of the two its own words print it beside that
   * photograph, where it used to get only its month.
   */
  note?: string;
};

/** What every provider must return, whatever model produced it. */
export type StoryDraft = {
  title: string;
  dateLabel: string;
  blurb: string;
  /**
   * The chapter's pages: which photographs share each one, by position in
   * `StoryRequest.photos`, and the line written about them. Absent when the
   * request carried no photo facts, or when what came back could not be
   * used — the book then groups them by date itself and prints the date.
   */
  pages?: PlannedStoryPage[];
  /** Where the chapter mostly happened, judged from its photos. */
  scene?: SceneId;
  /**
   * One line for the book's closing page, asked for with the last chapter
   * only: about this animal, in the book's tense. Absent for every other
   * chapter, and whenever it did not pass the checks.
   */
  closingLine?: string;
  /**
   * What this chapter is about, in two to five words — the angle the writer
   * chose so that no two chapters of one book are about the same thing.
   */
  angle?: string;
  /**
   * The number of the page photograph that would open the chapter best — the
   * pet large, clear and the subject — or absent to keep the one it has. The
   * book takes it only when it is not the cover and not another chapter's
   * opener.
   */
  opener?: number;
  /** Another animal is plainly with the pet in several of the pictures. */
  otherAnimal?: boolean;
};

/**
 * A book palette as the model proposes it, before `sanitizePalette` makes it
 * print-safe. Hex colors, `#rrggbb`.
 */
export type BookPaletteOption = {
  /** Short and evocative: "Red collar, golden coat". */
  name: string;
  /** One line on why it suits this pet. Shown to the owner. */
  reason: string;
  paper: string;
  ink: string;
  accent: string;
  tape: string[];
  scraps: string[];
  doodle: string;
};

/**
 * What the pet looks like, from one look at a handful of their photos before
 * any chapter is written. It gives every chapter the same, specific words for
 * the pet ("his red harness") and gives the book its colors.
 */
export type PetProfile = {
  /** Coat, markings, build: "a caramel dog with one flopped ear". */
  appearance: string;
  /** What they wear, when they wear it: collar, harness, bandana, sweater. */
  accessories: { item: string; color: string }[];
  /** Things that keep turning up: a tennis ball, the blue couch, the beach. */
  motifs: string[];
  palettes: BookPaletteOption[];
  /** The model's read of the pet's character. Absent from older profiles. */
  vibe?: PetVibe;
  /**
   * Which of the thumbnails sent makes the best cover, by position: the pet
   * facing the camera, sharp, well lit. Absent when none clearly does.
   */
  coverIndex?: number;
};

/** What the browser sends to `POST /api/profile`. */
export type ProfileRequest = {
  petName: string;
  species?: string;
  notes?: string;
  /** Up to six compressed photographs, data URLs, cover photo first. */
  thumbnails: string[];
};
