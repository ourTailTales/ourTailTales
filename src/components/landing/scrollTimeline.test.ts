import { describe, expect, it } from "vitest";

import { arc, flightAt, spinAt, timelineFor, valueAt, type Key } from "@/components/landing/scrollTimeline";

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
      expect(spinAt(plan, to)).toBe(0);
      // Shut while it turns from its front past its back; the cover swings open as the spine
      // comes round, and is open as it settles.
      for (let beat = 0; beat <= plan.beats; beat += 0.01) {
        const spin = spinAt(plan, beat);
        if (spin > 0.001 && spin < 0.45) expect(valueAt(plan.book, beat)).toBe(0);
        if (spin > 0.6 && spin < 0.999) expect(valueAt(plan.book, beat)).toBeGreaterThan(0);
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

    it(`reveals the printed cover, shut and standing, before it turns round, ${label}`, () => {
      const from = plan.reveal[1]![0];
      const to = plan.reveal[2]![0];
      for (let beat = from; beat <= to; beat += 0.01) {
        expect(valueAt(plan.book, beat)).toBe(0);
        expect(spinAt(plan, beat)).toBe(0);
        expect(valueAt(plan.heading, beat)).toBe(0);
      }
      expect(valueAt(plan.upright, (from + to) / 2)).toBe(1);
      expect(valueAt(plan.gatherMove, plan.gather[1] + 0.2)).toBe(1);
    });

    it(`has the book lying back, the light out and the camera in once it is read, ${label}`, () => {
      const reading = plan.rests[1]!;
      expect(spinAt(plan, reading)).toBe(1);
      expect(valueAt(plan.upright, reading)).toBe(0);
      expect(valueAt(plan.glow, reading)).toBe(0);
      expect(valueAt(plan.flare, reading)).toBe(0);
      expect(valueAt(plan.heading, reading)).toBe(0);
      expect(valueAt(plan.reading, reading)).toBe(1);
      expect(valueAt(plan.camera, reading)).toBe(1);
      expect(valueAt(plan.zoom, reading)).toBe(1);
    });
  }

  it("has the heading gone before the camera comes in on the book", () => {
    for (const narrow of [false, true]) {
      const plan = timelineFor(6, narrow);
      for (let beat = 0; beat <= plan.beats; beat += 0.01) {
        if (valueAt(plan.camera, beat) > 0.001) expect(valueAt(plan.heading, beat)).toBe(0);
      }
    }
  });

  it("starts its turn round slowly", () => {
    const plan = timelineFor(6, false);
    const from = plan.spin[1]![0];
    const span = plan.spin[2]![0] - from;
    expect(spinAt(plan, from + span * 0.15)).toBeLessThan(0.01);
    expect(spinAt(plan, from + span * 0.5)).toBeCloseTo(0.5);
  });

  it("tips the book toward the reader only once it has settled open, and back before it closes", () => {
    for (const narrow of [false, true]) {
      const plan = timelineFor(6, narrow);
      for (let beat = 0; beat <= plan.beats; beat += 0.01) {
        const pages = valueAt(plan.pages, beat);
        const x = valueAt(plan.book, beat);
        // Never while it turns round, never as the back cover closes.
        if (spinAt(plan, beat) < 0.999) expect(pages).toBe(0);
        if (x > 4.6) expect(pages).toBeLessThan(0.05);
      }
      // All the way in on the first spread's rest, and on every spread after it but the last.
      for (const rest of plan.rests.slice(2, -2)) expect(valueAt(plan.pages, rest)).toBe(1);
    }
  });

  it("brings the decoration in only once the cover is printed, and has it gone as the stage lets go", () => {
    for (const narrow of [false, true]) {
      const plan = timelineFor(6, narrow);
      for (let beat = 0; beat <= plan.beats; beat += 0.01) {
        const backdrop = valueAt(plan.backdrop, beat);
        if (valueAt(plan.reveal, beat) < 0.3) expect(backdrop).toBe(0);
      }
      expect(valueAt(plan.backdrop, plan.beats)).toBe(0);
      expect(valueAt(plan.backdrop, plan.rests[3]!)).toBe(1);
    }
  });

  it("keeps the shut book at the end as big as the open one was read, easing back only as the stage lets go", () => {
    for (const narrow of [false, true]) {
      const plan = timelineFor(6, narrow);
      const shutForGood = plan.rests[plan.rests.length - 1]!;
      expect(valueAt(plan.zoom, shutForGood)).toBeGreaterThanOrEqual(1);
      // Not pulled back at all until it has closed.
      const closed = plan.book.findIndex(([, x]) => x === 5);
      for (let beat = 0; beat < plan.book[closed]![0]; beat += 0.01) expect(valueAt(plan.pullBack, beat)).toBe(0);
    }
  });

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
