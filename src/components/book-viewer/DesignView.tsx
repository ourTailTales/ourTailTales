"use client";

import { memo, useId, useMemo, type CSSProperties, type ReactNode } from "react";

import { FACES } from "@/lib/book/design/faces";
import { layoutArc, photoPlacement, printCaption, printOutline } from "@/lib/book/design/geometry";
import { artImage, artOf } from "@/lib/book/design/ornaments";
import { paperTile, tapeTile, tileKey, type Tile } from "@/lib/book/design/patterns";
import {
  DEFAULT_CAPTION_COLOR,
  DOODLE_PATHS,
  DOODLE_STROKE,
  PAGE_PT,
  TAPE_OUTLINE,
  cornerTriangles,
  photoWindow,
  type ArcText,
  type Box,
  type Doodle,
  type FontRole,
  type GradientShape,
  type OrnamentShape,
  type PageDesign,
  type PathShape,
  type Print,
  type Shape,
  type Tape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { faceFor, faceMetrics, layoutTextBlock } from "@/lib/book/design/text";
import { brand } from "@/lib/brand";

/**
 * A `PageDesign`, drawn in the browser: the same primitives, in the same
 * order and from the same geometry the print renderer (`design-pdf.ts`)
 * draws, so the page on screen is the page on paper.
 *
 * Sizes are a share of the container's width (`cqw`), which makes one
 * component right at every size — a 72px filmstrip frame and a 700px editor
 * page are the same markup. Ornaments are `<img>`s of SVG documents built
 * once per drawing and palette (`ornaments/art.ts`), so a filmstrip of sixty
 * pages decodes each bouquet once.
 */

/** Page-space point → a share of the container width. */
export function pt(value: number): string {
  return `${((value / PAGE_PT) * 100).toFixed(4)}cqw`;
}

/** A normalized page coordinate as a share of the page. */
function pct(value: number): string {
  return `${(value * 100).toFixed(4)}%`;
}

/**
 * Ligatures and contextual alternates off, as the PDF embeds them (see
 * `pdf-fonts.ts`): a face that joins letters differently on screen than on
 * paper would set a different line.
 */
const NO_LIGATURES: CSSProperties = {
  fontVariantLigatures: "none",
  fontFeatureSettings: '"liga" 0, "clig" 0, "calt" 0',
  fontKerning: "none",
};

/** The CSS for a face, from the one table the PDF reads too. */
export function faceStyle(font: FontRole): CSSProperties {
  const css = FACES[font].css;
  return {
    fontFamily: css.family,
    fontWeight: css.weight,
    ...(css.style ? { fontStyle: css.style } : {}),
    ...NO_LIGATURES,
  };
}

function boxStyle(box: Box, rotation = 0, flip = false): CSSProperties {
  const transforms = [rotation ? `rotate(${rotation}deg)` : "", flip ? "scaleX(-1)" : ""].filter(Boolean);
  return {
    left: pct(box.cx - box.w / 2),
    top: pct(box.cy - box.h / 2),
    width: pct(box.w),
    height: pct(box.h),
    transform: transforms.length ? transforms.join(" ") : undefined,
  };
}

/** The same two-layer lift the PDF draws, as a real blur here. */
const PRINT_SHADOW = `0 ${pt(1.8)} ${pt(6)} rgb(37 42 58 / 0.16), 0 ${pt(0.6)} ${pt(1.5)} rgb(37 42 58 / 0.12)`;

/**
 * An id for an SVG definition: unique to its content, so two pages rendered
 * apart (in two React roots, or as static markup) that happen to share a
 * React id can never pick up each other's clip or pattern.
 */
function defId(prefix: string, reactId: string, content: string): string {
  let hash = 2166136261;
  for (let index = 0; index < content.length; index += 1) {
    hash ^= content.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}${reactId.replace(/[^a-zA-Z0-9]/g, "")}${(hash >>> 0).toString(36)}`;
}

/** The offset copies the PDF lays under shaped pieces, in SVG's y-down frame. */
const OFFSET_SHADOWS: readonly [number, number, number][] = [
  [1.6, 3, 0.05],
  [0.8, 1.6, 0.09],
];

export type PhotoSource = (print: Print) => string | null;

/** Draws a whole page design. `photoUrl` says what image each print shows; null draws the placeholder field. */
export const DesignView = memo(function DesignView({
  design,
  photoUrl,
}: {
  design: PageDesign;
  photoUrl: PhotoSource;
}) {
  return (
    <div className="absolute inset-0" style={{ background: design.paper }}>
      {design.under.map((shape, index) => (
        <ShapeView key={`under-${index}`} shape={shape} />
      ))}

      {design.prints.map((print, index) => (
        // Keyed by position, not by photo: a page turning to a different
        // photo swaps `src` on an element already showing something,
        // instead of rebuilding it from a blank start (a white flash).
        <PrintView key={`print-${index}`} print={print} url={photoUrl(print)} />
      ))}
      {design.prints.flatMap((print, index) => [
        ...print.tapes.map((tape, tapeIndex) => <TapeView key={`tape-${index}-${tapeIndex}`} tape={tape} />),
        print.corners ? <CornersView key={`corners-${index}`} print={print} /> : null,
      ])}

      {design.over.map((shape, index) => (
        <ShapeView key={`over-${index}`} shape={shape} />
      ))}

      {design.doodles.map((doodle, index) => (
        <DoodleView key={`doodle-${index}`} doodle={doodle} />
      ))}

      {design.texts.map((block, index) => (
        <TextBlockView key={`text-${index}`} block={block} />
      ))}
      {design.arcs && design.arcs.length > 0 ? <ArcsView arcs={design.arcs} /> : null}
    </div>
  );
});

/* --------------------------------- shapes --------------------------------- */

function ShapeView({ shape }: { shape: Shape }) {
  switch (shape.kind) {
    case "rect":
      return (
        <div
          aria-hidden
          className="absolute"
          style={{
            ...boxStyle(shape, shape.rotation),
            background: shape.fill,
            opacity: shape.fill ? (shape.opacity ?? 1) : undefined,
            boxShadow: shape.shadow ? PRINT_SHADOW : undefined,
            outline: shape.stroke
              ? `${pt(shape.stroke.width)} solid color-mix(in srgb, ${shape.stroke.color} ${(shape.stroke.opacity ?? 1) * 100}%, transparent)`
              : undefined,
            outlineOffset: shape.stroke ? pt(-shape.stroke.width / 2) : undefined,
          }}
        />
      );
    case "circle":
      return (
        <div
          aria-hidden
          className="absolute rounded-full"
          style={{
            left: pct(shape.cx - shape.r),
            top: pct(shape.cy - shape.r),
            width: pct(shape.r * 2),
            height: pct(shape.r * 2),
            background: shape.fill
              ? `color-mix(in srgb, ${shape.fill} ${(shape.opacity ?? 1) * 100}%, transparent)`
              : undefined,
            boxShadow: shape.shadow ? `${pt(0.8)} ${pt(1.4)} ${pt(2)} rgb(37 42 58 / 0.15)` : undefined,
            border: shape.stroke
              ? `${pt(shape.stroke.width)} ${shape.stroke.dash ? "dashed" : "solid"} color-mix(in srgb, ${shape.stroke.color} ${(shape.stroke.opacity ?? 1) * 100}%, transparent)`
              : undefined,
            boxSizing: "border-box",
          }}
        />
      );
    case "line": {
      const x = shape.x1;
      const y = shape.y1;
      const length = Math.hypot(shape.x2 - x, shape.y2 - y);
      const angle = (Math.atan2(shape.y2 - y, shape.x2 - x) * 180) / Math.PI;
      return (
        <div
          aria-hidden
          className="absolute origin-left"
          style={{
            left: pct(x),
            top: `calc(${pct(y)} - ${pt(shape.width / 2)})`,
            width: pct(length),
            height: pt(shape.width),
            background: shape.color,
            opacity: shape.opacity ?? 1,
            transform: angle ? `rotate(${angle}deg)` : undefined,
          }}
        />
      );
    }
    case "tape":
      return <TapeView tape={shape} />;
    case "path":
      return <PathView shape={shape} />;
    case "gradient":
      return <GradientView shape={shape} />;
    case "ornament":
      return <OrnamentView shape={shape} />;
  }
}

/** A tile as an SVG `<pattern>`, starting at the box's corner as the PDF's sheet does. */
function PatternDef({ id, tile, alpha = 1 }: { id: string; tile: Tile; alpha?: number }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={tile.w} height={tile.h}>
      {tile.shapes.map((shape, index) => (
        <path key={index} d={shape.d} fill={shape.fill} fillOpacity={(shape.op ?? 1) * alpha} />
      ))}
    </pattern>
  );
}

function PathView({ shape }: { shape: PathShape }) {
  const reactId = useId();
  const w = shape.w * PAGE_PT;
  const h = shape.h * PAGE_PT;
  const tile = shape.pattern ? paperTile(shape.pattern) : null;
  const patternId = tile ? defId("p", reactId, `${tileKey(tile)}${shape.d}`) : "";
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="absolute overflow-visible"
      style={boxStyle(shape, shape.rotation)}
    >
      {tile ? (
        <defs>
          <PatternDef id={patternId} tile={tile} />
        </defs>
      ) : null}
      {shape.shadow
        ? OFFSET_SHADOWS.map(([dx, dy, alpha]) => (
            <path key={`${dx}`} d={shape.d} transform={`translate(${dx} ${dy})`} fill={brand.colors.ink} fillOpacity={alpha} />
          ))
        : null}
      {shape.fill ? <path d={shape.d} fill={shape.fill} fillOpacity={shape.opacity ?? 1} /> : null}
      {tile ? <path d={shape.d} fill={`url(#${patternId})`} /> : null}
      {shape.stroke ? (
        <path
          d={shape.d}
          fill="none"
          stroke={shape.stroke.color}
          strokeWidth={shape.stroke.width}
          strokeOpacity={shape.stroke.opacity ?? 1}
          strokeDasharray={shape.stroke.dash ? `${shape.stroke.dash[0]} ${shape.stroke.dash[1]}` : undefined}
          strokeLinecap={shape.stroke.dash ? "round" : "butt"}
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}

function GradientView({ shape }: { shape: GradientShape }) {
  return (
    <div
      aria-hidden
      className="absolute"
      style={{
        left: pct(shape.x),
        top: pct(shape.y),
        width: pct(shape.w),
        height: pct(shape.h),
        background: `linear-gradient(to bottom, ${shape.from}, ${shape.to})`,
      }}
    />
  );
}

/**
 * An ornament: its art box placed and turned exactly as the PDF places its
 * form, and inside it the drawing's image, which covers its ink (often past
 * the box).
 */
const OrnamentView = memo(function OrnamentView({ shape }: { shape: OrnamentShape }) {
  const def = artOf(shape.art);
  const image = artImage(def, shape.tint, Boolean(shape.sticker));
  const height = (shape.size * def.h) / def.w;
  return (
    <div
      aria-hidden
      className="absolute"
      style={{
        ...boxStyle({ cx: shape.cx, cy: shape.cy, w: shape.size, h: height }, shape.rotation, shape.flip),
        opacity: shape.opacity,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an inline SVG document, built here */}
      <img
        src={image.url}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{
          left: `${((image.box.x / def.w) * 100).toFixed(4)}%`,
          top: `${((image.box.y / def.h) * 100).toFixed(4)}%`,
          width: `${((image.box.w / def.w) * 100).toFixed(4)}%`,
          height: `${((image.box.h / def.h) * 100).toFixed(4)}%`,
        }}
      />
    </div>
  );
});

/* --------------------------------- prints --------------------------------- */

function PrintView({ print, url }: { print: Print; url: string | null }) {
  const shaped = print.shape && print.shape !== "rect";
  return (
    <div
      className="absolute"
      style={{
        ...boxStyle(print, print.rotation),
        background: !shaped && (print.side > 0 || print.bottom > 0) ? print.border : undefined,
        boxShadow: !shaped && print.shadow ? PRINT_SHADOW : undefined,
      }}
    >
      {shaped ? <ShapedPhoto print={print} url={url} /> : <RectPhoto print={print} url={url} />}
      <PrintCaption print={print} />
    </div>
  );
}

function RectPhoto({ print, url }: { print: Print; url: string | null }) {
  const window = photoWindow(print);
  const inner = {
    left: pct(window.x / print.w),
    top: pct(window.y / print.h),
    width: pct(window.w / print.w),
    height: pct(window.h / print.h),
  };
  const placed = photoPlacement(print);
  return (
    <>
      {url && placed.whole ? (
        // The whole photograph, slid to keep its subject in the window — as the PDF draws it.
        <div className="absolute overflow-hidden" style={inner}>
          {/* eslint-disable-next-line @next/next/no-img-element -- object-URL of a file the customer just picked */}
          <img
            src={url}
            alt=""
            draggable={false}
            className="absolute max-w-none"
            style={{
              left: pct((placed.x - window.x) / window.w),
              top: pct((placed.y - window.y) / window.h),
              width: pct(placed.w / window.w),
              height: pct(placed.h / window.h),
            }}
          />
        </div>
      ) : url ? (
        // eslint-disable-next-line @next/next/no-img-element -- object-URL of a file the customer just picked
        <img src={url} alt="" draggable={false} className="absolute object-cover" style={inner} />
      ) : (
        <div className="absolute bg-memory-blue/60" style={inner} />
      )}
      {print.keyline ? (
        <div
          aria-hidden
          className="absolute"
          style={{
            ...inner,
            boxShadow: `inset 0 0 0 ${pt(print.keyline.width)} color-mix(in srgb, ${print.keyline.color} ${print.keyline.opacity * 100}%, transparent)`,
          }}
        />
      ) : null}
    </>
  );
}

/** A rounded, oval or arched print, drawn as the PDF draws it: outline, then the photograph clipped to its window. */
function ShapedPhoto({ print, url }: { print: Print; url: string | null }) {
  const reactId = useId();
  const w = print.w * PAGE_PT;
  const h = print.h * PAGE_PT;
  const window = photoWindow(print);
  const placed = photoPlacement(print);
  const outer = printOutline(print, "outer");
  const inner = printOutline(print, "window");
  const clipId = defId("w", reactId, `${inner}${url ?? ""}`);
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
      <defs>
        <clipPath id={clipId}>
          <path d={inner} />
        </clipPath>
      </defs>
      {print.shadow
        ? OFFSET_SHADOWS.map(([dx, dy, alpha]) => (
            <path key={`${dx}`} d={outer} transform={`translate(${dx} ${dy})`} fill={brand.colors.ink} fillOpacity={alpha} />
          ))
        : null}
      {print.side > 0 || print.bottom > 0 ? <path d={outer} fill={print.border} /> : null}
      <g clipPath={`url(#${clipId})`}>
        {url ? (
          <image
            href={url}
            x={placed.x * PAGE_PT}
            y={placed.y * PAGE_PT}
            width={placed.w * PAGE_PT}
            height={placed.h * PAGE_PT}
            preserveAspectRatio={placed.whole ? "none" : "xMidYMid slice"}
          />
        ) : (
          <rect x={window.x * PAGE_PT} y={window.y * PAGE_PT} width={window.w * PAGE_PT} height={window.h * PAGE_PT} fill={brand.colors.memoryBlue} fillOpacity={0.6} />
        )}
      </g>
      {print.keyline ? (
        <path d={inner} fill="none" stroke={print.keyline.color} strokeOpacity={print.keyline.opacity} strokeWidth={print.keyline.width} />
      ) : null}
    </svg>
  );
}

function PrintCaption({ print }: { print: Print }) {
  const caption = printCaption(print);
  if (!caption) return null;
  const metrics = faceMetrics(caption.font);
  const h = print.h * PAGE_PT;
  const baseline = h - caption.baselineFromBottom;
  return (
    <p
      className="absolute inset-x-0 whitespace-nowrap text-center"
      style={{
        ...faceStyle(caption.font),
        top: pt(baseline - metrics.ascent * caption.size),
        height: pt((metrics.ascent + metrics.descent) * caption.size),
        lineHeight: pt((metrics.ascent + metrics.descent) * caption.size),
        color: print.captionColor ?? DEFAULT_CAPTION_COLOR,
        opacity: 0.85,
        fontSize: pt(caption.size),
      }}
    >
      {caption.text}
    </p>
  );
}

function CornersView({ print }: { print: Print }) {
  const corners = print.corners!;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${print.w} ${print.h}`}
      preserveAspectRatio="none"
      className="absolute overflow-visible"
      style={boxStyle(print, print.rotation)}
    >
      {cornerTriangles(print).map((triangle, index) => (
        <polygon
          key={index}
          points={triangle.map(([x, y]) => `${x},${y}`).join(" ")}
          fill={corners.color}
          fillOpacity={corners.opacity}
        />
      ))}
    </svg>
  );
}

const TAPE_CLIP = `polygon(${TAPE_OUTLINE.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(", ")})`;

function TapeView({ tape }: { tape: Tape }) {
  const reactId = useId();
  const tile = tape.pattern ? tapeTile(tape.pattern.id, tape.pattern.ink) : null;
  const w = tape.w * PAGE_PT;
  const h = tape.h * PAGE_PT;
  const tileId = tile ? defId("t", reactId, `${tileKey(tile)}${w}x${h}`) : "";
  return (
    <>
      <div
        aria-hidden
        className="absolute"
        style={{ ...boxStyle(tape, tape.rotation), background: tape.color, opacity: tape.opacity, clipPath: TAPE_CLIP }}
      />
      {tile ? (
        // Its own layer, each shape as translucent as the PDF draws it,
        // rather than the whole inside the tape's opacity — so the two
        // composite alike where the shapes cross.
        <svg
          aria-hidden
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          className="absolute"
          style={{ ...boxStyle(tape, tape.rotation), clipPath: TAPE_CLIP }}
        >
          <defs>
            <PatternDef id={tileId} tile={tile} alpha={tape.opacity * 0.8} />
          </defs>
          <rect width={w} height={h} fill={`url(#${tileId})`} />
        </svg>
      ) : null}
    </>
  );
}

function DoodleView({ doodle }: { doodle: Doodle }) {
  const { d, fill: filledByDefault } = DOODLE_PATHS[doodle.kind];
  const filled = doodle.fill ?? filledByDefault;
  // A filled doodle with an outline is a sticker: the edge is drawn around
  // the shape, which is what lifts it off the page.
  const stroke = doodle.outline ?? (filled ? null : doodle.color);
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="absolute overflow-visible"
      style={{
        ...boxStyle({ cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size }, doodle.rotation),
        filter: doodle.outline ? `drop-shadow(0 ${pt(0.5)} ${pt(1.2)} rgb(37 42 58 / 0.22))` : undefined,
      }}
    >
      <path
        d={d}
        fill={filled ? doodle.color : "none"}
        fillOpacity={filled ? (doodle.outline ? 1 : 0.85) : undefined}
        stroke={stroke ?? "none"}
        strokeOpacity={doodle.outline ? 1 : 0.9}
        strokeWidth={doodle.outline ? DOODLE_STROKE * 1.6 : DOODLE_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        paintOrder={doodle.outline ? "stroke" : undefined}
      />
    </svg>
  );
}

/* --------------------------------- words --------------------------------- */

/**
 * The lines `layoutTextBlock` laid out, each placed on its own baseline. The
 * browser never wraps book text itself — that is what keeps a line break on
 * screen where it falls in print.
 */
function TextBlockView({ block }: { block: TextBlock }) {
  const laid = useMemo(() => layoutTextBlock(block), [block]);
  if (laid.lines.length === 0) return null;

  return (
    <div
      className="absolute"
      style={{
        left: pt(laid.left),
        top: pt(laid.top),
        width: pt(laid.width),
        height: pt(laid.height),
        transform: laid.rotation ? `rotate(${laid.rotation}deg)` : undefined,
      }}
    >
      {laid.rules.map((rule, index) => (
        <div
          key={`rule-${index}`}
          aria-hidden
          className="absolute"
          style={{
            left: pt(rule.x1),
            width: pt(rule.x2 - rule.x1),
            top: pt(rule.y - 0.25),
            height: pt(0.5),
            background: rule.color,
            opacity: rule.opacity,
          }}
        />
      ))}
      {laid.pills.map((pill, index) => (
        <div
          key={`pill-${index}`}
          aria-hidden
          className="absolute rounded-full"
          style={{
            left: pt(pill.cx - pill.w / 2),
            top: pt(pill.cy - pill.h / 2),
            width: pt(pill.w),
            height: pt(pill.h),
            border: `${pt(1)} solid color-mix(in srgb, ${pill.color} ${pill.opacity * 100}%, transparent)`,
          }}
        />
      ))}
      {laid.lines.flatMap((line, index) => {
        const metrics = faceMetrics(line.font);
        const content = (metrics.ascent + metrics.descent) * line.size;
        const base: CSSProperties = {
          ...faceStyle(line.font),
          left: pt(line.left),
          width: pt(line.width),
          top: pt(line.baseline - metrics.ascent * line.size),
          height: pt(content),
          fontSize: pt(line.size),
          lineHeight: pt(content),
          letterSpacing: line.tracking ? pt(line.tracking) : undefined,
          // Letter-spacing trails the last letter too; give it back so
          // tracked capitals centre where the PDF centres them.
          textIndent: line.tracking && line.align === "center" ? pt(line.tracking) : undefined,
          textAlign: line.align,
        };
        const layers: ReactNode[] = [];
        if (line.shadow) {
          layers.push(
            <p
              key={`line-${index}-shadow`}
              aria-hidden
              className="absolute whitespace-pre"
              style={{
                ...base,
                color: line.shadow.color,
                transform: `translate(${pt(line.shadow.dx)}, ${pt(line.shadow.dy)})`,
                ...(line.outline ? { WebkitTextStroke: `${pt(line.outline.width)} ${line.shadow.color}`, paintOrder: "stroke fill" } : {}),
              }}
            >
              {line.text}
            </p>,
          );
        }
        layers.push(
          <p
            key={`line-${index}`}
            className="absolute whitespace-pre"
            style={{
              ...base,
              color: line.color,
              opacity: line.opacity,
              ...(line.outline ? { WebkitTextStroke: `${pt(line.outline.width)} ${line.outline.color}`, paintOrder: "stroke fill" } : {}),
            }}
          >
            {line.text}
          </p>,
        );
        return layers;
      })}
    </div>
  );
}

/** Words round circles, a letter at a time, as `layoutArc` places them for the PDF. */
function ArcsView({ arcs }: { arcs: ArcText[] }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${PAGE_PT} ${PAGE_PT}`} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      {arcs.flatMap((arc, arcIndex) => {
        const font = faceFor(arc.font, arc.text);
        const css = FACES[font].css;
        return layoutArc(arc).map((glyph, index) =>
          glyph.char.trim() ? (
            <text
              key={`${arcIndex}-${index}`}
              x={glyph.x}
              y={glyph.y}
              transform={glyph.rotation ? `rotate(${glyph.rotation} ${glyph.x} ${glyph.y})` : undefined}
              fontSize={arc.size}
              fill={arc.color}
              fillOpacity={arc.opacity ?? 1}
              style={{ fontFamily: css.family, fontWeight: css.weight, fontStyle: css.style, ...NO_LIGATURES }}
            >
              {glyph.char}
            </text>
          ) : null,
        );
      })}
    </svg>
  );
}
