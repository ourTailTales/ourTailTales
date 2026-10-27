import { CAFE } from "@/lib/book/design/ornaments/cafe";
import { DESERT } from "@/lib/book/design/ornaments/desert";
import { DREAMS } from "@/lib/book/design/ornaments/dreams";
import { EXTRAS } from "@/lib/book/design/ornaments/extras";
import { FORGETMENOT } from "@/lib/book/design/ornaments/forgetmenot";
import { GARDEN, WREATHS } from "@/lib/book/design/ornaments/garden";
import { LAKE } from "@/lib/book/design/ornaments/lake";
import { MEADOW } from "@/lib/book/design/ornaments/meadow";
import { ROADTRIP } from "@/lib/book/design/ornaments/roadtrip";
import { SEA } from "@/lib/book/design/ornaments/sea";
import { TREATS } from "@/lib/book/design/ornaments/treats";
import { TROPICAL } from "@/lib/book/design/ornaments/tropical";
import { WINTER } from "@/lib/book/design/ornaments/winter";
import { WOOD } from "@/lib/book/design/ornaments/wood";

/**
 * The ornament library, by name.
 *
 * Every drawing a theme places is listed here; `art.ts` builds each one the
 * first time a page asks for it, and both renderers draw it from that one
 * build — as an `<img>` of an SVG on screen, as a reusable form XObject in
 * the PDF.
 */
export const ORN = { ...GARDEN, ...WREATHS, ...SEA, ...WOOD, ...EXTRAS, ...MEADOW, ...WINTER, ...CAFE, ...DESERT, ...FORGETMENOT, ...DREAMS, ...LAKE, ...TROPICAL, ...ROADTRIP, ...TREATS } as const;

export type OrnamentName = keyof typeof ORN;

export {
  artImage,
  artOf,
  inkOf,
  layersFor,
  paintOf,
  tintKey,
  type ArtDef,
  type ArtLayer,
  type Tint,
  type TintRole,
} from "@/lib/book/design/ornaments/art";
