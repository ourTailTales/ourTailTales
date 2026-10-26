import localFont from "next/font/local";

/**
 * The themes' faces on screen: the very files the print file embeds
 * (`public/fonts`, see `lib/book/font-files.ts`), served through `next/font`
 * so they are self-hosted and cached like the site's own.
 *
 * The same files rather than a font service's copies, because a book's line
 * breaks are measured from these files' widths (`design/font-metrics.ts`)
 * and a service's build of "the same" face can differ by enough to move a
 * word to the next line. None is preloaded — they are fetched the first time
 * a page set in them is on screen — and none gets a metric-adjusted
 * fallback, which would only ever be seen for a moment and would set those
 * moments at the wrong width.
 *
 * Each face is exposed as a `--font-book-*` variable on `<html>` (see
 * `app/layout.tsx`), which `design/faces.ts` names.
 */

const bookFraunces = localFont({
  src: "../../../public/fonts/Fraunces-SoftItalic.ttf",
  variable: "--font-book-fraunces",
  weight: "400",
  style: "italic",
  preload: false,
  adjustFontFallback: false,
});

const bookParisienne = localFont({
  src: "../../../public/fonts/Parisienne-Regular.ttf",
  variable: "--font-book-parisienne",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookPlaywrite = localFont({
  src: "../../../public/fonts/PlaywriteUSTrad-Light.ttf",
  variable: "--font-book-playwrite",
  weight: "300",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookLora = localFont({
  src: "../../../public/fonts/Lora-Regular.ttf",
  variable: "--font-book-lora",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookLoraItalic = localFont({
  src: "../../../public/fonts/Lora-Italic.ttf",
  variable: "--font-book-lora-italic",
  weight: "400",
  style: "italic",
  preload: false,
  adjustFontFallback: false,
});

const bookPacifico = localFont({
  src: "../../../public/fonts/Pacifico-Regular.ttf",
  variable: "--font-book-pacifico",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookAlfaSlab = localFont({
  src: "../../../public/fonts/AlfaSlabOne-Regular.ttf",
  variable: "--font-book-alfa-slab",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookGochi = localFont({
  src: "../../../public/fonts/GochiHand-Regular.ttf",
  variable: "--font-book-gochi",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookQuicksand = localFont({
  src: "../../../public/fonts/Quicksand-Medium.ttf",
  variable: "--font-book-quicksand",
  weight: "500",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookQuicksandBold = localFont({
  src: "../../../public/fonts/Quicksand-Bold.ttf",
  variable: "--font-book-quicksand-bold",
  weight: "700",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookCourier = localFont({
  src: "../../../public/fonts/CourierPrime-Bold.ttf",
  variable: "--font-book-courier",
  weight: "700",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookYoungSerif = localFont({
  src: "../../../public/fonts/YoungSerif-Regular.ttf",
  variable: "--font-book-young-serif",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookKaushan = localFont({
  src: "../../../public/fonts/KaushanScript-Regular.ttf",
  variable: "--font-book-kaushan",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookKalam = localFont({
  src: "../../../public/fonts/Kalam-Regular.ttf",
  variable: "--font-book-kalam",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookAlegreya = localFont({
  src: "../../../public/fonts/Alegreya-Regular.ttf",
  variable: "--font-book-alegreya",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookAlegreyaItalic = localFont({
  src: "../../../public/fonts/Alegreya-Italic.ttf",
  variable: "--font-book-alegreya-italic",
  weight: "400",
  style: "italic",
  preload: false,
  adjustFontFallback: false,
});

const bookAlegreyaSc = localFont({
  src: "../../../public/fonts/AlegreyaSansSC-Bold.ttf",
  variable: "--font-book-alegreya-sc",
  weight: "700",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookJost = localFont({
  src: "../../../public/fonts/Jost-Regular.ttf",
  variable: "--font-book-jost",
  weight: "400",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

const bookJostMedium = localFont({
  src: "../../../public/fonts/Jost-Medium.ttf",
  variable: "--font-book-jost-medium",
  weight: "500",
  style: "normal",
  preload: false,
  adjustFontFallback: false,
});

/** Every theme face's variable class, for `<html>`. */
export const bookFontVariables = [
  bookFraunces.variable,
  bookParisienne.variable,
  bookPlaywrite.variable,
  bookLora.variable,
  bookLoraItalic.variable,
  bookPacifico.variable,
  bookAlfaSlab.variable,
  bookGochi.variable,
  bookQuicksand.variable,
  bookQuicksandBold.variable,
  bookCourier.variable,
  bookYoungSerif.variable,
  bookKaushan.variable,
  bookKalam.variable,
  bookAlegreya.variable,
  bookAlegreyaItalic.variable,
  bookAlegreyaSc.variable,
  bookJost.variable,
  bookJostMedium.variable,
].join(" ");
