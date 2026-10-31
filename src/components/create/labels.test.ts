import { describe, expect, it } from "vitest";

import {
  chapterPileLabel,
  openingLine,
  placeName,
  possessive,
  seasonLabel,
  setAsideLabel,
} from "@/components/create/labels";

const at = (iso: string): number => new Date(iso).getTime();

describe("seasonLabel", () => {
  it("names a single season", () => {
    expect(seasonLabel(at("2021-06-10"), at("2021-08-20"))).toBe("Summer 2021");
  });

  it("counts December towards the winter after it", () => {
    expect(seasonLabel(at("2020-12-20"), at("2021-01-15"))).toBe("Winter 2021");
  });

  it("spans two seasons in one year", () => {
    expect(seasonLabel(at("2021-04-01"), at("2021-07-15"))).toBe("Spring–Summer 2021");
  });

  it("falls back to years for longer stretches", () => {
    expect(seasonLabel(at("2019-03-01"), at("2021-07-15"))).toBe("2019–2021");
  });

  it("says nothing without a date", () => {
    expect(seasonLabel(null, null)).toBe("");
  });
});

describe("chapterPileLabel", () => {
  it("joins the season and the place", () => {
    expect(
      chapterPileLabel({
        startAt: at("2021-07-02"),
        endAt: at("2021-07-30"),
        places: [{ city: "Cannon Beach", region: "Oregon" }],
      }),
    ).toBe("Summer 2021 · Cannon Beach");
  });

  it("shows whichever half is known", () => {
    expect(chapterPileLabel({ startAt: null, endAt: null, places: [{ region: "Oregon" }] })).toBe(
      "Oregon",
    );
    expect(placeName([])).toBe("");
  });
});

describe("openingLine", () => {
  it("takes the first sentence", () => {
    expect(openingLine("She met the sea. Then she barked at it.")).toBe("She met the sea.");
  });

  it("shortens a long sentence at a word", () => {
    const line = openingLine(`${"word ".repeat(40)}end.`, 40);
    expect(line.endsWith("…")).toBe(true);
    expect(line.length).toBeLessThanOrEqual(41);
  });
});

describe("possessive", () => {
  it("adds an apostrophe s, or just an apostrophe after an s", () => {
    expect(possessive("Biscuit")).toBe("Biscuit’s");
    expect(possessive("Charles")).toBe("Charles’");
  });
});

describe("setAsideLabel", () => {
  const photo = (usable: boolean, isDuplicate = false) => ({ usable, isDuplicate });

  it("says nothing when every photograph is going in", () => {
    expect(setAsideLabel([photo(true), photo(true)])).toBeNull();
  });

  it("names what was left out and why", () => {
    expect(setAsideLabel([photo(false), photo(true)])).toBe("1 too small or blurry to print");
    expect(setAsideLabel([photo(true, true), photo(true, true), photo(false), photo(false)])).toBe(
      "2 near-duplicates and 2 too small or blurry to print",
    );
  });
});
