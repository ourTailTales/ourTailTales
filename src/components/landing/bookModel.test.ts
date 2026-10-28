import { describe, expect, it } from "vitest";

import {
  BOARD_SIZE,
  bookPose,
  DIM,
  layers,
  leafPoint,
  shutMiddle,
  spineCurves,
  SWEEP,
  turned,
  type Vec3,
} from "@/components/landing/bookModel";
import { timelineFor, valueAt } from "@/components/landing/scrollTimeline";

const COUNT = 6;
const close = (a: Vec3, b: Vec3, digits = 9): void => {
  for (let i = 0; i < 3; i += 1) expect(a[i]).toBeCloseTo(b[i]!, digits);
};
const length = (points: readonly Vec3[]): number =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i]![0], p[2] - points[i]![2]), 0);
/** Every position along the whole scroll story, on a laptop and a phone. */
const positions = (): number[] => {
  const xs = new Set<number>();
  for (const narrow of [false, true]) {
    const plan = timelineFor(COUNT, narrow);
    for (let beat = 0; beat <= plan.beats; beat += 0.01) xs.add(valueAt(plan.book, beat));
  }
  for (let x = 0; x <= COUNT - 1; x += 0.01) xs.add(x);
  return [...xs];
};

describe("the book's hinges", () => {
  it("keeps the spine fixed to both boards' binding edges at every point of the story", () => {
    for (const x of positions()) {
      const pose = bookPose(x, COUNT);
      const lay = layers(pose);
      const { outer, inner } = spineCurves(pose);
      // Back board: the outside and inside of its binding edge.
      close(outer[0]!, turned(pose.right, [0, 0, lay.right.boardOutside]));
      close(inner[0]!, turned(pose.right, [0, 0, lay.right.boardInside]));
      // Front board.
      close(outer[outer.length - 1]!, turned(pose.left, [0, 0, lay.left.boardOutside]));
      close(inner[inner.length - 1]!, turned(pose.left, [0, 0, lay.left.boardInside]));
    }
  });

  it("never stretches or shrinks the spine's cloth, open or shut", () => {
    const shut = spineCurves(bookPose(0, COUNT));
    const outer = length(shut.outer);
    const inner = length(shut.inner);
    for (const x of positions()) {
      const now = spineCurves(bookPose(x, COUNT));
      expect(length(now.outer) / outer).toBeCloseTo(1, 2);
      expect(length(now.inner) / inner).toBeCloseTo(1, 2);
    }
  });

  it("bows the spine out away from the pages, never into the block", () => {
    for (const x of [0, 0.5, 1, 2.5, 4, 4.5, 5]) {
      const pose = bookPose(x, COUNT);
      const { inner, outward } = spineCurves(pose);
      // Measured along the way out, from the gutter: never back in past it.
      for (const p of inner) expect(p[0] * outward[0] + p[2] * outward[2]).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it("pivots each board about the gutter, so its binding edge stays the same distance from it", () => {
    const at = (x: number): number => {
      const pose = bookPose(x, COUNT);
      const p = turned(pose.left, [0, 0, layers(pose).left.boardOutside]);
      return Math.hypot(p[0], p[2]);
    };
    // Through the cover's swing open, the board's binding edge moves only round the gutter.
    for (let x = 0; x <= 1; x += 0.05) expect(at(x)).toBeCloseTo(at(0), 9);
  });
});

describe("the book shut", () => {
  it("lies page on page: the front board on the block, the back board under it", () => {
    const pose = bookPose(0, COUNT);
    expect(pose.left).toBe(0);
    expect(pose.right).toBe(0);
    expect(pose.leftBlock).toBe(0);
    expect(pose.rightBlock).toBeCloseTo(DIM.block);
    const lay = layers(pose);
    // Nothing overlaps: board, block, (leaves), board, from the back up.
    expect(lay.right.boardOutside).toBeLessThan(lay.right.boardInside + 1e-12);
    expect(lay.right.blockTop).toBeLessThan(0);
    expect(lay.left.boardInside).toBeGreaterThan(0);
    const thickness = lay.left.boardOutside - lay.right.boardOutside;
    expect(thickness).toBeCloseTo(DIM.block + 2 * DIM.board + 4 * DIM.leafGap, 9);
  });

  it("has its spine on the right when it is turned round to show its back", () => {
    const pose = bookPose(0, COUNT);
    const { outer } = spineCurves(pose);
    const spine = outer[Math.floor(outer.length / 2)]!;
    const foreEdge = turned(0, [BOARD_SIZE.width, 0, 0]);
    // From the front the spine is on the left...
    expect(spine[0]).toBeLessThan(foreEdge[0]);
    // ...turned half round (about the upright axis), on the right.
    const back = (p: Vec3): number => -p[0];
    expect(back(spine)).toBeGreaterThan(back(foreEdge));
  });

  it("is turned round its own middle", () => {
    const [x, , z] = shutMiddle(COUNT);
    const pose = bookPose(0, COUNT);
    const lay = layers(pose);
    const mid = turned(0, [BOARD_SIZE.width / 2, 0, (lay.left.boardOutside + lay.right.boardOutside) / 2]);
    expect(x).toBeCloseTo(mid[0] + pose.shift);
    expect(z).toBeCloseTo(mid[2]);
  });
});

describe("the book open", () => {
  it("is open at 135 degrees on every spread between the covers", () => {
    for (const x of [1, 2, 3, 4]) {
      const pose = bookPose(x, COUNT);
      // The angle between the halves' page surfaces: one turned `SWEEP` from the other, each tilted up from flat.
      expect(pose.left - pose.right).toBeCloseTo(SWEEP);
      const r = turned(pose.right, [1, 0, 0]);
      const l = turned(pose.left, [1, 0, 0]);
      expect((Math.acos(r[0] * l[0] + r[2] * l[2]) * 180) / Math.PI).toBeCloseTo(135);
    }
  });

  it("bends each leaf between the halves, never through either of them", () => {
    // The furthest any segment of any leaf strays past either half, over the whole story (one
    // assertion, not one per segment: there are a great many).
    let worst = 0;
    for (const lean of [1, -1, 0.3]) {
      for (const x of positions()) {
        const pose = bookPose(x, COUNT, lean);
        for (const leaf of pose.leaves) {
          for (const a of leaf.angles) worst = Math.max(worst, pose.right - a, a - pose.left);
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(1e-9);
  });

  it("shows only the top leaf lying on each half, and the one in the air", () => {
    for (const x of positions()) {
      const pose = bookPose(x, COUNT);
      const air = pose.leaves.filter((l) => l.lift === 0);
      expect(air.length).toBeLessThanOrEqual(1);
      expect(pose.leaves.filter((l) => l.shown && l.lift < 0).length).toBeLessThanOrEqual(1);
      expect(pose.leaves.filter((l) => l.shown && l.lift > 0).length).toBeLessThanOrEqual(1);
    }
  });

  it("lands a turned leaf flat on the left half's pages", () => {
    const pose = bookPose(2, COUNT);
    const leaf = pose.leaves[0]!;
    const edge = leafPoint(leaf.angles, 1, 0);
    // Its edge is the left half's fore-edge: lying on that half, as far out as a page.
    close(turned(0, edge), turned(pose.left, [DIM.page, 0, 0]));
  });
});
