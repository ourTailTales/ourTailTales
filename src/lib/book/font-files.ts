/**
 * The font files the book is set in, as they sit in `public/fonts` (all SIL
 * OFL, each with its licence beside it).
 *
 * Kept apart from `pdf-fonts.ts` so the editor can ask which characters will
 * print (`printable-text.ts`) without pulling in fontkit and pdf-lib, which
 * are only wanted at the moment a PDF is made.
 *
 * Sans is two families on purpose. Arimo is the book's own sans — small
 * tracked labels, the imprint, Bold's body text — because it is drawn to
 * Helvetica's exact advance widths: the page layout measures sans text with
 * Helvetica's metrics (`design/font-metrics.ts`) and the screen sets it in
 * Helvetica, so an embedded Arimo breaks every line where the screen does.
 * Inter is only the cover-name face the cover editor offers as "Inter", which
 * is the site's own body face on screen.
 *
 * The themes' faces (`design/faces.ts` says which theme sets which) are
 * static instances: a variable font is pinned to the one weight and style the
 * book uses with fontTools' `varLib.instancer`, so the PDF embeds exactly the
 * outlines the screen draws. Lora and Quicksand reserve their names under the
 * OFL, so theirs are the upstream projects' own static files rather than
 * instances made here, and nothing with a Reserved Font Name is subset:
 * Dancing Script, Yeseva One, Grand Hotel, Handlee, Righteous and Leckerli
 * One are the upstream files as published. Faces with no reserved name that
 * came with whole other scripts or axes (Mynerve, Itim, Borel, Baloo 2,
 * Playpen Sans, Shantell Sans) are pinned to one instance and cut to Latin.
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
  /* Garden Party */
  fraunces: "Fraunces-SoftItalic.ttf",
  parisienne: "Parisienne-Regular.ttf",
  playwrite: "PlaywriteUSTrad-Light.ttf",
  lora: "Lora-Regular.ttf",
  loraItalic: "Lora-Italic.ttf",
  /* Seaside Summer */
  pacifico: "Pacifico-Regular.ttf",
  alfaSlab: "AlfaSlabOne-Regular.ttf",
  gochi: "GochiHand-Regular.ttf",
  quicksand: "Quicksand-Medium.ttf",
  quicksandBold: "Quicksand-Bold.ttf",
  courierBold: "CourierPrime-Bold.ttf",
  /* Cozy Woodland */
  youngSerif: "YoungSerif-Regular.ttf",
  kaushan: "KaushanScript-Regular.ttf",
  kalam: "Kalam-Regular.ttf",
  alegreya: "Alegreya-Regular.ttf",
  alegreyaItalic: "Alegreya-Italic.ttf",
  alegreyaSC: "AlegreyaSansSC-Bold.ttf",
  /* Clean Classic */
  jost: "Jost-Regular.ttf",
  jostMedium: "Jost-Medium.ttf",
  /* Wildflower Meadow */
  dmSerif: "DMSerifDisplay-Regular.ttf",
  sacramento: "Sacramento-Regular.ttf",
  indieFlower: "IndieFlower-Regular.ttf",
  /* Cozy Winter */
  sniglet: "Sniglet-ExtraBold.ttf",
  cookie: "Cookie-Regular.ttf",
  mali: "Mali-Medium.ttf",
  /* Café in the City */
  pinyon: "PinyonScript-Regular.ttf",
  /* Desert Bloom */
  shrikhand: "Shrikhand-Regular.ttf",
  patrickHand: "PatrickHand-Regular.ttf",
  alegreyaSans: "AlegreyaSans-Regular.ttf",
  alegreyaSansItalic: "AlegreyaSans-Italic.ttf",
  /* Forget-Me-Not */
  greatVibes: "GreatVibes-Regular.ttf",
  /* Sweet Dreams */
  fredoka: "Fredoka-SemiBold.ttf",
  borel: "Borel-Regular.ttf",
  mynerve: "Mynerve-Regular.ttf",
  nunito: "Nunito-Regular.ttf",
  nunitoItalic: "Nunito-Italic.ttf",
  nunitoHeavy: "Nunito-ExtraBold.ttf",
  /* Lake Days (with Merienda Bold, above) */
  dancing: "DancingScript-SemiBold.ttf",
  itim: "Itim-Regular.ttf",
  /* Tropical Getaway */
  yeseva: "YesevaOne-Regular.ttf",
  grandHotel: "GrandHotel-Regular.ttf",
  handlee: "Handlee-Regular.ttf",
  mulish: "Mulish-Regular.ttf",
  mulishItalic: "Mulish-Italic.ttf",
  /* Road Trip */
  righteous: "Righteous-Regular.ttf",
  damion: "Damion-Regular.ttf",
  courier: "CourierPrime-Regular.ttf",
  courierItalic: "CourierPrime-Italic.ttf",
  amatic: "AmaticSC-Bold.ttf",
  /* Sweet Treats */
  baloo: "Baloo2-ExtraBold.ttf",
  balooSemi: "Baloo2-SemiBold.ttf",
  leckerli: "LeckerliOne-Regular.ttf",
  playpen: "PlaypenSans-Medium.ttf",
  shantell: "ShantellSans-Regular.ttf",
  shantellItalic: "ShantellSans-Italic.ttf",
} as const;

export type FontRoleName = keyof typeof FONT_FILES;
export type FontFile = (typeof FONT_FILES)[FontRoleName];
