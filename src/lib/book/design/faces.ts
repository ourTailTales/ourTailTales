import type { FontRoleName } from "@/lib/book/font-files";

/**
 * Every typeface a book page can be set in, by the name a design uses for it.
 *
 * A design never names a font file or a CSS family: it names a face here, and
 * the three things that have to agree about it read this one table — the
 * line breaker (`text.ts`, through the generated widths in `font-metrics.ts`),
 * the browser (`PageCanvas`, through `css`) and the print file (`pdf-fonts`,
 * through `file`). A theme picks its display, script, hand, body and label
 * faces from this list (`themes.ts`); a face no theme uses is never fetched
 * and never embedded.
 *
 * The first nine are the faces the book was set in before it had themes, and
 * keep the names the designs always used for them.
 */
export const FACE_IDS = [
  "hand",
  "handBold",
  "serif",
  "serifItalic",
  "serifBold",
  "display",
  "displayBold",
  "sans",
  "sansBold",
  "fraunces",
  "parisienne",
  "playwrite",
  "lora",
  "loraItalic",
  "pacifico",
  "alfaSlab",
  "gochi",
  "quicksand",
  "quicksandBold",
  "courierBold",
  "youngSerif",
  "kaushan",
  "kalam",
  "alegreya",
  "alegreyaItalic",
  "alegreyaSC",
  "jost",
  "jostMedium",
  "dmSerif",
  "sacramento",
  "indieFlower",
  "sniglet",
  "cookie",
  "mali",
  "pinyon",
  "shrikhand",
  "patrickHand",
  "alegreyaSans",
  "alegreyaSansItalic",
  "greatVibes",
  "fredoka",
  "borel",
  "mynerve",
  "nunito",
  "nunitoItalic",
  "nunitoHeavy",
  "meriendaBold",
  "dancing",
  "itim",
  "yeseva",
  "grandHotel",
  "handlee",
  "mulish",
  "mulishItalic",
  "righteous",
  "damion",
  "courier",
  "courierItalic",
  "amatic",
  "baloo",
  "balooSemi",
  "leckerli",
  "playpen",
  "shantell",
  "shantellItalic",
] as const;

export type FaceId = (typeof FACE_IDS)[number];

export type FaceSpec = {
  /** Which entry of `FONT_FILES` the PDF embeds. */
  file: FontRoleName;
  /** The CSS the browser sets it with: the same file, through `next/font`. */
  css: { family: string; weight: number; style?: "italic" };
  /**
   * The smallest size, in points, the face stays easy to read at. A design
   * that sets a line smaller than this is a design bug (`design.test.ts`);
   * scripts like Parisienne thin to hairlines long before body sizes.
   */
  minSize: number;
  /**
   * The face a line is set in instead when this one cannot draw every
   * letter of it. Gochi Hand has no Polish or Czech accents; a caption
   * reading "Kraków" is set in the theme's body face rather than printed
   * with a letter missing.
   */
  fallback?: FaceId;
};

/** Helvetica on screen, Arimo — drawn to Helvetica's widths — in the PDF. */
const HELVETICA = 'Helvetica, Arial, "Liberation Sans", sans-serif';

/** The `next/font/local` variable `app/layout.tsx` declares for a theme face. */
function local(id: string): string {
  return `var(--font-book-${id})`;
}

export const FACES: Record<FaceId, FaceSpec> = {
  hand: { file: "hand", css: { family: "var(--font-caveat)", weight: 600 }, minSize: 13 },
  handBold: { file: "handBold", css: { family: "var(--font-caveat)", weight: 700 }, minSize: 13 },
  serif: { file: "serif", css: { family: "var(--font-cover)", weight: 500 }, minSize: 9 },
  serifItalic: {
    file: "serifItalic",
    css: { family: "var(--font-cover)", weight: 500, style: "italic" },
    minSize: 9,
  },
  serifBold: { file: "serifBold", css: { family: "var(--font-cover)", weight: 600 }, minSize: 9 },
  display: { file: "playfair", css: { family: "var(--font-playfair)", weight: 400 }, minSize: 9 },
  displayBold: { file: "playfairBold", css: { family: "var(--font-playfair)", weight: 700 }, minSize: 9 },
  sans: { file: "sans", css: { family: HELVETICA, weight: 400 }, minSize: 6 },
  sansBold: { file: "sansBold", css: { family: HELVETICA, weight: 700 }, minSize: 6 },
  fraunces: { file: "fraunces", css: { family: local("fraunces"), weight: 400, style: "italic" }, minSize: 9 },
  parisienne: { file: "parisienne", css: { family: local("parisienne"), weight: 400 }, minSize: 22 },
  playwrite: { file: "playwrite", css: { family: local("playwrite"), weight: 300 }, minSize: 9.5 },
  lora: { file: "lora", css: { family: local("lora"), weight: 400 }, minSize: 7 },
  loraItalic: { file: "loraItalic", css: { family: local("lora-italic"), weight: 400, style: "italic" }, minSize: 7 },
  pacifico: { file: "pacifico", css: { family: local("pacifico"), weight: 400 }, minSize: 14 },
  alfaSlab: { file: "alfaSlab", css: { family: local("alfa-slab"), weight: 400 }, minSize: 10 },
  gochi: { file: "gochi", css: { family: local("gochi"), weight: 400 }, minSize: 11.5, fallback: "quicksand" },
  quicksand: { file: "quicksand", css: { family: local("quicksand"), weight: 500 }, minSize: 7 },
  quicksandBold: { file: "quicksandBold", css: { family: local("quicksand-bold"), weight: 700 }, minSize: 6.5 },
  courierBold: { file: "courierBold", css: { family: local("courier"), weight: 700 }, minSize: 6.5 },
  youngSerif: { file: "youngSerif", css: { family: local("young-serif"), weight: 400 }, minSize: 9 },
  kaushan: { file: "kaushan", css: { family: local("kaushan"), weight: 400 }, minSize: 13 },
  kalam: { file: "kalam", css: { family: local("kalam"), weight: 400 }, minSize: 10 },
  alegreya: { file: "alegreya", css: { family: local("alegreya"), weight: 400 }, minSize: 7.5 },
  alegreyaItalic: {
    file: "alegreyaItalic",
    css: { family: local("alegreya-italic"), weight: 400, style: "italic" },
    minSize: 7.5,
  },
  alegreyaSC: { file: "alegreyaSC", css: { family: local("alegreya-sc"), weight: 700 }, minSize: 6.5 },
  jost: { file: "jost", css: { family: local("jost"), weight: 400 }, minSize: 6.5 },
  jostMedium: { file: "jostMedium", css: { family: local("jost-medium"), weight: 500 }, minSize: 6 },
  dmSerif: { file: "dmSerif", css: { family: local("dm-serif"), weight: 400 }, minSize: 9 },
  sacramento: { file: "sacramento", css: { family: local("sacramento"), weight: 400 }, minSize: 24 },
  indieFlower: { file: "indieFlower", css: { family: local("indie-flower"), weight: 400 }, minSize: 10.5 },
  sniglet: { file: "sniglet", css: { family: local("sniglet"), weight: 800 }, minSize: 9, fallback: "quicksandBold" },
  cookie: { file: "cookie", css: { family: local("cookie"), weight: 400 }, minSize: 18, fallback: "quicksandBold" },
  mali: { file: "mali", css: { family: local("mali"), weight: 500 }, minSize: 8.5 },
  pinyon: { file: "pinyon", css: { family: local("pinyon"), weight: 400 }, minSize: 20 },
  shrikhand: { file: "shrikhand", css: { family: local("shrikhand"), weight: 400 }, minSize: 10 },
  patrickHand: { file: "patrickHand", css: { family: local("patrick-hand"), weight: 400 }, minSize: 10 },
  alegreyaSans: { file: "alegreyaSans", css: { family: local("alegreya-sans"), weight: 400 }, minSize: 7.5 },
  alegreyaSansItalic: {
    file: "alegreyaSansItalic",
    css: { family: local("alegreya-sans-italic"), weight: 400, style: "italic" },
    minSize: 7.5,
  },
  greatVibes: { file: "greatVibes", css: { family: local("great-vibes"), weight: 400 }, minSize: 20 },
  /* Sweet Dreams */
  fredoka: { file: "fredoka", css: { family: local("fredoka"), weight: 600 }, minSize: 9, fallback: "nunitoHeavy" },
  borel: { file: "borel", css: { family: local("borel"), weight: 400 }, minSize: 18, fallback: "nunitoHeavy" },
  mynerve: { file: "mynerve", css: { family: local("mynerve"), weight: 400 }, minSize: 11 },
  nunito: { file: "nunito", css: { family: local("nunito"), weight: 400 }, minSize: 7 },
  nunitoItalic: { file: "nunitoItalic", css: { family: local("nunito-italic"), weight: 400, style: "italic" }, minSize: 7 },
  nunitoHeavy: { file: "nunitoHeavy", css: { family: local("nunito-heavy"), weight: 800 }, minSize: 6.5 },
  /* Lake Days */
  meriendaBold: { file: "meriendaBold", css: { family: local("merienda-bold"), weight: 700 }, minSize: 9 },
  dancing: { file: "dancing", css: { family: local("dancing"), weight: 600 }, minSize: 12 },
  itim: { file: "itim", css: { family: local("itim"), weight: 400 }, minSize: 10 },
  /* Tropical Getaway */
  yeseva: { file: "yeseva", css: { family: local("yeseva"), weight: 400 }, minSize: 10 },
  grandHotel: { file: "grandHotel", css: { family: local("grand-hotel"), weight: 400 }, minSize: 13 },
  handlee: { file: "handlee", css: { family: local("handlee"), weight: 400 }, minSize: 10.5, fallback: "mulish" },
  mulish: { file: "mulish", css: { family: local("mulish"), weight: 400 }, minSize: 7 },
  mulishItalic: { file: "mulishItalic", css: { family: local("mulish-italic"), weight: 400, style: "italic" }, minSize: 7 },
  /* Road Trip */
  righteous: { file: "righteous", css: { family: local("righteous"), weight: 400 }, minSize: 9 },
  damion: { file: "damion", css: { family: local("damion"), weight: 400 }, minSize: 13 },
  courier: { file: "courier", css: { family: local("courier-regular"), weight: 400 }, minSize: 7.5 },
  courierItalic: { file: "courierItalic", css: { family: local("courier-italic"), weight: 400, style: "italic" }, minSize: 7.5 },
  amatic: { file: "amatic", css: { family: local("amatic"), weight: 700 }, minSize: 12 },
  /* Sweet Treats */
  baloo: { file: "baloo", css: { family: local("baloo"), weight: 800 }, minSize: 9 },
  balooSemi: { file: "balooSemi", css: { family: local("baloo-semi"), weight: 600 }, minSize: 6.5 },
  leckerli: { file: "leckerli", css: { family: local("leckerli"), weight: 400 }, minSize: 13, fallback: "baloo" },
  playpen: { file: "playpen", css: { family: local("playpen"), weight: 500 }, minSize: 9.5 },
  shantell: { file: "shantell", css: { family: local("shantell"), weight: 400 }, minSize: 7.5 },
  shantellItalic: { file: "shantellItalic", css: { family: local("shantell-italic"), weight: 400, style: "italic" }, minSize: 7.5 },
};

/** The `--font-book-*` variables the theme faces are read from on screen. */
export const LOCAL_FACE_VARIABLES = Object.values(FACES)
  .map((face) => /var\((--font-book-[a-z-]+)\)/.exec(face.css.family)?.[1])
  .filter((name): name is string => Boolean(name));

/** Faces whose missing letters are covered by a fallback, so never drop one. */
export function hasFallback(face: FaceId): boolean {
  return Boolean(FACES[face].fallback);
}
