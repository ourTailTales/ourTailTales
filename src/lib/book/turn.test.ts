import { describe, expect, it } from "vitest";

import { bookPages, bookSpreads } from "@/lib/book/spreads";
import {
  centerShift,
  cubicBezier,
  curlAngles,
  curlsOf,
  CURL_STRIPS,
  CURL_STRIPS_PAGE,
  dragProgress,
  FLICK_SPEED,
  leafPose,
  MAX_BEHIND,
  nextSegment,
  paperEase,
  releaseCompletes,
  releaseSpeed,
  slotsOf,
  stageOf,
  stripLight,
  stripOffsets,
  turnMs,
  viewAt,
  type Placed,
} from "@/lib/book/turn";
import type { BookPage, PageKind } from "@/types/book";

function book(count: number): BookPage[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    kind: (index === 0 ? "title" : "photos") as PageKind,
    layoutId: null,
    photoIds: [],
    pageNumber: index + 1,
  }));
}

const roles = (placed: Placed[]): string[] => placed.map((entry) => `${entry.leaf.key}:${entry.half}:${entry.role}`);

describe("slotsOf and centerShift", () => {
  const spreads = bookSpreads(book(4));

  it("lays the front board on the right and the back board on the left, centred when closed", () => {
    expect(slotsOf(spreads[0], false)).toMatchObject({ left: null, right: { key: "cover" } });
    expect(slotsOf(spreads.at(-1), false)).toMatchObject({ left: { key: "back-cover" }, right: null });
    expect(centerShift(spreads[0], false)).toBe(-0.25);
    expect(centerShift(spreads.at(-1), false)).toBe(0.25);
    expect(centerShift(spreads[2], false)).toBe(0);
  });

  it("puts every page full width on a phone, never shifted", () => {
    const pages = bookPages(book(4));
    expect(slotsOf(pages[0], true)).toMatchObject({ left: null, right: { key: "cover" } });
    expect(centerShift(pages[0], true)).toBe(0);
  });
});

describe("viewAt", () => {
  it("is lying open on a whole spread and a leaf in the air between them", () => {
    expect(viewAt(2, 5)).toEqual({ kind: "idle", s: 2 });
    expect(viewAt(2.00001, 5)).toEqual({ kind: "idle", s: 2 });
    expect(viewAt(2.4, 5)).toEqual({ kind: "turn", a: 2 });
    expect(viewAt(1.99, 5)).toEqual({ kind: "turn", a: 1 });
    expect(viewAt(9, 5)).toEqual({ kind: "idle", s: 4 });
  });
});

describe("stageOf", () => {
  const spreads = bookSpreads(book(5));

  it("draws the open spread and, hidden, the one either side of it", () => {
    expect(roles(stageOf(spreads, { kind: "idle", s: 2 }, false, true))).toEqual([
      "p2:left:static",
      "p3:right:static",
      "blank-inside-front:left:hidden",
      "p1:right:hidden",
      "p4:left:hidden",
      "p5:right:hidden",
    ]);
    expect(roles(stageOf(spreads, { kind: "idle", s: 2 }, false, false))).toEqual(["p2:left:static", "p3:right:static"]);
  });

  it("turns the right page over to become the next spread's left, drawn over the pages lying flat", () => {
    expect(roles(stageOf(spreads, { kind: "turn", a: 2 }, false, false))).toEqual([
      "p2:left:under",
      "p5:right:under",
      "p4:left:back",
      "p3:right:front",
    ]);
  });

  it("opens the front board onto the inside of the cover and the title page", () => {
    expect(roles(stageOf(spreads, { kind: "turn", a: 0 }, false, false))).toEqual([
      "p1:right:under",
      "blank-inside-front:left:back",
      "cover:right:front",
    ]);
  });

  it("closes onto the back board", () => {
    const last = spreads.length - 2;
    expect(roles(stageOf(spreads, { kind: "turn", a: last }, false, false))).toEqual([
      "p4:left:under",
      "back-cover:left:back",
      "p5:right:front",
    ]);
  });

  it("turns a single page over the next one on a phone", () => {
    const pages = bookPages(book(3));
    expect(roles(stageOf(pages, { kind: "turn", a: 1 }, true, false))).toEqual(["p2:full:under", "p1:full:front"]);
    expect(roles(stageOf(pages, { kind: "idle", s: 0 }, true, true))).toEqual(["cover:full:static", "p1:full:hidden"]);
  });

  it("has the spreads beyond a leaf in the air ready, so the next tap's leaf is drawn before this one lands", () => {
    expect(roles(stageOf(spreads, { kind: "turn", a: 2 }, false, true))).toEqual([
      "blank-inside-front:left:hidden",
      "p1:right:hidden",
      "back-cover:left:hidden",
      "p2:left:under",
      "p5:right:under",
      "p4:left:back",
      "p3:right:front",
    ]);
  });
});

describe("nextSegment: taps that pile up", () => {
  it("turns one leaf at a time toward where the book should be", () => {
    expect(nextSegment(2, 3)).toEqual({ start: 2, goal: 3 });
    expect(nextSegment(2, 5)).toEqual({ start: 2, goal: 3 });
    expect(nextSegment(4, 1)).toEqual({ start: 4, goal: 3 });
    expect(nextSegment(3, 3)).toBeNull();
  });

  it("finishes the leaf in the air first, or brings it back when the reader changes their mind", () => {
    expect(nextSegment(2.3, 4)).toEqual({ start: 2.3, goal: 3 });
    expect(nextSegment(2.3, 2)).toEqual({ start: 2.3, goal: 2 });
    expect(nextSegment(2.7, 0)).toEqual({ start: 2.7, goal: 2 });
  });

  it("jumps a long way ahead to a few leaves short, rather than turning every one", () => {
    expect(nextSegment(0, 20)).toEqual({ start: 20 - MAX_BEHIND, goal: 20 - MAX_BEHIND + 1 });
    expect(nextSegment(20, 1)).toEqual({ start: 1 + MAX_BEHIND, goal: MAX_BEHIND });
  });

  it("plays out a burst of taps cleanly: every leaf lands, the book ends where it was sent, quicker as it catches up", () => {
    let x = 1;
    const target = 6;
    const landed: number[] = [];
    const durations: number[] = [];
    for (let guard = 0; guard < 20; guard += 1) {
      const segment = nextSegment(x, target);
      if (!segment) break;
      durations.push(turnMs(Math.abs(target - segment.start), false) * Math.abs(segment.goal - segment.start));
      x = segment.goal;
      landed.push(x);
    }
    expect(x).toBe(target);
    // Five ahead: jumped to three short, then turned through those.
    expect(landed).toEqual([4, 5, 6]);
    expect(durations[0]).toBeLessThan(durations.at(-1)!);
    expect(durations.at(-1)).toBe(turnMs(1, false));
  });

  it("turns slower from rest than when catching up", () => {
    expect(turnMs(1, false)).toBeGreaterThan(turnMs(2, false));
    expect(turnMs(2, false)).toBeGreaterThan(turnMs(5, false));
    expect(turnMs(1, true)).toBeLessThan(turnMs(1, false));
  });
});

describe("dragProgress", () => {
  it("follows the edge of the leaf to the finger on a spread: halfway is the finger at the spine", () => {
    expect(dragProgress({ single: false, grab: 1, at: 1 })).toBeCloseTo(0);
    expect(dragProgress({ single: false, grab: 1, at: 0 })).toBeCloseTo(0.5);
    expect(dragProgress({ single: false, grab: 1, at: -1 })).toBeCloseTo(1);
    expect(dragProgress({ single: false, grab: 0.9, at: 0.45 })).toBeCloseTo(1 / 3);
  });

  it("counts a grab near the spine as one further out, and never runs past either side", () => {
    expect(dragProgress({ single: false, grab: 0.05, at: 0.35 })).toBeCloseTo(0);
    expect(dragProgress({ single: false, grab: 1, at: -3 })).toBe(1);
    expect(dragProgress({ single: false, grab: 1, at: 2 })).toBe(0);
  });

  it("is the share of the page dragged on a phone", () => {
    expect(dragProgress({ single: true, dx: 0, width: 360 })).toBe(0);
    expect(dragProgress({ single: true, dx: 162, width: 360 })).toBeCloseTo(0.5);
    expect(dragProgress({ single: true, dx: 900, width: 360 })).toBe(1);
    expect(dragProgress({ single: true, dx: -50, width: 360 })).toBe(0);
    expect(dragProgress({ single: true, dx: 50, width: 0 })).toBe(0);
  });
});

describe("releaseCompletes", () => {
  it("completes past halfway and falls back short of it", () => {
    expect(releaseCompletes(0.51, 0)).toEqual({ complete: true, flick: false });
    expect(releaseCompletes(0.49, 0)).toEqual({ complete: false, flick: false });
  });

  it("completes a throw, but not a twitch and not a throw back the other way", () => {
    expect(releaseCompletes(0.2, FLICK_SPEED + 0.1)).toEqual({ complete: true, flick: true });
    expect(releaseCompletes(0.02, FLICK_SPEED * 3)).toEqual({ complete: false, flick: false });
    expect(releaseCompletes(0.8, -FLICK_SPEED - 0.1)).toEqual({ complete: false, flick: false });
  });
});

describe("easing and the leaf's look", () => {
  it("eases from 0 to 1 without leaving that range", () => {
    expect(paperEase(0)).toBe(0);
    expect(paperEase(1)).toBe(1);
    const linear = cubicBezier(0.25, 0.25, 0.75, 0.75);
    expect(linear(0.3)).toBeCloseTo(0.3, 3);
    let before = 0;
    for (let t = 0.05; t <= 1; t += 0.05) {
      const value = paperEase(t);
      expect(value).toBeGreaterThanOrEqual(before);
      expect(value).toBeLessThanOrEqual(1);
      before = value;
    }
  });

  it("turns a spread's leaf all the way over, and a phone page only until it is edge on and gone", () => {
    expect(leafPose(0, false).angle).toBeCloseTo(0);
    expect(leafPose(1, false).angle).toBe(-180);
    expect(leafPose(1, true).angle).toBe(-110);
    expect(leafPose(0, false).castUnder).toBeCloseTo(0);
    expect(leafPose(0.5, false).shine).toBeCloseTo(1);
    expect(leafPose(0.75, false).castLand).toBeGreaterThan(0);
    expect(leafPose(0.25, false).castLand).toBe(0);
  });
});

describe("releaseSpeed", () => {
  it("is how fast the leaf was moving in the last moment before it was let go", () => {
    const samples = [
      { t: 1000, progress: 0.1 },
      { t: 1050, progress: 0.2 },
      { t: 1100, progress: 0.3 },
    ];
    expect(releaseSpeed(samples, 1110)).toBeCloseTo(2);
  });

  it("is nothing when the finger stopped before lifting, so a held drag short of halfway falls back", () => {
    const samples = [
      { t: 1000, progress: 0.05 },
      { t: 1100, progress: 0.25 },
    ];
    expect(releaseSpeed(samples, 1400)).toBe(0);
    expect(releaseCompletes(0.25, releaseSpeed(samples, 1400)).complete).toBe(false);
    expect(releaseSpeed([], 0)).toBe(0);
  });
});

describe("a bending leaf", () => {
  it("is cut into strips that cover the page exactly", () => {
    for (const widths of [CURL_STRIPS, CURL_STRIPS_PAGE]) {
      expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1, 9);
      const offsets = stripOffsets(widths);
      expect(offsets[0]).toBe(0);
      expect(offsets[offsets.length - 1]! + widths[widths.length - 1]!).toBeCloseTo(1, 9);
    }
  });

  it("lies flat at rest on either side", () => {
    for (const lean of [1, -1, 0]) {
      expect(curlAngles(0, CURL_STRIPS, lean).every((angle) => Math.abs(angle) < 1e-9)).toBe(true);
      expect(curlAngles(1, CURL_STRIPS, lean).every((angle) => Math.abs(angle + 180) < 1e-9)).toBe(true);
    }
  });

  it("bends with its edge leading the way it is turned", () => {
    const on = curlAngles(0.4, CURL_STRIPS, 1);
    // Further over from the spine to the edge: every strip turned past the one before.
    on.slice(1).forEach((angle, i) => expect(angle).toBeLessThan(on[i]!));
    const back = curlAngles(0.6, CURL_STRIPS, -1);
    back.slice(1).forEach((angle, i) => expect(angle).toBeGreaterThan(back[i]!));
    // Really bent, not a card: the edge well ahead of the binding.
    expect(on[0]! - on[on.length - 1]!).toBeGreaterThan(40);
  });

  it("never bends back on itself or past the far side", () => {
    for (let p = 0; p <= 1.0001; p += 0.05) {
      for (const lean of [1, 0.3, -0.4, -1]) {
        for (const angle of curlAngles(p, CURL_STRIPS, lean)) {
          expect(angle).toBeLessThanOrEqual(1e-9);
          expect(angle).toBeGreaterThanOrEqual(-180 - 1e-9);
        }
      }
    }
  });

  it("swings a phone page only as far as it is told", () => {
    const angles = curlAngles(1, CURL_STRIPS_PAGE, 1, 168);
    expect(angles.every((angle) => Math.abs(angle + 168) < 1e-9)).toBe(true);
  });

  it("lights each face only while it faces the reader", () => {
    expect(stripLight(0)).toMatchObject({ frontShade: 0 });
    expect(stripLight(-180)).toMatchObject({ backShade: 0 });
    // Edge on: both faces dark.
    expect(stripLight(-90).frontShade).toBeCloseTo(0.5, 5);
    expect(stripLight(-90).backShade).toBeCloseTo(0.45, 5);
    // The glint is where the curve faces the lamp, not lying flat.
    expect(stripLight(-52).shine).toBeGreaterThan(stripLight(-5).shine * 4);
  });

  it("draws the leaf in the air, and the ones either side ready", () => {
    const spreads = bookSpreads(book(6));
    const idle = curlsOf(spreads, { kind: "idle", s: 2 }, { kind: "idle", s: 2 }, false);
    expect(idle).toEqual([
      { a: 2, front: slotsOf(spreads[2], false).right, back: slotsOf(spreads[3], false).left, shown: false },
      { a: 1, front: slotsOf(spreads[1], false).right, back: slotsOf(spreads[2], false).left, shown: false },
    ]);
    // Turning either of them: the same one, shown, so it is never drawn twice.
    const on = curlsOf(spreads, { kind: "turn", a: 2 }, { kind: "idle", s: 2 }, false);
    expect(on.map((curl) => [curl.a, curl.shown])).toEqual([
      [2, true],
      [1, false],
    ]);
    const back = curlsOf(spreads, { kind: "turn", a: 1 }, { kind: "idle", s: 2 }, false);
    expect(back.map((curl) => [curl.a, curl.shown])).toEqual([
      [1, true],
      [2, false],
    ]);
    // At the back cover there is nothing left to turn on, only back.
    const last = spreads.length - 1;
    expect(curlsOf(spreads, { kind: "idle", s: last }, { kind: "idle", s: last }, false).map((curl) => curl.a)).toEqual([last - 1]);
    // Shut on the front cover, only on.
    expect(curlsOf(spreads, { kind: "idle", s: 0 }, { kind: "idle", s: 0 }, false).map((curl) => curl.a)).toEqual([0]);
    // A phone page has plain paper on its back.
    const pages = bookPages(book(4));
    expect(curlsOf(pages, { kind: "idle", s: 1 }, { kind: "idle", s: 1 }, true)[0]).toMatchObject({ a: 1, back: null });
  });
});
