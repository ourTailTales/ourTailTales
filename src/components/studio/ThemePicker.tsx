"use client";

import { Check, Sparkles } from "lucide-react";
import { useMemo } from "react";

import { possessive } from "@/components/create/labels";
import { track } from "@/lib/analytics";
import { resolveTheme, suggestTheme, THEME_OPTIONS } from "@/lib/book/design";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, Chapter } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * The theme a book is shown in right now: the owner's choice, or the one the
 * book works out for itself from the pet and the places in it.
 */
export function currentThemeId(meta: BookMeta, chapters: Chapter[]): ThemeId {
  return resolveTheme(meta, chapters);
}

/**
 * The book's look, as a row of swatch cards.
 *
 * Replaces the old design picker, which drew the page being edited four times
 * over in four designs — accurate, and unreadable at the size a phone gives
 * it. A theme is a feeling first ("Seaside Summer"), so it is offered as one:
 * a name, a line and its colours, with the one the book suggests for this pet
 * marked, and why. Picking one restyles every page at once; nothing moves.
 */
export function ThemePicker({
  meta,
  chapters,
  compact = false,
  heading = true,
}: {
  meta: BookMeta;
  chapters: Chapter[];
  /** One scrolling row rather than a grid, for the buy sheet and the phone. */
  compact?: boolean;
  heading?: boolean;
}) {
  const setTheme = useOurTailTalesStore((state) => state.setTheme);
  const current = currentThemeId(meta, chapters);
  const suggestion = useMemo(() => suggestTheme(meta, chapters), [meta, chapters]);
  const suggested = THEME_OPTIONS.find((option) => option.id === suggestion.id);
  const name = meta.petName.trim();

  return (
    <div>
      {heading ? (
        <h2 className="font-display text-lg text-page-ink">The look of the book</h2>
      ) : null}
      {suggested ? (
        <p className="mt-1 flex items-start gap-1.5 text-sm leading-5 text-page-ink-soft">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-(--ott-rose)" />
          <span>
            Suggested for {name || "your pet"}:{" "}
            <span className="font-semibold text-page-ink">{suggested.name}</span>
            {suggestion.reason ? ` — ${suggestion.reason}` : ""}
          </span>
        </p>
      ) : null}
      <div
        role="radiogroup"
        aria-label={name ? `The look of ${possessive(name)} book` : "The look of the book"}
        className={
          compact
            ? "-mx-1 mt-3 flex snap-x gap-2.5 overflow-x-auto px-1 pb-2"
            : "mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5"
        }
      >
        {THEME_OPTIONS.map((option) => {
          const active = option.id === current;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (active) return;
                setTheme(option.id);
                track("theme_changed", {
                  theme: option.id,
                  suggested: option.id === suggestion.id,
                });
              }}
              className={`relative flex shrink-0 snap-start flex-col rounded-2xl border-2 bg-white p-2.5 text-left transition-all ${
                compact ? "w-40" : ""
              } ${
                active
                  ? "border-(--ott-rose) shadow-[0_0_0_3px_rgb(244_199_195/0.6)]"
                  : "border-page-line hover:-translate-y-0.5 hover:border-(--ott-blush)"
              }`}
            >
              <span aria-hidden className="flex h-10 overflow-hidden rounded-xl">
                {option.swatches.map((color, index) => (
                  <span key={`${index}-${color}`} className="flex-1" style={{ background: color }} />
                ))}
              </span>
              <span className="mt-2 flex items-center gap-1.5 font-display text-base leading-tight text-page-ink">
                {option.name}
              </span>
              <span className="mt-0.5 text-sm leading-snug text-page-ink-soft">{option.blurb}</span>
              {option.id === suggestion.id ? (
                <span className="mt-1.5 self-start rounded-full bg-(--ott-blush-wash) px-2 py-0.5 text-xs font-semibold text-(--ott-rose-deep)">
                  Suggested
                </span>
              ) : null}
              {active ? (
                <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-(--ott-rose) text-white shadow-sm">
                  <Check aria-hidden className="size-3.5" strokeWidth={3} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
