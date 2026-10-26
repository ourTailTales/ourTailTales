import { describe, expect, it } from "vitest";

import { writtenForYou } from "@/components/studio/PageInspector";

describe("what an empty note slot shows the owner", () => {
  it("is the line written for that photograph", () => {
    const page = { caption: "Hat on", notes: [null, "The decorations did not survive."], aiNotes: [false, true] };
    expect(writtenForYou(page, 1)).toBe("The decorations did not survive.");
    expect(writtenForYou(page, 0)).toBe("Hat on");
  });

  it("is never the owner's own words, and nothing when only a date would print", () => {
    const page = { notes: [null, "Our tree, 2009."], aiNotes: [false, false] };
    expect(writtenForYou(page, 1)).toBeNull();
    expect(writtenForYou({}, 0)).toBeNull();
  });
});
