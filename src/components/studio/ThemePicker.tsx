"use client";

import { Check, Sparkles } from "lucide-react";
import { useMemo } from "react";

import { possessive } from "@/components/create/labels";
import { track } from "@/lib/analytics";
import {
  resolveTheme,
  suggestTheme,
  themeOffer,
  THEME_GROUPS,
  THEME_OPTIONS,
  type ThemeOffer,
  type ThemeOption,
} from "@/lib/book/design";
import { SCRAPBOOK_THEMES, isScrapbookTheme } from "@/lib/book/design/designs/registry";
import { artImage, artOf } from "@/lib/book/design/ornaments";
import { useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { BookMeta, Chapter } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * The theme a book is shown in right now: the owner's choice, or the one the
 * book settled on for itself as its cover was first shown.
 */
export function currentThemeId(meta: BookMeta, chapters: Chapter[]): ThemeId {
  return resolveTheme(meta, chapters);
}

/**
 * The book's look, as cards: the one the book chose for this pet first, on
 * its own and saying why, then the rest gathered gently by kind — florals
 * and seasons, places, and the two simple ones. When the chapters, written
 * since, point strongly somewhere else, one line above offers that look
 * (`themeOffer`); the book never moves to it by itself.
 *
 * A theme is a feeling first ("Seaside Summer"), so each card is a name, a
 * line, a little drawing from the theme itself and its colours as dots big
 * enough to read on a phone. Picking one restyles every page at once;
 * nothing moves. Two columns on a phone, more as the room grows; the buy
 * sheet's `compact` version keeps each group to one row that scrolls.
 */
export function ThemePicker({
  meta,
  chapters,
  compact = false,
  heading = true,
}: {
  meta: BookMeta;
  chapters: Chapter[];
  /** One scrolling row per group rather than a grid, for the buy sheet. */
  compact?: boolean;
  heading?: boolean;
}) {
  const setTheme = useOurTailTalesStore((state) => state.setTheme);
  const declineOffer = useOurTailTalesStore((state) => state.declineThemeOffer);
  const current = currentThemeId(meta, chapters);
  // The book's own pick, as it made it; a book saved before picks were kept
  // works one out from its chapters, as it always did.
  const suggestion = useMemo(
    () => (meta.themePick ? meta.themePick : suggestTheme(meta, chapters)),
    [meta, chapters],
  );
  const offer = useMemo(() => themeOffer(meta, chapters), [meta, chapters]);
  const suggested = THEME_OPTIONS.find((option) => option.id === suggestion.id);
  const name = meta.petName.trim();
  const groups = THEME_GROUPS.map((group) => ({
    ...group,
    options: THEME_OPTIONS.filter((option) => option.group === group.id && option.id !== suggestion.id),
  })).filter((group) => group.options.length > 0);

  const choose = (option: Pick<ThemeOption, "id">, from: "picker" | "offer" = "picker") => {
    if (option.id === current) return;
    setTheme(option.id);
    track("theme_changed", { theme: option.id, suggested: option.id === suggestion.id, offered: from === "offer" });
  };

  return (
    <div>
      {heading ? <h2 className="font-display text-lg text-page-ink">The look of the book</h2> : null}
      {offer ? (
        <OfferLine
          offer={offer}
          onTry={() => choose(offer, "offer")}
          onDecline={() => {
            declineOffer(offer.id);
            track("theme_offer_declined", { theme: offer.id });
          }}
        />
      ) : null}
      <div role="radiogroup" aria-label={name ? `The look of ${possessive(name)} book` : "The look of the book"}>
        {suggested ? (
          <section aria-label="Suggested look" className="mt-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-(--ott-rose-deep)">
              <Sparkles aria-hidden className="size-3.5" />
              Suggested for {name || "your pet"}
            </p>
            <ThemeCard
              option={suggested}
              active={suggested.id === current}
              featured
              reason={suggestion.reason}
              onChoose={() => choose(suggested)}
            />
          </section>
        ) : null}
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`theme-group-${group.id}`} className="mt-5">
            <h3 id={`theme-group-${group.id}`} className="text-xs font-semibold uppercase tracking-[0.12em] text-page-ink-soft">
              {group.label}
            </h3>
            <div
              className={
                compact
                  ? // A scrolling row clips anything above it, so the room for
                    // a card's hover lift and its border is padded in.
                    "-mx-1 mt-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-2 pt-1.5"
                  : "mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
              }
            >
              {group.options.map((option) => (
                <ThemeCard
                  key={option.id}
                  option={option}
                  active={option.id === current}
                  compact={compact}
                  onChoose={() => choose(option)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * "Lots of beach days in here, want to try Seaside Summer?" One line, a way
 * to try it and a way to say no; nothing changes until they choose.
 */
function OfferLine({ offer, onTry, onDecline }: { offer: ThemeOffer; onTry: () => void; onDecline: () => void }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-(--ott-blush-wash) px-3.5 py-2.5 text-sm leading-snug text-page-ink">
      <span className="min-w-0 flex-[1_1_14rem]">{offer.line}</span>
      <span className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onTry}
          className="inline-flex min-h-11 items-center rounded-full bg-(--ott-rose) px-4 font-semibold text-white hover:bg-(--ott-rose-deep)"
        >
          Try {offer.name}
        </button>
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex min-h-11 items-center px-2.5 text-page-ink-soft underline decoration-page-line underline-offset-4 hover:text-(--ott-rose-deep)"
        >
          No thanks
        </button>
      </span>
    </p>
  );
}

/** A small drawing from the theme, in its own colours — or, for the simple ones, a line of their type. */
function Motif({ id, size }: { id: ThemeId; size: number }) {
  const image = useMemo(() => {
    if (!isScrapbookTheme(id)) return null;
    const theme = SCRAPBOOK_THEMES[id];
    return artImage(artOf(theme.motif), theme.style.tint, false).url;
  }, [id]);
  const option = THEME_OPTIONS.find((entry) => entry.id === id);
  const paper = option?.swatches[0] ?? "#ffffff";
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-black/5"
      style={{ width: size, height: size, background: paper }}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- an inline SVG document, built here
        <img src={image} alt="" className="h-[82%] w-[82%] object-contain" draggable={false} />
      ) : (
        <span className="font-display text-xl" style={{ color: option?.swatches[1] }}>
          Aa
        </span>
      )}
    </span>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <span aria-hidden className="flex items-center gap-1">
      {colors.map((color, index) => (
        <span
          key={`${index}-${color}`}
          className="size-4 rounded-full border border-black/10 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)]"
          style={{ background: color }}
        />
      ))}
    </span>
  );
}

function ThemeCard({
  option,
  active,
  featured = false,
  compact = false,
  reason,
  onChoose,
}: {
  option: ThemeOption;
  active: boolean;
  featured?: boolean;
  compact?: boolean;
  reason?: string;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={`${option.name}${featured ? ", suggested" : ""}${active ? ", in use" : ""}`}
      onClick={onChoose}
      className={`relative flex min-h-11 snap-start gap-3 rounded-2xl border-2 bg-white text-left transition-all ${
        featured ? "mt-2 w-full items-center p-3" : compact ? "w-56 shrink-0 items-start p-2.5" : "h-full flex-col p-2.5 sm:flex-row sm:items-start"
      } ${
        active
          ? "border-(--ott-rose) shadow-[0_0_0_3px_rgb(244_199_195/0.6)]"
          : featured
            ? "border-(--ott-blush) hover:-translate-y-0.5 hover:border-(--ott-rose)"
            : "border-page-line hover:-translate-y-0.5 hover:border-(--ott-blush)"
      }`}
    >
      <Motif id={option.id} size={featured ? 72 : 48} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`pr-6 font-display leading-tight text-page-ink ${featured ? "text-lg" : "text-base"}`}>{option.name}</span>
        <span className={`mt-0.5 text-sm leading-snug text-page-ink-soft ${featured ? "" : "line-clamp-4"}`}>{option.blurb}</span>
        {reason ? <span className="mt-1 text-sm font-medium leading-snug text-(--ott-rose-deep)">{reason}</span> : null}
        <span className="mt-2">
          <Swatches colors={option.swatches} />
        </span>
      </span>
      {active ? (
        <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-(--ott-rose) text-white shadow-sm">
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
        </span>
      ) : null}
    </button>
  );
}
