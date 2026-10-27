"use client";

import { memo, useMemo } from "react";

import { labelLines, placeTrail, trailPath } from "@/components/create/buildProgress";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import type { Chapter } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * Where the book goes, as a little dotted trail (`placeTrail`): one stop per
 * place, in chapter order. No tiles, no map service, nothing sent anywhere.
 * A stop is a bud with its year until its chapter is written, then a flower
 * with the name the geocoder gave it. Not drawn at all for an album that
 * never said where it was.
 */
export const PlaceTrailMap = memo(function PlaceTrailMap({
  petName,
  chapters,
  photoMap,
}: {
  petName: string;
  chapters: Chapter[];
  photoMap: Map<string, PhotoAsset>;
}) {
  const trail = useMemo(() => placeTrail(chapters, photoMap), [chapters, photoMap]);
  if (!trail) return null;
  const path = trailPath(trail);
  const named = trail.stops.filter((stop) => stop.label).map((stop) => stop.label!);
  const single = trail.stops.length === 1;

  return (
    <section
      aria-label={`Where ${petName.trim() || "your pet"} has been`}
      className="rounded-3xl border border-(--ott-line) bg-(--ott-paper) px-4 pb-3 pt-4 shadow-[0_16px_40px_-32px_rgb(138_52_73/0.6)]"
    >
      <h2 className="font-display text-lg leading-snug text-(--ott-ink)">
        {single
          ? named[0]
            ? `All around ${named[0]}`
            : `${upperFirst(possessive(petName))} home ground`
          : `Where ${petName.trim() || "they"} went, in order`}
      </h2>
      <svg
        viewBox={`0 0 ${trail.width} ${trail.height}`}
        className="mt-1 block h-auto w-full"
        role="img"
        aria-label={
          named.length > 0
            ? `A little trail through ${named.join(", ")}`
            : `A little trail of ${trail.stops.length} ${trail.stops.length === 1 ? "place" : "places"}, named as each chapter is written`
        }
      >
        {path ? (
          <path
            d={path}
            fill="none"
            stroke="var(--ott-rose)"
            strokeOpacity={0.55}
            strokeWidth={2}
            strokeDasharray="2 6"
            strokeLinecap="round"
          />
        ) : null}
        {trail.stops.map((stop, index) => {
          const lines = stop.label ? labelLines(stop.label) : [];
          return (
            <g key={index}>
              {stop.written ? (
                <g className={styles.tick} style={{ transformOrigin: `${stop.x}px ${stop.y}px` }}>
                  {[0, 72, 144, 216, 288].map((angle) => (
                    <circle
                      key={angle}
                      cx={stop.x + Math.cos(((angle - 90) * Math.PI) / 180) * 6}
                      cy={stop.y + Math.sin(((angle - 90) * Math.PI) / 180) * 6}
                      r={5}
                      fill="var(--ott-blush)"
                    />
                  ))}
                  <circle cx={stop.x} cy={stop.y} r={4} fill="var(--ott-rose)" />
                </g>
              ) : (
                <circle
                  cx={stop.x}
                  cy={stop.y}
                  r={6}
                  fill="var(--ott-paper)"
                  stroke="var(--ott-blush)"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                />
              )}
              <text x={stop.x} y={stop.y + 26} textAnchor="middle" fontSize={11.5} fill="var(--ott-ink)">
                {lines.length > 0 ? (
                  lines.map((line, at) => (
                    <tspan key={at} x={stop.x} dy={at === 0 ? 0 : 13} fontWeight={600}>
                      {line}
                    </tspan>
                  ))
                ) : (
                  <tspan fill="var(--ott-ink-soft)">{stop.chapters.length > 1 ? `Ch. ${stop.chapters[0]}–${stop.chapters.at(-1)}` : `Ch. ${stop.chapters[0]}`}</tspan>
                )}
                {stop.year !== null ? (
                  <tspan x={stop.x} dy={13} fontSize={10.5} fill="var(--ott-ink-soft)">
                    {stop.year}
                  </tspan>
                ) : null}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="text-sm leading-5 text-(--ott-ink-soft)">
        {named.length < trail.stops.length
          ? "Each place gets its name as its chapter is written."
          : `${trail.stops.length} ${trail.stops.length === 1 ? "place" : "places"}, in the order the chapters visit them.`}
      </p>
    </section>
  );
});

function upperFirst(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}
