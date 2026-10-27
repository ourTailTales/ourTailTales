import { closingLineOf, fittedWords, fromPt, heroOf, imprintTexts, isEmptyNote, lineAt, nameLines, pageNotes } from "@/lib/book/design/common";

import {
  between,
  walk,
  emptyDesign,
  type DesignContext,
  type PageDesign,
  type Print,
  type PrintShape,
  type Shape,
} from "@/lib/book/design/primitives";

import { photoBackground } from "@/lib/book/design/themes/backgrounds";

import { shuffled, type CornerIndex } from "@/lib/book/design/themes/decorate";

import { kitFor } from "@/lib/book/design/themes/kits";

import {
  backingPapers,
  dateInHand,
  captionLabel,
  captionLabelHeight,
  noteCard,
  ornament,
  postmark,
  slotPrint,
  themedPrint,
} from "@/lib/book/design/themes/pieces";

import { type DecoratedThemeId, type ThemeStyle } from "@/lib/book/design/themes/styles";

import {
  Sheet,
  bookScene,
  decoratePage,
  placeFacts,
  settingFor,
  type Setting,
} from "@/lib/book/design/designs/sheet";

import { scrapbookTheme } from "@/lib/book/design/designs/registry";

import { insidePage, textPolygon } from "@/lib/book/design/geometry";
import { isCaptionLayout, isPhotoLayout, layoutRegions } from "@/lib/book/layouts";


import { coverLetteringOf } from "@/lib/book/coverLayouts";
import { brand } from "@/lib/brand";

import type { BookPage, Chapter, PhotoLayoutId, Slot } from "@/types/book";


/**
 * The scrapbook themes — Garden Party, Seaside Summer, Cozy Woodland,
 * Wildflower Meadow, Cozy Winter, Café in the City, Desert Bloom and
 * Forget-Me-Not — as one page builder with eight looks. Each one's title
 * page, openers and closing page are in a file of their own
 * (`designs/garden.ts` and its neighbours, gathered in `designs/registry.ts`);
 * this is the photo pages, the imprint and the back cover they share.
 *
 * What they share is how a scrapbook page is put together: prints with a
 * cream border, a polaroid's deep foot where there is room for a date,
 * tilted and taped down over patterned paper; a card for the owner's words;
 * ornaments tucked into the corners and gaps the photographs leave. What
 * differs is everything you see: the paper, the type, the tape, the flowers
 * or shells or ferns, the badge that names a chapter's place, and how the
 * title page, the chapter openers and the closing page are composed — each
 * after its theme mockup.
 *
 * Every chapter brings its own place and season into the book's theme: a
 * beach chapter of a garden book has shells in its wreath and on its pages,
 * an autumn chapter acorns and falling leaves, all in the theme's colours.
 * A memorial book (the pet is no longer here) is gentler throughout:
 * forget-me-nots and small white flowers instead of peonies, fewer
 * ornaments, and no stickers on the pages.
 */

/* ------------------------------ photo pages ------------------------------ */

const FRAME: Slot = { x: 0.085, y: 0.085, w: 0.83, h: 0.83 };
const GRID = { gutter: 0.026, feature: 0.62, lead: 0.56, noteShare: 0.36, noteGap: 0.03 };

/**
 * The photographs' frame, drawn back from the page's flower corner — the
 * corner the bouquet, the shells or the ferns will fill — so the corner the
 * ornaments need is left to them rather than fought over.
 */
function frameFor(corner: CornerIndex, room: number): Slot {
  const left = corner === 0 || corner === 2;
  const top = corner === 0 || corner === 1;
  return {
    x: FRAME.x + (left ? room : 0),
    y: FRAME.y + (top ? room * 0.85 : 0),
    w: FRAME.w - room,
    h: FRAME.h - room * 0.85,
  };
}

/**
 * Which corner a page's ornaments gather in, walked page by page so the
 * next page's sit somewhere else: round all four for the themes whose
 * flowers hang from any corner, mostly along the foot for the ones whose
 * grass, ferns and cacti grow up from it.
 */
const CORNER_WALK: Record<"any" | "foot", readonly CornerIndex[]> = {
  any: [0, 3, 1, 2],
  foot: [2, 3, 0, 3, 2, 1],
};


/** The tape a page's prints are held with, walked page by page. */
const TAPE_WALK = ["top", "corners", "diagonal", "top"] as const;

/**
 * The outline each photograph on a page is cut to. A page of one or two
 * takes the next shape along in the theme's list; a busier page cuts its
 * big photograph to one of the theme's hero shapes and keeps the rest
 * plain (or softly rounded), so a page never looks like a sampler.
 */
function shapesFor(style: ThemeStyle, layoutId: PhotoLayoutId, count: number, turn: number, memorial: boolean): (PrintShape | undefined)[] {
  const { single, pair, hero } = style.frames;
  // A heart is for one photograph a book, at most a few: only every
  // seventh page that would draw one keeps it, and never a memorial's.
  const singles = single.filter((shape) => shape !== "heart" || (!memorial && turn % 7 === 3));
  if (count === 1) return [singles[walk(turn, singles.length, 3)]];
  if (count === 2) {
    const shape = pair[walk(turn, pair.length, 5)];
    return [shape, shape];
  }
  const rest: PrintShape = turn % 3 === 1 ? "rounded" : "rect";
  const big = layoutId === "one-large-two-small" || layoutId === "one-large-three-small" || layoutId === "three-editorial";
  if (!big) return Array.from({ length: count }, () => rest);
  return [hero[walk(turn, hero.length, 7)], ...Array.from({ length: count - 1 }, () => rest)];
}

function photoPage(page: BookPage, context: DesignContext, setting: Setting, dateLabelled = false): PageDesign {
  const { style, random, turn } = setting;
  const sheet = new Sheet(style.colors.paper);
  const background = photoBackground(setting.theme.backgrounds, { style, random, turn, scene: setting.scene, season: setting.season, memorial: setting.memorial });
  sheet.design.under.push(...background.shapes);
  if (!isPhotoLayout(page.layoutId) || page.photoIds.length === 0) return sheet.design;
  const layoutId = page.layoutId as PhotoLayoutId;
  // Bouquets and shells hang from any corner; grass and ferns grow from the foot.
  const corners = CORNER_WALK[setting.theme.growsUp ? "foot" : "any"];
  const corner = corners[turn % corners.length]!;
  let frame = frameFor(corner, setting.memorial ? 0.035 : 0.055);
  const away = { x: corner === 0 || corner === 2 ? 1 : -1, y: corner === 0 || corner === 1 ? 1 : -1 };
  const captioned = isCaptionLayout(layoutId);
  // A page of photographs alone still prints the line written for it: on a
  // label along the edge away from the flowers, the photographs drawn back
  // to leave it room.
  // A page with no line and no room for its date in hand is laid again with
  // the date on a label of its own (`dateLabelled`).
  const dateLabel = (page.photoIds[0] ? context.captionOf(page.photoIds[0]) : null) ?? context.chapter?.dateLabel ?? null;
  const written = captioned ? null : page.caption?.replace(/\s+/g, " ").trim() || (dateLabelled ? dateLabel : null);
  const band = written
    ? { edge: away.y > 0 ? ("bottom" as const) : ("top" as const), at: away.y > 0 ? frame.y + frame.h : frame.y, x: frame.x, w: frame.w }
    : null;
  let room = { top: FRAME.y, bottom: FRAME.y + FRAME.h };
  if (written && band) {
    const taken = captionLabelHeight(written, dateLabel, style, band.w) + 0.022;
    frame = band.edge === "bottom" ? { ...frame, h: frame.h - taken } : { ...frame, y: frame.y + taken, h: frame.h - taken };
    room = band.edge === "bottom" ? { top: FRAME.y, bottom: band.at - taken } : { top: band.at + taken, bottom: FRAME.y + FRAME.h };
  }
  /** The window a lone print may take, and where it sits: as before, or drawn back from the caption. */
  const lone = (window: [number, number], cy: number): { window: [number, number]; cy: number } =>
    written ? { window: [window[0], Math.min(window[1], room.bottom - room.top - 0.13)], cy: (room.top + room.bottom) / 2 } : { window, cy };
  const polaroid = !captioned && page.photoIds.length <= 2;
  const photoId = page.photoIds[0];
  const shapes = shapesFor(style, layoutId, page.photoIds.length, turn, setting.memorial);
  const tape = TAPE_WALK[turn % TAPE_WALK.length];

  let prints: Print[];
  if (layoutId === "full-bleed") {
    const at = lone([0.68, 0.64], 0.48 + away.y * 0.02);
    prints = [
      themedPrint({
        photoId,
        context,
        style,
        random,
        cx: 0.5 + away.x * 0.035 + between(random, -0.01, 0.01),
        cy: at.cy,
        window: at.window,
        rotation: (random() < 0.5 ? -1 : 1) * between(random, 1, 2.4),
        polaroid: true,
        shape: shapes[0],
        tape,
        fit: true,
      }),
    ];
  } else if (layoutId === "single-framed") {
    const left = away.x > 0 ? false : true;
    const at = lone([0.56, 0.52], 0.46 + away.y * 0.02);
    prints = [
      themedPrint({
        photoId,
        context,
        style,
        random,
        cx: left ? 0.44 : 0.56,
        cy: at.cy,
        window: at.window,
        rotation: (left ? -1 : 1) * between(random, 2, 3.2),
        polaroid: true,
        tape: tape === "top" ? "corners" : tape,
        shape: shapes[0],
        fit: true,
      }),
    ];
  } else {
    const regions = layoutRegions(layoutId, frame, GRID);
    prints = page.photoIds.flatMap((id, index) => {
      const slot = regions.photos[index];
      return slot ? [slotPrint({ slot, photoId: id, context, style, random, index, polaroid, shape: shapes[index], tape: index === 0 ? tape : undefined })] : [];
    });
  }

  // A sheet of patterned paper behind the prints on most pages, not all: a
  // page already printed on a strip or a pattern does without.
  if (turn % 3 !== 2 && !/strip|torn|ditsy|gingham|kraft|ticking|fair-isle|plaid|tiles|stripe|pinstripe|linen|knit|dots/.test(background.name)) {
    sheet.design.under.push(...backingPapers(prints, style, random));
  } else if (turn % 2 === 0) {
    sheet.design.under.push(...backingPapers(prints.slice(0, 1), style, random));
  }
  for (const print of prints) sheet.print(print);

  if (captioned) {
    const regions = layoutRegions(layoutId, frame, GRID);
    const facts = context.chapter ? placeFacts(context.chapter) : null;
    pageNotes(page, context).forEach((note, index) => {
      const slot = regions.texts[index];
      if (!slot || isEmptyNote(note)) return;
      sheet.piece(noteCard({ slot, note, context, style, random, index, place: facts?.name ?? null }));
    });
  } else if (written && band) {
    const dated = dateLabelled || prints.some((print) => print.caption);
    sheet.piece(captionLabel({ caption: written, date: dated ? null : dateLabel, style, random, ...band }));
  } else if (!prints.some((print) => print.caption)) {
    const date = dateInHand({ label: dateLabel, style, random, occupied: sheet.blocks });
    if (dateLabel && !date.texts) return photoPage(page, context, settingFor(setting.theme, page, context), true);
    sheet.piece(date);
  }

  decoratePage(sheet, setting, { corner });
  return sheet.design;
}

/* ------------------------------ the imprint ------------------------------ */

function imprintPage(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.text(...imprintTexts(context, { font: style.fonts.body, size: 9, color: style.colors.inkSoft }));
  const decorator = sheet.decorator(random, style);
  const [art, size] = setting.theme.imprint(memorial);
  decorator.addShrinking(ornament(art, { cx: 0.5, cy: 0.66, size }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ the theme ------------------------------ */

/** One page of a scrapbook-theme book. */
export function designScrapbookPage(id: DecoratedThemeId, page: BookPage, context: DesignContext): PageDesign {
  const theme = scrapbookTheme(id);
  const setting = settingFor(theme, page, context);
  switch (page.kind) {
    case "title":
      return theme.pages.title({ ...context, meta: { ...context.meta, coverPhotoId: heroOf(page) ?? context.meta.coverPhotoId } }, setting);
    case "chapter-opener":
      if (!context.chapter) return emptyDesign(setting.style.colors.paper);
      return theme.pages.opener(page, context, setting);
    case "closing":
      return theme.pages.closing(page, context, setting);
    case "imprint":
      return imprintPage(context, setting);
    default:
      return photoPage(page, context, setting);
  }
}

/** The front cover of a scrapbook-theme book: its title composition, round the cover photograph. */
export function designScrapbookCover(id: DecoratedThemeId, context: DesignContext): PageDesign {
  const theme = scrapbookTheme(id);
  const page: BookPage = { id: "cover", kind: "title", pageNumber: 0, layoutId: null, photoIds: [] };
  const setting = settingFor(theme, page, context);
  const lettering = coverLetteringOf(context.meta);
  return theme.pages.title(context, lettering ? { ...setting, lettering: setting.style.fonts[lettering] } : setting);
}

/** Every place the book's chapters happened, once each, with the years it was visited. */
export function placesVisited(chapters: readonly Chapter[]): { name: string; region: string | null; years: string }[] {
  const seen = new Map<string, { name: string; region: string | null; years: Set<number> }>();
  for (const chapter of [...chapters].sort((a, b) => a.index - b.index)) {
    const facts = placeFacts(chapter);
    if (!facts.name) continue;
    const key = facts.name.toLowerCase();
    const entry = seen.get(key) ?? { name: facts.name, region: facts.region, years: new Set<number>() };
    for (const at of [chapter.startAt, chapter.endAt]) {
      if (at) {
        const year = new Date(at).getUTCFullYear();
        if (Number.isFinite(year)) entry.years.add(year);
      }
    }
    seen.set(key, entry);
  }
  return [...seen.values()].map((entry) => {
    const years = [...entry.years].sort();
    const label = years.length === 0 ? "" : years.length === 1 ? String(years[0]) : `${years[0]}–${String(years[years.length - 1]).slice(-2)}`;
    return { name: entry.name, region: entry.region, years: label };
  });
}

/**
 * The back cover: the places they've been, as a collage of postmarks — each
 * place's name round the top, its region round the bottom, the years it was
 * visited in the middle — with the book's closing line and the colophon.
 */
export function designScrapbookBack(
  id: DecoratedThemeId,
  context: DesignContext,
  /**
   * What the back is printed on, when the cover's style asks for the same
   * ground as its front (`design/covers`): the shapes, given the theme's
   * style. The theme's own back paper otherwise.
   */
  ground?: (style: ThemeStyle, random: () => number) => Shape[],
): PageDesign {
  const theme = scrapbookTheme(id);
  const page: BookPage = { id: "back-cover", kind: "closing", pageNumber: 0, layoutId: null, photoIds: [] };
  const setting = settingFor(theme, page, context);
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(...(ground ?? theme.back.paper)(style, random));

  const places = placesVisited(context.chapters ?? []).slice(0, 9);
  const name = context.meta.petName.trim();
  if (places.length > 0) {
    // A long name takes the heading onto two lines: the first above, or —
    // where a tall script would reach the trim — the second below, the
    // postmarks stepping down for it.
    let heading = nameLines({
        baseline: 0.17,
        x: 0.1,
        oneLine: 18,
        paragraph: {
          text: name ? `Places ${name} has been` : "Places we've been",
          font: theme.back.scriptHeading ? style.fonts.script : style.fonts.display,
          size: theme.back.scriptHeading ? 40 : 30,
          color: style.colors.title,
          align: "center",
        },
      });
    let lower = 0;
    const polygon = textPolygon(heading);
    if (heading.paragraphs[0]?.maxLines === 2 && polygon && !insidePage(polygon, 0.5 / 8.5 + 0.005)) {
      lower = fromPt(heading.paragraphs[0].leading!);
      heading = { ...heading, y: heading.y + lower };
    }
    sheet.text(heading);
    // A loose grid of postmarks, each a little turned, rows offset like
    // stamps struck by different hands.
    const columns = places.length <= 4 ? 2 : 3;
    const rows = Math.ceil(places.length / columns);
    const r = columns === 2 ? 0.105 : rows >= 3 ? 0.08 : 0.088;
    const top = 0.27 + lower + r;
    // The lowest ring (the middle column sits 0.02 lower) ends above the closing line.
    const gapY = Math.min(r * 2.35, (0.775 - r - top) / Math.max(1, rows - 1 || 1));
    places.forEach((place, index) => {
      const row = Math.floor(index / columns);
      const inRow = Math.min(columns, places.length - row * columns);
      const column = index % columns;
      const span = r * 2.5;
      const cx = 0.5 + (column - (inRow - 1) / 2) * span + between(random, -0.012, 0.012);
      const cy = top + row * gapY + (column % 2 ? 0.02 : -0.01);
      const color = index % 3 === 1 ? style.colors.title : style.colors.deep;
      sheet.piece(
        postmark({
          cx,
          cy,
          r,
          rotation: between(random, -14, 14),
          top: place.name,
          bottom: place.region?.split(",")[0] ?? "",
          middle: place.years ? ["", place.years] : ["", ""],
          color,
          font: style.fonts.label,
          style,
          lines: false,
        }),
      );
    });
  }
  // The closing line, between the postmarks and the colophon — or, with no
  // places, in the middle of the page — wrapped and set smaller when long.
  sheet.text(
    fittedWords({
      paragraph: { text: closingLineOf(context.meta), font: style.fonts[theme.back.closingFont], size: 18, color: style.colors.ink, align: "center" },
      minSize: 11,
      x: 0.1,
      w: 0.8,
      centre: places.length > 0 ? 0.836 : 0.5,
      room: places.length > 0 ? 0.064 : 0.2,
      maxLines: places.length > 0 ? 2 : 3,
    }),
  );
  sheet.text(
    lineAt({ baseline: 0.893, x: 0.1, paragraph: { text: brand.name, font: "sansBold", size: 8.5, color: style.colors.inkSoft, align: "center" } }),
    lineAt({ baseline: 0.915, x: 0.1, paragraph: { text: brand.domain, font: "sans", size: 7.5, color: style.colors.inkSoft, align: "center" } }),
  );
  const decorator = sheet.decorator(random, style);
  const kit = kitFor({ theme, scene: bookScene(context), season: null, memorial: setting.memorial });
  decorator.firstOf(shuffled(random, kit.themeCorner), (item) => decorator.corner(item, 2));
  decorator.firstOf(shuffled(random, [...kit.sceneCorner, ...kit.themeCorner]), (item) => decorator.corner(item, 1));
  sheet.adorn(decorator);
  return sheet.design;
}
