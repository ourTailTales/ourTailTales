import { THEME_IDS, type ThemeId } from "@/types/theme";

/**
 * The themes the photo profile may suggest, and how it is to choose between
 * them. Derived from `THEME_IDS`, so a theme added there is offered to the
 * model, and accepted back from it, without a change here.
 *
 * The suggestion is only ever used for the scrapbook themes (`suggestTheme` in
 * `lib/book/design/theme` applies it only to a decorated one), so these are
 * left out:
 * - the two plain looks, `classic` and `bold`: they are the owner's to choose,
 *   since nothing in a photograph says "no ornament, please";
 * - `forgetmenot`, the look made for remembering: the book already starts
 *   there when the owner says the pet has died, and a gentle face in a living
 *   pet's photographs is no reason to dress their book as a memorial.
 */
const NOT_SUGGESTED: readonly ThemeId[] = ["classic", "bold", "forgetmenot"];

export const SUGGESTED_THEMES: readonly ThemeId[] = THEME_IDS.filter((id) => !NOT_SUGGESTED.includes(id));

/** The theme suggested when nothing in the photographs points anywhere. */
export const FALLBACK_THEME: ThemeId = "garden";

/**
 * When each theme fits, read from the photographs, in the order they are
 * weighed: the first that fits is the suggestion. A theme with no line here
 * (one added since) is still offered, after these, by its name.
 */
const WHEN: Partial<Record<string, string>> = {
  seaside: "water or a beach in more than one of the photographs",
  winter: "snow in more than one of the photographs",
  desert: "desert, sand dunes or cacti in more than one of the photographs",
  woodland: "dense forest or mountain trails in most of the photographs (grass, a park, a garden or a beach is not this)",
  cafe: "mostly city streets, cafés, shops or a town",
  meadow: "mostly open fields, parks or countryside",
};

/** The profile prompt's rule for `suggestedTheme`, built from `SUGGESTED_THEMES`. */
export function suggestedThemeRule(): string {
  const known = Object.keys(WHEN).filter((id) => SUGGESTED_THEMES.includes(id as ThemeId));
  const others = SUGGESTED_THEMES.filter((id) => id !== FALLBACK_THEME && !known.includes(id));
  const lines = [
    ...known.map((id) => `${WHEN[id]} is ${id}`),
    ...others.map((id) => `photographs that plainly call for a "${id}" look are ${id}`),
  ];
  return [
    `exactly one of ${SUGGESTED_THEMES.join(", ")}.`,
    `Take the first that fits: ${lines.join("; ")}.`,
    `Otherwise — a sweet, gentle or cozy animal, or photographs mostly at home or in a garden — ${FALLBACK_THEME}. When nothing in the photographs points anywhere, ${FALLBACK_THEME}.`,
  ].join(" ");
}
