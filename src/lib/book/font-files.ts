/**
 * The font files the book is set in, as they sit in `public/fonts` (all SIL
 * OFL, each with its licence beside it).
 *
 * Kept apart from `pdf-fonts.ts` so the editor can ask which characters will
 * print (`printable-text.ts`) without pulling in fontkit and pdf-lib, which
 * are only wanted at the moment a PDF is made.
 *
 * Sans is two families on purpose. Arimo is the book's own sans — small
 * tracked labels, the imprint, Modern's body text — because it is drawn to
 * Helvetica's exact advance widths: the page layout measures sans text with
 * Helvetica's metrics (`design/font-metrics.ts`) and the screen sets it in
 * Helvetica, so an embedded Arimo breaks every line where the screen does.
 * Inter is only the cover-name face the cover editor offers as "Inter", which
 * is the site's own body face on screen.
 */
export const FONT_FILES = {
  hand: "Caveat-SemiBold.ttf",
  handBold: "Caveat-Bold.ttf",
  serif: "CormorantGaramond-Medium.ttf",
  serifItalic: "CormorantGaramond-MediumItalic.ttf",
  serifBold: "CormorantGaramond-SemiBold.ttf",
  merienda: "Merienda-Regular.ttf",
  meriendaBold: "Merienda-Bold.ttf",
  playfair: "PlayfairDisplay-Regular.ttf",
  playfairBold: "PlayfairDisplay-Bold.ttf",
  sans: "Arimo-Regular.ttf",
  sansBold: "Arimo-Bold.ttf",
  inter: "Inter-Regular.ttf",
  interBold: "Inter-Bold.ttf",
} as const;

export type FontRoleName = keyof typeof FONT_FILES;
export type FontFile = (typeof FONT_FILES)[FontRoleName];
