/**
 * Comparing two printed lines, with nothing else in the file.
 *
 * Kept apart from `lib/story/guard` so the browser can use the same
 * comparison the server does (`Funnel` checks a chapter's captions against
 * the ones that finished while it was being written) without importing the
 * prompts, the examples or anything that only runs on the server. No imports
 * at all, and it should stay that way.
 */

/** Lower case, no punctuation, no accents, single spaces. */
export function normalizeLine(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The words of a line once it is normalised. */
export function wordsOf(text: string): string[] {
  const normal = normalizeLine(text);
  return normal ? normal.split(" ") : [];
}

/**
 * Whether two lines of one book are the same line: identical once case,
 * punctuation and accents are gone, and nothing looser than that.
 *
 * Deliberately exact. A book about one animal says "Summer at the lake" and
 * then, honestly, "Winter at the lake"; "Two days at the coast" and "Three
 * days at the coast". Anything that treats those as repeats costs a page its
 * line for telling the truth. The looser comparison is kept for the prompts'
 * own examples (`matchesExample` in the guard), where a near-copy is a copy.
 */
export function sameLine(a: string, b: string): boolean {
  const first = normalizeLine(a);
  return first !== "" && first === normalizeLine(b);
}

/**
 * Words that carry no content of their own: what is left once they are gone
 * is what a reader recognises as "the same line again".
 */
const FUNCTION_WORDS = new Set(
  (
    "a an the and or but nor so yet of in on at to for with by from into onto over under up down out off " +
    "as than then that this these those there here it its it's they them their theirs he him his she her " +
    "we our you your i me my is are was were be been being has have had do did does each every all any " +
    "some more most much many very just still even also too while when where after before " +
    "until since through across around about between among which who whom whose what how"
  ).split(" "),
);

/** The content words of a line, in order: lower case, no punctuation, no function words. */
export function contentWords(text: string): string[] {
  return wordsOf(text).filter((word) => !FUNCTION_WORDS.has(word));
}

/**
 * The longest run of content words two lines share in the same order, as the
 * words of `line` that hold it — or null when it is shorter than `min`.
 *
 * "Visitors came and went, but the routine stayed the same" in chapter three
 * and again in chapter four share six: visitors came went routine stayed same.
 * Function words are skipped on both sides, so "and", "the" and "but" neither
 * make two lines alike nor hide that they are.
 */
export function sharedRun(line: string, other: string, min = 4): string | null {
  const mine = contentWords(line);
  const theirs = contentWords(other);
  let best = 0;
  let bestEnd = 0;
  let previous = new Array<number>(theirs.length + 1).fill(0);
  for (let i = 1; i <= mine.length; i += 1) {
    const current = new Array<number>(theirs.length + 1).fill(0);
    for (let j = 1; j <= theirs.length; j += 1) {
      if (mine[i - 1] === theirs[j - 1]) {
        current[j] = previous[j - 1]! + 1;
        if (current[j]! > best) {
          best = current[j]!;
          bestEnd = i;
        }
      }
    }
    previous = current;
  }
  if (best < min) return null;
  return quoteRun(line, mine.slice(bestEnd - best, bestEnd));
}

/** The stretch of `line` that runs from the first of `words` to the last, as written. */
function quoteRun(line: string, words: readonly string[]): string {
  const tokens = line.split(/\s+/);
  const plain = tokens.map((token) => normalizeLine(token));
  for (let start = 0; start < tokens.length; start += 1) {
    if (plain[start] !== words[0]) continue;
    let at = 0;
    for (let index = start; index < tokens.length && at < words.length; index += 1) {
      if (plain[index] === words[at]) at += 1;
      if (at === words.length) {
        return tokens
          .slice(start, index + 1)
          .join(" ")
          .replace(/^[^\w]+|[^\w]+$/g, "");
      }
    }
  }
  return words.join(" ");
}

/**
 * Two angles that are the same angle: they share a main word, once the words
 * for people are taken as one ("visitors and snow", "visitors and company").
 */
export function anglesShare(a: string, b: string): boolean {
  const mine = angleWords(a);
  return angleWords(b).some((word) => mine.includes(word));
}

const PEOPLE = new Set([
  "visitor", "visitors", "guest", "guests", "company", "crowd", "crowds", "friend", "friends",
  "people", "person", "visit", "visits", "gathering", "gatherings", "audience", "fans", "callers",
]);
const GENERIC = new Set([
  "day", "days", "time", "times", "life", "year", "years", "month", "months", "week", "weeks",
  "moment", "moments", "new", "first", "long", "big", "little", "many", "every", "daily", "good",
]);

/** An angle's main words, the words for people as one word. */
export function angleWords(angle: string): string[] {
  return [
    ...new Set(
      contentWords(angle)
        .filter((word) => !GENERIC.has(word))
        .map((word) => (PEOPLE.has(word) ? "people" : word.replace(/(ies)$/, "y").replace(/s$/, ""))),
    ),
  ];
}

/**
 * Filler that chapters written side by side both reached for, as written in
 * `paragraph`: "took everything in stride" and "from morning until night"
 * each turned up twice in one book. The server's list is longer
 * (`STOCK_FILLER` in `lib/ai/prompt`); these are the ones seen to repeat
 * between chapters that could not read each other.
 */
const SIDE_BY_SIDE_FILLER = [
  /\b(took|takes|take|taking) [^.!?]{0,30}\bin (their |her |his )?stride\b/i,
  /\bfrom (morning|dawn|sunrise) (until|till|to|til) (night|dusk|dark|sunset|bedtime)\b/i,
  /\bas an invitation\b/i,
  /\bwithout missing a beat\b/i,
  /\b(took|takes|take|taking) (every|each)\b/i,
];

export function sharedFiller(paragraph: string, others: readonly string[]): string[] {
  const found: string[] = [];
  for (const pattern of SIDE_BY_SIDE_FILLER) {
    const match = pattern.exec(paragraph);
    if (!match || !others.some((other) => pattern.test(other))) continue;
    if (!found.includes(match[0].trim())) found.push(match[0].trim());
  }
  return found;
}

/** Words at the start of a sentence two chapters may share before it is heard as one shape. */
export const FRAME_WORDS = 3;

/** A paragraph's sentences, as written. */
function sentencesIn(paragraph: string): string[] {
  return paragraph.split(/(?<=[.!?…])\s+/).filter((sentence) => sentence.trim());
}

/**
 * The opening words of each sentence in the paragraph, as written, where
 * another paragraph has a sentence that starts the same way.
 *
 * One book had "Felix took every open path…", "Felix took every mile…",
 * "Felix took every high point…", "Felix took every snowy stretch…" and
 * "Felix took every morning…" in five chapters, and the next draft opened
 * three on "Felix traded…" and two on "Felix logged…": never four content
 * words in a row, which is checked — the same sentence with the nouns
 * swapped.
 */
export function echoedFrames(paragraph: string, others: readonly string[]): string[] {
  // "Felix traded…", "Felix logged…": a sentence that opens on a name and a
  // verb is heard as one shape after two words. One that opens on "the",
  // "a" or "Biscuit had" needs a third word before it is anything.
  const size = (words: string[]): number =>
    words[0] && words[1] && !FUNCTION_WORDS.has(words[0]) && !FUNCTION_WORDS.has(words[1]) ? 2 : FRAME_WORDS;
  const frame = (sentence: string): string => {
    const words = wordsOf(sentence);
    const length = size(words);
    return words.length >= length ? words.slice(0, length).join(" ") : "";
  };
  const theirs = new Set(others.flatMap((other) => sentencesIn(other).map(frame)).filter(Boolean));
  const found: string[] = [];
  for (const sentence of sentencesIn(paragraph)) {
    const key = frame(sentence);
    if (!key || !theirs.has(key)) continue;
    const written = sentence.trim().split(/\s+/).slice(0, key.split(" ").length).join(" ").replace(/[^\w]+$/, "");
    if (!found.includes(written)) found.push(written);
  }
  return found;
}

/**
 * Below this, what is left of a trimmed introduction does not stand on its
 * own: a single 12-word sentence ("Familiar corridors brought a steady mix of
 * visitors and quiet hallway stops.") printed as a chapter's introduction.
 */
export const MIN_TRIMMED_WORDS = 20;

/**
 * A paragraph with the sentences holding any of `phrases` taken out, or null
 * when what is left would be shorter than `minWords`. The paragraph as it is
 * when no sentence holds one.
 */
export function withoutSentencesHolding(
  paragraph: string,
  phrases: readonly string[],
  minWords = MIN_TRIMMED_WORDS,
): string | null {
  if (phrases.length === 0) return paragraph;
  const sentences = paragraph.split(/(?<=[.!?…])\s+/).filter((sentence) => sentence.trim());
  const kept = sentences.filter(
    (sentence) => !phrases.some((phrase) => normalizeLine(sentence).includes(normalizeLine(phrase))),
  );
  if (kept.length === 0) return null;
  if (kept.length === sentences.length) return paragraph;
  const text = kept.join(" ").trim();
  return wordsOf(text).length >= minWords ? text : null;
}

/** A small, crude stem, so "Halls" and "Hall", "Running" and "Run" read as the same word. */
function stem(word: string): string {
  return word
    .replace(/(ings?|ed|es|s)$/, "")
    .replace(/(.)\1$/, "$1");
}

/**
 * Whether two chapter titles would read as the same title to somebody turning
 * the pages: identical once case and punctuation are gone, or made of the
 * same content words, give or take an ending ("Running the Halls" and "The
 * Halls, Running"; "Snow Days" and "Snowy Day" are not caught, and need not be).
 */
export function titlesClash(a: string, b: string): boolean {
  if (sameLine(a, b)) return true;
  const left = [...new Set(contentWords(a).map(stem))].sort();
  const right = [...new Set(contentWords(b).map(stem))].sort();
  if (left.length === 0 || left.length !== right.length) return false;
  return left.every((word, index) => word === right[index]);
}

/**
 * A title that no longer clashes with any of `taken`, for the chapter that
 * comes later in the book when two came back the same.
 *
 * The last resort, after the writer has been asked again: a book must never
 * print the same chapter title twice, and "Chapter 7" under "Chapter Seven" is
 * worse than a title that owns up to being the second of its kind.
 */
export function distinctTitle(
  title: string,
  taken: readonly string[],
  dateLabel = "",
  /** Whether this chapter comes after the one it clashes with: only then is it "again". */
  later = true,
): string {
  const base = title.trim();
  const clashes = (candidate: string): boolean => taken.some((other) => titlesClash(candidate, other));
  if (!clashes(base)) return base;
  const dated = dateLabel ? `${base}, ${dateLabel}` : "";
  const candidates = later ? [`${base}, Again`, `${base}, Once More`, dated] : [dated];
  for (const candidate of candidates) {
    if (candidate && !clashes(candidate) && !taken.some((other) => sameLine(other, candidate))) {
      return candidate;
    }
  }
  for (let count = 2; ; count += 1) {
    const candidate = `${base} (${count})`;
    if (!taken.some((other) => sameLine(other, candidate))) return candidate;
  }
}

type CaptionedPage = { photos: number[]; caption?: string; note?: string };

/**
 * A chapter's pages with every caption the book already has taken off.
 *
 * Two chapters are written at once and neither can see the other's lines, so
 * the one that finishes second is checked again here, against what the store
 * holds by then. Its duplicate captions are dropped — the page keeps its
 * photographs and prints its date — and so is a line it repeats itself.
 * Titles are not touched: a repeated title is better than "Chapter 7".
 */
export function withoutUsedCaptions<Story extends { pages?: CaptionedPage[] }>(
  story: Story,
  usedCaptions: readonly string[],
): Story {
  if (!story.pages) return story;
  const taken = new Set(usedCaptions.map(normalizeLine).filter(Boolean));
  let changed = false;
  const pages = story.pages.map((page): CaptionedPage => {
    const key = page.caption ? normalizeLine(page.caption) : "";
    if (!key) return page;
    if (taken.has(key)) {
      changed = true;
      // The line goes; a note written about one of the photographs stays.
      return { photos: page.photos, ...(page.note ? { note: page.note } : {}) };
    }
    taken.add(key);
    return page;
  });
  return changed ? { ...story, pages } : story;
}
