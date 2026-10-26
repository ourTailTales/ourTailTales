/**
 * Small hand-drawn florals for the book-making flow's own chrome.
 *
 * Decoration only, never content: every one is `aria-hidden`, has no text in
 * it, and takes its colours from the warm tokens (`warm.module.css`) so a
 * change of palette reaches them too. Drawn as plain paths rather than pulled
 * from an icon set, because an icon set's flowers are diagrams and these are
 * meant to look like somebody doodled them in the margin of the book.
 */

type Props = { className?: string; style?: React.CSSProperties };

/** A five-petal blossom with a butter centre. */
export function Blossom({
  className,
  style,
  petal = "var(--ott-blush)",
}: Props & { petal?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={className} style={style}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse
          key={angle}
          cx="20"
          cy="10.5"
          rx="6.2"
          ry="9"
          fill={petal}
          stroke="var(--ott-rose)"
          strokeOpacity="0.25"
          strokeWidth="0.8"
          transform={`rotate(${angle} 20 20)`}
        />
      ))}
      <circle cx="20" cy="20" r="4.6" fill="var(--ott-butter)" />
      <circle cx="20" cy="20" r="4.6" fill="none" stroke="var(--ott-rose)" strokeOpacity="0.35" strokeWidth="0.8" />
    </svg>
  );
}

/** A leafy sprig, drawn in sage, curving up and to the right. */
export function Sprig({ className, style }: Props) {
  return (
    <svg viewBox="0 0 60 60" aria-hidden className={className} style={style}>
      <path
        d="M8 54 C 18 40, 28 28, 50 8"
        fill="none"
        stroke="var(--ott-sage)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {[
        [16, 42, -30],
        [24, 32, -40],
        [33, 23, -48],
        [42, 15, -55],
      ].map(([x, y, r], index) => (
        <g key={index}>
          <ellipse cx={x} cy={y - 5} rx="3.4" ry="7" fill="var(--ott-sage)" transform={`rotate(${r} ${x} ${y})`} />
          <ellipse
            cx={x + 6}
            cy={y + 1}
            rx="3"
            ry="6.4"
            fill="var(--ott-sage)"
            opacity="0.8"
            transform={`rotate(${r + 80} ${x + 6} ${y + 1})`}
          />
        </g>
      ))}
    </svg>
  );
}

/** A little lavender stem. */
export function Lavender({ className, style }: Props) {
  return (
    <svg viewBox="0 0 30 60" aria-hidden className={className} style={style}>
      <path d="M15 58 C 15 40, 14 24, 15 6" stroke="var(--ott-sage)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {[8, 14, 20, 26, 32].map((y, index) => (
        <g key={y}>
          <ellipse cx="12" cy={y} rx="3" ry="4" fill="var(--ott-lilac)" opacity={0.95 - index * 0.08} />
          <ellipse cx="18" cy={y + 2} rx="3" ry="4" fill="var(--ott-lilac)" opacity={0.9 - index * 0.08} />
        </g>
      ))}
    </svg>
  );
}

/** A tiny heart sticker. */
export function HeartSticker({ className, style }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} style={style}>
      <path
        d="M12 21s-7.5-4.6-9.6-9.2C.8 8.3 3 4.5 6.7 4.5c2.2 0 3.7 1.3 5.3 3.2 1.6-1.9 3.1-3.2 5.3-3.2 3.7 0 5.9 3.8 4.3 7.3C19.5 16.4 12 21 12 21z"
        fill="var(--ott-rose)"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** One petal, for the burst at the reveal. */
export function Petal({ className, style, color }: Props & { color: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={className} style={style}>
      <path d="M10 1 C 16 5, 17 13, 10 19 C 3 13, 4 5, 10 1 Z" fill={color} />
    </svg>
  );
}

/**
 * A corner cluster: a blossom over a sprig, for the corner of a card. Placed
 * by the caller; `flip` mirrors it for the opposite corner.
 */
export function CornerFlorals({ className = "", flip = false }: { className?: string; flip?: boolean }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute block ${className}`}
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <Sprig className="absolute left-0 top-2 size-12" />
      <Blossom className="absolute left-6 top-0 size-7" />
      <Blossom className="absolute left-1 top-8 size-4" petal="var(--ott-peach)" />
    </span>
  );
}
