/**
 * The words the book's look is decided in.
 *
 * Shared by the AI (which reads a personality off the photographs and a scene
 * off each chapter), the designs (which turn a theme and a scene into paper,
 * type and ornaments) and the editor (which lets the owner pick another).
 * Kept apart from all three so none of them owns the vocabulary.
 */

/**
 * A whole book's look.
 *
 * - `garden`: Garden Party, soft florals. The default "pretty" look.
 * - `seaside`: Seaside Summer, for books whose chapters are mostly by water.
 * - `woodland`: Cozy Woodland, for trails, mountains, forests and autumn.
 * - `classic`: Clean Classic, minimal, for owners who want no ornament.
 * - `bold`: Clean Bold, large photographs, also without ornament.
 */
export type ThemeId = "garden" | "seaside" | "woodland" | "classic" | "bold";

/** Where a chapter mostly happened, judged from its photographs and place names. */
export type SceneId =
  | "beach"
  | "lake"
  | "mountains"
  | "forest"
  | "snow"
  | "city"
  | "park"
  | "countryside"
  | "garden"
  | "home"
  | "desert"
  | "mixed";

/** How the pet comes across in their photographs. */
export type Personality =
  | "sweet"
  | "playful"
  | "adventurous"
  | "cozy"
  | "gentle"
  | "goofy"
  | "regal";

/** The AI's read of the pet, returned with the photo profile. */
export type PetVibe = {
  personality: Personality;
  energy: "calm" | "lively";
  /** The theme the model would pick for this pet, before chapter scenes are known. */
  suggestedTheme?: ThemeId;
};

export const THEME_IDS: readonly ThemeId[] = ["garden", "seaside", "woodland", "classic", "bold"];

export const SCENE_IDS: readonly SceneId[] = [
  "beach",
  "lake",
  "mountains",
  "forest",
  "snow",
  "city",
  "park",
  "countryside",
  "garden",
  "home",
  "desert",
  "mixed",
];

export const PERSONALITIES: readonly Personality[] = [
  "sweet",
  "playful",
  "adventurous",
  "cozy",
  "gentle",
  "goofy",
  "regal",
];
