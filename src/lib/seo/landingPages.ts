import type { SampleSet } from "@/components/landing/designs";
import { isThemeId } from "@/lib/book/design/theme";
import { createPath, type PresetSpecies } from "@/lib/book/startPreset";
import { TEASER_PAGE_COUNT } from "@/lib/book/teaser";
import {
  EXTRA_COPY_DISCOUNT,
  MIN_PHOTOS_FOR_BOOK,
  PHOTOS_PER_CHAPTER_TARGET,
} from "@/lib/pricing";

/**
 * The pages people reach from search: one for each kind of book they look
 * for ("dog memorial book", "cat photo book", "pet loss gift"), plus the page
 * of every design. All of them render through one template,
 * `src/components/seo/SearchLandingPage.tsx`, from the route
 * `src/app/[slug]/page.tsx`. Adding a page is adding an entry here.
 *
 * Copy rules (docs/BRAND_GUIDELINES.md): the brand is always `ourTailTales`;
 * no dashes used as pauses; short, warm, plain sentences; nothing about how
 * the story is written by a machine; no reviews, counts or ratings we do not
 * have. `landingPages.test.ts` checks the mechanical ones.
 *
 * Every fact here comes from the product: the photo minimum, the free
 * preview and the extra copy discount are read from the same constants the
 * app uses. The price is not written here at all: it is quoted at render
 * time from `src/lib/pricing.ts`, so a sale starting or ending is never
 * stale on these pages.
 */

export type LandingFaq = { question: string; answer: string };

export type LandingPage = {
  /** The path, without the slash. */
  slug: string;
  /** The `<title>`, search words first. The layout adds " | ourTailTales". */
  title: string;
  /** The meta description: what the page offers, in under 160 characters. */
  description: string;
  /** The searches this page is written for. Not rendered; a note for whoever edits the copy. */
  searches: readonly string[];
  /** Its short name, in the breadcrumb and the footer. */
  label: string;
  /** The small line over the heading. */
  eyebrow: string;
  h1: string;
  /** The copy under the heading, one paragraph each: 150 to 300 words in all. */
  intro: readonly string[];
  /**
   * The designs shown, by id from `src/components/landing/designs.ts`, in
   * order. On a page about one kind of book the first is the one its buttons
   * start a book in (`startPath`).
   */
  designs: readonly string[];
  /** Whose sample pages the designs show: the dog's book (the default) or a cat's. */
  samples?: SampleSet;
  /** The kind of pet the page is about, preselected on the book its buttons start. */
  species?: PresetSpecies;
  designsHeading: string;
  /** Under the designs: what the sample pages are. */
  designsNote: string;
  /** The page's own questions. A price question is added to them at render time. */
  faqs: readonly LandingFaq[];
};

const EXTRA_COPY_PERCENT = Math.round(EXTRA_COPY_DISCOUNT * 100);

/* Answers several pages share, so a fact is stated once. */
const photosNeeded: LandingFaq = {
  question: "How many photos do I need?",
  answer: `At least ${MIN_PHOTOS_FOR_BOOK} usable photos for the hardcover. Each chapter uses ${PHOTOS_PER_CHAPTER_TARGET.min} to ${PHOTOS_PER_CHAPTER_TARGET.max} photos, so a bigger album fills more chapters without repeating a picture.`,
};

const freePreview: LandingFaq = {
  question: "Can I see the book before I pay?",
  answer: `Yes. Add your photos and we build a free preview in minutes. The first ${TEASER_PAGE_COUNT} pages are free to read, and the whole book opens with a free account. No credit card needed. Only order the hardcover once you have read it and love it.`,
};

const sizeAndShipping: LandingFaq = {
  question: "How big is the book, and where do you ship?",
  answer:
    "It is an 8.5 × 8.5 inch hardcover with a matte cover. Each book is printed to order, and we ship within the United States only.",
};

const editTheStory: LandingFaq = {
  question: "Can I change the words?",
  answer:
    "Yes. After we draft the chapters, you can change the titles, the opening words, the order of the photos and the cover photo before you order.",
};

const passedAway = (pet: "dog" | "cat"): LandingFaq => ({
  question: `Can I make one for a ${pet} who has passed?`,
  answer:
    "Yes. When you start, you tell us whether they are still with you. If they are not, their story is written as a book of remembering, and the Forget-Me-Not design is suggested first. You can still choose any design you like.",
});

const sampleNote =
  "Sample pages from one chapter of a sample book, shown with a dog's photos. Your book is made from your own photos.";

const catSampleNote =
  "Each design shows pages from a sample cat's book, made with that cat's photos. Your book is made from your own photos.";

export const LANDING_PAGES: readonly LandingPage[] = [
  {
    slug: "dog-memorial-book",
    title: "Dog Memorial Book From Your Photos",
    description:
      "A dog memorial book made from your photos of them. We sort the years into chapters, write their story and print a hardcover. See a free preview first.",
    searches: ["dog memorial book", "dog memorial gift", "dog loss gift"],
    label: "Dog memorial book",
    eyebrow: "For remembering your dog",
    h1: "A dog memorial book made from your photos",
    intro: [
      "Your camera roll already holds their whole life. The first night home, the long walks, the naps in the sun, the gray coming in around the muzzle. A dog memorial book from ourTailTales gathers those photos into one hardcover you can keep on the shelf and open whenever you miss them.",
      "You drop in the photos you have, in any order. We sort them into chapters by the times and places of their life, then write a short story for each one in warm, simple words. You can change any title, any line and the order of the photos before anything is printed.",
      "The Forget-Me-Not design was made for remembering: a soft sky, little stars and forget-me-nots, with nothing heavy or dark. Wildflower Meadow suits a dog who lived for the park and the open fields.",
      "It can be a dog memorial gift, too. If a friend has lost their dog and you have photos of them, you can make the book and have the hardcover sent to their door. There is no rush. Save the free preview to an account and come back to it when you are ready.",
    ],
    designs: ["forgetmenot", "meadow"],
    species: "dog",
    designsHeading: "Two designs for remembering them",
    designsNote: sampleNote,
    faqs: [passedAway("dog"), photosNeeded, editTheStory, freePreview],
  },
  {
    slug: "cat-memorial-book",
    title: "Cat Memorial Book From Your Photos",
    description:
      "A cat memorial book made from your photos of them. We sort the years into chapters, write their story and print a hardcover. See a free preview first.",
    searches: ["cat memorial book", "cat memorial gift", "cat loss gift"],
    label: "Cat memorial book",
    eyebrow: "For remembering your cat",
    h1: "A cat memorial book made from your photos",
    intro: [
      "Cats keep their own schedule, and your camera roll has all of it. The sunny windowsill, the box that was too small, the way they sat on whatever you were reading. A cat memorial book from ourTailTales turns those photos into one hardcover about their life.",
      "You drop in the photos you have, in any order. We sort them into chapters by the times and places of their life, then write a short story for each one. Every title and line can be changed before you order, and so can the order of the photos and the cover.",
      "Wildflower Meadow suits the cat who patrolled the garden. Sweet Dreams, with its sleepy moons and soft clouds, suits the champion napper. You can switch designs with one tap.",
      "A cat memorial gift or cat loss gift can be hard to choose. A book of their own photos is personal without being heavy. If a friend has lost their cat and you have photos of them, you can make the book for them and have the hardcover sent to their door.",
    ],
    designs: ["meadow", "dreams"],
    samples: "cat",
    species: "cat",
    designsHeading: "Two designs that suit a cat",
    designsNote: catSampleNote,
    faqs: [passedAway("cat"), photosNeeded, freePreview],
  },
  {
    slug: "dog-photo-book",
    title: "Custom Dog Photo Book From Your Photos",
    description:
      "A personalized dog book made from your photos. We sort them into chapters by time and place, write their story and print a hardcover. Free preview first.",
    searches: ["custom dog photo book", "personalized dog book", "dog photo album"],
    label: "Dog photo book",
    eyebrow: "For your dog, right now",
    h1: "A custom dog photo book that tells their story",
    intro: [
      "Thousands of dog photos, and most of them never leave your phone. A custom dog photo book from ourTailTales puts them in order and in print: a personalized dog book about their walks, their trips and their favorite spot on the couch.",
      "This is not a dog photo album you lay out page by page. You drop in the photos, any album and any order. We sort them into chapters by the times and places of their life, then write a short story for each one. Puppy days, the beach summer, the year you moved. You can change the words, the photo order and the cover before you order.",
      "Pick a design that fits where they have been. Seaside Summer for the beach dog. Cozy Woodland for trails and mountains. Road Trip for the co-pilot who has been everywhere. Garden Party for the sweet, gentle one. The book suggests one from your photos, and you can switch with a tap.",
      "It makes a good gift for any dog lover, too, as long as you have the photos.",
    ],
    designs: ["seaside", "woodland", "roadtrip", "garden"],
    species: "dog",
    designsHeading: "Designs that follow where they have been",
    designsNote: "Sample pages from one chapter of a sample book. Your book is made from your own photos.",
    faqs: [
      photosNeeded,
      {
        question: "Do I have to lay out the pages myself?",
        answer:
          "No. We sort the photos into chapters and lay out every page. You can still move photos, change the words and pick the cover before you order.",
      },
      {
        question: "Which design should I pick?",
        answer:
          "The book suggests one from your dog and the places in your photos: Seaside Summer for the beach, Cozy Woodland for the trail, Road Trip for a dog who has been everywhere. You can switch any time before you order.",
      },
      sizeAndShipping,
    ],
  },
  {
    slug: "cat-photo-book",
    title: "Custom Cat Photo Book From Your Photos",
    description:
      "A custom cat photo book made from your photos. We sort them into chapters, write their story and print a hardcover. A sweet cat mom gift. Free preview first.",
    searches: ["custom cat photo book", "cat photo album", "cat mom gift"],
    label: "Cat photo book",
    eyebrow: "For your cat, right now",
    h1: "A custom cat photo book about their whole life",
    intro: [
      "Your cat has been photographed asleep in every room of the house. A custom cat photo book from ourTailTales gathers those pictures into a hardcover about their life: the kitten months, the favorite windows, the boxes, the moves.",
      "There is no cat photo album to lay out by hand. You drop in their photos, any album and any order. We sort them into chapters by the times and places of their life and write a short story for each one. You can edit every title and line, and choose the cover photo, before you order.",
      "Café in the City suits the apartment cat with a view of the street. Sweet Dreams, all moons and soft clouds, suits the cat who naps most of the day, which is most cats.",
      `It makes a lovely cat mom gift, too. If your sister, partner or friend has a phone full of their cat, borrow the photos and make the book for them. Extra copies of the same book are ${EXTRA_COPY_PERCENT}% off, so the whole family can have one.`,
    ],
    designs: ["cafe", "dreams"],
    samples: "cat",
    species: "cat",
    designsHeading: "Two designs that suit a cat",
    designsNote: catSampleNote,
    faqs: [
      {
        question: "Is it just for dogs?",
        answer:
          "No. It works just as well for cats. When you start, you tell us they are a cat, and their story is written about them.",
      },
      photosNeeded,
      {
        question: "Can I give it as a cat mom gift?",
        answer: `Yes. If you have photos of their cat, make the book and have the hardcover sent to them, anywhere in the United States. Extra copies of the same book are ${EXTRA_COPY_PERCENT}% off.`,
      },
      freePreview,
    ],
  },
  {
    slug: "pet-loss-gift",
    title: "Pet Loss Gift: A Book Made From Their Photos",
    description:
      "A pet loss gift that is truly personal: a hardcover book of their pet's photos, sorted into chapters with their story written in. Free preview first.",
    searches: ["pet loss gift", "pet sympathy gift", "pet remembrance gift"],
    label: "Pet loss gift",
    eyebrow: "For a friend who lost their pet",
    h1: "A pet loss gift made from their own photos",
    intro: [
      "When a friend loses a pet, flowers fade and cards get put away. A book of their pet's own photos stays. ourTailTales turns those photos into a hardcover pet memory book, with the years sorted into chapters and their story written in.",
      "You make the book from photos you have: from visits, walks, holidays or an album they shared with you. Drop them in, in any order. We sort them into chapters by the times and places of that life, then write a short story for each one. When it reads right, order the hardcover and have it sent to their door, anywhere in the United States.",
      "The Forget-Me-Not design was made for remembering. Soft skies, little stars and forget-me-nots, gentle and never heavy. It works as a pet sympathy gift or a pet remembrance gift for a dog, a cat or any pet with a camera roll full of them.",
      `Before you order, read the free preview. The first ${TEASER_PAGE_COUNT} pages are free, and you can change any title, line or photo. You only pay for the hardcover once it feels right.`,
    ],
    designs: ["forgetmenot"],
    designsHeading: "A design made for remembering",
    designsNote: sampleNote,
    faqs: [
      {
        question: "Can I make the book for a friend's pet?",
        answer: `Yes. If you have photos of their pet, you can make it yourself. The hardcover needs at least ${MIN_PHOTOS_FOR_BOOK} usable photos, so you may want to ask them for a few favorites.`,
      },
      {
        question: "Can I send it straight to them?",
        answer:
          "Yes. Enter their address at checkout. Each book is printed to order, and we ship within the United States only.",
      },
      {
        question: "Is it only for dogs and cats?",
        answer:
          "No. It works for any pet with a camera roll full of them: rabbits, horses, birds and the rest. When you start, you tell us what kind of animal they are.",
      },
      freePreview,
    ],
  },
  {
    slug: "puppy-first-year-book",
    title: "Puppy First Year Book From Your Photos",
    description:
      "A puppy first year book made from your photos. We sort the months into chapters, write their story and print a hardcover. A sweet new puppy gift.",
    searches: ["puppy first year book", "new puppy gift"],
    label: "Puppy first year book",
    eyebrow: "For the first year",
    h1: "A puppy first year book, made from your photos",
    intro: [
      "The first year goes fast. The car ride home, the first bath, the chewed shoe, the day they finally grew into their collar. A puppy first year book from ourTailTales turns all those photos into a hardcover you will be glad you made.",
      "You drop in the photos from that first year, in any order. We sort them into chapters by the times and places they happened, then write a short story for each one. You can edit the words, choose the cover photo and move pictures around before you order.",
      "Sweet Treats is made for this book. Cupcakes, sprinkles, balloons and bunting, for the playful, zoomy one.",
      `It makes a lovely new puppy gift, too. Make it for a friend from the photos they send you, or give it at the one-year mark when there is a full year to fill. You need at least ${MIN_PHOTOS_FOR_BOOK} usable photos for the hardcover, and you can read a free preview before you order.`,
    ],
    designs: ["treats"],
    species: "dog",
    designsHeading: "A design for the zoomy one",
    designsNote: "Sample pages from one chapter of a sample book. Your book is made from your own photos.",
    faqs: [
      photosNeeded,
      {
        question: "Can I make it before the first year is over?",
        answer: `Yes. Make it whenever you have at least ${MIN_PHOTOS_FOR_BOOK} usable photos. Chapters follow the times and places in your photos, so a smaller album simply makes shorter chapters.`,
      },
      {
        question: "Can I give it as a new puppy gift?",
        answer:
          "Yes. Make it from photos you have of the puppy and have the hardcover sent to them, anywhere in the United States.",
      },
      freePreview,
    ],
  },
  {
    slug: "designs",
    title: "Pet Photo Book Designs: All 15 Styles",
    description:
      "See all 15 designs for your pet's hardcover photo book, from Garden Party to Seaside Summer. The same story, dressed to match your dog or cat.",
    searches: ["pet photo book designs", "pet memory book themes"],
    label: "All 15 designs",
    eyebrow: "Made to match",
    h1: "Pet photo book designs",
    intro: [
      "Every ourTailTales book comes in one of 15 designs. The story and the photos stay the same. The design sets the paper, the flowers, the frames and the little details on every page.",
      "Some designs follow the places in your photos: shells at the beach, ferns on the trail, snow in winter. Some follow the pet: sleepy moons for the napper, cupcakes for the zoomy one. Two are simply quiet and let the photos speak.",
      "When you make a book, it suggests a design from your pet and the places in it. You see that suggestion first and can switch with one tap, as often as you like, before you order. Every design costs the same.",
      "Below is one chapter from a sample book, a dog's summer at the beach, shown in all 15 designs. For each one you will see the chapter's opening page and the photo page that follows it.",
    ],
    designs: [
      "garden",
      "meadow",
      "winter",
      "forgetmenot",
      "dreams",
      "treats",
      "seaside",
      "lake",
      "tropical",
      "woodland",
      "cafe",
      "desert",
      "roadtrip",
      "classic",
      "bold",
    ],
    designsHeading: "Every design, side by side",
    designsNote: "Sample pages from one chapter of a sample book. Your book is made from your own photos.",
    faqs: [
      {
        question: "Which design will my book get?",
        answer:
          "The book suggests one from your pet and the places in your photos: Seaside Summer for the beach, Cozy Woodland for the trail, Café in the City for town. You see the suggestion first and can switch with one tap.",
      },
      {
        question: "Can I change the design after I see the preview?",
        answer: "Yes. You can change it any time before you order. The words and the photos stay as they are.",
      },
      {
        question: "Do all designs cost the same?",
        answer: "Yes. The price depends only on how many chapters the book has, never on the design.",
      },
      {
        question: "Is there a design for remembering a pet?",
        answer:
          "Yes. Forget-Me-Not was made for remembering: a soft sky, little stars and forget-me-nots. It is gentle enough for a pet who is still here, too.",
      },
    ],
  },
];

/**
 * Where the page's "Make their book" buttons go. A page about one kind of
 * book starts it in the first design it shows, with the kind of pet it is
 * about; the designs page, which favours none, opens the create page as it is.
 */
export function startPath(page: LandingPage): string {
  if (page.slug === "designs") return createPath();
  const first = page.designs[0];
  return createPath({ design: isThemeId(first) ? first : undefined, species: page.species });
}

/** Where a design's own "Start with" link goes: a book in that design, with the page's kind of pet. */
export function designStartPath(page: LandingPage, designId: string): string {
  return createPath({ design: isThemeId(designId) ? designId : undefined, species: page.species });
}

/** A page by its slug, or undefined. */
export function landingPageBySlug(slug: string): LandingPage | undefined {
  return LANDING_PAGES.find((page) => page.slug === slug);
}
