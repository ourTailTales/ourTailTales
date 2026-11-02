import { FACE_METRICS } from "@/lib/book/design/font-metrics";
import {
  PAGE_PT,
  type DesignContext,
  type FontRole,
  type PageDesign,
  type Paragraph,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { FACES } from "@/lib/book/design/faces";
import { faceFor, layoutTextBlock, measure, wrap } from "@/lib/book/design/text";
import { isPhotoLayout, layoutNoteCount } from "@/lib/book/layouts";
import { CLOSING_LINE, possessivePetName } from "@/lib/book/pagination";
import { brand } from "@/lib/brand";
import type { BookMeta, BookPage, Chapter, DesignId, PlaceLabel } from "@/types/book";

/**
 * A book design: how every kind of page looks.
 *
 * Designs are pure functions of the page and the book. They never see a
 * renderer, a font file or the DOM, which is what lets the same design draw
 * the filmstrip thumbnail, the editor viewport and the 300ppi print file.
 */
export type BookDesign = {
  id: DesignId;
  name: string;
  /** One line for the design picker. */
  tagline: string;
  designPage: (page: BookPage, context: DesignContext) => PageDesign;
};

/** Normalized → points. */
export function toPt(value: number): number {
  return value * PAGE_PT;
}

/** Points → normalized. */
export function fromPt(value: number): number {
  return value / PAGE_PT;
}

/**
 * One line of words whose baseline sits at `baseline` (normalized, from the
 * top), across `x`..`x + w`. The block is exactly one line tall so the
 * baseline lands where asked in both renderers.
 */
export function lineAt(args: {
  baseline: number;
  x?: number;
  w?: number;
  rotation?: number;
  paragraph: Omit<Paragraph, "leading">;
}): TextBlock {
  const { paragraph } = args;
  const metrics = FACE_METRICS[faceFor(paragraph.font, paragraph.text)];
  const content = (metrics.ascent + metrics.descent) * paragraph.size;
  const x = args.x ?? 0;
  return {
    x,
    y: args.baseline - fromPt(metrics.ascent * paragraph.size),
    w: args.w ?? 1 - x * 2,
    h: fromPt(content),
    valign: "top",
    rotation: args.rotation,
    paragraphs: [{ ...paragraph, leading: content }],
  };
}

/**
 * A name, or any line meant to be set big, as large as it will go: on one
 * line, shrinking towards `oneLine` (the smallest the design sets it on one
 * line), and when even that is too wide — a name of sixty letters — on two
 * balanced lines at the size that fits, never below what the face reads at.
 * The last line's baseline sits at `baseline` either way, so whatever the
 * design sets under the name stays where it was; a second line goes above.
 */
export function nameLines(args: {
  baseline: number;
  x?: number;
  w?: number;
  rotation?: number;
  oneLine: number;
  paragraph: Omit<Paragraph, "leading" | "shrinkTo" | "maxLines" | "fill">;
  /** Line spacing of two lines, as a share of the size. */
  leading?: number;
}): TextBlock {
  const { paragraph } = args;
  const x = args.x ?? 0;
  const w = args.w ?? 1 - x * 2;
  const text = paragraph.text.replace(/\s+/g, " ").trim();
  const font = faceFor(paragraph.font, text);
  const tracking = paragraph.tracking ?? 0;
  const width = w * PAGE_PT - (paragraph.outline ? paragraph.outline.width * 2 : 0) - 2;
  const single = lineAt({ baseline: args.baseline, x, w, rotation: args.rotation, paragraph: { ...paragraph, shrinkTo: args.oneLine } });
  const floor = FACES[paragraph.font].minSize;
  if (measure(text, font, Math.max(args.oneLine, floor), tracking) <= width || !text.includes(" ")) return single;
  let size = paragraph.size;
  while (size > floor && wrap(text, font, size, width, tracking).length > 2) size -= 0.5;
  size = Math.max(size, floor);
  const lines = wrap(text, font, size, width, tracking);
  if (lines.length > 2) return single;
  // Balanced: the narrowest measure that still takes the same two lines.
  let narrow = width;
  while (narrow > width * 0.5 && wrap(text, font, size, narrow - 4, tracking).length === lines.length) narrow -= 4;
  const metrics = FACE_METRICS[font];
  const content = (metrics.ascent + metrics.descent) * size;
  // Room between the lines for a white edge and a solid shadow, when the letters have them.
  const leading = size * (args.leading ?? 1.08) + (paragraph.outline ? paragraph.outline.width : 0) + Math.max(0, paragraph.shadow?.dy ?? 0);
  const boxW = fromPt(narrow + 2 + (paragraph.outline ? paragraph.outline.width * 2 : 0));
  const left = paragraph.align === "center" ? x + (w - boxW) / 2 : paragraph.align === "right" ? x + w - boxW : x;
  // The last baseline: one leading under the first, which sits where a line's would in its box.
  const lastFromTop = leading + (leading - content) / 2 + metrics.ascent * size;
  return {
    x: left,
    y: args.baseline - fromPt(lastFromTop),
    w: boxW,
    h: fromPt(leading * 2),
    valign: "top",
    rotation: args.rotation,
    paragraphs: [{ ...paragraph, text, size, leading, maxLines: 2 }],
  };
}

/**
 * The book's last line: the one written for this pet with its last chapter,
 * or, for a book written before there were such lines, the standing one.
 */
export function closingLineOf(meta: Pick<BookMeta, "closingLine">): string {
  return meta.closingLine?.replace(/\s+/g, " ").trim() || CLOSING_LINE;
}

/**
 * Words that may run long — a closing line written for the book, a caption
 * — set as large as they will go: on one line at `size` when they fit,
 * otherwise wrapped over up to `maxLines`, stepping down towards `minSize`
 * (never below what the face reads at) until they fit the room. The block
 * is centred on `centre` and exactly as tall as what it sets, so nothing
 * placed after it has to guess where the words end.
 */
export function fittedWords(args: {
  paragraph: Omit<Paragraph, "leading" | "maxLines" | "shrinkTo" | "fill">;
  minSize?: number;
  x: number;
  w: number;
  centre: number;
  /** The most height the words may take, normalized. */
  room: number;
  maxLines?: number;
  /** Line spacing as a share of the size. */
  leading?: number;
}): TextBlock {
  const { paragraph } = args;
  const maxLines = args.maxLines ?? 3;
  const ratio = args.leading ?? 1.18;
  const floor = Math.max(args.minSize ?? paragraph.size * 0.55, FACES[paragraph.font].minSize);
  const width = args.w * PAGE_PT - (paragraph.outline ? paragraph.outline.width * 2 : 0) - 2;
  const font = faceFor(paragraph.font, paragraph.text);
  let size = paragraph.size;
  for (; size > floor; size -= 0.5) {
    const lines = wrap(paragraph.text, font, size, width, paragraph.tracking ?? 0);
    const tall = lines.length * size * ratio;
    const widest = Math.max(0, ...lines.map((line) => measure(line, font, size, paragraph.tracking ?? 0)));
    if (lines.length <= maxLines && fromPt(tall) <= args.room && widest <= width) break;
  }
  size = Math.max(size, floor);
  // Centred lines are balanced, never a long line and a word or two left over.
  let x = args.x;
  let w = args.w;
  if (paragraph.align === "center") {
    const count = wrap(paragraph.text, font, size, width, paragraph.tracking ?? 0).length;
    let narrow = width;
    while (count > 1 && narrow > width * 0.5 && wrap(paragraph.text, font, size, narrow - 4, paragraph.tracking ?? 0).length === count) narrow -= 4;
    w = Math.min(args.w, args.w - fromPt(width - narrow));
    x = args.x + (args.w - w) / 2;
  }
  const block: TextBlock = {
    x,
    y: 0,
    w,
    h: args.room,
    valign: "top",
    paragraphs: [{ ...paragraph, size, leading: size * ratio, maxLines }],
  };
  const used = fromPt(layoutTextBlock(block).used);
  return { ...block, y: args.centre - used / 2, h: Math.max(used, fromPt(size * ratio)) };
}

/** A paragraph at `scale` of its size, never below what its face reads at. */
function scaledParagraph(paragraph: Paragraph, scale: number): Paragraph {
  if (scale === 1) return paragraph;
  const s = Math.max(scale, Math.min(1, FACES[paragraph.font].minSize / paragraph.size));
  return {
    ...paragraph,
    size: paragraph.size * s,
    ...(paragraph.leading !== undefined ? { leading: paragraph.leading * s } : {}),
    ...(paragraph.tracking !== undefined ? { tracking: paragraph.tracking * s } : {}),
    ...(paragraph.gap !== undefined ? { gap: paragraph.gap * s } : {}),
    ...(paragraph.shrinkTo !== undefined ? { shrinkTo: Math.max(FACES[paragraph.font].minSize, paragraph.shrinkTo * s) } : {}),
  };
}

/**
 * Whether a block's words all fit it as the design set them: none cut, none
 * past its edges, none standing below its foot, and none made smaller than
 * the design's own smallest for them.
 */
export function wordsFit(block: TextBlock): boolean {
  const laid = layoutTextBlock(block);
  if (laid.cut || laid.used > laid.height + 0.5) return false;
  return laid.lines.every((line) => {
    const paragraph = block.paragraphs[line.paragraph]!;
    return line.size >= Math.min(paragraph.size, paragraph.shrinkTo ?? paragraph.size) - 1e-6;
  });
}

/**
 * The words of a label, a ticket or a tag fitted to its fixed box, the
 * longest place name and region the book can be given included: as set
 * when they fit; otherwise with a line that would be cut let onto a second
 * (a long region, a hyphenated town), and then all of them a step smaller
 * together — never below what each face reads at — until they do. Words
 * that do not fit even then are left as set, for the cut to be reported.
 */
export function fitWords(block: TextBlock, least = 0.62): TextBlock {
  if (wordsFit(block)) return block;
  const wrapped: TextBlock = {
    ...block,
    paragraphs: block.paragraphs.map((paragraph) => {
      if (paragraph.shrinkTo !== undefined) {
        const { shrinkTo: _shrink, ...rest } = paragraph;
        void _shrink;
        return { ...rest, maxLines: 2 };
      }
      return paragraph.maxLines === 1 ? { ...paragraph, maxLines: 2 } : paragraph;
    }),
  };
  for (let scale = 1; scale >= least - 1e-9; scale -= 0.04) {
    for (const variant of [block, wrapped]) {
      const candidate = { ...variant, paragraphs: variant.paragraphs.map((paragraph) => scaledParagraph(paragraph, scale)) };
      if (wordsFit(candidate)) return candidate;
    }
  }
  return block;
}

/**
 * The line the book wrote about a page of photographs alone — a page whose
 * layout keeps no column for words — set in the band a design leaves for
 * it: the caption on up to two lines, as large as it will go between
 * `body.size` and what the face reads at, with the date under it when the
 * page has not already printed one. The block is exactly as tall as what
 * it sets and centred between `top` and `bottom`, so a label can be cut
 * round it.
 */
export function captionWords(args: {
  caption: string;
  date: string | null;
  x: number;
  w: number;
  top: number;
  bottom: number;
  body: { font: FontRole; size: number; color: string; minSize?: number; leading?: number };
  meta: { font: FontRole; size: number; color: string; tracking?: number; uppercase?: boolean };
  align?: "left" | "center";
  rotation?: number;
}): TextBlock {
  const { body, meta } = args;
  const align = args.align ?? "center";
  const ratio = body.leading ?? 1.22;
  const text = args.caption.replace(/\s+/g, " ").trim();
  const floor = Math.max(body.minSize ?? body.size * 0.75, FACES[body.font].minSize);
  const width = args.w * PAGE_PT - 2;
  const font = faceFor(body.font, text);
  const room = args.bottom - args.top;
  const paragraphsAt = (size: number): Paragraph[] => [
    { text, font: body.font, size, leading: size * ratio, color: body.color, align, maxLines: 2 },
    ...(args.date
      ? [{ text: args.date, font: meta.font, size: meta.size, color: meta.color, tracking: meta.tracking, uppercase: meta.uppercase, align, gap: size * 0.3 }]
      : []),
  ];
  let size = body.size;
  for (; size > floor; size -= 0.5) {
    const lines = wrap(text, font, size, width, 0);
    if (lines.length > 2) continue;
    const used = fromPt(layoutTextBlock({ x: args.x, y: 0, w: args.w, h: 1, valign: "top", paragraphs: paragraphsAt(size) }).used);
    if (used <= room) break;
  }
  size = Math.max(size, floor);
  const paragraphs = paragraphsAt(size);
  // Two lines are balanced rather than one long and a word left over: the
  // block narrows for as long as the words still take the same lines.
  const count = wrap(text, font, size, width, 0).length;
  let narrow = width;
  if (count > 1) {
    while (narrow > width * 0.5 && wrap(text, font, size, narrow - 4, 0).length === count) narrow -= 4;
  }
  const w = Math.min(args.w, fromPt(narrow + 2));
  const x = align === "center" ? args.x + (args.w - w) / 2 : args.x;
  const used = fromPt(layoutTextBlock({ x, y: 0, w, h: room, valign: "top", paragraphs }).used);
  const h = Math.min(Math.max(used, fromPt(size * ratio)), Math.max(room, fromPt(size * ratio)));
  return {
    x,
    y: (args.top + args.bottom) / 2 - h / 2,
    w,
    h,
    valign: "top",
    ...(args.rotation ? { rotation: args.rotation } : {}),
    paragraphs,
  };
}

/**
 * The small line under the imprint that says where the book came from and
 * where to show it off. On a page every book already has, so it adds no page
 * and changes no price.
 */
export const IMPRINT_SHARE_LINE = `Made with ${brand.name}. Show us yours: @${brand.instagram.handle}`;

/**
 * The imprint's quiet lines, centred near the foot of the page: the name, where
 * the photographs came from, how it was printed, and, a little apart, where to
 * share it.
 */
export function imprintTexts(
  context: DesignContext,
  options: { font?: FontRole; size?: number; color?: string; top?: number } = {},
): TextBlock[] {
  const color = options.color ?? context.palette.inkFaint;
  const font = options.font ?? "sans";
  const size = options.size ?? 9;
  const top = options.top ?? 0.78;
  return [
    lineAt({
      baseline: top,
      paragraph: { text: "ourTailTales", font: "sans", size: 9, tracking: 3.4, color, align: "center" },
    }),
    lineAt({
      baseline: top + fromPt(31.5),
      paragraph: {
        text: `Made from ${possessivePetName(context.meta.petName)} own photographs.`,
        font,
        size,
        color,
        align: "center",
      },
    }),
    lineAt({
      baseline: top + fromPt(31.5 + size * 1.55),
      paragraph: { text: "Printed and bound on demand.", font, size, color, align: "center" },
    }),
    lineAt({
      baseline: top + fromPt(31.5 + size * 1.55 * 2 + size * 1.2),
      paragraph: { text: IMPRINT_SHARE_LINE, font, size, color, align: "center" },
    }),
  ];
}

/** The page's hero photo, if it has one. */
export function heroOf(page: BookPage): string | undefined {
  return page.photoIds[0];
}

/* ------------------------------ page notes ------------------------------ */

/**
 * What a caption layout's note slot has to say.
 *
 * Three deep, and the first one that exists wins: the owner's own words, then
 * the line written for this page when the chapter was written, then the month
 * its photographs were taken. Under all of it sits the date and, once per
 * page, the place — so a page always has something true to say, and the
 * owner's own words always come first.
 */
export type PageNote = {
  /** The owner's words, or null. */
  text: string | null;
  /** "June 2019", from the photograph on this page, or the chapter's own line. */
  date: string | null;
  /** "Lake Tahoe" — only ever on a page's first note. */
  place: string | null;
};

/** The notes a page carries, one per slot its layout keeps room for. */
export function pageNotes(page: BookPage, context: DesignContext): PageNote[] {
  const slots = isPhotoLayout(page.layoutId) ? layoutNoteCount(page.layoutId) : 0;
  if (slots === 0) return [];

  return Array.from({ length: slots }, (_, index) => {
    const written = page.notes?.[index];
    // Two notes on a page of two photographs belong one to each.
    const photoId = slots === page.photoIds.length ? page.photoIds[index] : page.photoIds[0];
    const date = (photoId ? context.captionOf(photoId) : null) ?? chapterDate(context);
    const own = typeof written === "string" && written.trim() ? written.trim() : null;
    // The written-for-you line goes on the page's first note only: on a page
    // of two, the second photograph keeps its own date rather than repeating
    // a line about the pair.
    const given = index === 0 && page.caption?.trim() ? page.caption.trim() : null;
    return {
      text: own ?? given,
      date,
      place: index === 0 && slots === 1 ? pagePlaceName(page, context) : null,
    };
  });
}

function chapterDate(context: DesignContext): string | null {
  const label = context.chapter?.dateLabel.trim();
  return label ? label : null;
}

/** How far from a place's middle a photograph may be and still be said to be there, km. */
const PAGE_PLACE_KM = 40;

/**
 * Where a page's photographs were taken, by name, for the line under them.
 *
 * A chapter's first place used to stand for every page in it, so the five
 * stops of a road trip were each printed "Flagstaff". A chapter in one
 * place still says it on every page; a chapter in several says the one the
 * page's first photograph is near, and nothing at all where that cannot be
 * told (a place saved before places knew where they were, a photograph
 * with no position, or one far from every place the chapter names).
 */
export function pagePlaceName(page: Pick<BookPage, "photoIds">, context: DesignContext): string | null {
  const places = context.chapter?.places ?? [];
  const nameOf = (place: PlaceLabel): string | null => (place.city || place.region || place.country || "").trim() || null;
  if (places.length === 0) return null;
  if (places.length === 1) return nameOf(places[0]!);
  const point = page.photoIds.map((id) => context.pointOf?.(id)).find(Boolean);
  if (!point) return null;
  let best: PlaceLabel | null = null;
  let bestKm = Infinity;
  for (const place of places) {
    if (typeof place.lat !== "number" || typeof place.lng !== "number") continue;
    const km = haversineKm(point, { lat: place.lat, lng: place.lng });
    if (km < bestKm) {
      best = place;
      bestKm = km;
    }
  }
  return best && bestKm <= PAGE_PLACE_KM ? nameOf(best) : null;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** True for a note with nothing at all to print. */
export function isEmptyNote(note: PageNote): boolean {
  return !note.text && !note.date && !note.place;
}

export type NoteStyle = {
  /** The owner's words. */
  body: { font: FontRole; size: number; leading?: number; color: string; maxLines?: number };
  /** The date line, and the place beside it. */
  meta: { font: FontRole; size: number; color: string; tracking?: number; uppercase?: boolean };
  /** The date on its own, when there are no words to head. */
  alone?: { font: FontRole; size: number; color: string };
  align?: "left" | "center" | "right";
};

/**
 * One note, set as paragraphs: the owner's words with the date under them,
 * or — when they wrote none — the date alone, set larger, the way a date is
 * written on an album page rather than filed under a caption.
 */
export function noteParagraphs(note: PageNote, style: NoteStyle): Paragraph[] {
  const align = style.align ?? "left";
  const meta = [note.date, note.place].filter(Boolean).join("  ·  ");

  if (!note.text) {
    if (!meta) return [];
    const alone = style.alone ?? { font: style.body.font, size: style.body.size, color: style.body.color };
    return [{ text: meta, font: alone.font, size: alone.size, color: alone.color, align }];
  }

  const paragraphs: Paragraph[] = [
    {
      text: note.text,
      font: style.body.font,
      size: style.body.size,
      leading: style.body.leading,
      color: style.body.color,
      align,
      maxLines: style.body.maxLines,
      // Takes the room the block has and no more: a long note on a shallow
      // band ends on an ellipsis rather than running across the photographs.
      fill: true,
    },
  ];
  if (meta) {
    paragraphs.push({
      text: meta,
      font: style.meta.font,
      size: style.meta.size,
      color: style.meta.color,
      tracking: style.meta.tracking,
      uppercase: style.meta.uppercase,
      align,
      gap: style.body.size * 0.75,
    });
  }
  return paragraphs;
}

/** How tall the words in a block actually stand, normalized. */
export function textHeight(block: TextBlock): number {
  return fromPt(layoutTextBlock(block).used);
}

/* ------------------------------ where and when ------------------------------ */

/**
 * Where a chapter mostly happened, by its smallest name ("Cannon Beach"),
 * and the larger place round it ("Oregon, United States"). Null where the
 * photographs carried no place at all.
 */
export function chapterPlace(chapter: Chapter): { name: string | null; region: string | null } {
  const place = chapter.places?.[0];
  if (!place) return { name: null, region: null };
  const name = (place.city || place.region || place.country || "").trim() || null;
  const region = [place.city ? place.region : null, place.country].filter(Boolean).join(", ").trim() || null;
  return { name, region };
}

/** "Summer 2019 · Cannon Beach": the line that tells a reader when and where a chapter was. */
export function whenAndWhere(chapter: Chapter): string {
  return [chapter.dateLabel.trim(), chapterPlace(chapter).name].filter(Boolean).join("  ·  ");
}
