/**
 * ourTailTales product/pricing math.
 *
 * Album size never affects price. Price is a function of the customer's
 * chosen chapter count only.
 */

/** The shortest book we will print: five chapters. */
export const BASE_CHAPTERS = 5;
export const STORY_PAGES_PER_CHAPTER = 10;

/**
 * How long a chapter may actually run.
 *
 * A chapter is no longer a fixed ten pages. It is as long as its own
 * photographs are worth — three pages at the least, ten at the most — which
 * is what stops a small album from printing half a book of empty paper and a
 * large one from burying a chapter's best pictures six to a page.
 * `STORY_PAGES_PER_CHAPTER` stays the number the price is quoted on.
 */
export const MIN_STORY_PAGES_PER_CHAPTER = 3;
export const MAX_STORY_PAGES_PER_CHAPTER = STORY_PAGES_PER_CHAPTER;

/**
 * Title, closing, imprint, plus one leaf of slack. Included at no extra
 * charge. Four rather than three so the ceiling this feeds
 * (`luluInteriorPages`) stays even — a leaf has two sides.
 */
export const FIXED_INTERIOR_PAGES = 4;

/** Cap after physical-sample testing. 50 => 500 story / 504 Lulu pages. */
export const MAX_CHAPTERS = 50;

/**
 * The longest book offered without being asked for.
 *
 * `MAX_CHAPTERS` is what the printer will bind; this is what a customer is
 * shown by default. An album of four thousand photographs across two hundred
 * outings has fifty chapters' worth of periods in it, and quoting $300 to
 * somebody who came for a $69.99 book — because their camera roll is long —
 * is not an offer, it is an ambush. Past this, the longer book is offered
 * explicitly and taken explicitly.
 */
export const DEFAULT_CHAPTER_CAP = 12;

/**
 * Customer-selectable density: five to thirty photos per chapter.
 */
export const PHOTOS_PER_CHAPTER_TARGET = { min: 5, max: 30 } as const;

/**
 * Hard lower bound for forming an additional chapter.
 */
export const MIN_PHOTOS_PER_CHAPTER = PHOTOS_PER_CHAPTER_TARGET.min;

/**
 * Smallest sellable album: five chapters with five photos per chapter.
 * Photos and videos both count toward this gate.
 */
export const MIN_PHOTOS_FOR_BOOK =
  BASE_CHAPTERS * PHOTOS_PER_CHAPTER_TARGET.min;


/* --------------------------------- tiers --------------------------------- */

/**
 * What the base price buys outright: a book of up to five chapters.
 *
 * This and the chapter rates below are the list prices: what the book costs
 * when no sale is on. What a customer is charged is `chargedPrice`, which
 * takes the launch sale off while it runs.
 */
export const BASE_PRICE = 69.99;

/**
 * A band of chapters and what each chapter inside it adds to the price.
 *
 * The base price covers the first five chapters whole — that is the Keepsake
 * book, and the rate on its band is zero because nothing is added for those
 * chapters. Past five, chapters are bought one at a time and get cheaper as
 * the book runs longer.
 *
 * The bands are *progressive*, the way income tax brackets are: a fifteen-
 * chapter book pays nothing extra for its first five, the Chronicle rate on
 * the seven after that, and the Archive rate on the last three. It is not one
 * flat rate chosen by the book's total length — that version makes a long
 * book cost less than a slightly shorter one, and an invoice that charges
 * more for less is one nobody trusts twice.
 *
 * What a chapter holds does not change between bands: every chapter in every
 * book runs `MIN_STORY_PAGES_PER_CHAPTER`–`MAX_STORY_PAGES_PER_CHAPTER` pages
 * and takes `PHOTOS_PER_CHAPTER_TARGET` photographs. The bands buy length,
 * not richness.
 *
 * ON PRINT MARGIN, because these rates were set as a product decision and the
 * costing says something the rates do not. Lulu's print cost is linear at
 * about $2.148 a chapter over $11.84 fixed, which reproduces the four quotes
 * in the pricing review to the cent. At the list prices of 1 November 2026
 * ($69.99 base, $5.99 and $4.99 a chapter) every length clears a 60% print
 * margin: 67.7% at five chapters, 62.2% at thirty, 60.5% at fifty. The
 * launch sale (`LAUNCH_SALE`) takes a quarter off while it runs, which brings
 * five chapters to 57% and fifty to about 47%; the sale ends on a date, so
 * that is a known, temporary cost. `MARGIN_FLOOR` and the test beside it pin
 * the list-price margin, so moving a rate says what it did to it. Re-derive
 * from current Lulu quotes before moving any of them.
 */
export type ChapterTier = {
  id: "keepsake" | "chronicle" | "archive";
  name: string;
  /** First chapter number priced at this rate, 1-based and inclusive. */
  fromChapter: number;
  /** Last chapter number priced at this rate, inclusive. */
  toChapter: number;
  /** What each chapter in the band adds. Zero where the base price covers it. */
  ratePerChapter: number;
  /** One line on who the band is for. */
  blurb: string;
};

export const CHAPTER_TIERS: readonly ChapterTier[] = [
  {
    id: "keepsake",
    name: "Keepsake",
    fromChapter: 1,
    toChapter: BASE_CHAPTERS,
    ratePerChapter: 0,
    blurb: "Their life in five chapters. Everything the base price covers.",
  },
  {
    id: "chronicle",
    name: "Chronicle",
    fromChapter: BASE_CHAPTERS + 1,
    toChapter: 12,
    ratePerChapter: 5.99,
    blurb: "Room for the years in between, told one at a time.",
  },
  {
    id: "archive",
    name: "Archive",
    fromChapter: 13,
    toChapter: MAX_CHAPTERS,
    ratePerChapter: 4.99,
    blurb: "A long life at full length, nothing left in the folder.",
  },
] as const;

/**
 * The print margin the rates are meant to clear, as a fraction of price.
 *
 * Not enforced by the pricing functions — it is a floor the rates were
 * checked against, and the test beside it says where they currently sit
 * relative to it.
 */
export const MARGIN_FLOOR = 0.6;

/** Lulu's print cost for a book of this many chapters, from the quotes. */
export function printCost(chapterCount: number): number {
  return round2(11.84 + 2.148 * chapterCount);
}

/** What a book of this length keeps, as a fraction of its price. */
export function printMargin(chapterCount: number): number {
  const price = bookPrice(chapterCount);
  return (price - printCost(chapterCount)) / price;
}

/** How many of a book's chapters fall inside this band. */
export function chaptersInTier(tier: ChapterTier, chapterCount: number): number {
  return clamp(chapterCount - tier.fromChapter + 1, 0, tier.toChapter - tier.fromChapter + 1);
}

export type PriceLine = {
  tier: ChapterTier;
  chapters: number;
  ratePerChapter: number;
  subtotal: number;
  /** The base price covers these chapters; the rate is not what was charged. */
  includedInBase: boolean;
};

/**
 * The book's price, band by band — what the invoice prints so the customer
 * can see the rate they were charged rather than one total to take on faith.
 * Bands the book never reaches are left out.
 */
export function priceBreakdown(chapterCount: number): PriceLine[] {
  const chapters = clamp(Math.floor(chapterCount), 0, MAX_CHAPTERS);
  return CHAPTER_TIERS.map((tier) => {
    const count = chaptersInTier(tier, chapters);
    const includedInBase = tier.ratePerChapter === 0;
    return {
      tier,
      chapters: count,
      ratePerChapter: tier.ratePerChapter,
      subtotal: includedInBase ? BASE_PRICE : round2(count * tier.ratePerChapter),
      includedInBase,
    };
  }).filter((line) => line.chapters > 0);
}

/**
 * The bands behind a price that was quoted earlier and stored on the order.
 *
 * Rates can change, and a receipt must never explain an old total with
 * today's numbers — so the bands are offered only while they still add up to
 * what was actually charged. Anything else, and the total stands alone.
 */
export function storedPriceBreakdown(
  chapterCount: number,
  charged: number,
): PriceLine[] {
  const lines = priceBreakdown(chapterCount);
  const sum = round2(lines.reduce((total, line) => total + line.subtotal, 0));
  if (sum === round2(charged)) return lines;
  return storedSaleSaving(chapterCount, charged) !== null ? lines : [];
}

/**
 * The launch sale's saving behind a stored price, when that is what made it.
 *
 * The bands add up to the list price; an order opened during the sale stores
 * a quarter less. This names that difference so a receipt can show it as a
 * line of its own, and returns null for a price the sale does not explain
 * (an old rate), which then stands alone like any other.
 */
export function storedSaleSaving(chapterCount: number, charged: number): number | null {
  const list = bookPrice(chapterCount);
  const discounted = round2(list * (1 - LAUNCH_SALE.discount));
  return discounted === round2(charged) && discounted < list ? round2(list - discounted) : null;
}

/** The band the last chapter of this book falls in. */
export function tierForChapterCount(chapterCount: number): ChapterTier {
  const chapters = clamp(Math.floor(chapterCount), BASE_CHAPTERS, MAX_CHAPTERS);
  return (
    CHAPTER_TIERS.find((tier) => chapters <= tier.toChapter) ?? CHAPTER_TIERS.at(-1)!
  );
}

/** Photographs an album needs before this band can be offered at all. */
export function photosForTier(tier: ChapterTier): number {
  return Math.max(tier.fromChapter, BASE_CHAPTERS) * MIN_PHOTOS_PER_CHAPTER;
}

/**
 * Total photographs a book in this band runs on, shortest to longest.
 *
 * Not per chapter — the whole book. The floor is `photosForTier`: the fewest
 * chapters the band can be entered with, each at its own floor. The ceiling
 * is the band's longest chapter count, each chapter filled to its target
 * maximum.
 */
export function photoRangeForTier(tier: ChapterTier): { min: number; max: number } {
  return {
    min: photosForTier(tier),
    max: tier.toChapter * PHOTOS_PER_CHAPTER_TARGET.max,
  };
}

/** Whether an album of this many usable photographs can fill the band. */
export function tierIsAvailable(tier: ChapterTier, usablePhotoCount: number): boolean {
  return maxSupportedChapters(usablePhotoCount) >= tier.fromChapter;
}

/**
 * How long a book to make inside a band.
 *
 * The band is a range, not a length: what decides the length inside it is
 * how much life there is to tell — `chaptersForSpan` — held to the band the
 * customer picked and to what their photographs can actually fill.
 */
export function chaptersForTier(
  tier: ChapterTier,
  args: { wantedChapters: number; usablePhotoCount: number },
): number {
  const supported = maxSupportedChapters(args.usablePhotoCount);
  const top = Math.min(tier.toChapter, Math.max(supported, BASE_CHAPTERS));
  return clamp(args.wantedChapters, Math.max(tier.fromChapter, BASE_CHAPTERS), top);
}

const MS_PER_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

/**
 * A chapter for every year between the first photograph and the last.
 *
 * The album's own span is the only honest guess at how long the book wants
 * to be: a puppy's first eighteen months and a dog of sixteen years are not
 * the same book, and nothing else we have at this point says which one is on
 * the table. Never fewer than the smallest book we print, never more than
 * the longest we bind.
 */
export function chaptersForSpan(
  firstAt: number | null,
  lastAt: number | null,
): number {
  if (firstAt === null || lastAt === null || lastAt < firstAt) return BASE_CHAPTERS;
  const years = Math.ceil((lastAt - firstAt) / MS_PER_YEAR);
  return clamp(years, BASE_CHAPTERS, MAX_CHAPTERS);
}

/** The band we put in front of the customer first, and why. */
export function recommendedTier(args: {
  firstAt: number | null;
  lastAt: number | null;
  usablePhotoCount: number;
}): ChapterTier {
  const wanted = Math.min(
    chaptersForSpan(args.firstAt, args.lastAt),
    maxSupportedChapters(args.usablePhotoCount),
  );
  return tierForChapterCount(wanted);
}

/**
 * The book's list price: what it costs when no sale is on.
 *
 * Every quote and charge goes through `chargedPrice`, which starts here and
 * takes off whatever sale is running. This stays the undiscounted figure so a
 * sale can be shown as a saving against it.
 */
export function bookPrice(chapterCount: number): number {
  const chapters = clamp(Math.floor(chapterCount), BASE_CHAPTERS, MAX_CHAPTERS);
  const extra = CHAPTER_TIERS.reduce(
    (sum, tier) => sum + chaptersInTier(tier, chapters) * tier.ratePerChapter,
    0,
  );
  return round2(BASE_PRICE + extra);
}

/* ------------------------------ launch sale ------------------------------ */

/**
 * The launch sale: a share off every hardcover until a fixed date.
 *
 * A real sale with a real end. The list price is what the book costs before
 * and after it, and the end date is shown wherever the sale is, so the
 * crossed-out price is one the book is actually sold at. Not applied to the
 * PDF, which is already the low-priced way in.
 *
 * Moving the date or the share is a change here and nowhere else. An order
 * keeps the price it was opened at (`orders.book_price`), so ending the sale
 * never reprices a checkout already under way.
 */
export const LAUNCH_SALE = {
  name: "Launch sale",
  /** The share taken off the list price. */
  discount: 0.25,
  /** When the sale began: midnight at the start of 1 November, US Central (still CDT that night). */
  startsAt: Date.UTC(2026, 10, 1, 5, 0, 0),
  /**
   * The first moment the sale is over: midnight at the end of 31 December,
   * US Central (CST, six hours behind UTC). Extended from 30 November.
   */
  endsAt: Date.UTC(2027, 0, 1, 6, 0, 0),
  /** The last day, as it is shown to customers. */
  lastDayLabel: "December 31",
} as const;

/** Whether the launch sale is on at this moment. */
export function launchSaleActive(now: number = Date.now()): boolean {
  return now < LAUNCH_SALE.endsAt;
}

/** The launch sale's share off, as a whole percentage, for display. */
export const LAUNCH_SALE_PERCENT = Math.round(LAUNCH_SALE.discount * 100);

/** A list price with the launch sale taken off, if the sale is on. */
export function onSale(listPrice: number, now: number = Date.now()): number {
  return launchSaleActive(now) ? round2(listPrice * (1 - LAUNCH_SALE.discount)) : listPrice;
}

/**
 * What one copy of a book this long is charged at right now.
 *
 * The figure every quote, the order row and the payment are made from. The
 * order stores it when it is opened, so a sale ending mid-checkout changes
 * nothing for that order.
 */
export function chargedPrice(chapterCount: number, now: number = Date.now()): number {
  return onSale(bookPrice(chapterCount), now);
}

/* ---------------------------- the PDF's credit ---------------------------- */

/** How long a bought PDF counts toward the hardcover of the same book. */
export const PDF_CREDIT_DAYS = 30;

/**
 * What a bought PDF takes off the hardcover of the same book: what was paid
 * for it, never more than the PDF's price today and never more than the book.
 *
 * Taken off the first copy once, not off every copy.
 */
export function pdfCreditAmount(paidForPdf: number, firstCopyPrice: number): number {
  const paid = Number.isFinite(paidForPdf) ? Math.max(0, paidForPdf) : 0;
  return round2(Math.min(paid, DIGITAL_PRICE, Math.max(0, firstCopyPrice)));
}

/**
 * What the clean, unwatermarked PDF costs: one flat price, whatever the
 * book's length.
 *
 * It used to be 30% of the hardcover of the same book, so a fifty-chapter
 * archive was not sold as a file for the same few dollars as a five-chapter
 * keepsake. The owner chose a flat price instead: a file costs us the same
 * to deliver at any length, one number is a price people decide on rather
 * than work out, and the length a customer wants is already paid for where
 * it costs us something — in the hardcover's bands.
 */
export const DIGITAL_PRICE = 14.99;

/**
 * The clean PDF's price for a book this size — `DIGITAL_PRICE`, whatever
 * the size.
 *
 * The chapter count is still taken, and ignored, so every caller (the
 * checkout route, the book page, the studio) keeps working unchanged and a
 * return to a length-based price is a change here and nowhere else.
 * Authoritative here rather than in the checkout route, so no
 * browser-supplied amount is ever charged.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature callers already use
export function digitalPriceFor(chapterCount: number): number {
  return DIGITAL_PRICE;
}

/* ------------------------------ length add-on ------------------------------ */

export type LengthUpgrade = {
  /** The book's length with this upgrade. */
  chapters: number;
  /** What it adds to the hardcover price of the book as it is. */
  extraPrice: number;
  /** The hardcover price at the new length, `chargedPrice(chapters)`. */
  total: number;
};

/** The small steps offered first, in chapters added. */
const UPGRADE_STEPS = [2, 4] as const;

/**
 * The longer books a customer can switch to at checkout, shortest first.
 *
 * Two small steps — two chapters more, four chapters more — and then the
 * longest book the album can fill, offered as its own explicit choice
 * rather than reached by accident (the ambush `DEFAULT_CHAPTER_CAP`
 * describes). Every step is held to `maxChapters`, the most this album
 * supports (`maxSupportedChapters`), and to `MAX_CHAPTERS`, so nothing is
 * offered that the photographs cannot fill or the printer will not bind; an
 * album with room for only one more chapter is offered that one.
 *
 * Priced with `chargedPrice`, so each step is charged at the same progressive
 * bands (and the same sale) as a book chosen that long from the start, never
 * a rate of its own. These are hardcover prices for one copy; the PDF is flat
 * (`DIGITAL_PRICE`) and does not change with length, and further copies are
 * `copiesTotal(total, quantity)`.
 */
export function lengthUpgrades(
  currentChapters: number,
  maxChapters: number,
  now: number = Date.now(),
): LengthUpgrade[] {
  const current = clamp(Math.floor(currentChapters), BASE_CHAPTERS, MAX_CHAPTERS);
  const ceiling = Math.min(Math.floor(maxChapters), MAX_CHAPTERS);
  if (!Number.isFinite(current) || !Number.isFinite(ceiling) || ceiling <= current) return [];

  const lengths = new Set<number>();
  for (const step of UPGRADE_STEPS) lengths.add(Math.min(current + step, ceiling));
  lengths.add(ceiling);

  const base = chargedPrice(current, now);
  return [...lengths]
    .sort((a, b) => a - b)
    .map((chapters) => {
      const total = chargedPrice(chapters, now);
      return { chapters, extraPrice: round2(total - base), total };
    });
}

/* --------------------------------- copies --------------------------------- */

/** The most copies of one book a single order may carry. */
export const MAX_COPIES = 5;

/**
 * What each copy after the first is discounted by.
 *
 * The files already exist, so a second copy costs us the print and nothing
 * else. At five chapters and list price an extra copy sells for $55.99
 * against a print cost of about $22.58, a margin near 60% (about 46% during
 * the launch sale). Re-check with `printCost` before raising this.
 */
export const EXTRA_COPY_DISCOUNT = 0.2;

/** Whole copies between one and `MAX_COPIES`, whatever was asked for. */
export function clampCopies(quantity: number | null | undefined): number {
  const whole = Math.floor(Number(quantity ?? 1));
  if (!Number.isFinite(whole) || whole < 1) return 1;
  return Math.min(whole, MAX_COPIES);
}

/** The price of one further copy of a book whose first copy costs `unitPrice`. */
export function extraCopyPrice(unitPrice: number): number {
  return round2(unitPrice * (1 - EXTRA_COPY_DISCOUNT));
}

/** What `quantity` copies cost together: one at full price, the rest discounted. */
export function copiesTotal(unitPrice: number, quantity: number): number {
  const copies = clampCopies(quantity);
  return round2(unitPrice + (copies - 1) * extraCopyPrice(unitPrice));
}

export function storyPages(chapterCount: number): number {
  return chapterCount * STORY_PAGES_PER_CHAPTER;
}

export function luluInteriorPages(chapterCount: number): number {
  return storyPages(chapterCount) + FIXED_INTERIOR_PAGES;
}

/**
 * The fewest interior pages the printer will bind.
 *
 * Lulu's hardcover (casewrap) minimum. A book shorter than this is padded
 * with blank leaves at the back to reach it — the only place blank paper is
 * ever printed. Confirm against the pod package in `HARDCOVER_POD_PACKAGE_ID` (`lulu/client.ts`)
 * before changing it: ordering below a package's minimum is rejected at the
 * cover-dimensions call, before the customer pays.
 */
export const MIN_PRINTABLE_INTERIOR_PAGES = 24;

/**
 * How many interior pages to order for a book that is `actualPages` long.
 *
 * Chapters are as long as their photographs are worth, so a book is rarely
 * exactly `chapters × 10 + 4`. What is ordered is what the book actually
 * needs: never more than the chapters bought allow, never fewer than the
 * printer binds, and always an even count, because a leaf has two sides.
 */
export function orderedInteriorPages(
  actualPages: number,
  chapterCount: number,
): number {
  const ceiling = luluInteriorPages(chapterCount);
  const wanted = Math.max(actualPages, MIN_PRINTABLE_INTERIOR_PAGES);
  const even = wanted + (wanted % 2);
  return Math.min(even, ceiling);
}

export type BookSpec = {
  chapterCount: number;
  storyPages: number;
  fixedPages: number;
  totalInteriorPages: number;
  price: number;
  estimatedPhotos: { min: number; max: number };
};

export function bookSpec(chapterCount: number): BookSpec {
  return {
    chapterCount,
    storyPages: storyPages(chapterCount),
    fixedPages: FIXED_INTERIOR_PAGES,
    totalInteriorPages: luluInteriorPages(chapterCount),
    price: chargedPrice(chapterCount),
    estimatedPhotos: {
      min: chapterCount * PHOTOS_PER_CHAPTER_TARGET.min,
      max: chapterCount * PHOTOS_PER_CHAPTER_TARGET.max,
    },
  };
}

/**
 * Highest chapter count this album can fill without inventing empty or
 * repetitive chapters. The base five-chapter book is always offered, since it is
 * the minimum sellable product.
 */
export function maxSupportedChapters(usablePhotoCount: number): number {
  const byPhotos = Math.floor(usablePhotoCount / MIN_PHOTOS_PER_CHAPTER);
  return clamp(byPhotos, BASE_CHAPTERS, MAX_CHAPTERS);
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
