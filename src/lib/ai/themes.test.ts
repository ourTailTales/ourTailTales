import { describe, expect, it } from "vitest";

import { FALLBACK_THEME, SUGGESTED_THEMES, suggestedThemeRule } from "@/lib/ai/themes";
import { isDecorated } from "@/lib/book/design/theme";
import { THEME_IDS } from "@/types/theme";

describe("the themes the photo profile may suggest", () => {
  it("are every scrapbook theme the designs have, less the memorial look", () => {
    // Derived, not listed: a theme added to THEME_IDS is offered without a change here.
    expect(SUGGESTED_THEMES).toEqual(THEME_IDS.filter((id) => isDecorated(id) && id !== "forgetmenot"));
    for (const id of ["garden", "seaside", "woodland", "meadow", "winter", "cafe", "desert"]) {
      expect(SUGGESTED_THEMES).toContain(id);
    }
    for (const id of SUGGESTED_THEMES) expect(THEME_IDS).toContain(id);
    expect(SUGGESTED_THEMES).not.toContain("classic");
    expect(SUGGESTED_THEMES).not.toContain("bold");
    expect(SUGGESTED_THEMES).toContain(FALLBACK_THEME);
  });

  it("each have a line in the rule, by name", () => {
    const rule = suggestedThemeRule();
    expect(rule).toContain(`exactly one of ${SUGGESTED_THEMES.join(", ")}.`);
    for (const id of SUGGESTED_THEMES) expect(rule).toMatch(new RegExp(`\\b${id}\\b`));
    expect(rule).toContain("When nothing in the photographs points anywhere, garden.");
  });
});
