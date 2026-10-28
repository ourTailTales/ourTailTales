import { describe, expect, it } from "vitest";

import { arc, flightAt, timelineFor, valueAt, type Key } from "@/components/landing/scrollTimeline";

describe("valueAt", () => {
  const keys: Key[] = [
    [0, 0],
    [1, 10],
    [2, 10],
    [3, 0],
  ];

  it("holds before the first key and after the last", () => {
    expect(valueAt(keys, -5)).toBe(0);
    expect(valueAt(keys, 9)).toBe(0);
  });

  it("lands exactly on each key", () => {
    expect(valueAt(keys, 1)).toBe(10);
    expect(valueAt(keys, 1.5)).toBe(10);
    expect(valueAt(keys, 2)).toBe(10);
  });

  it("eases between keys, halfway at the middle", () => {
    expect(valueAt(keys, 0.5)).toBeCloseTo(5);
    expect(valueAt(keys, 0.1)).toBeLessThan(1);
  });
});

describe("timelineFor", () => {
  for (const [count, single] of [
    [5, false],
    [7, true],
  ] as const) {
    const plan = timelineFor(count, single);
    const label = single ? "a phone's seven pages" : "a laptop's five spreads";

    it(`starts ${label} open, shuts it, opens it, and ends on the back cover`, () => {
      expect(valueAt(plan.book, 0)).toBe(1);
      const shut = plan.book.find(([, x]) => x === 0);
      expect(shut).toBeDefined();
      expect(valueAt(plan.book, plan.beats)).toBe(count - 1);
    });

    it(`only ever moves ${label} forward after it reopens`, () => {
      const reopened = plan.book.findIndex(([, x], i) => i > 2 && x === 1);
      let before = -Infinity;
      for (let beat = plan.book[reopened]![0]; beat <= plan.beats; beat += 0.01) {
        const x = valueAt(plan.book, beat);
        expect(x).toBeGreaterThanOrEqual(before - 1e-9);
        before = x;
      }
    });

    it(`rests ${label} on every spread, whole, for the buttons to scroll to`, () => {
      expect(plan.rests).toHaveLength(count);
      plan.rests.forEach((beat, s) => {
        expect(valueAt(plan.book, beat)).toBe(s);
      });
    });

    it(`puts out the light before ${label} is read`, () => {
      const reading = plan.rests[1]!;
      expect(valueAt(plan.glow, reading)).toBe(0);
      expect(valueAt(plan.flare, reading)).toBe(0);
      expect(valueAt(plan.heading, reading)).toBe(0);
      expect(valueAt(plan.reading, reading)).toBe(1);
    });

    it(`has everything for ${label} landed before the cover closes`, () => {
      const closing = plan.book[1]![0];
      expect(plan.gather[1]).toBeLessThanOrEqual(closing);
    });
  }

  it("is shorter on a phone, page for page", () => {
    const wide = timelineFor(5, false);
    const narrow = timelineFor(7, true);
    expect(narrow.beats / 7).toBeLessThan(wide.beats / 5);
  });
});

describe("flightAt", () => {
  it("runs from 0 to 1 across its window of the gather", () => {
    expect(flightAt(0, [0, 2], 0.25, 0.5)).toBe(0);
    expect(flightAt(0.5, [0, 2], 0.25, 0.5)).toBe(0);
    expect(flightAt(1, [0, 2], 0.25, 0.5)).toBeCloseTo(0.5);
    expect(flightAt(1.5, [0, 2], 0.25, 0.5)).toBe(1);
    expect(flightAt(3, [0, 2], 0.25, 0.5)).toBe(1);
  });
});

describe("arc", () => {
  it("starts and ends on its ends", () => {
    expect(arc(0, 50, 10, 0)).toBe(0);
    expect(arc(0, 50, 10, 1)).toBe(10);
  });
});
