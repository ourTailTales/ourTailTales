/**
 * The landing book (`ScrollBook`) as a solid: where every part of the
 * hardcover is for a position along its story. Pure numbers, no three.js, so
 * the hinge geometry can be tested; `bookScene` only puts meshes where this
 * says.
 *
 * Units: a page is 1 wide and 1 tall. The book's frame has its origin on the
 * gutter (the line the pages meet along, which is the axis everything turns
 * about), x to the right, y up, z toward the camera.
 *
 * How a hardcover is built, and how this one moves:
 *
 * - Two halves turn about the gutter. The right half (`right`) is the back
 *   board with the unread pages on it; the left (`left`) is the front board
 *   with the read pages. Each half is described in its own frame, the frame
 *   of a leaf lying on the right: x from the gutter to the fore-edge, the
 *   page surface at z = 0. The right half's block and board lie below it
 *   (z < 0), the left half's above it (z > 0), so when the left half turns
 *   back to angle 0 it lies on the right, page on page: the book shut.
 * - A half, or a leaf, turned by `angle` degrees is that frame rotated about
 *   the gutter: 0 lying on the right, `SWEEP` lying on the left, the open
 *   book's halves each tilted `HALF_TILT` up from flat (a 135 degree V).
 * - The spine is a curved band of cloth from the back board's binding edge
 *   to the front board's, bowed away from the pages. It is built from those
 *   two edges every frame, so it can never come away from either board.
 *
 * Spreads (`x`): 0 shut on the front cover, 1 open on the title spread, one
 * paper leaf turned per spread after that, the last the back cover shut.
 */

/** The book's measures, in page widths. */
export const DIM = {
  /** A page. */
  page: 1,
  /** How far a board stands out past the pages at the head, the foot and the fore-edge. */
  square: 0.012,
  /** A board's thickness. */
  board: 0.014,
  /** The whole block of pages. */
  block: 0.058,
  /** Between a leaf and what it lies on: keeps lying leaves off the block's top, and off each other. */
  leafGap: 0.0012,
} as const;

/** How far each half of the open book is tilted up from flat, in degrees: open at 180 - 2 * 22.5 = 135. */
export const HALF_TILT = 22.5;
/** How far a leaf turns, from lying on the right half to lying on the left, in degrees. */
export const SWEEP = 180 - 2 * HALF_TILT;
/** How many flat segments a paper leaf bends in. */
export const LEAF_SEGMENTS = 24;

const RAD = Math.PI / 180;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

export type Vec3 = readonly [number, number, number];

/** One paper leaf: the angle of each of its segments, gutter to edge, and which half it lies on (if it lies). */
export type LeafPose = {
  /** Which leaf: 1 is the first paper leaf (after the front board). */
  index: number;
  angles: readonly number[];
  /** How far it sits off the half's page surface along its own normal (a lying leaf), or 0 in the air. */
  lift: number;
  /** Whether it is drawn: in the air, or the top leaf lying on a half. Others under it are hidden. */
  shown: boolean;
};

export type BookPose = {
  /** The whole book slid along x so what shows of it is in the middle (a shut book is one page wide). */
  shift: number;
  /** The halves' angles, in degrees (0 lying on the right, `SWEEP` on the left). */
  right: number;
  left: number;
  /** How thick the block of pages is on each half. */
  rightBlock: number;
  leftBlock: number;
  leaves: LeafPose[];
};

/** How many paper leaves a book of `count` spreads has: all but its two boards. */
export function paperLeaves(count: number): number {
  return Math.max(0, count - 3);
}

/**
 * The angle of a bending leaf at `s` along it (0 gutter, 1 edge), `p` of the
 * way over: the edge leads going on, the gutter going back (`lean`, -1 to 1),
 * as `lib/book/turn`'s `curlAngles` bends the flat book's leaf.
 */
export function curlAngle(p: number, s: number, lean: number): number {
  const q = clamp01(p);
  const forward = (1 + Math.max(-1, Math.min(1, lean))) / 2;
  const g = 1.55 - 1.1 * clamp01(s);
  const on = Math.pow(q, g);
  const back = 1 - Math.pow(1 - q, g);
  return SWEEP * (forward * on + (1 - forward) * back);
}

/** Where the book is at position `x` (in spreads), leaves bending as when going `lean` (1 on, -1 back). */
export function bookPose(x: number, count: number, lean = 1): BookPose {
  const last = count - 1;
  const leaves = paperLeaves(count);
  const at = Math.min(Math.max(x, 0), last);
  const frontTurn = clamp01(at);
  const backTurn = clamp01(at - (last - 1));
  const read = leaves > 0 ? clamp01((at - 1) / leaves) : 0;
  const right = SWEEP * backTurn;
  const left = SWEEP * frontTurn;
  const flat = (angle: number): number[] => Array.from({ length: LEAF_SEGMENTS }, () => angle);

  const poses: LeafPose[] = [];
  // The top leaf lying on each half: the first not yet turned, the last turned over.
  let topRight = -1;
  let topLeft = -1;
  for (let i = 1; i <= leaves; i += 1) {
    const p = at - i;
    if (p <= 0 && topRight < 0) topRight = i;
    if (p >= 1) topLeft = i;
  }
  for (let i = 1; i <= leaves; i += 1) {
    const p = at - i;
    if (p > 0 && p < 1) {
      const angles = Array.from({ length: LEAF_SEGMENTS }, (_, j) => curlAngle(p, (j + 0.5) / LEAF_SEGMENTS, lean));
      poses.push({ index: i, angles, lift: 0, shown: true });
    } else if (p <= 0) {
      poses.push({ index: i, angles: flat(right), lift: -DIM.leafGap, shown: i === topRight });
    } else {
      poses.push({ index: i, angles: flat(left), lift: DIM.leafGap, shown: i === topLeft });
    }
  }

  const shift = at < 1 ? -0.5 * (1 - at) : at > last - 1 ? 0.5 * (at - (last - 1)) : 0;
  return {
    shift,
    right,
    left,
    rightBlock: DIM.block * (1 - read),
    leftBlock: DIM.block * read,
    leaves: poses,
  };
}

/** A point given in a half's (or a leaf's) frame, turned `angle` degrees: in the book's frame. */
export function turned(angle: number, local: Vec3): Vec3 {
  // The frame lying on the right is tilted up `HALF_TILT`; a turn carries it on round the gutter.
  const a = -(HALF_TILT + angle) * RAD;
  const [x, y, z] = local;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}

/** How far the parts of each half sit from the page surface (z = 0 in the half's frame). */
export function layers(pose: Pick<BookPose, "rightBlock" | "leftBlock">) {
  const gap = 2 * DIM.leafGap;
  return {
    /** The right half: its block's top and bottom, its board's inside and outside. */
    right: {
      blockTop: -gap,
      blockBottom: -gap - pose.rightBlock,
      boardInside: -gap - pose.rightBlock,
      boardOutside: -gap - pose.rightBlock - DIM.board,
    },
    left: {
      blockTop: gap,
      blockBottom: gap + pose.leftBlock,
      boardInside: gap + pose.leftBlock,
      boardOutside: gap + pose.leftBlock + DIM.board,
    },
  };
}

/** A board's outline in its half's frame: the page grown by the squares, flush at the gutter. */
export const BOARD_SIZE = { width: DIM.page + DIM.square, height: DIM.page + 2 * DIM.square } as const;

/**
 * The spine, as two curves across it (in x and z; it runs the board's height
 * in y): its outside, from the back board's outer binding edge to the front
 * board's, and its inside, from the boards' inner binding edges, both bowed
 * out away from the pages. `n + 1` points each, back board first.
 */
export function spineCurves(pose: BookPose, n = 12): { outer: Vec3[]; inner: Vec3[]; outward: Vec3 } {
  const lay = layers(pose);
  const backOut = turned(pose.right, [0, 0, lay.right.boardOutside]);
  const backIn = turned(pose.right, [0, 0, lay.right.boardInside]);
  const frontOut = turned(pose.left, [0, 0, lay.left.boardOutside]);
  const frontIn = turned(pose.left, [0, 0, lay.left.boardInside]);
  // Away from the pages: against the way the two halves reach from the gutter.
  const dr = turned(pose.right, [1, 0, 0]);
  const dl = turned(pose.left, [1, 0, 0]);
  let ox = -(dr[0] + dl[0]);
  let oz = -(dr[2] + dl[2]);
  const len = Math.hypot(ox, oz);
  if (len < 1e-6) {
    // Lying flat open: away is down, under the pages.
    const n0 = turned(pose.right, [0, 0, -1]);
    ox = n0[0];
    oz = n0[2];
  } else {
    ox /= len;
    oz /= len;
  }
  // Cloth does not stretch: each curve keeps the length it has with the book shut, bowing out
  // further as the boards' binding edges come closer together (a rounded spine, opening).
  const lengths = shutSpineLengths();
  const curve = (a: Vec3, b: Vec3, reach: number): Vec3[] => {
    const cx = (a[0] + b[0]) / 2 + ox * reach;
    const cz = (a[2] + b[2]) / 2 + oz * reach;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const u = 1 - t;
      return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], 0, u * u * a[2] + 2 * u * t * cz + t * t * b[2]] as Vec3;
    });
  };
  const bow = (a: Vec3, b: Vec3, target: number): Vec3[] => {
    let lo = 0;
    let hi = target;
    if (polyLength(curve(a, b, 0)) >= target) return curve(a, b, 0);
    for (let k = 0; k < 30; k += 1) {
      const mid = (lo + hi) / 2;
      if (polyLength(curve(a, b, mid)) < target) lo = mid;
      else hi = mid;
    }
    return curve(a, b, (lo + hi) / 2);
  };
  return { outer: bow(backOut, frontOut, lengths.outer), inner: bow(backIn, frontIn, lengths.inner), outward: [ox, 0, oz] };
}

/** The length of a curve drawn as points (in x and z). */
function polyLength(points: readonly Vec3[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) sum += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![2] - points[i - 1]![2]);
  return sum;
}

/** The length of a bow `span` across, its control point `reach` out from the middle (as `spineCurves` draws it, 12 segments). */
function bowLength(span: number, reach: number): number {
  return polyLength(
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return [2 * (1 - t) * t * (span / 2) + t * t * span, 0, 2 * (1 - t) * t * reach] as Vec3;
    }),
  );
}

let shutLengths: { outer: number; inner: number } | null = null;
/**
 * The spine's outside and inside lengths with the book shut: what they keep
 * as it opens. Shut, it bows out by a third of its width (its outside a
 * little more, round the boards' thickness), as a rounded spine does.
 */
export function shutSpineLengths(): { outer: number; inner: number } {
  if (!shutLengths) {
    const gap = 2 * DIM.leafGap;
    const outerSpan = 2 * gap + DIM.block + 2 * DIM.board;
    const innerSpan = 2 * gap + DIM.block;
    shutLengths = {
      outer: bowLength(outerSpan, 0.3 * outerSpan + DIM.board * 0.6),
      inner: bowLength(innerSpan, 0.3 * innerSpan),
    };
  }
  return shutLengths;
}

/** The point on a leaf at `s` along it (0 gutter, 1 edge), in its half's base frame (before the half tilt). */
export function leafPoint(angles: readonly number[], s: number, lift: number): Vec3 {
  const n = angles.length;
  const step = DIM.page / n;
  let x = 0;
  let z = 0;
  const reach = clamp01(s) * n;
  for (let j = 0; j < n && j < reach; j += 1) {
    const part = Math.min(1, reach - j);
    const a = angles[j]! * RAD;
    x += step * part * Math.cos(a);
    z += step * part * Math.sin(a);
  }
  // Lifted along the normal of the segment it ends on.
  const a = angles[Math.min(n - 1, Math.floor(reach))]! * RAD;
  return [x - lift * Math.sin(a), 0, z + lift * Math.cos(a)];
}

/**
 * The middle of the shut book, in the book's frame (slid as shut): what it
 * is held by and turned round.
 */
export function shutMiddle(count: number): Vec3 {
  const pose = bookPose(0, count);
  const lay = layers(pose);
  const middle = turned(0, [BOARD_SIZE.width / 2, 0, (lay.left.boardOutside + lay.right.boardOutside) / 2]);
  return [middle[0] + pose.shift, 0, middle[2]];
}
