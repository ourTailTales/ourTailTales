import { describe, expect, it } from "vitest";

import { contentWords, distinctTitle, sharedRun, titlesClash } from "@/lib/story/lines";

describe("titles a reader would take for the same title", () => {
  it.each([
    ["Running the Halls", "Running the Halls"],
    ["Running the Halls", "running the halls!"],
    ["Running the Halls", "The Halls, Running"],
    ["Snow and Visitors", "Visitors and Snow"],
    ["The Long Way Round", "Long Way Round"],
  ])("%s / %s clash", (a, b) => {
    expect(titlesClash(a, b)).toBe(true);
  });

  it.each([
    ["Running the Halls", "Running the Halls, Again"],
    ["Snow and Visitors", "Steps and Visitors"],
    ["Summer at the Lake", "Winter at the Lake"],
  ])("%s / %s do not", (a, b) => {
    expect(titlesClash(a, b)).toBe(false);
  });
});

describe("a title made distinct", () => {
  it("owns up to being the second of its kind when it comes later", () => {
    expect(distinctTitle("Running the Halls", ["Running the Halls"], "October 2009")).toBe("Running the Halls, Again");
    expect(
      distinctTitle("Running the Halls", ["Running the Halls", "Running the Halls, Again"], "October 2009"),
    ).toBe("Running the Halls, Once More");
  });

  it("takes its dates when it comes earlier, and is left alone when nothing clashes", () => {
    expect(distinctTitle("Running the Halls", ["Running the Halls"], "March 2009", false)).toBe(
      "Running the Halls, March 2009",
    );
    expect(distinctTitle("Parties and Patrol Cars", ["Running the Halls"], "x")).toBe("Parties and Patrol Cars");
  });

  it("never returns a title already taken, whatever is taken", () => {
    const taken = ["A", "A, Again", "A, Once More", "A, 2010"];
    const title = distinctTitle("A", taken, "2010");
    expect(taken).not.toContain(title);
  });
});

describe("a run of words two lines share", () => {
  it("finds the sentence two chapters both wrote, as written", () => {
    expect(
      sharedRun(
        "Visitors came and went, but the routine stayed the same across the lawn.",
        "Between the halls, visitors came and went, but the routine stayed the same.",
      ),
    ).toBe("Visitors came and went, but the routine stayed the same");
  });

  it("ignores the little words, and lines with less than four in common", () => {
    expect(contentWords("The lawn and the hall")).toEqual(["lawn", "hall"]);
    expect(sharedRun("Snow on the lawn in March", "Snow on the lawn in June")).toBeNull();
  });
});
