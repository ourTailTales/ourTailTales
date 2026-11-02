/**
 * The fifteen designs a book comes in, as the landing page and the search
 * pages show them. One list, so the showcase on the home page, the designs
 * page and the pages for each kind of book never disagree about a name.
 *
 * Plain data, not a client module: the server-rendered pages read it too.
 * The images are renders of one chapter of a sample book (a dog's beach
 * summer) in each design, made by the book engine. A few designs also have
 * pages from a sample cat's book (`CAT_SAMPLES`), for the pages about cats.
 */
export type Showcase = {
  id: string;
  name: string;
  /** What fits under a thumbnail. */
  short: string;
  forWho: string;
  blurb: string;
  wash: string;
};

export const THEMES: readonly Showcase[] = [
  {
    id: "garden",
    name: "Garden Party",
    short: "Garden",
    forWho: "for the sweet, gentle one",
    blurb: "Watercolour peonies, daisies and gingham, with a bow on top.",
    wash: "var(--color-blush-wash)",
  },
  {
    id: "meadow",
    name: "Wildflower Meadow",
    short: "Meadow",
    forWho: "for the garden explorer",
    blurb: "Poppies, cornflowers and bees on linen and kraft paper.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "winter",
    name: "Cozy Winter",
    short: "Winter",
    forWho: "for the blanket burrower",
    blurb: "Snowflakes, fair-isle knits, mittens and cocoa.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "forgetmenot",
    name: "Forget-Me-Not",
    short: "Forget-me-not",
    forWho: "for remembering, gently",
    blurb: "Soft skies, forget-me-nots and little stars.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "dreams",
    name: "Sweet Dreams",
    short: "Dreams",
    forWho: "for the champion napper",
    blurb: "Moons, puffy clouds and soft stars, for nappers and cuddlers.",
    wash: "var(--color-lilac-wash)",
  },
  {
    id: "treats",
    name: "Sweet Treats",
    short: "Treats",
    forWho: "for the little bundle of joy",
    blurb: "Cupcakes, sprinkles, balloons and bunting. Pure joy.",
    wash: "var(--color-pink-wash)",
  },
  {
    id: "seaside",
    name: "Seaside Summer",
    short: "Seaside",
    forWho: "for the beach lover",
    blurb: "Postcards, ticket stubs and stamps, with shells in the sand.",
    wash: "var(--color-sky-wash)",
  },
  {
    id: "lake",
    name: "Lake Days",
    short: "Lake",
    forWho: "for lazy days by the water",
    blurb: "Dragonflies, cattails, lily pads and a red canoe.",
    wash: "var(--color-sage-wash)",
  },
  {
    id: "tropical",
    name: "Tropical Getaway",
    short: "Tropical",
    forWho: "for the sun seeker",
    blurb: "Hibiscus, palms, pineapples and a flamingo float.",
    wash: "var(--color-peach-wash)",
  },
  {
    id: "woodland",
    name: "Cozy Woodland",
    short: "Woodland",
    forWho: "for the little explorer",
    blurb: "Ferns, toadstools and trail passes, with a patch for every place.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "cafe",
    name: "Café in the City",
    short: "Café",
    forWho: "for the city dweller",
    blurb: "Striped awnings, café cups and metro tickets.",
    wash: "var(--color-blush-wash)",
  },
  {
    id: "desert",
    name: "Desert Bloom",
    short: "Desert",
    forWho: "for the sun-warmed wanderer",
    blurb: "Flowering cacti, red mesas, a big soft sun and hummingbirds.",
    wash: "var(--color-peach-wash)",
  },
  {
    id: "roadtrip",
    name: "Road Trip",
    short: "Road trip",
    forWho: "for the co-pilot",
    blurb: "A camper van, folded maps and a 70s sunset, for the well travelled.",
    wash: "var(--color-butter-wash)",
  },
  {
    id: "classic",
    name: "Clean Classic",
    short: "Classic",
    forWho: "for letting the photos speak",
    blurb: "Quiet type and white space. Just the photographs.",
    wash: "var(--color-sage-wash)",
  },
  {
    id: "bold",
    name: "Clean Bold",
    short: "Bold",
    forWho: "for big, bright pictures",
    blurb: "Photographs to the edge of the page and big graphic type.",
    wash: "var(--color-sky-wash)",
  },
];

/** Which sample book a design's pages come from: the dog's beach summer, or a cat's book. */
export type SampleSet = "dog" | "cat";

type SamplePage = "opener" | "photos" | "thumb";

/**
 * The designs with pages from a sample cat's book, and what those pages
 * show, for their alt text. Each is a different cat, made with that cat's
 * photos. Only the opener and the photo page; there is no cat thumbnail.
 */
export const CAT_SAMPLES: Readonly<Record<string, { opener: string; photos: string }>> = {
  meadow: {
    opener: "an orange tabby sitting on a park path",
    photos: "two photos of an orange tabby on a park path",
  },
  cafe: {
    opener: "a calico cat sitting in a box",
    photos: "a calico cat in the garden and curled up on a blanket",
  },
  dreams: {
    opener: "a tabby cat asleep on a blanket",
    photos: "two round photos of a tabby cat napping",
  },
};

/** Whether a design has sample pages in this set. Every design has the dog's. */
export function hasSamples(id: string, set: SampleSet): boolean {
  return set === "dog" || Object.hasOwn(CAT_SAMPLES, id);
}

/** One of a design's sample pages: its chapter opener, the photo page after it, or the small crop. */
export const designPage = (id: string, which: SamplePage, set: SampleSet = "dog") =>
  set === "cat" && which !== "thumb" && Object.hasOwn(CAT_SAMPLES, id)
    ? `/marketing/book/themes/cat/${id}-${which}.webp`
    : `/marketing/book/themes/${id}-${which}.webp`;

/** A design by its id. Throws on an unknown id, so a typo fails the build rather than a page. */
export function designById(id: string): Showcase {
  const found = THEMES.find((t) => t.id === id);
  if (!found) throw new Error(`Unknown book design: ${id}`);
  return found;
}

/** Alt text for a design's sample page: from the dog's book, or from a cat's book with who is on it. */
export function designPageAlt(design: Showcase, which: SamplePage, set: SampleSet = "dog"): string {
  const page = which === "opener" ? "chapter opener page" : which === "photos" ? "photo page" : "sample page";
  if (set === "cat" && which !== "thumb" && Object.hasOwn(CAT_SAMPLES, design.id)) {
    return `${design.name} design: ${page} from a sample cat book, ${CAT_SAMPLES[design.id][which]}`;
  }
  return `${design.name} design: ${page} from a dog photo book`;
}
