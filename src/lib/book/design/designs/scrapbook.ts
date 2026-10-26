import {
  chapterPlace,
  fromPt,
  heroOf,
  imprintTexts,
  isEmptyNote,
  lineAt,
  pageNotes,
  textHeight,
  toPt,
} from "@/lib/book/design/common";
import { arcPolygon, insidePage, ornamentPolygon, photoPolygon, polygonsTouch, textPolygon, type Polygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { artOf } from "@/lib/book/design/ornaments/art";
import { rectPath } from "@/lib/book/design/paths";
import {
  between,
  emptyDesign,
  lifespanText,
  numberWord,
  pick,
  seededRandom,
  type ArcText,
  type DesignContext,
  type OrnamentShape,
  type PageDesign,
  type Print,
  type Shape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { seasonOfChapter, sceneOf, type Season } from "@/lib/book/design/theme";
import { DECOR_EDGE, Decorator, shuffled, type CornerIndex } from "@/lib/book/design/themes/decorate";
import { STICKERS, kitFor, type KitItem } from "@/lib/book/design/themes/kits";
import {
  admitOne,
  backingPapers,
  dateInHand,
  fitArc,
  heroWindow,
  luggageTag,
  noteCard,
  ornament,
  postmark,
  printBlocks,
  slotPrint,
  themedPrint,
  trailPass,
  type Piece,
  type PlaceFacts,
} from "@/lib/book/design/themes/pieces";
import { styleFor, type DecoratedThemeId, type ThemeStyle } from "@/lib/book/design/themes/styles";
import { SAFE, isCaptionLayout, isPhotoLayout, layoutRegions } from "@/lib/book/layouts";
import { CLOSING_LINE, titlePageHeading } from "@/lib/book/pagination";
import { brand } from "@/lib/brand";
import type { BookPage, Chapter, PhotoLayoutId, Slot } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * The three scrapbook themes — Garden Party, Seaside Summer, Cozy Woodland —
 * as one page builder with three looks.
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

/* ------------------------------ facts ------------------------------ */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function placeFacts(chapter: Chapter): PlaceFacts {
  const { name, region } = chapterPlace(chapter);
  const start = chapter.startAt ? new Date(chapter.startAt) : null;
  const valid = start && !Number.isNaN(start.getTime());
  return {
    name,
    region,
    when: chapter.dateLabel.trim() || (valid ? String(start!.getUTCFullYear()) : ""),
    month: valid ? `${MONTHS[start!.getUTCMonth()]} ${start!.getUTCFullYear()}` : null,
    year: valid ? String(start!.getUTCFullYear()) : null,
    number: chapter.index + 1,
  };
}

/** The scene a page without a chapter stands for: the book's most common one. */
function bookScene(context: DesignContext): SceneId {
  const chapters = context.chapters ?? [];
  const counts = new Map<SceneId, number>();
  for (const chapter of chapters) {
    const scene = sceneOf(chapter);
    counts.set(scene, (counts.get(scene) ?? 0) + 1);
  }
  let best: SceneId = "mixed";
  let most = 0;
  for (const [scene, count] of counts) {
    if (scene !== "mixed" && count > most) {
      best = scene;
      most = count;
    }
  }
  return best;
}

type Setting = {
  style: ThemeStyle;
  scene: SceneId;
  season: Season | null;
  memorial: boolean;
  random: () => number;
};

function settingFor(theme: DecoratedThemeId, page: BookPage, context: DesignContext): Setting {
  const chapter = context.chapter;
  return {
    style: styleFor(theme, context),
    scene: chapter ? sceneOf(chapter) : bookScene(context),
    season: chapter ? seasonOfChapter(chapter, context.latitude) : null,
    memorial: context.meta.stillHere === false,
    random: seededRandom(`${theme}:${page.id}`),
  };
}

/* ------------------------------ assembling a page ------------------------------ */

/** A page under construction: its layers, and the outlines ornaments must keep off. */
class Sheet {
  readonly design: PageDesign;
  readonly blocks: Polygon[] = [];

  constructor(paper: string) {
    this.design = emptyDesign(paper);
  }

  piece(piece: Piece): void {
    if (piece.under) this.design.under.push(...piece.under);
    if (piece.over) this.design.over.push(...piece.over);
    if (piece.texts) this.text(...piece.texts);
    if (piece.arcs) this.design.arcs!.push(...piece.arcs);
    this.blocks.push(...piece.blocks);
  }

  print(print: Print): void {
    this.design.prints.push(print);
    this.blocks.push(...printBlocks(print));
  }

  /** Words, kept clear of by everything placed after them. */
  text(...blocks: TextBlock[]): void {
    for (const block of blocks) {
      this.design.texts.push(block);
      const polygon = textPolygon(block);
      if (polygon) this.blocks.push(polygon);
    }
  }

  arc(...arcs: ArcText[]): void {
    this.design.arcs!.push(...arcs);
  }

  /** The photographs' own windows — what a frame's ornaments (a bow on an arch) must keep off. */
  windows(): Polygon[] {
    return this.design.prints.map((print) => photoPolygon(print));
  }

  /** The words — kept clear of by frame ornaments too. */
  words(): Polygon[] {
    return this.design.texts.map((block) => textPolygon(block)).filter((polygon): polygon is Polygon => Boolean(polygon));
  }

  decorator(random: () => number, style: ThemeStyle): Decorator {
    return new Decorator(random, this.blocks, style.tint);
  }

  /** Lays the ornaments a decorator placed over the page. */
  adorn(decorator: Decorator): void {
    this.design.over.push(...decorator.placed);
  }
}

/** A decorator that only keeps ornaments off photographs and words: for bows, stamps and patches set on a print's border. */
function frameDecorator(sheet: Sheet, setting: Setting): Decorator {
  return new Decorator(setting.random, [...sheet.windows(), ...sheet.words()], setting.style.tint);
}

/** Ornaments a frame decorator placed, laid on the page and kept clear of by everything after. */
function adornFrame(sheet: Sheet, frame: Decorator): void {
  for (const shape of frame.placed) {
    sheet.design.over.push(shape);
    sheet.blocks.push(ornamentPolygon(shape));
  }
}

/**
 * The page's ornaments, mixed from the theme, the chapter's place and its
 * season: one or two corners, then two or three smaller things where there
 * is room. A memorial page takes fewer and no stickers.
 */
function decoratePage(
  sheet: Sheet,
  setting: Setting,
  options: { corners?: number; loose?: number; sticker?: boolean; corner?: CornerIndex } = {},
): void {
  const { style, random, memorial } = setting;
  const decorator = sheet.decorator(random, style);
  const kit = kitFor({ theme: style.id, scene: setting.scene, season: setting.season, memorial });

  const cornerCount = options.corners ?? (memorial ? 1 : random() < 0.6 ? 2 : 1);
  const first = options.corner ?? shuffled(random, [0, 1, 2, 3] as CornerIndex[])[0]!;
  // Opposite corners read as composed; two on one side as clutter.
  const corners: CornerIndex[] = [first, (3 - first) as CornerIndex];
  let placedCorners = 0;
  for (const corner of corners) {
    if (placedCorners >= cornerCount) break;
    const fromScene = kit.sceneCorner.length > 0 && (placedCorners === 0 ? random() < 0.6 : random() < 0.4);
    const pool = shuffled(random, fromScene ? kit.sceneCorner : kit.themeCorner);
    const fallback = shuffled(random, [...kit.themeCorner, ...kit.sceneCorner]);
    const fits = (item: KitItem): boolean => {
      if (item.spot === "foot" && corner < 2) return decorator.corner(item, (corner + 2) as CornerIndex);
      if (item.spot === "head" && corner >= 2) return decorator.corner(item, (corner - 2) as CornerIndex);
      return decorator.corner(item, corner);
    };
    if (decorator.firstOf(pool, fits) || decorator.firstOf(fallback, fits)) placedCorners += 1;
  }

  const looseWanted = options.loose ?? (memorial ? 1 : 2 + (random() < 0.4 ? 1 : 0));
  const wishes: KitItem[][] = [];
  if (kit.sceneLoose.length) wishes.push(shuffled(random, kit.sceneLoose));
  if (kit.season.length && random() < 0.7) wishes.push(shuffled(random, kit.season));
  wishes.push(shuffled(random, kit.themeLoose));
  const sticker = options.sticker ?? (!memorial && random() < 0.45);
  if (sticker) wishes.splice(1, 0, [random() < 0.6 ? STICKERS.petHeart : pick(random, [STICKERS.heart, STICKERS.sparkle, STICKERS.star])]);
  let placedLoose = 0;
  for (const wish of wishes) {
    if (placedLoose >= looseWanted) break;
    if (decorator.firstOf(wish, (item) => decorator.loose(item))) placedLoose += 1;
  }
  // Never a bare page: if the photographs left room for nothing so far, the
  // smallest things the theme has go in.
  if (decorator.placed.length < 2) {
    const small = [...kit.themeLoose, STICKERS.sparkle, ...kit.sceneLoose].map((item) => ({ ...item, size: [Math.min(item.size[1], 0.05), 0.03] as const }));
    for (const item of small) {
      if (decorator.placed.length >= 2) break;
      decorator.loose(item);
    }
  }
  sheet.adorn(decorator);
}

/**
 * Strikes a postmark at the first of `spots` where it covers no photograph
 * and no word, keeps inside the decorative edge, and its lettering inside
 * the safe area — or nowhere.
 */
function strikePostmark(sheet: Sheet, spots: readonly { cx: number; cy: number }[], make: (at: { cx: number; cy: number }) => Piece): boolean {
  const clear = [...sheet.windows(), ...sheet.words()];
  for (const spot of spots) {
    const piece = make(spot);
    const ring = piece.blocks[0]!;
    if (!insidePage(ring, DECOR_EDGE)) continue;
    if (!(piece.arcs ?? []).every((arc) => insidePage(arcPolygon(arc), SAFE - 0.012))) continue;
    if (clear.some((polygon) => polygonsTouch(polygon, ring, 0.004))) continue;
    sheet.piece(piece);
    return true;
  }
  return false;
}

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

function photoPage(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  if (style.id === "woodland") sheet.design.under.push(topoBackground(style, random, 0.55));
  if (!isPhotoLayout(page.layoutId) || page.photoIds.length === 0) return sheet.design;
  const layoutId = page.layoutId as PhotoLayoutId;
  // Bouquets and shells hang from any corner; grass and ferns grow from the foot.
  const growsUp = style.id !== "garden";
  const corner = (growsUp ? pick(random, [2, 3, 2, 0, 1, 3] as const) : pick(random, [0, 1, 2, 3] as const)) as CornerIndex;
  const frame = frameFor(corner, setting.memorial ? 0.035 : 0.055);
  const away = { x: corner === 0 || corner === 2 ? 1 : -1, y: corner === 0 || corner === 1 ? 1 : -1 };
  const captioned = isCaptionLayout(layoutId);
  const polaroid = !captioned && page.photoIds.length <= 2;
  const photoId = page.photoIds[0];
  const orientation = photoId ? context.orientationOf(photoId) : undefined;

  let prints: Print[];
  if (layoutId === "full-bleed") {
    prints = [
      themedPrint({
        photoId,
        context,
        style,
        random,
        cx: 0.5 + away.x * 0.035 + between(random, -0.01, 0.01),
        cy: 0.48 + away.y * 0.02,
        window: heroWindow(orientation, { landscape: [0.66, 0.495], portrait: [0.46, 0.61], square: [0.57, 0.57] }),
        rotation: (random() < 0.5 ? -1 : 1) * between(random, 1, 2.4),
        polaroid: true,
      }),
    ];
  } else if (layoutId === "single-framed") {
    const left = away.x > 0 ? false : true;
    prints = [
      themedPrint({
        photoId,
        context,
        style,
        random,
        cx: left ? 0.44 : 0.56,
        cy: 0.46 + away.y * 0.02,
        window: heroWindow(orientation, { landscape: [0.54, 0.405], portrait: [0.38, 0.5], square: [0.46, 0.46] }),
        rotation: (left ? -1 : 1) * between(random, 2, 3.2),
        polaroid: true,
        tape: "corners",
      }),
    ];
  } else {
    const regions = layoutRegions(layoutId, frame, GRID);
    prints = page.photoIds.flatMap((id, index) => {
      const slot = regions.photos[index];
      return slot ? [slotPrint({ slot, photoId: id, context, style, random, index, polaroid })] : [];
    });
  }

  sheet.design.under.push(...backingPapers(prints, style, random));
  for (const print of prints) sheet.print(print);

  if (captioned) {
    const regions = layoutRegions(layoutId, frame, GRID);
    const facts = context.chapter ? placeFacts(context.chapter) : null;
    pageNotes(page, context).forEach((note, index) => {
      const slot = regions.texts[index];
      if (!slot || isEmptyNote(note)) return;
      sheet.piece(noteCard({ slot, note, context, style, random, index, place: facts?.name ?? null }));
    });
  } else if (!polaroid) {
    sheet.piece(
      dateInHand({
        label: (photoId ? context.captionOf(photoId) : null) ?? context.chapter?.dateLabel ?? null,
        style,
        random,
        occupied: sheet.blocks,
      }),
    );
  }

  decoratePage(sheet, setting, { corner });
  return sheet.design;
}

/* ------------------------------ backgrounds ------------------------------ */

function topoBackground(style: ThemeStyle, random: () => number, opacity: number): Shape {
  return {
    kind: "ornament",
    art: random() < 0.5 ? ORN.topo : ORN.topoB,
    cx: 0.5,
    cy: 0.5,
    size: 1.04,
    rotation: random() < 0.5 ? 0 : 180,
    tint: style.tint,
    opacity,
    bleed: true,
  };
}

function ditsyBackground(style: ThemeStyle): Shape {
  return {
    kind: "path",
    cx: 0.5,
    cy: 0.5,
    w: 1,
    h: 1,
    rotation: 0,
    d: rectPath(630, 630),
    pattern: { id: "ditsy", ink: style.id === "garden" ? "#F5E4DF" : style.colors.wash, ink2: "#ffffff" },
  };
}

function sky(style: ThemeStyle, height: number): Shape {
  return { kind: "gradient", x: 0, y: 0, w: 1, h: height, from: style.id === "seaside" ? "#D9EFEF" : style.colors.wash, to: style.colors.paper };
}

/** A washed blob of colour to set something on. */
function wash(art: string, cx: number, cy: number, size: number, style: ThemeStyle, rotation = 0): Shape {
  return { kind: "ornament", art, cx, cy, size, rotation, tint: style.tint, bleed: true };
}

/** An ornament placed by a point on it (a fern by its root), rather than by its middle. */
function rootedAt(
  art: string,
  root: [number, number],
  at: { x: number; y: number; size: number; rotation?: number; flip?: boolean },
  style: ThemeStyle,
): OrnamentShape {
  const def = artOf(art);
  const k = at.size / def.w;
  let dx = (def.w / 2 - root[0]) * k;
  const dy = (def.h / 2 - root[1]) * k;
  if (at.flip) dx = -dx;
  const radians = ((at.rotation ?? 0) * Math.PI) / 180;
  return {
    kind: "ornament",
    art,
    cx: at.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    cy: at.y + dx * Math.sin(radians) + dy * Math.cos(radians),
    size: at.size,
    rotation: at.rotation ?? 0,
    tint: style.tint,
    bleed: true,
    ...(at.flip ? { flip: true } : {}),
  };
}

/* ------------------------------ words ------------------------------ */

/** A centred stack of paragraphs from `top`, returned with where it ends. */
function stack(top: number, x: number, w: number, paragraphs: TextBlock["paragraphs"], maxH = 0.5): { block: TextBlock; bottom: number } {
  const block: TextBlock = { x, y: top, w, h: maxH, valign: "top", paragraphs };
  const used = textHeight(block);
  return { block: { ...block, h: Math.max(used, fromPt(4)) }, bottom: top + used };
}

function chapterWord(chapter: Chapter): string {
  return `Chapter ${numberWord(chapter.index + 1)}`;
}

function petName(context: DesignContext): string {
  return context.meta.petName.trim() || titlePageHeading("");
}

/* ------------------------------ Garden Party ------------------------------ */

function gardenTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(
    ditsyBackground(style),
    wash(ORN.wash, 0.5, 0.39, 0.74, style),
    wash(ORN.washLeaf, 0.17, 0.74, 0.44, style, 12),
  );
  const photoId = context.meta.coverPhotoId ?? undefined;
  const arch = themedPrint({
    photoId,
    context,
    style,
    random,
    cx: 0.5,
    cy: 0.375,
    window: [0.37, 0.45],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "arch",
  });
  sheet.print(arch);
  titleWords(sheet, context, setting, { nameFont: style.fonts.script, nameSize: 90, baseline: 0.785, nameColor: style.colors.title });

  const frame = frameDecorator(sheet, setting);
  // The bow sits on the arch's crown, its tails clear of the photograph.
  const crown = arch.cy - arch.h / 2;
  for (const lift of [0.012, 0.024, 0.036, 0.05]) {
    if (frame.add(ornament(ORN.bow, { cx: 0.5, cy: crown - lift, size: 0.13 }, style))) break;
  }
  if (!memorial) frame.addShrinking(ornament(ORN.petHeart, { cx: 0.69, cy: 0.6, size: 0.075, rotation: 12, sticker: true }, style));
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  const corner = memorial ? ORN.bouquetMemorial : ORN.bouquet;
  for (const [cx, cy, size, rotation, flip] of [
    [0.13, 0.66, 0.36, -10, false],
    [0.87, 0.2, 0.3, 160, true],
    [0.9, 0.93, 0.27, -35, true],
  ] as const) {
    tryAround(decorator, ornament(corner === ORN.bouquet && flip ? ORN.bouquetB : corner, { cx, cy, size, rotation, flip, bleed: true }, style));
  }
  if (!memorial) decorator.addShrinking(ornament(ORN.butterfly, { cx: 0.18, cy: 0.21, size: 0.09, rotation: -18 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/** Tries an ornament where asked, then nudged outward and smaller, so a fixed composition degrades gracefully. */
function tryAround(decorator: Decorator, shape: OrnamentShape): boolean {
  const out = { x: shape.cx < 0.5 ? -1 : 1, y: shape.cy < 0.5 ? -1 : 1 };
  for (const nudge of [0, 0.03, 0.06, 0.1]) {
    for (const scale of [1, 0.85, 0.7, 0.58]) {
      if (decorator.add({ ...shape, cx: shape.cx + out.x * nudge, cy: shape.cy + out.y * nudge * 0.6, size: shape.size * scale })) return true;
    }
  }
  return false;
}

/** The name and years on a title page, in the theme's own type. */
function titleWords(
  sheet: Sheet,
  context: DesignContext,
  setting: Setting,
  options: { nameFont: TextBlock["paragraphs"][number]["font"]; nameSize: number; baseline: number; nameColor: string; outline?: boolean; shadow?: string },
): void {
  const { style, memorial } = setting;
  const name = petName(context);
  sheet.text(
    lineAt({
      baseline: options.baseline,
      x: SAFE + 0.01,
      paragraph: {
        text: name,
        font: options.nameFont,
        size: options.nameSize,
        shrinkTo: 28,
        color: options.nameColor,
        align: "center",
        ...(options.outline ? { outline: { color: "#ffffff", width: 5 } } : {}),
        ...(options.shadow ? { shadow: { dx: 3.5, dy: 3.5, color: options.shadow } } : {}),
      },
    }),
  );
  const tagline =
    style.id === "garden"
      ? memorial
        ? "a sweet life, remembered in chapters"
        : "a sweet little life, in chapters"
      : style.id === "seaside"
        ? memorial
          ? "always by the sea"
          : "salty kisses & sandy paws"
        : memorial
          ? "every trail, together"
          : "trails, tails & cozy days";
  const taglineFont = style.id === "garden" ? style.fonts.display : style.id === "seaside" ? style.fonts.hand : style.fonts.script;
  const taglineSize = style.id === "garden" ? 17 : style.id === "seaside" ? 19 : 19;
  sheet.text(
    lineAt({
      baseline: options.baseline + fromPt(options.nameSize * 0.42 + 8),
      x: SAFE + 0.02,
      paragraph: { text: tagline, font: taglineFont, size: taglineSize, color: style.id === "woodland" ? style.colors.title : style.colors.ink, align: "center", shrinkTo: 12 },
    }),
  );
  const years = lifespanText(context.meta);
  if (years && style.id !== "woodland") {
    sheet.text(
      lineAt({
        baseline: options.baseline + fromPt(options.nameSize * 0.42 + 8 + 22),
        x: SAFE + 0.05,
        paragraph: { text: years, font: style.fonts.label, size: 10, tracking: 3, color: style.id === "seaside" ? style.colors.deep : style.colors.inkSoft, align: "center" },
      }),
    );
  }
}

function gardenOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial, scene } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(wash(ORN.wash, 0.5, 0.62, 0.7, style));

  const head = stack(0.1, 0.1, 0.8, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 40, leading: 46, color: style.colors.title, align: "center" },
    { text: chapter.title, font: style.fonts.display, size: 30, leading: 34, color: style.colors.ink, align: "center", maxLines: 2, gap: 2 },
  ]);
  sheet.text(head.block);
  sheet.design.under.push(ornament(ORN.swash, { cx: 0.5, cy: head.bottom + 0.022, size: 0.2 }, style));
  const blurb = stack(head.bottom + 0.045, 0.19, 0.62, [
    { text: chapter.blurb, font: style.fonts.bodyItalic, size: 11.5, leading: 17, color: style.colors.ink, align: "center", maxLines: 3 },
  ]);
  sheet.text(blurb.block);

  // Alternate chapters mirror the composition, so a book of twelve openers
  // is not one opener twelve times.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const r = 0.17;
  // The wreath reaches further than the photograph (the seaside one's
  // shells furthest of all), so the pair steps down until the ring clears
  // the blurb rather than tucking a shell under its last line.
  const wreathArt = memorial ? ORN.memorial : scene === "beach" || scene === "lake" ? ORN.wreathShells : ORN.garden;
  const wreathSize = (r * 600) / 212;
  const words = textPolygon(blurb.block);
  let cy = Math.max(0.6, blurb.bottom + 0.06 + r);
  while (
    cy < 0.7 &&
    words &&
    polygonsTouch(ornamentPolygon(ornament(wreathArt, { cx: X(0.45), cy, size: wreathSize, flip: mirror }, style)), words, 0.004)
  ) {
    cy += 0.01;
  }
  const photo = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.45),
    cy,
    window: [r * 2 - 0.022, r * 2 - 0.022],
    rotation: 0,
    polaroid: false,
    tape: "none",
    shape: "oval",
  });
  sheet.print(photo);
  // The wreath rings the photograph (its leaves sit 252 units out on a 600
  // box, the photo at 225), mirrored so its gap stays where the tag hangs.
  sheet.design.over.push(ornament(wreathArt, { cx: photo.cx, cy: photo.cy, size: wreathSize, flip: mirror }, style));

  sheet.piece(luggageTag({ cx: X(0.755), cy: Math.min(0.83, photo.cy + 0.15), w: 0.28, rotation: mirror ? -7 : 7, facts, style }));

  const frame = frameDecorator(sheet, setting);
  frame.addShrinking(ornament(ORN.bow, { cx: X(0.6), cy: Math.min(0.75, photo.cy + 0.08), size: 0.075, rotation: mirror ? 10 : -10, flip: mirror }, style));
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.sparkle, { cx: X(0.83), cy: cy - 0.12, size: 0.06 }, style));
  decorator.addShrinking(ornament(ORN.sparkleLilac, { cx: X(0.15), cy: cy - 0.15, size: 0.045 }, style));
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 1, loose: memorial ? 0 : 1, sticker: false });
  return sheet.design;
}

function gardenClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(ditsyBackground(style), wash(ORN.wash, 0.5, 0.42, 0.66, style, 20));
  const orientation = heroOf(page) ? context.orientationOf(heroOf(page)!) : undefined;
  sheet.print(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.42,
      window: orientation === "landscape" ? [0.5, 0.4] : [0.38, 0.48],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  sheet.text(
    lineAt({
      baseline: 0.82,
      x: SAFE + 0.01,
      paragraph: { text: CLOSING_LINE, font: style.fonts.script, size: 40, shrinkTo: 26, color: style.colors.title, align: "center" },
    }),
  );
  sheet.design.under.push(ornament(ORN.swash, { cx: 0.5, cy: 0.855, size: 0.2 }, style));
  const decorator = sheet.decorator(random, style);
  const corner = memorial ? ORN.bouquetMemorial : ORN.bouquet;
  tryAround(decorator, ornament(corner, { cx: 0.1, cy: 0.92, size: 0.34, rotation: 20, bleed: true }, style));
  tryAround(decorator, ornament(memorial ? corner : ORN.bouquetB, { cx: 0.9, cy: 0.92, size: 0.32, rotation: -30, flip: true, bleed: true }, style));
  decorator.addShrinking(ornament(ORN.forgetMeNots, { cx: 0.5, cy: 0.93, size: 0.08 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ Seaside Summer ------------------------------ */

function shore(style: ThemeStyle, top: number): Shape {
  const size = 1.04;
  const h = (size * 340) / 1200;
  return { kind: "ornament", art: ORN.shore, cx: 0.5, cy: top + h / 2, size, rotation: 0, tint: style.tint, bleed: true };
}

function seasideTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.56), shore(style, 0.72));
  sheet.print({
    ...themedPrint({
      photoId: context.meta.coverPhotoId ?? undefined,
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.355,
      window: [0.5, 0.42],
      rotation: -2.5,
      polaroid: false,
      tape: "none",
      shape: "rounded",
    }),
    radius: 0.014,
    side: 0.016,
    bottom: 0.016,
  });
  titleWords(sheet, context, setting, {
    nameFont: style.fonts.display,
    nameSize: 70,
    baseline: 0.715,
    nameColor: style.tint.shell,
    outline: true,
    shadow: style.colors.deep,
  });

  const frame = frameDecorator(sheet, setting);
  for (const [cx, cy] of [
    [0.8, 0.14],
    [0.82, 0.16],
    [0.84, 0.18],
  ] as const) {
    if (frame.add(ornament(ORN.stampLabelled, { cx, cy, size: 0.14, rotation: 7 }, style))) break;
  }
  if (!memorial) {
    for (const [cx, cy] of [
      [0.79, 0.52],
      [0.81, 0.48],
      [0.83, 0.44],
    ] as const) {
      if (frame.add(ornament(ORN.petHeart, { cx, cy, size: 0.07, rotation: 10, sticker: true }, style))) break;
    }
  }
  adornFrame(sheet, frame);
  const firstPlace = (context.chapters ?? []).map(placeFacts).find((facts) => facts.region || facts.name);
  strikePostmark(
    sheet,
    [
      { cx: 0.17, cy: 0.6 },
      { cx: 0.16, cy: 0.64 },
      { cx: 0.84, cy: 0.62 },
    ],
    (at) =>
      postmark({
        ...at,
        r: 0.058,
        rotation: -10,
        top: petName(context),
        bottom: firstPlace?.region?.split(",")[0] ?? firstPlace?.name ?? "WITH LOVE",
        middle: context.meta.birthYear.trim() ? ["EST.", context.meta.birthYear.trim()] : ["", ""],
        color: style.colors.deep,
        font: style.fonts.label,
        style,
        lines: false,
      }),
  );

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.sun, { cx: 0.13, cy: 0.125, size: 0.12 }, style));
  decorator.addShrinking(ornament(ORN.gulls, { cx: 0.85, cy: 0.56, size: 0.11 }, style));
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, 2);
  decorator.corner({ art: ORN.seaGrassSmall, spot: "foot", size: [0.22, 0.12], tilt: 4 }, 3);
  for (const [art, cx, cy, size, rotation] of [
    [ORN.scallop, 0.27, 0.905, 0.085, -15],
    [ORN.starfish, 0.72, 0.9, 0.08, 20],
    [ORN.auger, 0.19, 0.915, 0.06, 30],
    [ORN.sandDollar, 0.37, 0.915, 0.05, 10],
  ] as const) {
    decorator.addShrinking(ornament(art, { cx, cy, size, rotation }, style), 0.55);
  }
  sheet.adorn(decorator);
  return sheet.design;
}

function seasideOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.46), shore(style, 0.835));

  sheet.text(
    lineAt({
      baseline: 0.105,
      x: 0.12,
      paragraph: { text: chapterWord(chapter).toUpperCase(), font: style.fonts.label, size: 10, tracking: 3, color: style.colors.deep, align: "center" },
    }),
  );
  sheet.text(
    lineAt({
      baseline: 0.172,
      x: 0.12,
      paragraph: { text: facts.name ? "Greetings from" : chapter.title, font: style.fonts.display, size: 30, shrinkTo: 16, color: style.colors.title, align: "center" },
    }),
  );
  sheet.text(
    lineAt({
      baseline: 0.29,
      x: SAFE + 0.012,
      paragraph: {
        text: (facts.name ?? facts.when).toUpperCase(),
        font: "alfaSlab",
        size: 66,
        shrinkTo: 22,
        tracking: 1.5,
        color: "#7CC4B4",
        align: "center",
        outline: { color: "#ffffff", width: 2.6 },
        shadow: { dx: 3, dy: 3, color: style.tint.shell },
      },
    }),
  );

  // Alternate chapters mirror the composition.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const hero = themedPrint({
    photoId: heroOf(page),
    context,
    style,
    random,
    cx: X(0.27),
    cy: 0.585,
    window: [0.31, 0.32],
    rotation: mirror ? 4 : -4,
    polaroid: true,
    tape: "top",
  });
  sheet.print(hero);
  sheet.piece(admitOne({ cx: X(0.7), cy: 0.47, w: 0.4, rotation: mirror ? -2.5 : 2.5, facts, title: chapter.title, style }));
  sheet.text(
    stack(0.585, mirror ? 0.205 : 0.505, 0.29, [
      { text: chapter.blurb, font: style.fonts.body, size: 11, leading: 17.5, color: style.colors.ink, maxLines: 9 },
    ], 0.24).block,
  );
  // The postmark is struck by the print's top corner, never across its photograph or the words.
  const top = hero.cy - hero.h / 2;
  strikePostmark(
    sheet,
    [
      { cx: hero.cx - hero.w / 2 + 0.01, cy: top - 0.045 },
      { cx: hero.cx - hero.w / 2 + 0.03, cy: top - 0.06 },
      { cx: hero.cx + hero.w / 2 + 0.045, cy: top - 0.03 },
      { cx: hero.cx + hero.w / 2 + 0.06, cy: top - 0.05 },
    ],
    (at) =>
      postmark({
        ...at,
        r: 0.052,
        rotation: -8,
        top: facts.name ?? facts.when,
        bottom: facts.region?.split(",")[0] ?? facts.year ?? "",
        middle: facts.month ? (facts.month.split(" ") as [string, string]) : ["", ""],
        color: style.colors.deep,
        font: style.fonts.label,
        style,
        lines: false,
      }),
  );

  const decorator = sheet.decorator(random, style);
  decorator.addShrinking(ornament(ORN.stamp, { cx: X(0.86), cy: 0.71, size: 0.11, rotation: mirror ? -8 : 8 }, style));
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, mirror ? 3 : 2);
  for (const [art, cx, cy, size, rotation] of [
    [ORN.scallop, 0.6, 0.915, 0.07, -10],
    [ORN.starfish, 0.69, 0.925, 0.055, 20],
    [ORN.auger, 0.77, 0.915, 0.055, 40],
  ] as const) {
    decorator.addShrinking(ornament(art, { cx: X(cx), cy, size, rotation }, style), 0.55);
  }
  sheet.adorn(decorator);
  decoratePage(sheet, setting, { corners: 0, loose: 1, sticker: false });
  return sheet.design;
}

function seasideClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(sky(style, 0.5), shore(style, 0.78));
  const orientation = heroOf(page) ? context.orientationOf(heroOf(page)!) : undefined;
  sheet.print({
    ...themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.4,
      window: orientation === "portrait" ? [0.38, 0.48] : [0.52, 0.4],
      rotation: 2,
      polaroid: false,
      tape: "top",
      shape: "rounded",
    }),
    radius: 0.014,
  });
  sheet.text(
    lineAt({
      baseline: 0.755,
      x: SAFE + 0.01,
      paragraph: {
        text: CLOSING_LINE,
        font: style.fonts.display,
        size: 34,
        shrinkTo: 22,
        color: style.tint.shell,
        align: "center",
        outline: { color: "#ffffff", width: 3.5 },
        shadow: { dx: 2.5, dy: 2.5, color: style.colors.deep },
      },
    }),
  );
  const decorator = sheet.decorator(random, style);
  decorator.corner({ art: ORN.seaGrass, spot: "foot", size: [0.24, 0.14], tilt: 4 }, 2);
  decorator.corner({ art: ORN.seaGrassSmall, spot: "foot", size: [0.2, 0.12], tilt: 4 }, 3);
  decorator.addShrinking(ornament(ORN.scallop, { cx: 0.4, cy: 0.905, size: 0.075, rotation: -12 }, style), 0.55);
  decorator.addShrinking(ornament(ORN.starfish, { cx: 0.58, cy: 0.91, size: 0.065, rotation: 18 }, style), 0.55);
  decorator.addShrinking(ornament(ORN.sun, { cx: 0.14, cy: 0.13, size: 0.1 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ Cozy Woodland ------------------------------ */

/** The terracotta ring a woodland portrait sits in, stitched round with cream. */
function patchRing(sheet: Sheet, style: ThemeStyle, cx: number, cy: number, r: number): void {
  sheet.design.under.push(
    { kind: "circle", cx, cy, r: r + 0.028, fill: style.tint.autumn, shadow: true },
    { kind: "circle", cx, cy, r: r + 0.016, stroke: { color: style.tint.cream, width: 1.8, dash: 4.5 } },
  );
}

function woodlandTitle(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 1));
  const r = 0.235;
  patchRing(sheet, style, 0.5, 0.37, r);
  sheet.print(
    themedPrint({
      photoId: context.meta.coverPhotoId ?? undefined,
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.37,
      window: [r * 2 - 0.022, r * 2 - 0.022],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  titleWords(sheet, context, setting, { nameFont: style.fonts.display, nameSize: 62, baseline: 0.765, nameColor: style.colors.ink });
  const years = lifespanText(context.meta);
  const decorator = sheet.decorator(random, style);
  if (years) {
    const sign = ornament(ORN.trailSign, { cx: 0.5, cy: 0.878, size: 0.21 }, style);
    if (decorator.add(sign, 0)) {
      sheet.text(
        lineAt({
          baseline: 0.878 + fromPt(4.2),
          x: 0.4,
          w: 0.19,
          paragraph: { text: years, font: style.fonts.label, size: 11, tracking: 1.5, color: style.tint.cream, align: "center", shrinkTo: 7 },
        }),
      );
    }
  }
  const frame = new Decorator(random, [...sheet.windows(), ...sheet.words()], style.tint);
  const leaves: [string, number, number, number, number][] = [
    [ORN.maple, 0.225, 0.15, 0.1, -30],
    [ORN.oak, 0.17, 0.29, 0.065, 25],
    [ORN.aspen, 0.75, 0.13, 0.07, 35],
    [ORN.mapleGold, 0.79, 0.29, 0.09, 60],
    [ORN.aspen, 0.2, 0.53, 0.06, -60],
    [ORN.oak, 0.79, 0.5, 0.065, 10],
  ];
  // A round patch in the corner, stitched with the name and the year they came.
  const birth = context.meta.birthYear.trim();
  const patch = ornament(bookScene(context) === "beach" ? ORN.patchBeach : ORN.patchMountain, { cx: 0.83, cy: 0.135, size: 0.15, rotation: 10 }, style);
  if (frame.add(patch)) {
    const rPt = toPt((patch.size * 96) / 200);
    const top = birth ? `EST. ${birth}` : "GOOD COMPANY";
    const bottom = petName(context).toUpperCase();
    const topSize = fitArc(top, style.fonts.label, rPt * 0.73, 7.5);
    const bottomSize = fitArc(bottom, style.fonts.label, rPt * 0.86, 7);
    sheet.arc(
      { cx: patch.cx, cy: patch.cy, r: rPt * 0.73, text: top, font: style.fonts.label, size: topSize, tracking: topSize * 0.12, color: style.tint.cream, at: patch.rotation },
      { cx: patch.cx, cy: patch.cy, r: rPt * 0.86, text: bottom, font: style.fonts.label, size: bottomSize, tracking: bottomSize * 0.12, color: style.tint.cream, at: 180 + patch.rotation, bottom: true },
    );
  }
  for (const [art, cx, cy, size, rotation] of leaves) frame.addShrinking(ornament(art, { cx, cy, size, rotation }, style));
  adornFrame(sheet, frame);
  const fresh = sheet.decorator(random, style);
  fresh.add(rootedAt(ORN.fern, [56, 316], { x: 0.13, y: 0.78, size: 0.13, rotation: -30 }, style));
  fresh.add(rootedAt(ORN.fernMoss, [56, 316], { x: 0.19, y: 0.78, size: 0.11, rotation: 5 }, style));
  fresh.add(rootedAt(ORN.fern, [56, 316], { x: 0.87, y: 0.78, size: 0.13, rotation: 30, flip: true }, style));
  fresh.add(rootedAt(ORN.fernMoss, [56, 316], { x: 0.81, y: 0.78, size: 0.11, rotation: -5, flip: true }, style));
  fresh.addShrinking(ornament(ORN.toadstool, { cx: 0.15, cy: 0.8, size: 0.09 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.mushrooms, { cx: 0.22, cy: 0.83, size: 0.065 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.pinecone, { cx: 0.82, cy: 0.8, size: 0.07, rotation: -25 }, style), 0.5);
  fresh.addShrinking(ornament(ORN.acorn, { cx: 0.88, cy: 0.83, size: 0.05, rotation: 15 }, style), 0.5);
  if (!memorial) fresh.addShrinking(ornament(ORN.petHeart, { cx: 0.11, cy: 0.1, size: 0.06, rotation: -12, sticker: true }, style));
  sheet.adorn(fresh);
  sheet.adorn(decorator);
  return sheet.design;
}

const WOOD_PASS: Partial<Record<SceneId, string>> = {
  mountains: "TRAIL PASS",
  forest: "TRAIL PASS",
  snow: "SNOW PASS",
  beach: "DAY PASS",
  lake: "DAY PASS",
  park: "PARK PASS",
  city: "TOWN PASS",
};

function woodlandOpener(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random, scene } = setting;
  const chapter = context.chapter!;
  const facts = placeFacts(chapter);
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 0.8));
  // Alternate chapters mirror the composition, so a book of twelve openers
  // is not one opener twelve times.
  const mirror = chapter.index % 2 === 1;
  const X = (x: number): number => (mirror ? 1 - x : x);
  const column = mirror ? 0.085 : 0.54;
  const hero = {
    ...themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: X(0.285),
      cy: 0.36,
      window: [0.355, 0.47],
      rotation: mirror ? 2 : -2,
      polaroid: false,
      tape: "none",
    }),
    corners: { color: style.tint.autumn, opacity: 1, size: 0.045 },
  };
  sheet.print(hero);

  const head = stack(0.1, column, 0.38, [
    { text: chapterWord(chapter), font: style.fonts.script, size: 27, leading: 34, color: style.colors.title },
    { text: chapter.title, font: style.fonts.display, size: 29, leading: 34, color: style.colors.ink, maxLines: 3, gap: 2 },
  ]);
  sheet.text(head.block);
  const blurbTop = head.bottom + 0.02;
  sheet.text({
    x: column,
    y: blurbTop,
    w: 0.38,
    h: Math.max(0.05, 0.5 - blurbTop),
    valign: "top",
    paragraphs: [{ text: chapter.blurb, font: style.fonts.body, size: 12, leading: 18, color: style.colors.ink, fill: true }],
  });
  const species = context.meta.species?.trim().toLowerCase() || "pet";
  sheet.piece(
    trailPass({
      cx: X(0.73),
      cy: 0.615,
      w: 0.37,
      rotation: mirror ? -2 : 2,
      facts,
      kind: WOOD_PASS[scene] ?? "FIELD PASS",
      validFor: `valid for: one very good ${species}`,
      style,
    }),
  );

  // The patch stitched on the print's corner, its scene the chapter's —
  // close enough to read as sewn on, never over the photograph.
  const patchArt = scene === "beach" ? ORN.patchBeach : scene === "lake" ? ORN.patchLake : scene === "forest" ? ORN.patchForest : ORN.patchMountain;
  const frame = frameDecorator(sheet, setting);
  const side = mirror ? -1 : 1;
  const corner = { x: hero.cx + (side * hero.w) / 2, y: hero.cy + hero.h / 2 };
  let patch: OrnamentShape | null = null;
  for (const size of [0.15, 0.135, 0.12]) {
    for (const [dx, dy] of [
      [0.01, -0.03],
      [0.03, -0.01],
      [0.03, 0.02],
      [0.05, 0.0],
      [0.0, 0.04],
      // Below the print, where the pass leaves the corner no room.
      [-0.04, 0.07],
      [-0.1, 0.08],
      [-0.16, 0.08],
    ] as const) {
      const r = size * 0.48;
      const candidate = ornament(patchArt, { cx: corner.x + side * (dx + r * 0.3), cy: corner.y + dy, size, rotation: 8 * side }, style);
      if (frame.add(candidate)) {
        patch = candidate;
        break;
      }
    }
    if (patch) break;
  }
  if (patch) {
    const rPt = toPt((patch.size * 96) / 200);
    const label = (facts.name ?? facts.when).toUpperCase();
    const under = (facts.region?.split(",")[0] ?? facts.year ?? "").toUpperCase();
    const top = fitArc(label, style.fonts.label, rPt * 0.73, 8.5);
    const bottom = fitArc(under, style.fonts.label, rPt * 0.86, 7.5);
    sheet.arc(
      { cx: patch.cx, cy: patch.cy, r: rPt * 0.73, text: label, font: style.fonts.label, size: top, tracking: top * 0.12, color: style.tint.cream, at: patch.rotation },
      { cx: patch.cx, cy: patch.cy, r: rPt * 0.86, text: under, font: style.fonts.label, size: bottom, tracking: bottom * 0.12, color: style.tint.cream, at: 180 + patch.rotation, bottom: true },
    );
  }
  adornFrame(sheet, frame);

  const decorator = sheet.decorator(random, style);
  if (scene === "mountains" || scene === "forest" || scene === "snow") {
    if (decorator.add(ornament(ORN.elevation, { cx: X(0.73), cy: 0.775, size: 0.36, flip: mirror }, style), 0)) {
      sheet.text(lineAt({ baseline: 0.735, x: mirror ? 0.08 : 0.75, w: 0.17, paragraph: { text: "up we go!", font: style.fonts.hand, size: 13, color: style.colors.title, align: mirror ? "left" : "right" } }));
    }
  } else if (scene === "beach" || scene === "lake") {
    if (decorator.add(ornament(ORN.seaLevel, { cx: X(0.73), cy: 0.78, size: 0.36, flip: mirror }, style), 0)) {
      sheet.text(lineAt({ baseline: 0.745, x: mirror ? 0.08 : 0.75, w: 0.17, paragraph: { text: scene === "beach" ? "sea level!" : "on the water", font: style.fonts.hand, size: 13, color: style.colors.title, align: mirror ? "left" : "right" } }));
    }
  }
  decorator.add({ ...ornament(ORN.forestFloorLeft, { cx: 0.17, cy: 0.86, size: 0.32 }, style), bleed: true });
  decorator.add({ ...ornament(ORN.forestFloorRight, { cx: 0.83, cy: 0.86, size: 0.32 }, style), bleed: true });
  const sign = ornament(ORN.trailSign, { cx: X(0.42), cy: 0.875, size: 0.2, rotation: mirror ? 3 : -3 }, style);
  if (facts.when && decorator.add(sign, 0)) {
    sheet.text(
      lineAt({
        baseline: 0.875 + fromPt(4),
        x: X(0.42) - 0.075,
        w: 0.15,
        rotation: mirror ? 3 : -3,
        paragraph: { text: facts.when, font: style.fonts.hand, size: 11, color: style.tint.cream, align: "center", shrinkTo: 7 },
      }),
    );
  }
  sheet.adorn(decorator);
  return sheet.design;
}

function woodlandClosing(page: BookPage, context: DesignContext, setting: Setting): PageDesign {
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.design.under.push(topoBackground(style, random, 0.9));
  const r = 0.22;
  patchRing(sheet, style, 0.5, 0.41, r);
  sheet.print(
    themedPrint({
      photoId: heroOf(page),
      context,
      style,
      random,
      cx: 0.5,
      cy: 0.41,
      window: [r * 2 - 0.022, r * 2 - 0.022],
      rotation: 0,
      polaroid: false,
      tape: "none",
      shape: "oval",
    }),
  );
  sheet.text(
    lineAt({
      baseline: 0.8,
      x: SAFE + 0.01,
      paragraph: { text: CLOSING_LINE, font: style.fonts.script, size: 30, shrinkTo: 20, color: style.colors.title, align: "center" },
    }),
  );
  const decorator = sheet.decorator(random, style);
  decorator.add({ ...ornament(ORN.forestFloorLeft, { cx: 0.17, cy: 0.87, size: 0.3 }, style), bleed: true });
  decorator.add({ ...ornament(ORN.forestFloorRight, { cx: 0.83, cy: 0.87, size: 0.3 }, style), bleed: true });
  decorator.addShrinking(ornament(ORN.fallenLeaves, { cx: 0.2, cy: 0.14, size: 0.2, rotation: -10 }, style));
  decorator.addShrinking(ornament(ORN.maple, { cx: 0.8, cy: 0.13, size: 0.08, rotation: 25 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ the imprint ------------------------------ */

function imprintPage(context: DesignContext, setting: Setting): PageDesign {
  const { style, random, memorial } = setting;
  const sheet = new Sheet(style.colors.paper);
  sheet.text(...imprintTexts(context, { font: style.fonts.body, size: 9, color: style.colors.inkSoft }));
  const decorator = sheet.decorator(random, style);
  const art =
    style.id === "garden" ? (memorial ? ORN.forgetMeNots : ORN.posy) : style.id === "seaside" ? ORN.shells : ORN.fallenLeaves;
  decorator.addShrinking(ornament(art, { cx: 0.5, cy: 0.66, size: style.id === "garden" ? 0.13 : 0.17 }, style));
  sheet.adorn(decorator);
  return sheet.design;
}

/* ------------------------------ the theme ------------------------------ */

const TITLE = { garden: gardenTitle, seaside: seasideTitle, woodland: woodlandTitle };
const OPENER = { garden: gardenOpener, seaside: seasideOpener, woodland: woodlandOpener };
const CLOSING = { garden: gardenClosing, seaside: seasideClosing, woodland: woodlandClosing };

/** One page of a scrapbook-theme book. */
export function designScrapbookPage(theme: DecoratedThemeId, page: BookPage, context: DesignContext): PageDesign {
  const setting = settingFor(theme, page, context);
  switch (page.kind) {
    case "title":
      return TITLE[theme]({ ...context, meta: { ...context.meta, coverPhotoId: heroOf(page) ?? context.meta.coverPhotoId } }, setting);
    case "chapter-opener":
      if (!context.chapter) return emptyDesign(setting.style.colors.paper);
      return OPENER[theme](page, context, setting);
    case "closing":
      return CLOSING[theme](page, context, setting);
    case "imprint":
      return imprintPage(context, setting);
    default:
      return photoPage(page, context, setting);
  }
}

/** The front cover of a scrapbook-theme book: its title composition, round the cover photograph. */
export function designScrapbookCover(theme: DecoratedThemeId, context: DesignContext): PageDesign {
  const page: BookPage = { id: "cover", kind: "title", pageNumber: 0, layoutId: null, photoIds: [] };
  return TITLE[theme](context, settingFor(theme, page, context));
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
export function designScrapbookBack(theme: DecoratedThemeId, context: DesignContext): PageDesign {
  const page: BookPage = { id: "back-cover", kind: "closing", pageNumber: 0, layoutId: null, photoIds: [] };
  const setting = settingFor(theme, page, context);
  const { style, random } = setting;
  const sheet = new Sheet(style.colors.paper);
  if (theme === "garden") sheet.design.under.push(ditsyBackground(style));
  if (theme === "woodland") sheet.design.under.push(topoBackground(style, random, 0.9));
  if (theme === "seaside") sheet.design.under.push(sky(style, 0.5));

  const places = placesVisited(context.chapters ?? []).slice(0, 9);
  const name = context.meta.petName.trim();
  if (places.length > 0) {
    sheet.text(
      lineAt({
        baseline: 0.17,
        x: 0.1,
        paragraph: {
          text: name ? `Places ${name} has been` : "Places we've been",
          font: theme === "garden" ? style.fonts.script : style.fonts.display,
          size: theme === "garden" ? 40 : 30,
          shrinkTo: 18,
          color: style.colors.title,
          align: "center",
        },
      }),
    );
    // A loose grid of postmarks, each a little turned, rows offset like
    // stamps struck by different hands.
    const columns = places.length <= 4 ? 2 : 3;
    const rows = Math.ceil(places.length / columns);
    const r = columns === 2 ? 0.105 : 0.088;
    const top = 0.27 + r;
    const gapY = Math.min(r * 2.35, (0.75 - top) / Math.max(1, rows - 1 || 1));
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
  sheet.text(
    lineAt({
      baseline: places.length > 0 ? 0.84 : 0.5,
      x: 0.1,
      paragraph: {
        text: CLOSING_LINE,
        font: style.id === "garden" ? style.fonts.display : style.fonts.hand,
        size: 18,
        color: style.colors.ink,
        align: "center",
      },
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
