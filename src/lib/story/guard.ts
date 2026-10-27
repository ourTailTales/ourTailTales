import {
  PROMPT_EXAMPLE_CAPTIONS,
  PROMPT_EXAMPLE_OPENINGS,
  PROMPT_EXAMPLE_TITLES,
} from "@/lib/ai/examples";
import {
  guessesTheSex,
  isFillerCaption,
  isFlatTitle,
  mentionsTheCamera,
  ownerPronoun,
  seasonPhrases,
  sharedStockPhrases,
  speaksOfAnEnding,
  stockPhrases,
  wornPhrases,
} from "@/lib/ai/prompt";
import type { GenerateOptions, StoryProvider } from "@/lib/ai/provider";
import { MAX_CAPTION_LENGTH } from "@/lib/book/page-plan";
import { MAX_NOTE_LENGTH } from "@/lib/book/pagination";
import {
  distinctTitle,
  MIN_TRIMMED_WORDS,
  anglesShare,
  normalizeLine,
  sameLine,
  echoedFrames,
  sharedRun,
  titlesClash,
  withoutSentencesHolding,
  wordsOf,
} from "@/lib/story/lines";
import { MAX_BLURB_LENGTH, MAX_TITLE_LENGTH } from "@/lib/story/limits";
import type { PlannedStoryPage, StoryDraft, StoryRequest } from "@/types/story";

export { MIN_TRIMMED_WORDS, anglesShare };

// The comparison itself lives in `lib/story/lines`, which imports nothing, so
// the browser can share it. Re-exported for the callers that already read it
// from here.
export { normalizeLine, sameLine };

/**
 * The check on what the model wrote, after it wrote it.
 *
 * The instructions tell the model not to hand their own examples back, not to
 * repeat a line, and not to guess whether the animal is a he or a she. A
 * model told that still does all three some of the time, and this text is
 * printed. So nothing here trusts the instruction: every title, introduction
 * and caption is compared against the lines the prompts quote
 * (`lib/ai/examples`, the same constants the prompts are built from) and
 * against what the book has already used.
 *
 * The two comparisons are not the same strength. Against the prompts'
 * examples a near-copy is a copy (`matchesExample`). Against the book's own
 * lines only an identical line is a repeat (`sameLine`): a book about one
 * animal says "Summer at the lake" and later, truthfully, "Winter at the
 * lake", and losing the second for resembling the first is a worse page than
 * the resemblance.
 *
 * What happens to a line that fails depends on what it costs to lose it:
 *
 * - A page caption is dropped. The page keeps its photographs and prints the
 *   month they were taken, which is the book's ordinary behaviour for a page
 *   nobody wrote a line for.
 * - A title or an introduction that copies an example, or calls the animal he
 *   or she without being told, is asked for once more with the reason named.
 *   If the second is refused as well it comes back empty, and the chapter
 *   keeps the title and (blank) introduction it was created with — the same
 *   thing that happens to any field the model leaves out.
 * - A title another chapter already has is asked for once more and then kept
 *   whatever comes back: the alternative is "Chapter 7", which two of the
 *   designs print directly under "Chapter Seven".
 * - A date label naming a year the chapter's photographs are not from comes
 *   back empty, and the chapter keeps the label worked out from its dates.
 *   One that passes is put in the book's one house style for ranges.
 * - A page's note (the sentence for the second photograph on a page of two)
 *   and the closing page's line are held to every rule a caption is, and
 *   dropped the same way: the slot prints its date, the closing page its
 *   standing line.
 * - Anything that says goodbye, or — in a book whose pet is alive or may be —
 *   speaks of an ending ("Years Here Ending", "these final years"), is
 *   treated like a guessed "he": a title or introduction is asked for again
 *   with the reason named, and a line is dropped.
 * - An introduction longer than every theme's opener holds whole
 *   (`MAX_BLURB_LENGTH`) loses its last sentence, or as many as it must,
 *   while a paragraph is left; only when that cannot be done — one very long
 *   sentence — is it asked for again, and a title longer than the openers
 *   hold (`MAX_TITLE_LENGTH`) likewise. Both are rare: the writer is asked
 *   for 40 words at most, and the limits hold forty long ones.
 */

/** Whether `needle` appears in `haystack` as a run of whole words. */
function containsRun(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start + needle.length <= haystack.length; start += 1) {
    let same = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) {
        same = false;
        break;
      }
    }
    if (same) return true;
  }
  return false;
}

/** Length of the longest run of words the two share in the same order. */
function sharedInOrder(a: readonly string[], b: readonly string[]): number {
  let previous = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      current[j] =
        a[i - 1] === b[j - 1]
          ? previous[j - 1]! + 1
          : Math.max(previous[j]!, current[j - 1]!);
    }
    previous = current;
  }
  return previous[b.length]!;
}

/** A lightly reworded line shares at least this much of the longer one, in order. */
const REWORDED = 0.8;
/**
 * Below this many words in either line, "most of the same words" is true of
 * unrelated lines: "Right by the door" is not "Right by the fireplace".
 */
const MIN_WORDS_FOR_REWORDING = 6;
/** An example shorter than this is too common a phrase to be found inside a line. */
const MIN_WORDS_FOR_CONTAINED_EXAMPLE = 4;

function wordsMatchExample(candidate: readonly string[], example: readonly string[]): boolean {
  if (candidate.length === 0 || example.length === 0) return false;
  if (candidate.length === example.length && containsRun(candidate, example)) return true;
  // The whole example sitting inside the line. Never the other way round: a
  // few honest words ("Back at the lake") are not a copy for turning up
  // inside something longer that the prompts happen to quote.
  if (example.length >= MIN_WORDS_FOR_CONTAINED_EXAMPLE && containsRun(candidate, example)) {
    return true;
  }
  if (Math.min(candidate.length, example.length) < MIN_WORDS_FOR_REWORDING) return false;
  return (
    sharedInOrder(candidate, example) / Math.max(candidate.length, example.length) >= REWORDED
  );
}

/**
 * Whether a line is one of the prompts' examples handed back.
 *
 * The same once case and punctuation are gone; or with a whole example of
 * four words or more inside it; or, for lines of six words or more, the same
 * words in the same order with one or two swapped — "Back at the lake by
 * July" for "…by June".
 */
export function matchesExample(candidate: string, example: string): boolean {
  return wordsMatchExample(wordsOf(candidate), wordsOf(example));
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** The quoted introductions, and each sentence of them on its own. */
const EXAMPLE_SENTENCES: readonly string[] = [
  ...new Set(PROMPT_EXAMPLE_OPENINGS.flatMap((opening) => [opening, ...sentencesOf(opening)])),
];

/** Everything a title or a caption is compared with: every quoted line. */
const EXAMPLES_FOR_SHORT_LINES: readonly string[] = [
  ...PROMPT_EXAMPLE_TITLES,
  ...PROMPT_EXAMPLE_CAPTIONS,
  ...EXAMPLE_SENTENCES,
];

/** The example a title or caption was taken from, or null if it is its own. */
export function matchedExample(line: string): string | null {
  const words = wordsOf(line);
  if (words.length === 0) return null;
  for (const example of EXAMPLES_FOR_SHORT_LINES) {
    if (wordsMatchExample(words, wordsOf(example))) return example;
  }
  return null;
}

/**
 * The example an introduction leans on, or null.
 *
 * Compared only with the quoted introductions, never with the quoted titles
 * and captions: a paragraph that happens to say "right by the fireplace this
 * year" has not copied anything, and refusing it cost a second request and
 * sometimes the introduction. Read a sentence at a time as well as whole,
 * because that is how it gets copied: one borrowed sentence followed by one
 * of the model's own.
 */
export function matchedExampleInOpening(blurb: string): string | null {
  const whole = wordsOf(blurb);
  if (whole.length === 0) return null;
  const sentences = sentencesOf(blurb).map(wordsOf);
  for (const example of EXAMPLE_SENTENCES) {
    const exampleWords = wordsOf(example);
    if (wordsMatchExample(whole, exampleWords)) return example;
    if (sentences.some((sentence) => wordsMatchExample(sentence, exampleWords))) return example;
  }
  return null;
}

const YEAR = /\b\d{4}\b/g;

/**
 * The model's date label, or "" when it names a year the chapter is not from.
 *
 * The label is printed, and nothing else checks it: a model shown "Spring
 * 2016" in its instructions has written "Spring 2016" over photographs from
 * 2021. The chapter's own years are the ones in the label the book worked out
 * from its dates and in the dates of its photographs. An empty label leaves
 * the chapter with that computed one.
 *
 * A chapter whose dates are not known (`datesUnknown`: only the files' own
 * dates, which are the day they were copied) has no label at all, whatever
 * the model wrote — "Summer" names no year and would otherwise pass.
 */
export function supportedDateLabel(
  label: string,
  chapter: Partial<Pick<StoryRequest, "dateLabel" | "photos" | "datesUnknown">>,
): string {
  if (chapter.datesUnknown) return "";
  const named = label.match(YEAR) ?? [];
  if (named.length === 0) return tidyDateLabel(label);
  const known = new Set<string>(chapter.dateLabel?.match(YEAR) ?? []);
  for (const photo of chapter.photos ?? []) {
    const year = photo.on?.slice(0, 4);
    if (year && /^\d{4}$/.test(year)) known.add(year);
  }
  return named.every((year) => known.has(year)) ? tidyDateLabel(label) : "";
}

/**
 * A date label in the book's one style for ranges.
 *
 * Left to itself the model wrote "March to August 2009", "October - December
 * 2009", "March — August 2009", "2014 to 2017" and "2014-2017" in one book.
 * Ranges get a spaced en dash between words and a closed one between bare
 * years, which is how the labels the book works out itself are written.
 */
/** Month names as a model abbreviates them, to the whole word the book prints. */
const MONTH_NAMES: Record<string, string> = {
  jan: "January",
  feb: "February",
  mar: "March",
  apr: "April",
  jun: "June",
  jul: "July",
  aug: "August",
  sep: "September",
  sept: "September",
  oct: "October",
  nov: "November",
  dec: "December",
};

/**
 * A title in one case style: the small joining words in lower case, except
 * where a title starts with one. "Steps And Visitors" sat in one book beside
 * "Running the Halls".
 */
export function tidyTitle(title: string): string {
  return title
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(?<=\S )(And|Or|Of|The|A|An|In|On|At|To|For|With|By|But|Nor|From|Into)(?= )/g, (word) =>
      word.toLowerCase(),
    );
}

export function tidyDateLabel(label: string): string {
  return label
    // Dates only. A model shown the book's outline ("September 2011 –
    // September 2012 · Washington") copied its place into the label, which
    // the designs then print beside the place.
    .split(/\s+[·|•]\s+/)[0]!
    .trim()
    .replace(/\s+(?:to|through|until|-|–|—)\s+/gi, " – ")
    .replace(/\b(\d{4})\s*(?:-|–|—|to)\s*(\d{4})\b/gi, "$1–$2")
    .replace(/\b(\d{4}) – (\d{4})\b/g, "$1–$2")
    .replace(/\s{2,}/g, " ")
    // "Nov 2014 – Jan 2017": the book's labels name the month in full.
    .replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?(?=\s|$|–)/g, (month) =>
      MONTH_NAMES[month.replace(".", "").toLowerCase()] ?? month,
    );
}

/**
 * The writer's lines with no em dash in them. An em dash is the mark readers
 * most often take for machine-written prose, so none is ever printed: one
 * between two parts of a sentence becomes a comma, and one at either end goes.
 * The en dash of a date range ("2017–2019") is a different mark and stays.
 */
export function withoutEmDashes(text: string): string {
  return text
    .replace(/^\s*—\s*|\s*—\s*$/gu, "")
    .replace(/\s*—\s*/gu, ", ")
    .replace(/,\s*(?=[,.;:!?])/g, "");
}

function draftWithoutEmDashes(draft: StoryDraft): StoryDraft {
  const cleaned = { ...draft, title: withoutEmDashes(draft.title), blurb: withoutEmDashes(draft.blurb) };
  if (draft.closingLine !== undefined) cleaned.closingLine = withoutEmDashes(draft.closingLine);
  if (draft.pages) {
    cleaned.pages = draft.pages.map((page) => {
      const kept = { ...page };
      if (page.caption !== undefined) kept.caption = withoutEmDashes(page.caption);
      if (page.note !== undefined) kept.note = withoutEmDashes(page.note);
      return kept;
    });
  }
  return cleaned;
}

export type DraftCheck = {
  /**
   * The draft with every refused caption removed from its page and an
   * unsupported date label emptied.
   */
  draft: StoryDraft;
  /** The prompt example the title was taken from. Costs the title. */
  titleMatch: string | null;
  /**
   * Another chapter's title this one is the same as, or near enough that a
   * reader would see the same title twice (`titlesClash`). Worth a retry,
   * never a blank; still the same afterwards, it is made distinct.
   */
  titleRepeat: string | null;
  /**
   * Worn phrases the introduction leans on: the seasons turning, filler every
   * book has, or a run of four or more words another chapter's title or
   * introduction already has. Worth a retry with the phrases named; still
   * there afterwards, the sentence holding them is trimmed when the rest of
   * the paragraph stands on its own.
   */
  stale: string[];
  /**
   * Filler every book has ("came and went", "spent these months"), as written.
   * Trimmed with the worn phrases where the rest still stands; tolerated where
   * it does not — never on its own worth another call.
   */
  stock: string[];
  /**
   * The introduction as it will print once its worn sentences are taken out,
   * or null when what is left would not stand on its own. When it is null and
   * there is something worn in it, the draft is asked for again.
   */
  trimmed: string | null;
  /** The writer saw another animal in the pictures and the introduction does not say so. */
  missedOtherAnimal: boolean;
  /** Another chapter already has this angle. Worth a retry, never anything more. */
  angleRepeat: string | null;
  /** The prompt example the introduction leans on. Costs the introduction. */
  blurbMatch: string | null;
  /**
   * A title already written for this book in the same "this and that" shape.
   * Worth a retry, never a blank: one book had "Snow and Visitors", "Steps
   * and Visitors", "Corridors and Crowds" and "Snow and Open Doors".
   */
  titleShapeEcho: string | null;
  /**
   * Another chapter's opening this one starts the same way as. Worth a retry,
   * never a blank: "Between heavy snowfalls…", "Between the lawn and…",
   * "Between long stretches…" were three chapters of one book.
   */
  blurbEcho: string | null;
  /**
   * The title is a label of time ("Through the Cold Months") or a stock
   * stage of life ("First Months Around"), not this chapter's own. Worth one
   * retry; kept afterwards, because a flat title is better than none.
   */
  titleFlat: boolean;
  /** The title calls the animal he or she without being told. Costs the title. */
  titleGuess: boolean;
  /** The introduction does. Costs the introduction. */
  blurbGuess: boolean;
  /** Either of the two above. */
  guessedSex: boolean;
  /** The title says goodbye, or speaks of an ending in a book that is not a memorial. Costs the title. */
  titleEnding: boolean;
  /** The introduction does. Costs the introduction. */
  blurbEnding: boolean;
  /** Either of the two above. */
  wroteAnEnding: boolean;
  /**
   * The title, or the introduction even with its last sentences taken off,
   * is longer than every theme's opener holds whole (`withinLength`). Worth a
   * retry with the reason named; kept afterwards, for the page to set as
   * small as it reads and the editor to flag.
   */
  tooLong: boolean;
  /** How many page captions were dropped, for the tests and the logs. */
  droppedCaptions: number;
  /** How many page notes were dropped, the same way. */
  droppedNotes: number;
};

type CheckedChapter = Partial<
  Pick<
    StoryRequest,
    | "alreadyUsed"
    | "notes"
    | "petName"
    | "dateLabel"
    | "datesUnknown"
    | "photos"
    | "stillHere"
    | "book"
    | "chapterNumber"
  >
>;

/**
 * The opening of another chapter that this introduction starts the same way
 * as — the same first word — or null. Only chapters already written are in
 * the outline with an opening; this one's own entry never is.
 */
export function echoedTitleShape(title: string, chapter: CheckedChapter): string | null {
  const first = leadWord(title);
  for (const entry of chapter.book?.chapters ?? []) {
    if (entry.n === chapter.chapterNumber || !entry.title) continue;
    // Both "this and that"; or both starting on the same word ("Always in the
    // Middle", "Always Down the Hall").
    if (/\band\b/i.test(title) && /\band\b/i.test(entry.title)) return entry.title;
    if (first && first === leadWord(entry.title)) return entry.title;
  }
  return null;
}

/** A title's first word, past "the" and "a": the word a run of titles is heard to share. */
function leadWord(title: string): string | undefined {
  return wordsOf(title).find((word) => !["the", "a", "an"].includes(word));
}

/** Titles, angles and introductions of the other chapters already written, from the outline. */
function otherChapters(chapter: CheckedChapter) {
  return (chapter.book?.chapters ?? []).filter((entry) => entry.n !== chapter.chapterNumber);
}

/**
 * Every run of four or more content words the line shares with another
 * chapter's title or introduction, as written in the line.
 */
export function echoedRuns(line: string, chapter: CheckedChapter): string[] {
  const runs: string[] = [];
  for (const entry of otherChapters(chapter)) {
    for (const earlier of [entry.opening, entry.title]) {
      if (!earlier) continue;
      const run = sharedRun(line, earlier, ECHO_RUN_WORDS);
      if (run && !runs.some((found) => sameLine(found, run))) runs.push(run);
    }
  }
  return runs;
}

/** Content words in a row two chapters may share before it reads as the same sentence again. */
export const ECHO_RUN_WORDS = 4;

/** Words that say the pet is not alone in these pictures. */
const ANOTHER_ANIMAL =
  /\b(second|another|other|two|both|pair|duo|companions?|newcomers?|puppy|puppies|pups?|siblings?|together|double|twins?|kittens?|cats?|dogs)\b/i;

export function echoedOpening(blurb: string, chapter: CheckedChapter): string | null {
  const first = wordsOf(blurb)[0];
  if (!first) return null;
  for (const entry of chapter.book?.chapters ?? []) {
    if (entry.n === chapter.chapterNumber || !entry.opening) continue;
    if (wordsOf(entry.opening)[0] === first) return entry.opening;
  }
  return null;
}

/** The longest closing line kept. Past this it is a paragraph, not a line under a photograph. */
export const MAX_CLOSING_LINE_LENGTH = 90;

/**
 * Checks one draft against the examples and against the rest of the book.
 *
 * Captions are settled here: the first use of a line stands, and a copy of an
 * example, the same line again within this response, a line an earlier
 * chapter already printed or a guessed "he"/"she" leaves its page without
 * one.
 */
export function checkDraft(written: StoryDraft, chapter: CheckedChapter): DraftCheck {
  const draft = draftWithoutEmDashes(written);
  const pronoun = ownerPronoun(chapter.notes, chapter.petName);
  const usedTitles = chapter.alreadyUsed?.titles ?? [];
  const usedCaptions = chapter.alreadyUsed?.captions ?? [];

  const seen: string[] = [];
  // Every line written for a page or the closing page is held to the same
  // rules: not one of the prompts' examples, no guessed "he" or "she", never
  // the camera, no goodbye (and no ending, unless the book is a memorial), and
  // not a line this book already has — on this page, another page of this
  // chapter, or an earlier chapter.
  const refusedLine = (line: string): boolean =>
    matchedExample(line) !== null ||
    guessesTheSex(line, pronoun) ||
    mentionsTheCamera(line) ||
    speaksOfAnEnding(line, chapter.stillHere) ||
    isFillerCaption(line) ||
    seen.some((earlier) => sameLine(earlier, line)) ||
    usedCaptions.some((earlier) => sameLine(earlier, line));

  let droppedCaptions = 0;
  let droppedNotes = 0;
  const pages = draft.pages?.map((page): PlannedStoryPage => {
    const kept: PlannedStoryPage = { photos: page.photos };
    const caption = page.caption?.trim();
    if (caption) {
      // Longer than a caption holds is a paragraph, and is dropped whole
      // rather than printed cut short.
      if (caption.length > MAX_CAPTION_LENGTH || refusedLine(caption)) droppedCaptions += 1;
      else {
        seen.push(caption);
        kept.caption = caption;
      }
    }
    // A note belongs to the second photograph of a page of two, and is a
    // sentence or two: anything else is not what was asked for.
    const note = page.note?.trim();
    if (note) {
      if (page.photos.length !== 2 || note.length > MAX_NOTE_LENGTH || refusedLine(note)) {
        droppedNotes += 1;
      } else {
        seen.push(note);
        kept.note = note;
      }
    }
    return kept;
  });

  const closing = draft.closingLine?.trim();
  // The book's last words are never filler ("Always right beside whoever
  // happened to be there"): without one, the design prints its own.
  const closingLine =
    closing && closing.length <= MAX_CLOSING_LINE_LENGTH && !refusedLine(closing) && wornPhrases(closing).length === 0
      ? closing
      : undefined;

  const titleGuess = guessesTheSex(draft.title, pronoun);
  const blurbGuess = guessesTheSex(draft.blurb, pronoun);
  const titleEnding = speaksOfAnEnding(draft.title, chapter.stillHere);
  const blurbEnding = speaksOfAnEnding(draft.blurb, chapter.stillHere);

  const repeats = [...usedTitles, ...otherChapters(chapter).map((entry) => entry.title ?? "")].filter(Boolean);
  const blurbRuns = echoedRuns(draft.blurb, chapter);
  const angle = draft.angle?.trim();
  const angleRepeat =
    (angle && otherChapters(chapter).find((entry) => entry.angle && anglesShare(entry.angle, angle))?.angle) ||
    null;
  // Filler is tolerated once; filler another chapter's introduction already
  // has goes, as the seasons do.
  const openings = otherChapters(chapter)
    .map((entry) => entry.opening ?? "")
    .filter(Boolean);
  const sharedStock = sharedStockPhrases(draft.blurb, openings);
  const frames = echoedFrames(draft.blurb, openings);
  const stale = [...seasonPhrases(draft.blurb), ...blurbRuns, ...sharedStock, ...frames];
  const stock = stockPhrases(draft.blurb).filter((phrase) => !sharedStock.includes(phrase));

  const { closingLine: _written, ...rest } = draft;
  void _written;
  return {
    draft: {
      ...rest,
      title: tidyTitle(draft.title),
      dateLabel: supportedDateLabel(draft.dateLabel, chapter),
      ...(pages ? { pages } : {}),
      ...(closingLine ? { closingLine } : {}),
    },
    titleMatch: matchedExample(draft.title),
    titleRepeat: repeats.find((earlier) => titlesClash(earlier, draft.title)) ?? null,
    stale,
    stock,
    trimmed: trimWorn(draft.blurb, stale, stock),
    missedOtherAnimal: draft.otherAnimal === true && !ANOTHER_ANIMAL.test(draft.blurb),
    angleRepeat,
    blurbMatch: matchedExampleInOpening(draft.blurb),
    blurbEcho: echoedOpening(draft.blurb, chapter),
    titleShapeEcho: echoedTitleShape(draft.title, chapter),
    titleFlat: isFlatTitle(draft.title),
    titleGuess,
    blurbGuess,
    guessedSex: titleGuess || blurbGuess,
    titleEnding,
    blurbEnding,
    wroteAnEnding: titleEnding || blurbEnding,
    tooLong: tidyTitle(draft.title).length > MAX_TITLE_LENGTH || withinLength(draft.blurb) === null,
    droppedCaptions,
    droppedNotes,
  };
}

/**
 * How long a chapter may have been in the writing when a second attempt is
 * still worth starting.
 *
 * The route has sixty seconds. The provider may already have spent two vision
 * calls on the first draft (its own retry for a paragraph that reads like a
 * caption), and a third started late runs into the platform's limit and takes
 * the first draft down with it as a 504. Past this point the first draft is
 * returned in whatever form is printable.
 */
export const RETRY_BUDGET_MS = 25_000;

export type GuardOptions = {
  /** The clock, in milliseconds. Injectable so the budget can be tested. */
  now?: () => number;
  /** Overrides `RETRY_BUDGET_MS`. */
  retryBudgetMs?: number;
};

/**
 * Writes one chapter and refuses to return a line the prompts quoted.
 *
 * At most one extra request, and none once `RETRY_BUDGET_MS` has gone. The
 * second request names what was wrong with the first: the refused wording,
 * and that it called the animal he or she. Each of the title and the
 * introduction is then taken from whichever draft has a printable one; a
 * field refused in both comes back empty and the chapter keeps what it
 * already had. A title that only repeats another chapter's is never emptied.
 */
/** The retry must be back by this long after the first call began. */
const RETRY_DEADLINE_MS = 50_000;

export async function generateCheckedStory(
  provider: Pick<StoryProvider, "generateStory">,
  chapter: StoryRequest,
  signal?: AbortSignal,
  options?: GenerateOptions,
  guard: GuardOptions = {},
): Promise<StoryDraft> {
  const now = guard.now ?? Date.now;
  const budget = guard.retryBudgetMs ?? RETRY_BUDGET_MS;
  const startedAt = now();

  const first = checkDraft(await provider.generateStory(chapter, signal, options), chapter);
  if (problems(first) === 0 || signal?.aborted) return finish(first, chapter);
  if (now() - startedAt > budget) return finish(first, chapter);

  const rejected = [
    first.titleMatch || first.titleRepeat || first.titleEnding || first.titleShapeEcho || first.titleFlat
      ? first.draft.title
      : null,
    first.blurbMatch || first.blurbEnding || first.blurbEcho ? first.draft.blurb : null,
    first.titleMatch,
    first.titleRepeat,
    first.blurbMatch,
    first.angleRepeat ? `the angle "${first.angleRepeat}"` : null,
  ].filter((line): line is string => Boolean(line));

  // The retry gets what is left of the route's minute and no more. Without a
  // deadline a stalled second call ran the route out of time and the customer
  // got an error for a chapter whose first draft was usable.
  const remaining = Math.max(1_000, RETRY_DEADLINE_MS - (now() - startedAt));
  const deadline = AbortSignal.timeout(remaining);
  const retrySignal = signal ? AbortSignal.any([signal, deadline]) : deadline;

  let second: DraftCheck;
  try {
    second = checkDraft(
      await provider.generateStory(chapter, retrySignal, {
        ...options,
        rejected: [...new Set(rejected)],
        guessedSex: first.guessedSex,
        wroteAnEnding: first.wroteAnEnding,
        stale: [...first.stale, ...first.stock],
        missedOtherAnimal: first.missedOtherAnimal,
        tooLong: first.tooLong,
        flatTitle: first.titleFlat,
        isRetry: true,
      }),
      chapter,
    );
  } catch {
    // The retry is a courtesy; a chapter that was written once is not failed
    // because writing it twice did not work.
    return finish(first, chapter);
  }

  // The retry wins a tie: it was written knowing what was refused, and a
  // title that is still another chapter's is kept in its second form.
  const [base, other] = problems(second) <= problems(first) ? [second, first] : [first, second];
  const kept = finish(base, chapter, other);
  // The scene is nothing the checks above look at — it is one word from a
  // fixed list, already checked when the draft was read — so it is kept from
  // whichever draft gave one. Losing it would only cost the chapter its
  // ornaments, but there is no reason to lose it.
  const scene = kept.scene ?? other.draft.scene;
  // The closing line likewise: one line, checked on its own already.
  const closingLine = kept.closingLine ?? other.draft.closingLine;
  return {
    ...kept,
    title: titleLost(base) && !titleLost(other) ? other.draft.title : kept.title,
    blurb: blurbLost(base) && !blurbLost(other) ? finish(other, chapter).blurb : kept.blurb,
    ...(scene ? { scene } : {}),
    ...(closingLine ? { closingLine } : {}),
  };
}

function titleLost(check: DraftCheck): boolean {
  return Boolean(check.titleMatch) || check.titleGuess || check.titleEnding;
}

function blurbLost(check: DraftCheck): boolean {
  return Boolean(check.blurbMatch) || check.blurbGuess || check.blurbEnding;
}

/**
 * What makes a draft worth asking for again: only what the book would
 * otherwise have to refuse or print broken.
 *
 * A field that will be emptied weighs more than the rest. A title another
 * chapter has (renamed otherwise), worn phrases that cannot be trimmed away,
 * another animal seen and not said, and an angle another chapter took are one
 * each. Worn phrases that can be trimmed are trimmed, without another call;
 * and the softer echoes — an introduction starting on another chapter's first
 * word, a second "this and that" title — are the prompt's to prevent, not
 * worth a call: asking again for them took a book to two calls a chapter.
 */
function problems(check: DraftCheck): number {
  return (
    (titleLost(check) ? 2 : check.titleRepeat || check.titleFlat ? 1 : 0) +
    (blurbLost(check) ? 2 : unfixablyWorn(check) ? 1 : 0) +
    (check.missedOtherAnimal ? 1 : 0) +
    (check.angleRepeat ? 1 : 0) +
    (check.tooLong ? 1 : 0)
  );
}

/** Worn phrases that trimming cannot take out and leave an introduction. */
function unfixablyWorn(check: DraftCheck): boolean {
  return check.stale.length > 0 && check.trimmed === null;
}

/**
 * The introduction with its worn sentences taken out, or null when the rest
 * would not stand on its own.
 *
 * The seasons turning and another chapter's own words go whatever else is in
 * their sentence. Filler every book has goes with them when the rest still
 * stands, and is tolerated when it does not — a sentence with "came and went"
 * in it is a weaker sentence, not a wrong one.
 */
export function trimWorn(blurb: string, stale: readonly string[], stock: readonly string[]): string | null {
  if (stale.length === 0 && stock.length === 0) return blurb;
  const all = withoutWornSentences(blurb, [...stale, ...stock]);
  if (all) return all;
  if (stale.length === 0) return blurb;
  return withoutWornSentences(blurb, stale);
}


/**
 * An introduction with the sentences holding worn phrases taken out, or null
 * when what is left would not stand on its own.
 *
 * The last resort, after the writer has been asked again with the phrases
 * named: "Heavy snow drifts gave way to open grass as the months turned" is
 * not printed because a second draft was no better.
 */
export function withoutWornSentences(
  blurb: string,
  worn: readonly string[],
  minWords = MIN_TRIMMED_WORDS,
): string | null {
  return withoutSentencesHolding(blurb, worn, minWords);
}

/**
 * An introduction no longer than every theme's opener holds whole
 * (`MAX_BLURB_LENGTH`): as written when it fits, otherwise without its last
 * sentence — or as many as it must lose — as long as what is left still
 * stands on its own (`MIN_TRIMMED_WORDS`). Null when it cannot be: one very
 * long sentence, or a paragraph whose first sentences are not enough.
 */
export function withinLength(blurb: string, minWords = MIN_TRIMMED_WORDS): string | null {
  const text = blurb.replace(/\s+/g, " ").trim();
  if (text.length <= MAX_BLURB_LENGTH) return text;
  const sentences = sentencesOf(text);
  while (sentences.length > 1) {
    sentences.pop();
    const kept = sentences.join(" ");
    if (kept.length <= MAX_BLURB_LENGTH) return wordsOf(kept).length >= minWords ? kept : null;
  }
  return null;
}

/** The shortest an introduction may be trimmed to once it has been asked for twice. */
const LAST_RESORT_WORDS = 14;

/**
 * The draft as it will be printed: refused fields blanked (`usable`), worn
 * sentences trimmed where the rest stands — or, where it does not, the other
 * draft's introduction if that one is clean — and a title another, earlier
 * chapter already has made distinct.
 */
function finish(check: DraftCheck, chapter: CheckedChapter, other?: DraftCheck): StoryDraft {
  const draft = usable(check);
  let blurb = draft.blurb;
  if (blurb) {
    if (check.trimmed) blurb = check.trimmed;
    else if (other && !blurbLost(other) && other.trimmed) blurb = other.trimmed;
    else if (other) {
      // Asked for twice and worn both times: the season sentence goes as long
      // as a real sentence or two is left; otherwise the paragraph stands.
      blurb = withoutWornSentences(blurb, check.stale, LAST_RESORT_WORDS) ?? blurb;
    }
    // Never longer than the openers hold, where a sentence or two can go.
    blurb = withinLength(blurb) ?? withinLength(blurb, LAST_RESORT_WORDS) ?? blurb;
  }
  return { ...draft, blurb, title: draft.title ? distinctFromEarlier(draft.title, chapter) : draft.title };
}

/**
 * A title made distinct from every chapter earlier in the book, when the
 * writer, asked again, still gave one of theirs. Only against earlier
 * chapters: when the clash is with a later one, that chapter is the one the
 * book renames (`applyChapterStory`), so the book reads first, then "again".
 */
function distinctFromEarlier(title: string, chapter: CheckedChapter): string {
  const here = chapter.chapterNumber;
  const outline = chapter.book?.chapters ?? [];
  const earlier = here
    ? outline.filter((entry) => entry.n < here && entry.title).map((entry) => entry.title!)
    : chapter.alreadyUsed?.titles ?? [];
  // Never the date when the dates are not known: "…, Again" and its kin only.
  return distinctTitle(title, earlier, chapter.datesUnknown ? "" : chapter.dateLabel);
}

/**
 * The draft with whatever is still refused blanked out: a copied example, a
 * guessed "he"/"she" or an ending that was not the owner's to hear never
 * prints, in a first draft or a second.
 */
function usable(check: DraftCheck): StoryDraft {
  return {
    ...check.draft,
    title: titleLost(check) ? "" : check.draft.title,
    blurb: blurbLost(check) ? "" : check.draft.blurb,
  };
}
