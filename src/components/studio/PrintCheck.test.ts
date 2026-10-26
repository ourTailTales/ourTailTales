import { describe, expect, it } from "vitest";

import { describePages } from "@/components/studio/PrintCheck";

describe("naming the pages the print check found", () => {
  it("reads like a sentence", () => {
    expect(describePages([4])).toBe("page 4");
    expect(describePages([9, 4])).toBe("pages 4 and 9");
    expect(describePages([0, 4, 9, 12])).toBe("the cover and pages 4, 9 and 12");
    expect(describePages([0])).toBe("the cover");
  });

  it("sums up a long list", () => {
    const pages = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(describePages(pages)).toBe("pages 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 and 8 more");
  });
});
