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
  for (const narrow of [false, true]) {
    const count = 6;
    const plan = timelineFor(count, narrow);
    const label = narrow ? "on a phone" : "on a laptop";

    it(`starts the book shut and ends it on the back cover, ${label}`, () => {
      expect(valueAt(plan.book, 0)).toBe(0);
      expect(valueAt(plan.book, plan.beats)).toBe(count - 1);
    });

    it(`opens, gathers, closes, turns round shut, then only ever moves forward, ${label}`, () => {
      const [from, to] = plan.gather;
      expect(valueAt(plan.book, from + 0.2)).toBeGreaterThan(0.9);
      expect(valueAt(plan.book, to)).toBe(1);
      expect(valueAt(plan.spin, to)).toBe(0);
      // Shut the whole time it is turning round, until it settles.
      for (let beat = 0; beat <= plan.beats; beat += 0.01) {
        const spin = valueAt(plan.spin, beat);
        if (spin > 0.001 && spin < 0.85) expect(valueAt(plan.book, beat)).toBe(0);
      }
      const reopened = plan.book.findIndex(([, x], i) => i > 4 && x === 1);
      let before = -Infinity;
      for (let beat = plan.book[reopened]![0]; beat <= plan.beats; beat += 0.01) {
        const x = valueAt(plan.book, beat);
        expect(x).toBeGreaterThanOrEqual(before - 1e-9);
        before = x;
      }
    });

    it(`rests on every spread, whole, for the buttons to scroll to, ${label}`, () => {
      expect(plan.rests).toHaveLength(count);
      plan.rests.forEach((beat, s) => {
        expect(valueAt(plan.book, beat)).toBe(s);
      });
    });

    it(`has the book lying back, the light out and the camera in once it is read, ${label}`, () => {
      const reading = plan.rests[1]!;
      expect(valueAt(plan.spin, reading)).toBe(1);
      expect(valueAt(plan.upright, reading)).toBe(0);
      expect(valueAt(plan.glow, reading)).toBe(0);
      expect(valueAt(plan.flare, reading)).toBe(0);
      expect(valueAt(plan.heading, reading)).toBe(0);
      expect(valueAt(plan.reading, reading)).toBe(1);
      expect(valueAt(plan.camera, reading)).toBe(1);
    });
  }

  it("is shorter on a phone", () => {
    expect(timelineFor(6, true).beats).toBeLessThan(timelineFor(6, false).beats);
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
