import type { CSSProperties } from "react";

/**
 * One floral ornament, drawn from the sheet that `<FloralSprite />` puts on
 * the page (see `Florals.tsx` for why it is a sprite).
 *
 * This file is deliberately tiny and separate from the drawing code, so a
 * client component can place flowers without shipping the flower generator
 * to the browser.
 */
export const VIEWBOX = {
  peony: "0 0 100 100",
  "peony-pale": "0 0 100 100",
  "peony-lilac": "0 0 100 100",
  daisy: "0 0 100 100",
  "forget-me-not": "0 0 40 40",
  "forget-me-not-lilac": "0 0 40 40",
  leaf: "0 0 40 100",
  "leaf-green": "0 0 40 100",
  sprig: "0 0 70 180",
  lavender: "0 0 40 160",
  berries: "0 0 50 160",
  butterfly: "0 0 100 100",
  bow: "0 0 200 140",
  heart: "0 0 100 100",
  sparkle: "0 0 100 100",
  "sparkle-rose": "0 0 100 100",
  scallop: "0 0 100 100",
  starfish: "0 0 100 100",
  maple: "0 0 100 100",
  posy: "0 0 400 400",
  "posy-wide": "0 0 400 400",
  garland: "0 0 800 120",
} as const;

export type OrnName = keyof typeof VIEWBOX;

/**
 * Purely decorative, so it is hidden from assistive tech. Size and place it
 * with classes (`absolute w-24 -top-6 …`).
 */
export function Orn({
  name,
  className,
  style,
}: {
  name: OrnName;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={VIEWBOX[name]}
      overflow="visible"
      className={className}
      style={style}
    >
      <use href={`#o-${name}`} />
    </svg>
  );
}
