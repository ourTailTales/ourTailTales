/**
 * How long the words the book writes may run, in characters: as long as
 * every theme's pages hold them whole (`design/no-truncation.test.ts` sets
 * the worst of each in all fifteen).
 *
 * The writer is asked for an introduction of 25 to 40 words and a title of
 * 2 to 5. Words are what it is asked for; characters are what a page has
 * room for — forty long words take a line more than forty short ones — so
 * the guard holds what comes back to these (`lib/story/guard`).
 */

/** The longest introduction kept: forty long words. */
export const MAX_BLURB_LENGTH = 300;

/** The longest chapter title kept: five long words. */
export const MAX_TITLE_LENGTH = 45;
