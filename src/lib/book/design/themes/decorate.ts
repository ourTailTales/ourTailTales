import {
  insidePage,
  ornamentPolygon,
  polygonBounds,
  polygonsTouch,
  type Polygon,
  type Vec,
} from "@/lib/book/design/geometry";
import { artOf, type Tint } from "@/lib/book/design/ornaments/art";
import { between, type OrnamentShape } from "@/lib/book/design/primitives";
import type { KitItem } from "@/lib/book/design/themes/kits";

/**
 * Finds every ornament a place on the page.
 *
 * The rule the whole look rests on: an ornament never covers a photograph
 * (and so never the pet's face) or a word, and anything that is not a
 * flower, a fern or a wave running off the edge keeps inside the
 * decorative margin. The placer is handed the page's photographs and words
 * as outlines, tries each ornament at the sizes it allows in the spots it
 * belongs, and keeps the first that touches nothing — or leaves the
 * ornament out. Tested against the ink's real outline (its convex hull), not
 * a square round it, so a bouquet can tuck into the corner a photograph
 * leaves free.
 */

/** Nothing decorative gets closer to the page edge than this unless it is meant to run off it. */
export const DECOR_EDGE = 0.055;

/** Air kept between an ornament and a photograph or a word. */
export const DECOR_PAD = 0.006;

/** How much of a bleeding ornament must still be on the page for it to be worth printing. */
const MIN_VISIBLE = 0.32;

const CORNERS: readonly Vec[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

export type CornerIndex = 0 | 1 | 2 | 3;

function distanceToPolygon(point: Vec, polygon: Polygon): number {
  let inside = true;
  let best = Infinity;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
    if (cross < 0) inside = false;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(point[0] - (a[0] + dx * t), point[1] - (a[1] + dy * t)));
  }
  // A hull may wind either way; inside is "same side of every edge".
  if (inside) return -best;
  let insideReversed = true;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) insideReversed = false;
  }
  return insideReversed ? -best : best;
}

function visibleShare(polygon: Polygon): number {
  const { minX, minY, maxX, maxY } = polygonBounds(polygon);
  const area = Math.max(1e-9, (maxX - minX) * (maxY - minY));
  const w = Math.max(0, Math.min(1, maxX) - Math.max(0, minX));
  const h = Math.max(0, Math.min(1, maxY) - Math.max(0, minY));
  return (w * h) / area;
}

export class Decorator {
  readonly placed: OrnamentShape[] = [];
  private readonly blocked: Polygon[];

  constructor(
    private readonly random: () => number,
    obstacles: readonly Polygon[],
    private readonly tint: Tint,
  ) {
    this.blocked = [...obstacles];
  }

  /** Keeps everything after this clear of `polygon` too. */
  block(polygon: Polygon | null | undefined): void {
    if (polygon) this.blocked.push(polygon);
  }

  /** Whether an ornament may go here. */
  fits(shape: OrnamentShape, pad = DECOR_PAD): boolean {
    const polygon = ornamentPolygon(shape);
    if (shape.bleed) {
      if (visibleShare(polygon) < MIN_VISIBLE) return false;
    } else if (!insidePage(polygon, DECOR_EDGE)) {
      return false;
    }
    return !this.blocked.some((other) => polygonsTouch(polygon, other, pad));
  }

  /** Places an ornament where the design asked, if it fits; true when it did. */
  add(shape: OrnamentShape, pad = DECOR_PAD): boolean {
    if (!this.fits(shape, pad)) return false;
    this.placed.push(shape);
    this.blocked.push(ornamentPolygon(shape));
    return true;
  }

  /**
   * Places an ornament the design has a spot for, shrinking it toward
   * `minScale` of its size until it fits. Used for the fixed compositions —
   * the bow on a cover's arch, the patch on an opener's print.
   */
  addShrinking(shape: OrnamentShape, minScale = 0.6): boolean {
    for (let scale = 1; scale >= minScale - 1e-9; scale -= 0.1) {
      if (this.add({ ...shape, size: shape.size * scale })) return true;
    }
    return false;
  }

  private shape(item: KitItem, cx: number, cy: number, size: number, rotation: number, flip: boolean, bleed: boolean): OrnamentShape {
    return {
      kind: "ornament",
      art: item.art,
      cx,
      cy,
      size,
      rotation,
      flip,
      tint: this.tint,
      ...(item.sticker ? { sticker: true } : {}),
      ...(bleed ? { bleed: true } : {}),
    };
  }

  private sizes(item: KitItem): number[] {
    const [max, min] = item.size;
    const steps = 6;
    return Array.from({ length: steps }, (_, index) => max - ((max - min) * index) / (steps - 1));
  }

  /** A corner, foot or head item at one of the page's corners. */
  corner(item: KitItem, corner: CornerIndex): boolean {
    const def = artOf(item.art);
    const [x0, y0] = CORNERS[corner]!;
    const inX = x0 === 0 ? 1 : -1;
    const inY = y0 === 0 ? 1 : -1;
    const tilt = item.tilt ?? 25;
    for (const size of this.sizes(item)) {
      const h = (size * def.h) / def.w;
      const attempts: OrnamentShape[] = [];
      if (item.spot === "foot") {
        if (y0 !== 1) return false;
        for (const along of [0.04, 0.09, 0.15, 0.22]) {
          const lean = between(this.random, 0.3, 1) * tilt * -inX;
          attempts.push(this.shape(item, x0 + inX * (along + size * 0.32), 1.012 - h / 2, size, lean, inX < 0, true));
        }
      } else if (item.spot === "head") {
        if (y0 !== 0) return false;
        for (const along of [0.05, 0.1, 0.16]) {
          const lean = 180 + between(this.random, 0.2, 1) * tilt * inX;
          attempts.push(this.shape(item, x0 + inX * (along + size * 0.3), -0.012 + h / 2, size, lean, inX > 0, true));
        }
      } else if (item.spot === "hang") {
        if (y0 !== 0) return false;
        const centres = [0.04, 0.1, 0.18].map((along) => x0 + inX * (along + size * 0.5));
        centres.push(0.5);
        for (const cx of centres) {
          attempts.push(this.shape(item, cx, -0.008 + h / 2, size, between(this.random, -1, 1) * Math.min(tilt, 4), inX < 0, true));
        }
      } else if (item.spot === "band") {
        const top = (item.edge ?? (y0 === 0 ? "top" : "bottom")) === "top";
        attempts.push(this.shape(item, 0.5, top ? -0.012 + h / 2 : 1.012 - h / 2, size, 0, inX < 0, true));
      } else {
        // A corner piece with a sky in it (a moon over clouds) keeps to the
        // top corners and stays the right way up.
        const upright = item.edge !== undefined;
        if (upright && (item.edge === "top") !== (y0 === 0)) return false;
        for (const reach of [0.3, 0.24, 0.17, 0.1]) {
          const rotation = upright
            ? between(this.random, -1, 1) * Math.min(tilt, 12)
            : between(this.random, -25, 25) + (corner === 1 || corner === 2 ? 90 : 0) * (this.random() < 0.5 ? 1 : 0);
          attempts.push(this.shape(item, x0 + inX * size * reach, y0 + inY * h * reach, size, rotation, this.random() < 0.5, true));
        }
      }
      for (const attempt of attempts) {
        if (this.add(attempt)) return true;
      }
    }
    return false;
  }

  /** The free spots on the page, roomiest first, a little shuffled so pages differ. */
  private candidates(): Vec[] {
    const points: { point: Vec; room: number }[] = [];
    const steps = 22;
    for (let i = 0; i <= steps; i += 1) {
      for (let j = 0; j <= steps; j += 1) {
        const x = DECOR_EDGE + 0.02 + ((1 - 2 * DECOR_EDGE - 0.04) * i) / steps;
        const y = DECOR_EDGE + 0.02 + ((1 - 2 * DECOR_EDGE - 0.04) * j) / steps;
        const point: Vec = [x, y];
        let room = Math.min(x - DECOR_EDGE, y - DECOR_EDGE, 1 - DECOR_EDGE - x, 1 - DECOR_EDGE - y);
        for (const polygon of this.blocked) {
          room = Math.min(room, distanceToPolygon(point, polygon));
          if (room <= 0.015) break;
        }
        if (room > 0.018) points.push({ point, room: room + this.random() * 0.012 });
      }
    }
    return points.sort((a, b) => b.room - a.room).map((entry) => entry.point);
  }

  /** A loose item wherever there is room for it; true when it found some. */
  loose(item: KitItem): boolean {
    const tilt = item.tilt ?? 18;
    const candidates = this.candidates().slice(0, 28);
    for (const size of this.sizes(item)) {
      for (const [cx, cy] of candidates) {
        const rotation = between(this.random, -tilt, tilt);
        if (this.add(this.shape(item, cx, cy, size, rotation, this.random() < 0.3 && !item.sticker, false))) return true;
      }
    }
    return false;
  }

  /** Whichever of these fits first, in the order given. */
  firstOf(items: readonly KitItem[], at: (item: KitItem) => boolean): boolean {
    for (const entry of items) {
      if (at(entry)) return true;
    }
    return false;
  }
}

/** A shuffled copy, seeded. */
export function shuffled<T>(random: () => number, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
