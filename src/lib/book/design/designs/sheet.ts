import { chapterPlace, closingLineOf, fittedWords, fromPt, lineAt, nameLines, textHeight } from "@/lib/book/design/common";
import { arcPolygon, insidePage, ornamentPolygon, photoPolygon, polygonBounds, polygonsTouch, printPolygon, textPolygon, type Polygon } from "@/lib/book/design/geometry";
import { FACES, type FaceId } from "@/lib/book/design/faces";
import { FACE_METRICS } from "@/lib/book/design/font-metrics";
import { artOf } from "@/lib/book/design/ornaments/art";
import { faceFor, measure } from "@/lib/book/design/text";
import {
  emptyDesign,
  lifespanText,
  numberWord,
  pick,
  seededRandom,
  type ArcText,
  type DesignContext,
  type OrnamentShape,
  PAGE_PT,
  type PageDesign,
  type Paragraph,
  type Print,
  type Shape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { seasonOfChapter, sceneOf, type Season } from "@/lib/book/design/theme";
import { Decorator, DECOR_EDGE, shuffled, type CornerIndex } from "@/lib/book/design/themes/decorate";
import { STICKERS, kitFor, petKind, type KitItem, type PetKind } from "@/lib/book/design/themes/kits";
import { printBlocks, type Piece, type PlaceFacts } from "@/lib/book/design/themes/pieces";
import type { ScrapbookTheme } from "@/lib/book/design/designs/define";
import { styleFor, type ThemeStyle } from "@/lib/book/design/themes/styles";
import { SAFE } from "@/lib/book/layouts";
import { titlePageHeading } from "@/lib/book/pagination";
import type { BookPage, Chapter } from "@/types/book";
import type { SceneId } from "@/types/theme";

/**
 * What every scrapbook theme builds its pages with: the facts of a
 * chapter's place, the page being assembled (`Sheet`) and the outlines its
 * ornaments keep off, the placer that dresses a page from the theme's kit,
 * and the small pieces of type every title page and opener sets.
 *
 * The themes' own compositions — Garden Party's arch, Seaside's postcard,
 * Cozy Winter's knitted label — are in `scrapbook.ts` and the files beside
 * it; this is only what they share.
 */

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function placeFacts(chapter: Chapter): PlaceFacts {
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
export function bookScene(context: DesignContext): SceneId {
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

export type Setting = {
  /** The theme being drawn: its kit, backgrounds and words, as well as its style. */
  theme: ScrapbookTheme;
  style: ThemeStyle;
  scene: SceneId;
  season: Season | null;
  memorial: boolean;
  random: () => number;
  /**
   * The page's place in the book. Consecutive pages read it to differ —
   * another corner, another background, another frame — without either
   * page having to know what the other drew.
   */
  turn: number;
  /**
   * The face the name is lettered in on the cover, when the owner chose
   * the theme's script or display face for it (`BookMeta.coverLettering`).
   */
  lettering?: FaceId;
  /** What kind of animal the book is about, for the pieces drawn for one (`forPet`). */
  pet?: PetKind;
};

export function settingFor(theme: ScrapbookTheme, page: BookPage, context: DesignContext): Setting {
  const chapter = context.chapter;
  return {
    theme,
    style: styleFor(theme, context),
    scene: chapter ? sceneOf(chapter) : bookScene(context),
    season: chapter ? seasonOfChapter(chapter, context.latitude) : null,
    memorial: context.meta.stillHere === false,
    pet: petKind(context.meta.species),
    random: seededRandom(`${theme.id}:${page.id}`),
    turn: Math.max(0, page.pageNumber ?? 0),
  };
}

/* ------------------------------ assembling a page ------------------------------ */

/** A page under construction: its layers, and the outlines ornaments must keep off. */
export class Sheet {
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
export function frameDecorator(sheet: Sheet, setting: Setting): Decorator {
  return new Decorator(setting.random, [...sheet.windows(), ...sheet.words()], setting.style.tint);
}

/** Ornaments a frame decorator placed, laid on the page and kept clear of by everything after. */
export function adornFrame(sheet: Sheet, frame: Decorator): void {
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
export function decoratePage(
  sheet: Sheet,
  setting: Setting,
  options: { corners?: number; loose?: number; sticker?: boolean; corner?: CornerIndex } = {},
): void {
  const { style, random, memorial } = setting;
  const decorator = sheet.decorator(random, style);
  const kit = kitFor({ theme: setting.theme, scene: setting.scene, season: setting.season, memorial, pet: setting.pet });

  const cornerCount = options.corners ?? (memorial ? 1 : random() < 0.6 ? 2 : 1);
  const first = options.corner ?? shuffled(random, [0, 1, 2, 3] as CornerIndex[])[0]!;
  // Opposite corners read as composed; two on one side as clutter.
  const corners: CornerIndex[] = [first, (3 - first) as CornerIndex];
  // The kit is walked page by page rather than drawn from at random, so the
  // page after this one starts from the next piece along: two pages side by
  // side never open with the same bouquet in the same place.
  const turn = setting.turn;
  const themeCorners = rotated(kit.themeCorner, turn);
  const sceneCorners = rotated(kit.sceneCorner, turn);
  // What the page before reached for first is tried last here, so a theme
  // with one piece that suits the chapter does not hang it on every page.
  const before = (kit.sceneCorner.length > 0 && (turn - 1) % 2 === 1 ? rotated(kit.sceneCorner, turn - 1) : rotated(kit.themeCorner, turn - 1))[0]?.art;
  const fresh = (items: KitItem[]) => [...items.filter((entry) => entry.art !== before), ...items.filter((entry) => entry.art === before)];
  let placedCorners = 0;
  for (const corner of corners) {
    if (placedCorners >= cornerCount) break;
    const fromScene = sceneCorners.length > 0 && (turn + placedCorners) % 2 === 1;
    let pool = fresh(rotated(fromScene ? sceneCorners : themeCorners, placedCorners));
    if (pool[0]?.art === before) pool = fresh(fromScene ? themeCorners : sceneCorners);
    const fallback = fresh([...themeCorners, ...sceneCorners]);
    const fits = (item: KitItem): boolean => {
      if (item.spot === "foot" && corner < 2) return decorator.corner(item, (corner + 2) as CornerIndex);
      if ((item.spot === "head" || item.spot === "hang") && corner >= 2) return decorator.corner(item, (corner - 2) as CornerIndex);
      return decorator.corner(item, corner);
    };
    if (decorator.firstOf(pool, fits) || decorator.firstOf(fallback, fits)) placedCorners += 1;
  }

  const looseWanted = options.loose ?? (memorial ? 1 : 2 + (random() < 0.4 ? 1 : 0));
  const wishes: KitItem[][] = [];
  if (kit.sceneLoose.length) wishes.push(rotated(kit.sceneLoose, turn * 2 + 1));
  if (kit.season.length && (turn % 3 !== 2 || random() < 0.3)) wishes.push(rotated(kit.season, turn));
  wishes.push(rotated(kit.themeLoose, turn * 3));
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
 * The book's last line on its closing page (`closingLineOf`): the one
 * written for this pet, or the standing line. It sits where the theme puts
 * it — round `baseline` — when it fits there on one line at the theme's
 * size; a long line is set smaller, over up to three lines, in the whole of
 * the room between whatever is above it (the photograph, its wreath) and
 * the safe edge.
 * Returned so the theme can tuck its flourish under it.
 */
export function closingWords(
  sheet: Sheet,
  context: DesignContext,
  args: {
    baseline: number;
    paragraph: Omit<Paragraph, "text" | "leading" | "maxLines" | "shrinkTo" | "fill">;
    x?: number;
    minSize?: number;
    /** Where the room for a long line ends, if above the safe edge (a shore, a drift). */
    bottom?: number;
  },
): TextBlock {
  const text = closingLineOf(context.meta);
  const x = args.x ?? SAFE + 0.01;
  let clear = 0;
  for (const print of sheet.design.prints) clear = Math.max(clear, polygonBounds(printPolygon(print)).maxY);
  for (const shape of sheet.design.over) {
    if (shape.kind !== "ornament") continue;
    const box = polygonBounds(ornamentPolygon(shape));
    if (box.minY < args.baseline) clear = Math.max(clear, box.maxY);
  }
  const top = Math.min(clear + 0.014, args.baseline - fromPt(args.paragraph.size));
  const bottom = Math.min(args.bottom ?? 1, 1 - SAFE - 0.006);
  const paragraph = { ...args.paragraph, text };
  const centre = args.baseline - fromPt(args.paragraph.size * 0.3);
  const half = Math.max(0.02, Math.min(centre - top, bottom - centre));
  const width = (1 - x * 2) * PAGE_PT - (paragraph.outline ? paragraph.outline.width * 2 : 0) - 2;
  const oneLine = measure(text, faceFor(paragraph.font, text), paragraph.size, paragraph.tracking ?? 0) <= width;
  let block = fittedWords({ paragraph, x, w: 1 - x * 2, centre, room: half * 2, minSize: args.paragraph.size, maxLines: 1 });
  if (!oneLine) {
    // A long line is set as a long line: smaller, over two or three lines,
    // in the whole of the room under the photograph.
    const wrapped = { ...paragraph, size: Math.round(args.paragraph.size * 1.4) / 2 };
    block = fittedWords({ paragraph: wrapped, x, w: 1 - x * 2, centre: (top + bottom) / 2, room: bottom - top, minSize: args.minSize, maxLines: 3 });
  }
  sheet.text(block);
  return block;
}

/** A list started `by` places along, wrapping round: the same pieces, another first one. */
export function rotated<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return [];
  const start = ((by % items.length) + items.length) % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

/**
 * Strikes a postmark at the first of `spots` where it covers no photograph
 * and no word, keeps inside the decorative edge, and its lettering inside
 * the safe area — or nowhere.
 */
export function strikePostmark(sheet: Sheet, spots: readonly { cx: number; cy: number }[], make: (at: { cx: number; cy: number }) => Piece): boolean {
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

export function wash(art: string, cx: number, cy: number, size: number, style: ThemeStyle, rotation = 0): Shape {
  return { kind: "ornament", art, cx, cy, size, rotation, tint: style.tint, bleed: true };
}

/** An ornament placed by a point on it (a fern by its root), rather than by its middle. */
export function rootedAt(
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
export function stack(top: number, x: number, w: number, paragraphs: TextBlock["paragraphs"], maxH = 0.5): { block: TextBlock; bottom: number } {
  const block: TextBlock = { x, y: top, w, h: maxH, valign: "top", paragraphs };
  const used = textHeight(block);
  return { block: { ...block, h: Math.max(used, fromPt(4)) }, bottom: top + used };
}

export function chapterWord(chapter: Chapter): string {
  return `Chapter ${numberWord(chapter.index + 1)}`;
}

export function petName(context: DesignContext): string {
  return context.meta.petName.trim() || titlePageHeading("");
}

/** Tries an ornament where asked, then nudged outward and smaller, so a fixed composition degrades gracefully. */
export function tryAround(decorator: Decorator, shape: OrnamentShape): boolean {
  const out = { x: shape.cx < 0.5 ? -1 : 1, y: shape.cy < 0.5 ? -1 : 1 };
  for (const nudge of [0, 0.03, 0.06, 0.1]) {
    for (const scale of [1, 0.85, 0.7, 0.58]) {
      if (decorator.add({ ...shape, cx: shape.cx + out.x * nudge, cy: shape.cy + out.y * nudge * 0.6, size: shape.size * scale })) return true;
    }
  }
  return false;
}

/** The name and years on a title page, in the theme's own type. */
export function titleWords(
  sheet: Sheet,
  context: DesignContext,
  setting: Setting,
  options: {
    nameFont: TextBlock["paragraphs"][number]["font"];
    nameSize: number;
    baseline: number;
    nameColor: string;
    outline?: boolean;
    shadow?: string;
    yearsColor?: string;
  },
): void {
  const { style, memorial } = setting;
  const name = petName(context);
  // The owner's lettering, set to stand about as wide as the theme's own.
  const nameFont = setting.lettering ?? options.nameFont;
  let nameSize = options.nameSize;
  if (nameFont !== options.nameFont) {
    const ratio = measure(name, faceFor(options.nameFont, name), 100) / Math.max(1, measure(name, faceFor(nameFont, name), 100));
    nameSize = Math.round(options.nameSize * Math.min(Math.max(ratio, 0.6), 1.15));
  }
  const nameAt = (size: number) =>
    nameLines({
      baseline: options.baseline,
      x: SAFE + 0.01,
      oneLine: 28,
      paragraph: {
        text: name,
        font: nameFont,
        size,
        color: options.nameColor,
        align: "center",
        ...(options.outline ? { outline: { color: "#ffffff", width: 5 } } : {}),
        ...(options.shadow ? { shadow: { dx: 3.5, dy: 3.5, color: options.shadow } } : {}),
      },
    });
  // A name too long for one line takes two, the second above where the one
  // line would be: a little smaller if that would reach the photograph, and
  // below it, pushing the tagline down, if even that would.
  let block = nameAt(nameSize);
  let below = 0;
  const twoLines = block.paragraphs[0]?.maxLines === 2;
  // Clear of the photographs — and, where the room allows, of what frames
  // them too: a wreath's bow hangs below its ring.
  const prints = sheet.design.prints.map((print) => printPolygon(print));
  const frames = sheet.design.over.flatMap((shape) => (shape.kind === "ornament" && !shape.bleed ? [ornamentPolygon(shape)] : []));
  const clearOf = (art: Polygon[]) => (candidate: TextBlock) => {
    const polygon = textPolygon(candidate);
    return !polygon || (insidePage(polygon, SAFE) && !art.some((other) => polygonsTouch(polygon, other, 0.006)));
  };
  const clear = clearOf([...prints, ...frames]);
  if (twoLines) {
    const floor = FACES[nameFont].minSize;
    let fitted: TextBlock | null = null;
    // Not much smaller than the theme set it, though: a name worth reading beats a tidy bow.
    for (let size = block.paragraphs[0]!.size; size >= Math.max(floor, nameSize * 0.72) && !fitted; size -= 1) {
      const candidate = nameAt(size);
      if (clear(candidate)) fitted = candidate;
    }
    if (fitted) block = fitted;
    else {
      const clearOfPrints = clearOf(prints);
      for (let size = block.paragraphs[0]!.size; !clearOfPrints(block) && size - 1 >= floor; size -= 1) block = nameAt(size);
      if (!clearOfPrints(block)) {
        block = nameAt(nameSize);
        below = block.paragraphs[0]!.leading!;
        block = { ...block, y: block.y + fromPt(below) };
      }
    }
  } else if (nameFont !== options.nameFont) {
    // A taller face than the theme's own may reach up into the photograph.
    for (let size = nameSize; !clear(block) && size - 2 >= Math.max(FACES[nameFont].minSize, 28); size -= 2) block = nameAt(size - 2);
  }
  sheet.text(block);
  const words = setting.theme.tagline;
  const tagline = memorial ? words.memorial : words.cheerful;
  const taglineFont = style.fonts[words.font];
  const taglineSize = words.size;
  // Under a name of two lines, set smaller, the tagline comes up under the
  // last line: clear of its descenders, its white edge and its shadow.
  let under = options.nameSize * 0.42 + 8;
  if (twoLines || nameFont !== options.nameFont) {
    const size = block.paragraphs[0]!.size;
    const edge = (options.outline ? 5 : 0) + (options.shadow ? 3.5 : 0);
    const clearance = FACE_METRICS[faceFor(nameFont, name)].descent * size + edge + 5 + FACE_METRICS[faceFor(taglineFont, tagline)].ascent * taglineSize * 0.8;
    under = below + Math.max(size * 0.42 + 8, clearance);
  }
  sheet.text(
    lineAt({
      baseline: options.baseline + fromPt(under),
      x: SAFE + 0.02,
      paragraph: { text: tagline, font: taglineFont, size: taglineSize, color: words.color === "title" ? style.colors.title : style.colors.ink, align: "center", shrinkTo: 12 },
    }),
  );
  const years = lifespanText(context.meta);
  if (years && words.years) {
    sheet.text(
      lineAt({
        baseline: options.baseline + fromPt(under + 22),
        x: SAFE + 0.05,
        paragraph: { text: years, font: style.fonts.label, size: 10, tracking: 3, color: options.yearsColor ?? style.colors[words.yearsColor ?? "inkSoft"], align: "center" },
      }),
    );
  }
}

