import type {
  BookMeta,
  CoverLayoutId,
  CoverLettering,
  LegacyCoverFontId,
  LegacyCoverLayoutId,
} from "@/types/book";

export const DEFAULT_COVER_LAYOUT: CoverLayoutId = "classic";

/**
 * The cover styles a book can be bound in.
 *
 * A style is a composition — one tilted snapshot, the photograph edge to
 * edge under a paper band, a scattered collage, a framed portrait, a
 * monogram — and the book's theme dresses it: its paper, its type, its
 * flowers, shells or ferns, its tape and its frames. So each style is a
 * different cover in every theme, and none of them a generic look laid over
 * the book. Every one is drawn by the design engine
 * (`lib/book/design/covers`), on screen and in the print file alike.
 *
 * Only `classic` comes with the free preview. The rest are part of what an
 * account opens, and the picker shows them locked rather than hiding them:
 * somebody deciding whether to make an account should be able to see what
 * they would be choosing between.
 */
export type CoverLayoutSpec = {
  id: CoverLayoutId;
  label: string;
  description: string;
  /** How many of the book's photographs it shows. */
  photos: "one" | "several";
  /** Available without an account. */
  free: boolean;
};

export const COVER_LAYOUTS: readonly CoverLayoutSpec[] = [
  {
    id: "classic",
    label: "Classic",
    description: "The theme's own cover: an arch in flowers, a postcard by the sea, a ring of ferns.",
    photos: "one",
    free: true,
  },
  {
    id: "snapshot",
    label: "Snapshot",
    description: "One big polaroid, taped down at a tilt, their name written underneath.",
    photos: "one",
    free: false,
  },
  {
    id: "full-photo",
    label: "Full photo",
    description: "Their photo edge to edge, the name on a torn paper band tucked with flowers.",
    photos: "one",
    free: false,
  },
  {
    id: "collage",
    label: "Collage",
    description: "A few favourites from the chapters, scattered and taped, the name on a label.",
    photos: "several",
    free: false,
  },
  {
    id: "portrait",
    label: "Portrait",
    description: "A tall framed portrait on the theme's paper, the name in its script below.",
    photos: "one",
    free: false,
  },
  {
    id: "monogram",
    label: "Monogram",
    description: "Their initial set large on patterned paper, with a small round photo.",
    photos: "one",
    free: false,
  },
];

const COVER_BY_ID = new Map(COVER_LAYOUTS.map((layout) => [layout.id, layout]));

/**
 * What each retired style is now. The old full-photo covers (a dark
 * vignette, a dark band) become the new full photo, which keeps their
 * photograph and its full bleed; the old framed portrait stays a portrait;
 * the type-only keepsake becomes the monogram, the quiet cover nearest it,
 * which now carries a small photograph too.
 */
export const LEGACY_COVER_LAYOUTS: Record<LegacyCoverLayoutId, CoverLayoutId> = {
  minimal: "full-photo",
  editorial: "full-photo",
  keepsake: "monogram",
};

export function coverLayoutSpec(id: CoverLayoutId): CoverLayoutSpec {
  return COVER_BY_ID.get(id) ?? COVER_BY_ID.get(DEFAULT_COVER_LAYOUT)!;
}

export function isCoverLayoutId(value: unknown): value is CoverLayoutId {
  return typeof value === "string" && COVER_BY_ID.has(value as CoverLayoutId);
}

/**
 * The style a book's cover is drawn in: the one it names, a retired one read
 * as its successor, and anything else — unset, or a value no version of the
 * app wrote — as the classic cover.
 */
export function coverStyleOf(meta: Pick<BookMeta, "coverLayoutId">): CoverLayoutId {
  const stored = meta.coverLayoutId;
  if (isCoverLayoutId(stored)) return stored;
  if (stored && Object.prototype.hasOwnProperty.call(LEGACY_COVER_LAYOUTS, stored)) {
    return LEGACY_COVER_LAYOUTS[stored as LegacyCoverLayoutId];
  }
  return DEFAULT_COVER_LAYOUT;
}

/** Whether this cover is one a signed-out reader can actually have. */
export function coverLayoutUnlocked(id: CoverLayoutId, unlocked: boolean): boolean {
  return unlocked || coverLayoutSpec(id).free;
}

/**
 * The old cover editor's name fonts, as the lettering a theme offers. Its
 * handwriting (Caveat) reads as the theme's script; its serifs and its sans
 * as the theme's display face. Merienda, the font every old cover started
 * in, is left to the style.
 */
const LEGACY_LETTERING: Record<LegacyCoverFontId, CoverLettering | null> = {
  caveat: "script",
  cover: "display",
  playfair: "display",
  sans: "display",
  display: null,
};

/**
 * The lettering the name is set in on the cover: the owner's choice, or —
 * for a book from before the choice existed — what its old font choice
 * becomes, or nothing (the style decides).
 *
 * An old choice is only carried across where it ever showed: on the old
 * editor's styles, and on the clean themes' classic cover, which was one of
 * them. A scrapbook theme's classic cover always lettered the name itself,
 * so the font setting never changed it, and it must not start to now.
 */
export function coverLetteringOf(meta: Pick<BookMeta, "coverLettering" | "coverFontId" | "coverLayoutId" | "themeId">): CoverLettering | null {
  if (meta.coverLettering === "script" || meta.coverLettering === "display") return meta.coverLettering;
  const old = meta.coverFontId;
  if (!old || !Object.prototype.hasOwnProperty.call(LEGACY_LETTERING, old)) return null;
  const shown = (meta.coverLayoutId ?? DEFAULT_COVER_LAYOUT) !== "classic" || meta.themeId === "classic" || meta.themeId === "bold";
  return shown ? LEGACY_LETTERING[old] : null;
}

/** The old cover editor's settings, which nothing draws from any more. */
const LEGACY_FIELDS = ["coverFontId", "coverNameAnchor", "coverNameSize", "coverNameBold", "coverNameUnderline"] as const;

/**
 * An old book's cover settings, brought across: a retired style becomes the
 * style that replaced it, an old font choice the theme's script or display
 * lettering (`coverLetteringOf`), and the old name position, size, bold and
 * underline are let go — today's covers place and size the name for their
 * own composition, and the owner moves or resizes it on the cover itself
 * (`design/overrides.ts`). A book with nothing to bring across is returned
 * as it is.
 */
export function migrateCoverMeta<T extends BookMeta>(meta: T): T {
  const style = coverStyleOf(meta);
  const lettering = coverLetteringOf(meta);
  const stale = LEGACY_FIELDS.some((field) => meta[field] !== undefined) || (meta.coverLayoutId !== undefined && meta.coverLayoutId !== style);
  if (!stale) return meta;
  const next: T = { ...meta };
  for (const field of LEGACY_FIELDS) delete next[field];
  if (meta.coverLayoutId !== undefined) next.coverLayoutId = style;
  if (lettering) next.coverLettering = lettering;
  else delete next.coverLettering;
  return next;
}
