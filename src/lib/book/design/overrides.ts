import { IMPRINT_SHARE_LINE, chapterPlace, closingLineOf, pageNotes, whenAndWhere } from "@/lib/book/design/common";
import { SCRAPBOOK_THEMES, isScrapbookTheme } from "@/lib/book/design/designs/registry";
import { FACES, FACE_IDS, type FaceId } from "@/lib/book/design/faces";
import {
  boxPolygon,
  ornamentHeight,
  ornamentPolygon,
  photoPlacement,
  photoPolygon,
  polygonBounds,
  polygonsTouch,
  printPolygon,
  textPolygon,
  type Polygon,
  type Vec,
} from "@/lib/book/design/geometry";
import { artOf, hasArt, solidTint, type Tint } from "@/lib/book/design/ornaments/art";
import { pathThrough, scale as scaleMatrix } from "@/lib/book/design/paths";
import {
  lifespanText,
  numberWord,
  romanNumeral,
  type ArcText,
  type DesignContext,
  type Doodle,
  type OrnamentShape,
  type PageDesign,
  type Paragraph,
  type Print,
  type Rotated,
  type Shape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { layoutTextBlock } from "@/lib/book/design/text";
import { DECOR_EDGE } from "@/lib/book/design/themes/decorate";
import { STICKERS, forPet, petKind } from "@/lib/book/design/themes/kits";
import { styleFor } from "@/lib/book/design/themes/styles";
import { boundEdge, safeBounds } from "@/lib/book/gutter";
import { SPINE_SIDE_SAFETY_INCHES } from "@/lib/book/coverGeometry";
import { BLEED_INCHES, PAGE_INCHES, SAFE } from "@/lib/book/layouts";
import { photoPageIndex, titlePageHeading } from "@/lib/book/pagination";
import { brand } from "@/lib/brand";
import type { AddedOrnament, BookPage, ElementEdit, PageEdits } from "@/types/book";
import type { ThemeId } from "@/types/theme";

/**
 * The owner's edits, laid over whatever a theme drew.
 *
 * A theme turns a page into a `PageDesign` and knows nothing about anybody
 * changing it. This is the one layer between the theme and the two renderers
 * (`DesignView` on screen, `drawDesign` in the print file): it finds every
 * element on the page again — every block of words, photograph, ornament and
 * doodle — gives each a stable id worked out from the design itself rather
 * than from any theme, and applies the owner's changes to it (`PageEdits`).
 * Both renderers draw what comes out of here, so a moved title is moved in
 * the same place on screen and on paper, and a theme added after this was
 * written is editable without a line of it knowing.
 *
 * Every change is checked on the way through. Words and photographs stay
 * inside the print-safe area (or no further out than the design itself put
 * them), words never shrink below the size their face reads at, a sticker
 * the owner moves is kept off the pet's face where the design knows where it
 * is, and what still looks wrong — words over a photograph, a sticker over
 * words — is reported (`EditProblem`) rather than quietly printed.
 *
 * Ids, by kind:
 *
 *   t:<role>[:n]   words, by what they say: `t:title`, `t:story`, `t:note-0`,
 *                  `t:name`, `t:closing`, `t:date`… (`n` from the second of a
 *                  role on a page); `t:words:n` for words with no role
 *   p:<n>          the nth photograph
 *   o:<art>[:n]    an ornament, by its drawing
 *   d:<kind>[:n]   a doodle
 *   a:<id>         a sticker the owner added (`PageEdits.added`)
 */

/* ------------------------------ where ------------------------------ */

/**
 * Which square the design is laid out on: an interior page's full bleed
 * (`page`), or the trim of a cover board (`cover`, `design/cover.ts`).
 */
export type EditSpace = "page" | "cover";

/** How far words and photographs keep from each edge, as a share of the design's square. */
export const SAFE_EDGE: Record<EditSpace, number> = {
  // Lulu's half inch inside the trim, on the 8.75in bleed page.
  page: SAFE,
  // Half an inch inside a cover board's 8.5in trim.
  cover: 0.5 / 8.5,
};

/** How far a moved ornament keeps from each edge, unless it is meant to run off. */
const ORNAMENT_EDGE: Record<EditSpace, number> = { page: DECOR_EDGE, cover: 0.04 };

/** Inside this much of the safe line, an edited element is "near the trim". */
const NEAR_TRIM = 0.012;

/** What the layer needs to know to edit a page. */
export type EditArgs = {
  /** The interior page, or null for one of the cover's two boards. */
  page: BookPage | null;
  /** Which board, for a cover. */
  surface?: "cover" | "back";
  context: DesignContext;
  /** The book's theme as drawn now. */
  theme: ThemeId;
  space: EditSpace;
};

/* ------------------------------ elements ------------------------------ */

export type ElementLayer = "texts" | "prints" | "under" | "over" | "doodles" | "arcs";
export type ElementRef = { layer: ElementLayer; index: number };
export type ElementKind = "text" | "photo" | "ornament" | "doodle";

/** One thing on the page the owner can select. */
export type PageElement = {
  id: string;
  kind: ElementKind;
  /** What it is on the page: `title`, `note-0`, `photo`, `sticker`… */
  role: string;
  /** What a screen reader calls it: "Chapter title", "Photo 2", "Sticker: heart". */
  label: string;
  ref: ElementRef;
  /** Where it was before anything the owner hid was taken out: its place in the theme's own layers. */
  origin?: ElementRef;
  /**
   * What goes with it when it moves: the card under a note, the tape on the
   * card, the patterned paper behind a photograph, the wreath round one, the
   * words on a luggage tag.
   */
  followers: ElementRef[];
  /** One the owner added. */
  added: boolean;
  /** Where it is: centre, size and turn, in the design's square. */
  box: Rotated;
  /** Its outline on the page. */
  polygon: Polygon;
  /** A photograph: which. */
  photoId?: string;
  /** An ornament meant to run off the page's edge. */
  bleed?: boolean;
  /** Whether the owner has changed it. */
  edited: boolean;
};

/** Something an edit left looking wrong, or that the layer had to correct. */
export type EditProblem = {
  id: string;
  kind:
    | "words-over-photo"
    | "words-overlap"
    | "covers-words"
    | "photos-overlap"
    | "near-trim"
    | "kept-inside"
    | "kept-legible"
    | "off-face"
    /** Words too long for their place even at the smallest they read at: printed as they are, they end cut short. */
    | "words-cut"
    /**
     * Words the owner changed that still reach past the print-safe line after
     * being moved back and set as small as they read: as they are, they print
     * into the trim or off the page.
     */
    | "past-trim";
  /** `warn` is worth a look before printing; `info` is what the layer did about it. */
  severity: "warn" | "info";
  message: string;
  /** For words that do not fit: what the words that do not fit are (`title`, `story`…), where known. */
  roles?: string[];
};

/** What the editor says beside words too long for their place (`words-cut`). */
export const WORDS_CUT_MESSAGE = "These words are too long to fit here, so they would print cut short. Shorten them to print them whole.";

/** A page with the owner's edits applied, and everything the editor needs about it. */
export type EditedPage = {
  design: PageDesign;
  /** Every selectable element, as drawn. */
  elements: PageElement[];
  /** Elements the owner took off the page, so they can be put back. */
  hidden: PageElement[];
  problems: EditProblem[];
  /**
   * The edits were made in another theme: their positions, faces and
   * colours were set aside, and only their words kept.
   */
  stale: boolean;
  /**
   * Each moved element's move as it was actually drawn, after keeping it on
   * the page. The editor carries on from these, so dragging past an edge and
   * back never has a dead zone in it.
   */
  effective: Record<string, Required<Pick<ElementEdit, "dx" | "dy" | "scale" | "rotate">>>;
  /**
   * How large the page's own content is drawn: 1, or less on a page made
   * room for the binding or the hinge. Recorded on a sticker as it is placed
   * (`AddedOrnament.placedScale`).
   */
  contentScale: number;
};

/* ------------------------------ the page's edits ------------------------------ */

/** The edits stored for an interior page, wherever they live on the book. */
export function pageEditsOf(page: BookPage, context: Pick<DesignContext, "meta" | "chapter">): PageEdits | undefined {
  switch (page.kind) {
    case "title":
      return context.meta.pageEdits?.title;
    case "closing":
      return context.meta.pageEdits?.closing;
    case "imprint":
      return context.meta.pageEdits?.imprint;
    case "chapter-opener":
      return context.chapter?.openerEdits;
    case "photos": {
      const index = photoPageIndex(page);
      return index === null ? undefined : (context.chapter?.pageEdits?.[index] ?? undefined);
    }
    default:
      return undefined;
  }
}

/** Whether there is anything at all to apply. */
export function hasPageEdits(edits: PageEdits | null | undefined): edits is PageEdits {
  if (!edits) return false;
  if ((edits.added?.length ?? 0) > 0) return true;
  return Object.values(edits.elements ?? {}).some((edit) => edit && Object.keys(edit).length > 0);
}

/* ------------------------------ words: which is which ------------------------------ */

type Candidate = { role: string; label: string; text: string };

function norm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"‘’'«»]/g, "")
    .replace(/…$/u, "")
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:!?·–—-]+$/u, "")
    .trim();
}

function matches(paragraph: string, candidate: string): boolean {
  const a = norm(paragraph);
  const b = norm(candidate);
  if (!a || !b) return false;
  if (a === b) return true;
  // A long line cut short, a story set over two blocks, a date with a place after it.
  if (a.length >= 4 && b.length >= 4) return b.startsWith(a) || a.startsWith(b) || b.includes(a);
  return false;
}

/** What the words on this page could be, most specific first. */
function candidatesFor(args: EditArgs): Candidate[] {
  const { page, context } = args;
  const { meta, chapter } = context;
  const out: Candidate[] = [];
  const add = (role: string, label: string, text: string | null | undefined) => {
    if (text && text.trim()) out.push({ role, label, text });
  };

  if (page?.kind === "photos") {
    pageNotes(page, context).forEach((note, index) => {
      add(`note-${index}`, index === 0 ? "Your words" : `Words for photo ${index + 1}`, note.text);
    });
    add("caption", "Caption", page.caption);
  }
  if (chapter && (page?.kind === "chapter-opener" || page?.kind === "photos")) {
    add("title", "Chapter title", chapter.title);
    add("story", "Chapter story", chapter.blurb);
    add("place", "Place", chapterPlace(chapter).name);
    add("date", "Date and place", whenAndWhere(chapter));
    add("date", "Date line", chapter.dateLabel);
    const number = chapter.index + 1;
    add("number", "Chapter number", `Chapter ${numberWord(number)}`);
    add("number", "Chapter number", `Chapter ${number}`);
    add("number", "Chapter number", `Chapter ${romanNumeral(number)}`);
    add("number", "Chapter number", numberWord(number));
  }
  if (page?.kind === "photos") {
    for (const id of page.photoIds) add("date", "Date", context.captionOf(id));
  }

  add("closing", "Closing line", closingLineOf(meta));
  add("name", "Their name", meta.petName);
  add("years", "Years", lifespanText(meta));
  add("heading", "Heading", titlePageHeading(meta.petName));
  add("heading", "Heading", meta.petName.trim() ? `Places ${meta.petName.trim()} has been` : "Places we've been");
  add("heading", "Heading", "The places");
  if (isScrapbookTheme(args.theme)) {
    const tagline = SCRAPBOOK_THEMES[args.theme].tagline;
    add("tagline", "Tagline", tagline.cheerful);
    add("tagline", "Tagline", tagline.memorial);
  }
  add("brand", "Imprint", brand.name);
  add("brand", "Imprint", brand.domain);
  add("brand", "Imprint", IMPRINT_SHARE_LINE);
  return out;
}

/** What one paragraph of words is, for the editor's labels: "Chapter number", "Date and place"… or null. */
export function paragraphLabel(text: string, args: EditArgs): string | null {
  if (!text.trim()) return null;
  return candidatesFor(args).find((candidate) => matches(text, candidate.text))?.label ?? null;
}

/** A block is named for the most telling thing it says: "Chapter One" over a title is the title. */
function roleOf(block: TextBlock, candidates: Candidate[]): Candidate | null {
  for (const candidate of candidates) {
    if (block.paragraphs.some((paragraph) => paragraph.text.trim() && matches(paragraph.text, candidate.text))) return candidate;
  }
  return null;
}

/* ------------------------------ geometry helpers ------------------------------ */

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

function boundsOf(polygons: readonly Polygon[]): Bounds {
  const all = polygons.flat();
  if (all.length === 0) return { minX: 0.5, minY: 0.5, maxX: 0.5, maxY: 0.5 };
  return polygonBounds(all);
}

function boxFromPolygon(polygon: Polygon, rotation: number): Rotated {
  const [a, b, c] = polygon as [Vec, Vec, Vec, Vec];
  const cx = polygon.reduce((sum, point) => sum + point[0], 0) / polygon.length;
  const cy = polygon.reduce((sum, point) => sum + point[1], 0) / polygon.length;
  return { cx, cy, w: Math.hypot(b[0] - a[0], b[1] - a[1]), h: Math.hypot(c[0] - b[0], c[1] - b[1]), rotation };
}

function insideBox(box: Rotated, x: number, y: number, pad = 0): boolean {
  const radians = (-box.rotation * Math.PI) / 180;
  const dx = x - box.cx;
  const dy = y - box.cy;
  const lx = dx * Math.cos(radians) - dy * Math.sin(radians);
  const ly = dx * Math.sin(radians) + dy * Math.cos(radians);
  return Math.abs(lx) <= box.w / 2 + pad && Math.abs(ly) <= box.h / 2 + pad;
}

function insidePolygon(polygon: Polygon, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function shapeBox(shape: Shape): Rotated | null {
  switch (shape.kind) {
    case "rect":
    case "tape":
    case "path":
      return { cx: shape.cx, cy: shape.cy, w: shape.w, h: shape.h, rotation: shape.rotation };
    case "circle":
      return { cx: shape.cx, cy: shape.cy, w: shape.r * 2, h: shape.r * 2, rotation: 0 };
    case "ornament":
      return { cx: shape.cx, cy: shape.cy, w: shape.size, h: ornamentHeight(shape), rotation: shape.rotation };
    default:
      return null;
  }
}

function shapePolygon(shape: Shape): Polygon | null {
  if (shape.kind === "ornament") return ornamentPolygon(shape);
  if (shape.kind === "line") return boxPolygon({ cx: (shape.x1 + shape.x2) / 2, cy: (shape.y1 + shape.y2) / 2, w: Math.abs(shape.x2 - shape.x1) + 0.002, h: Math.abs(shape.y2 - shape.y1) + 0.002, rotation: 0 });
  const box = shapeBox(shape);
  return box ? boxPolygon(box) : null;
}

function arcPolygonOf(arc: ArcText): Polygon {
  const outer = (arc.r + arc.size) / 630;
  return boxPolygon({ cx: arc.cx, cy: arc.cy, w: outer * 2, h: outer * 2, rotation: 0 });
}

/** The outline of whatever a ref points at. */
function polygonOfRef(design: PageDesign, ref: ElementRef): Polygon | null {
  switch (ref.layer) {
    case "texts": {
      const block = design.texts[ref.index];
      return block ? textPolygon(block) : null;
    }
    case "prints": {
      const print = design.prints[ref.index];
      return print ? printPolygon(print) : null;
    }
    case "under":
    case "over": {
      const shape = design[ref.layer][ref.index];
      return shape ? shapePolygon(shape) : null;
    }
    case "doodles": {
      const doodle = design.doodles[ref.index];
      return doodle ? boxPolygon({ cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size, rotation: doodle.rotation }) : null;
    }
    case "arcs": {
      const arc = design.arcs?.[ref.index];
      return arc ? arcPolygonOf(arc) : null;
    }
  }
}

function area(box: Rotated): number {
  return box.w * box.h;
}

function prettyArt(art: string): string {
  const words = art.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim().toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : "Decoration";
}

/** Ornaments as big as the page are its paper, not a thing on it. */
function isPagePiece(shape: OrnamentShape): boolean {
  return shape.size >= 0.95;
}

/* ------------------------------ finding the elements ------------------------------ */

function textBox(block: TextBlock): { box: Rotated; polygon: Polygon } {
  const polygon = textPolygon(block);
  const rotation = block.rotation ?? 0;
  if (!polygon) {
    const box = { cx: block.x + block.w / 2, cy: block.y + block.h / 2, w: block.w, h: block.h, rotation };
    return { box, polygon: boxPolygon(box) };
  }
  return { box: boxFromPolygon(polygon, rotation), polygon };
}

/**
 * Every element on a page as a theme drew it, with ids that do not depend on
 * which theme that was. The same page drawn twice gets the same ids; the
 * same words in another theme get the same id too (`t:title` is the chapter
 * title in every theme), which is what lets words survive a change of look.
 */
export function identifyElements(design: PageDesign, args: EditArgs): PageElement[] {
  const elements: PageElement[] = [];
  const counts = new Map<string, number>();
  const idFor = (base: string): string => {
    const seen = (counts.get(base) ?? 0) + 1;
    counts.set(base, seen);
    return seen === 1 ? base : `${base}:${seen}`;
  };
  /** Shapes already moving with something, so nothing claims them twice. */
  const claimed = new Set<string>();
  const key = (ref: ElementRef) => `${ref.layer}:${ref.index}`;

  // Photographs first: the paper behind one and the wreath round one go with it.
  design.prints.forEach((print, index) => {
    const ref: ElementRef = { layer: "prints", index };
    const followers: ElementRef[] = [];
    const polygon = printPolygon(print);
    for (const layer of ["under", "over"] as const) {
      design[layer].forEach((shape, shapeIndex) => {
        const shapeRef = { layer, index: shapeIndex };
        if (claimed.has(key(shapeRef))) return;
        const box = shapeBox(shape);
        if (!box) return;
        if (shape.kind === "ornament") {
          // A frame: centred on the photograph and at least as big as it.
          if (isPagePiece(shape)) return;
          if (!insidePolygon(polygon, shape.cx, shape.cy)) return;
          if (shape.size < Math.max(print.w, print.h) * 0.8) return;
        } else {
          if (layer !== "under") return;
          // Patterned paper behind it: round the photograph's middle, not much bigger.
          if (!insideBox(box, print.cx, print.cy)) return;
          if (area(box) > area(print) * 1.9 + 0.01 || area(box) > 0.3) return;
        }
        claimed.add(key(shapeRef));
        followers.push(shapeRef);
      });
    }
    elements.push({
      id: idFor(`p:${index}`),
      kind: "photo",
      role: "photo",
      label: `Photo ${index + 1}`,
      ref,
      followers,
      added: false,
      box: { cx: print.cx, cy: print.cy, w: print.w, h: print.h, rotation: print.rotation },
      polygon,
      photoId: print.photoId,
      edited: false,
    });
  });

  // Ornaments next, so a label claims the words written on it.
  const ornaments: { element: PageElement; shape: OrnamentShape }[] = [];
  for (const layer of ["under", "over"] as const) {
    design[layer].forEach((shape, index) => {
      if (shape.kind !== "ornament" || isPagePiece(shape)) return;
      const ref = { layer, index };
      if (claimed.has(key(ref))) return;
      const sticker = Boolean(shape.sticker);
      const element: PageElement = {
        id: idFor(`o:${shape.art}`),
        kind: "ornament",
        role: sticker ? "sticker" : "ornament",
        label: `${sticker ? "Sticker" : "Decoration"}: ${prettyArt(shape.art).toLowerCase()}`,
        ref,
        followers: [],
        added: false,
        box: shapeBox(shape)!,
        polygon: ornamentPolygon(shape),
        bleed: Boolean(shape.bleed),
        edited: false,
      };
      elements.push(element);
      ornaments.push({ element, shape });
    });
  }

  // Words. A block reads as what it says; a card under it goes with it.
  const candidates = candidatesFor(args);
  const unknown = { count: 0 };
  const textElements: PageElement[] = [];
  design.texts.forEach((block, index) => {
    const ref: ElementRef = { layer: "texts", index };
    const { box, polygon } = textBox(block);
    const role = roleOf(block, candidates);
    const id = role ? idFor(`t:${role.role}`) : `t:words:${(unknown.count += 1)}`;
    const element: PageElement = {
      id,
      kind: "text",
      role: role?.role ?? "words",
      label: role?.label ?? "Words",
      ref,
      followers: [],
      added: false,
      box,
      polygon,
      edited: false,
    };
    // Words written on a label move with the label: a drawing with somewhere
    // to write on it, or one laid over the words (the designs keep every
    // other ornament off them). A wash of colour under the words is neither.
    const host = ornaments.find(
      ({ element: entry, shape }) =>
        (entry.ref.layer === "over" || Boolean(artOf(shape.art).textBoxes)) &&
        insidePolygon(ornamentPolygon(shape), box.cx, box.cy),
    );
    if (host) host.element.followers.push(ref);
    textElements.push(element);
    elements.push(element);
  });

  // The card a block is written on: the smallest piece of paper under its
  // middle that is not the page itself, and the tape holding that card.
  const byArea = [...textElements].sort((a, b) => area(b.box) - area(a.box));
  for (const element of byArea) {
    const cards: Rotated[] = [];
    for (const layer of ["under", "over"] as const) {
      design[layer].forEach((shape, index) => {
        const ref = { layer, index };
        if (claimed.has(key(ref))) return;
        if (shape.kind !== "path" && shape.kind !== "rect" && shape.kind !== "circle") return;
        const box = shapeBox(shape)!;
        if (area(box) > 0.25 || !insideBox(box, element.box.cx, element.box.cy)) return;
        if (area(box) < area(element.box) * 0.5) return;
        claimed.add(key(ref));
        element.followers.push(ref);
        cards.push(box);
      });
    }
    if (cards.length === 0) continue;
    for (const layer of ["under", "over"] as const) {
      design[layer].forEach((shape, index) => {
        const ref = { layer, index };
        if (claimed.has(key(ref)) || shape.kind !== "tape") return;
        if (!cards.some((card) => insideBox(card, shape.cx, shape.cy, 0.03))) return;
        claimed.add(key(ref));
        element.followers.push(ref);
      });
    }
    // Other words on the same card (a label bar over a note) go with it too.
    for (const other of textElements) {
      if (other === element) continue;
      if (cards.some((card) => insideBox(card, other.box.cx, other.box.cy))) {
        if (!element.followers.some((ref) => ref.layer === "texts" && ref.index === other.ref.index)) {
          element.followers.push(other.ref);
        }
      }
    }
  }

  // Words round a ring go with the ring.
  (design.arcs ?? []).forEach((arc, index) => {
    const host = ornaments.find(
      ({ element: entry, shape }) => entry.ref.layer === "over" && insidePolygon(ornamentPolygon(shape), arc.cx, arc.cy),
    );
    if (host) host.element.followers.push({ layer: "arcs", index });
  });

  design.doodles.forEach((doodle, index) => {
    elements.push({
      id: idFor(`d:${doodle.kind}`),
      kind: "doodle",
      role: "doodle",
      label: `Doodle: ${doodle.kind}`,
      ref: { layer: "doodles", index },
      followers: [],
      added: false,
      box: { cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size, rotation: doodle.rotation },
      polygon: boxPolygon({ cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size, rotation: doodle.rotation }),
      edited: false,
    });
  });

  return elements;
}

/* ------------------------------ moving things ------------------------------ */

type Move = { dx: number; dy: number; scale: number; rotate: number; px: number; py: number };

function movePoint(x: number, y: number, move: Move): [number, number] {
  const radians = (move.rotate * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const lx = (x - move.px) * move.scale;
  const ly = (y - move.py) * move.scale;
  return [move.px + lx * cos - ly * sin + move.dx, move.py + lx * sin + ly * cos + move.dy];
}

function scaleParagraph(paragraph: Paragraph, s: number): Paragraph {
  if (s === 1) return paragraph;
  return {
    ...paragraph,
    size: paragraph.size * s,
    ...(paragraph.leading !== undefined ? { leading: paragraph.leading * s } : {}),
    ...(paragraph.tracking !== undefined ? { tracking: paragraph.tracking * s } : {}),
    ...(paragraph.gap !== undefined ? { gap: paragraph.gap * s } : {}),
    ...(paragraph.shrinkTo !== undefined ? { shrinkTo: paragraph.shrinkTo * s } : {}),
    ...(paragraph.insetRight !== undefined ? { insetRight: paragraph.insetRight * s } : {}),
    ...(paragraph.outline ? { outline: { ...paragraph.outline, width: paragraph.outline.width * s } } : {}),
    ...(paragraph.shadow ? { shadow: { ...paragraph.shadow, dx: paragraph.shadow.dx * s, dy: paragraph.shadow.dy * s } } : {}),
  };
}

function moveBlock(block: TextBlock, move: Move): TextBlock {
  const [cx, cy] = movePoint(block.x + block.w / 2, block.y + block.h / 2, move);
  const w = block.w * move.scale;
  const h = block.h * move.scale;
  const rotation = (block.rotation ?? 0) + move.rotate;
  return {
    ...block,
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
    ...(rotation ? { rotation } : { rotation: undefined }),
    paragraphs: block.paragraphs.map((paragraph) => scaleParagraph(paragraph, move.scale)),
  };
}

function moveRotated<T extends Rotated>(box: T, move: Move): T {
  const [cx, cy] = movePoint(box.cx, box.cy, move);
  return { ...box, cx, cy, w: box.w * move.scale, h: box.h * move.scale, rotation: box.rotation + move.rotate };
}

function movePrint(print: Print, move: Move): Print {
  const s = move.scale;
  return {
    ...moveRotated(print, move),
    side: print.side * s,
    bottom: print.bottom * s,
    ...(print.radius !== undefined ? { radius: print.radius * s } : {}),
    ...(print.captionSize !== undefined ? { captionSize: print.captionSize * s } : {}),
    ...(print.corners ? { corners: { ...print.corners, size: print.corners.size * s } } : {}),
    tapes: print.tapes.map((tape) => moveRotated(tape, move)),
  };
}

function moveShape(shape: Shape, move: Move): Shape {
  switch (shape.kind) {
    case "rect":
    case "tape":
      return moveRotated(shape, move);
    case "path": {
      const moved = moveRotated(shape, move);
      return move.scale === 1 ? moved : { ...moved, d: pathThrough(shape.d, scaleMatrix(move.scale)) };
    }
    case "circle": {
      const [cx, cy] = movePoint(shape.cx, shape.cy, move);
      return { ...shape, cx, cy, r: shape.r * move.scale };
    }
    case "line": {
      const [x1, y1] = movePoint(shape.x1, shape.y1, move);
      const [x2, y2] = movePoint(shape.x2, shape.y2, move);
      return { ...shape, x1, y1, x2, y2 };
    }
    case "gradient": {
      const [cx, cy] = movePoint(shape.x + shape.w / 2, shape.y + shape.h / 2, move);
      const w = shape.w * move.scale;
      const h = shape.h * move.scale;
      return { ...shape, x: cx - w / 2, y: cy - h / 2, w, h };
    }
    case "ornament": {
      const [cx, cy] = movePoint(shape.cx, shape.cy, move);
      return { ...shape, cx, cy, size: shape.size * move.scale, rotation: shape.rotation + move.rotate };
    }
  }
}

function moveDoodle(doodle: Doodle, move: Move): Doodle {
  const [cx, cy] = movePoint(doodle.cx, doodle.cy, move);
  return { ...doodle, cx, cy, size: doodle.size * move.scale, rotation: doodle.rotation + move.rotate };
}

function moveArc(arc: ArcText, move: Move): ArcText {
  const [cx, cy] = movePoint(arc.cx, arc.cy, move);
  return {
    ...arc,
    cx,
    cy,
    r: arc.r * move.scale,
    size: arc.size * move.scale,
    ...(arc.tracking !== undefined ? { tracking: arc.tracking * move.scale } : {}),
    at: (arc.at ?? 0) + move.rotate,
  };
}

/** One element and everything that goes with it, as taken from the page. */
type Group = { refs: ElementRef[]; items: unknown[] };

function takeGroup(design: PageDesign, element: PageElement): Group {
  const refs = [element.ref, ...element.followers];
  return { refs, items: refs.map((ref) => itemAt(design, ref)) };
}

function itemAt(design: PageDesign, ref: ElementRef): unknown {
  switch (ref.layer) {
    case "texts":
      return design.texts[ref.index];
    case "prints":
      return design.prints[ref.index];
    case "under":
    case "over":
      return design[ref.layer][ref.index];
    case "doodles":
      return design.doodles[ref.index];
    case "arcs":
      return design.arcs?.[ref.index];
  }
}

function putAt(design: PageDesign, ref: ElementRef, item: unknown): void {
  switch (ref.layer) {
    case "texts":
      design.texts[ref.index] = item as TextBlock;
      break;
    case "prints":
      design.prints[ref.index] = item as Print;
      break;
    case "under":
    case "over":
      design[ref.layer][ref.index] = item as Shape;
      break;
    case "doodles":
      design.doodles[ref.index] = item as Doodle;
      break;
    case "arcs":
      if (design.arcs) design.arcs[ref.index] = item as ArcText;
      break;
  }
}

function moveItem(ref: ElementRef, item: unknown, move: Move): unknown {
  switch (ref.layer) {
    case "texts":
      return moveBlock(item as TextBlock, move);
    case "prints":
      return movePrint(item as Print, move);
    case "under":
    case "over":
      return moveShape(item as Shape, move);
    case "doodles":
      return moveDoodle(item as Doodle, move);
    case "arcs":
      return moveArc(item as ArcText, move);
  }
}

function itemPolygon(ref: ElementRef, item: unknown): Polygon | null {
  switch (ref.layer) {
    case "texts":
      return textPolygon(item as TextBlock);
    case "prints":
      return printPolygon(item as Print);
    case "under":
    case "over":
      return shapePolygon(item as Shape);
    case "doodles": {
      const doodle = item as Doodle;
      return boxPolygon({ cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size, rotation: doodle.rotation });
    }
    case "arcs":
      return arcPolygonOf(item as ArcText);
  }
}

/** The smallest a block's words may be drawn, as a share of what they are now: below 1 is too small. */
function legibility(block: TextBlock): number {
  let worst = Infinity;
  for (const line of layoutTextBlock(block).lines) {
    worst = Math.min(worst, line.size / FACES[line.font].minSize);
  }
  return worst;
}

/* ------------------------------ stickers ------------------------------ */

/** A piece from the theme's kit the owner can stick on a page. */
export type KitPiece = { art: string; label: string; size: number; sticker: boolean };

/**
 * What the owner can add to a page in this theme: the theme's own flowers,
 * shells or ferns (both its cheerful and its gentle set) and the stickers
 * every scrapbook theme shares, in the theme's colours. A clean theme has
 * no kit of its own, and gets the hearts, stars and sparkles in the book's
 * accent colour.
 */
export function stickerKit(context: DesignContext, theme: ThemeId): { pieces: KitPiece[]; tint: Tint } {
  const shared = Object.values(STICKERS);
  const pet = petKind(context.meta.species);
  if (isScrapbookTheme(theme)) {
    const def = SCRAPBOOK_THEMES[theme];
    const items = [
      ...def.kits.cheerful.loose,
      ...def.kits.gentle.loose,
      ...shared,
      ...def.kits.cheerful.corner,
      ...def.kits.gentle.corner,
    ];
    const seen = new Set<string>();
    const pieces: KitPiece[] = [];
    for (const item of items) {
      if (seen.has(item.art) || !hasArt(item.art) || !forPet(item, pet)) continue;
      seen.add(item.art);
      const corner = def.kits.cheerful.corner.includes(item) || def.kits.gentle.corner.includes(item);
      pieces.push({
        art: item.art,
        label: prettyArt(item.art),
        // Corner bouquets are sized for a corner; on their own they start smaller.
        size: Math.min(corner ? 0.22 : 0.16, (item.size[0] + item.size[1]) / 2),
        sticker: Boolean(item.sticker),
      });
    }
    return { pieces: pieces.slice(0, 24), tint: styleFor(def, context).tint };
  }
  return {
    pieces: shared
      .filter((item) => hasArt(item.art))
      .map((item) => ({ art: item.art, label: prettyArt(item.art), size: (item.size[0] + item.size[1]) / 2, sticker: true })),
    tint: { ...solidTint(context.palette.accent), white: "#ffffff", paper: context.palette.paper },
  };
}

function addedShape(added: AddedOrnament, tint: Tint): OrnamentShape {
  return {
    kind: "ornament",
    art: added.art,
    cx: added.cx,
    cy: added.cy,
    size: added.size,
    rotation: added.rotation,
    tint,
    ...(added.flip ? { flip: true } : {}),
    ...(added.sticker ? { sticker: true } : {}),
  };
}

/* ------------------------------ faces and colours on offer ------------------------------ */

/** Book faces any page may take, whatever its theme: already embedded for other themes. */
const EXTRA_FACES: readonly FaceId[] = ["serif", "display", "lora", "sans", "hand", "quicksand"];

const FACE_NAMES: Partial<Record<FaceId, string>> = {
  hand: "Caveat",
  handBold: "Caveat Bold",
  serif: "Cormorant",
  serifItalic: "Cormorant Italic",
  serifBold: "Cormorant Bold",
  display: "Playfair",
  displayBold: "Playfair Bold",
  sans: "Helvetica",
  sansBold: "Helvetica Bold",
};

/** What a face is called in the font menu. */
export function faceName(face: FaceId): string {
  return (
    FACE_NAMES[face] ??
    face
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/^./, (letter) => letter.toUpperCase())
      .replace(/\bS C\b/, "SC")
  );
}

export function isFace(value: string | undefined): value is FaceId {
  return Boolean(value) && (FACE_IDS as readonly string[]).includes(value!);
}

/** The faces the font menu offers on this page: the theme's own, those on the page, and a few more of the book's. */
export function facesOffered(design: PageDesign, context: DesignContext, theme: ThemeId): FaceId[] {
  const faces: FaceId[] = [];
  const add = (face: FaceId | undefined) => {
    if (face && !faces.includes(face) && FACES[face]) faces.push(face);
  };
  if (isScrapbookTheme(theme)) {
    const fonts = styleFor(SCRAPBOOK_THEMES[theme], context).fonts;
    for (const face of [fonts.display, fonts.script, fonts.hand, fonts.body, fonts.bodyItalic, fonts.label]) add(face);
  }
  for (const block of design.texts) for (const paragraph of block.paragraphs) add(paragraph.font);
  for (const face of EXTRA_FACES) add(face);
  return faces.slice(0, 12);
}

/** The colours the colour menu offers: the theme's inks, the book's, and those already on the page. */
export function colorsOffered(design: PageDesign, context: DesignContext, theme: ThemeId): string[] {
  const colors: string[] = [];
  const add = (color: string | undefined) => {
    if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return;
    const lower = color.toLowerCase();
    if (!colors.includes(lower)) colors.push(lower);
  };
  if (isScrapbookTheme(theme)) {
    const { colors: ink } = styleFor(SCRAPBOOK_THEMES[theme], context);
    for (const color of [ink.ink, ink.title, ink.deep, ink.inkSoft]) add(color);
  }
  for (const color of [context.palette.ink, context.palette.accent, context.palette.inkSoft]) add(color);
  for (const block of design.texts) for (const paragraph of block.paragraphs) add(paragraph.color);
  add("#ffffff");
  return colors.slice(0, 10);
}

/* ------------------------------ applying edits ------------------------------ */

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 4;

/** The faces a block's words can be set in: any of the book's faces. */
function faceOf(value: string | undefined): FaceId | null {
  return isFace(value) ? value : null;
}

function cloneDesign(design: PageDesign): PageDesign {
  return {
    ...design,
    under: [...design.under],
    prints: [...design.prints],
    over: [...design.over],
    doodles: [...design.doodles],
    texts: [...design.texts],
    arcs: [...(design.arcs ?? [])],
  };
}

/* ------------------------------ the gutter ------------------------------ */

/** How far outside the trim something must reach to be printing into the bleed. */
const TRIM_EDGE = BLEED_INCHES / PAGE_INCHES;

/**
 * The page as its theme drew it, made room for the binding.
 *
 * A theme lays a page out on the same half inch from every trim. A thick
 * book needs more than that on the side glued into the spine (`gutter.ts`),
 * so everything that sits on the page — each element together with the
 * card, tape, paper and frame that go with it — is drawn a little smaller
 * and toward the outer edge: the outer safe line stays where it was and the
 * inner one moves in by the gutter. Each piece keeps its own height on the
 * page, so words stay on the band or label beside them, and it keeps its
 * shape: nothing is squeezed, only made smaller (by 1.7% for 61 to 150
 * pages, 6.7% for 151 to 400, 8.3% for 401 to 600).
 *
 * What prints into the bleed is left exactly as it is: the paper, a
 * pattern, a photograph to the edge, a bouquet coming in from a corner. A
 * photograph that runs to the edge of the page across the binding is how
 * photo books are made; words and framed photographs are what must not be
 * lost in the fold.
 *
 * Applied to the theme's page before the owner's edits (`design/index.ts`),
 * so the editor, the screen and the print file all start from it.
 */
export function withGutterSpace(design: PageDesign, args: Omit<EditArgs, "space">): PageDesign {
  const page = args.page;
  const gutter = page?.gutter ?? 0;
  if (!page || !(gutter > 0)) return design;
  return makeRoomAtEdge(design, {
    args: { ...args, space: "page" },
    bound: boundEdge(page.pageNumber),
    safe: safeBounds(page),
    baseSafe: SAFE,
    trimEdge: TRIM_EDGE,
  });
}

/** Lulu's safety line on the spine side of a board, as a share of its 8.5in trim. */
export const COVER_SPINE_SAFE = SPINE_SIDE_SAFETY_INCHES / 8.5;

/**
 * Where words and photographs keep to on a cover board: half an inch inside
 * the trim on the head, tail and fore-edge, and Lulu's 0.625in from the
 * spine (`coverGeometry.ts`). The front is bound on its left, the back on
 * its right.
 */
export function coverSafeBounds(surface: "cover" | "back"): Bounds {
  const edge = SAFE_EDGE.cover;
  return {
    minX: surface === "cover" ? COVER_SPINE_SAFE : edge,
    minY: edge,
    maxX: 1 - (surface === "back" ? COVER_SPINE_SAFE : edge),
    maxY: 1 - edge,
  };
}

/**
 * A cover board as its style drew it, made room for the hinge: everything
 * that sits on the board moves away from the spine and is drawn 1.7%
 * smaller, as the pages do for the gutter (`withGutterSpace`), so what was
 * half an inch from the spine is now Lulu's 0.625in. What runs off the
 * board is left as it is.
 */
export function withSpineSpace(
  design: PageDesign,
  args: Omit<EditArgs, "space" | "page">,
  /** Where nothing may newly go: the pet in an edge-to-edge photograph (`covers/parts` `subjectZone`). */
  keepClear: readonly Polygon[] = [],
): PageDesign {
  const surface = args.surface ?? "cover";
  return makeRoomAtEdge(design, {
    args: { ...args, page: null, space: "cover" },
    bound: surface === "cover" ? "left" : "right",
    safe: coverSafeBounds(surface),
    baseSafe: SAFE_EDGE.cover,
    // The cover's square is its trim: anything outside it prints past the trim.
    trimEdge: 0,
    keepClear,
  });
}

function makeRoomAtEdge(
  design: PageDesign,
  room: {
    args: EditArgs;
    /** The edge that is bound. */
    bound: "left" | "right";
    /** The safe area wanted, with the extra room on the bound edge. */
    safe: Bounds;
    /** The margin the design was drawn to, the same on every side. */
    baseSafe: number;
    /** Where the trim is, as a share of the square: past it is bleed. */
    trimEdge: number;
    /** Zones nothing moved may newly touch, besides what prints to the edge. */
    keepClear?: readonly Polygon[];
  },
): PageDesign {
  const { args, safe, baseSafe } = room;
  const TRIM_EDGE = room.trimEdge;
  const SAFE = baseSafe;
  const outer = room.bound === "left" ? safe.maxX : safe.minX;
  const scale = (safe.maxX - safe.minX) / (1 - 2 * SAFE);
  const out = cloneDesign(design);

  // Each element with what goes with it, then anything on its own.
  const units: ElementRef[][] = [];
  const claimed = new Set<string>();
  const key = (ref: ElementRef) => `${ref.layer}:${ref.index}`;
  for (const element of identifyElements(design, args)) {
    const refs = [element.ref, ...element.followers].filter((ref) => !claimed.has(key(ref)));
    refs.forEach((ref) => claimed.add(key(ref)));
    if (refs.length > 0) units.push(refs);
  }
  const layers: ElementLayer[] = ["under", "prints", "over", "doodles", "texts", "arcs"];
  for (const layer of layers) {
    const list = (layer === "arcs" ? (design.arcs ?? []) : design[layer]) as unknown[];
    list.forEach((_item, index) => {
      const ref = { layer, index };
      if (!claimed.has(key(ref))) units.push([ref]);
    });
  }

  // What sits on the page rather than printing into the bleed, with where it is.
  const floating: { refs: ElementRef[]; bounds: Bounds }[] = [];
  /** What prints to the edge and stays where it is: nothing moved may newly run into it. */
  const fixed: Polygon[] = [];
  for (const refs of units) {
    const polygons = refs.map((ref) => itemPolygon(ref, itemAt(design, ref)));
    if (polygons.some((polygon) => !polygon)) continue;
    const bounds = boundsOf(polygons as Polygon[]);
    // Reaching the trim counts: a photograph cut to the trim's edge (a
    // full-photo cover's, exactly 0 to 1) is printed to the edge, and moved
    // it would leave a line of paper at the fold.
    const touch = 1e-4;
    const bleeds =
      bounds.minX <= TRIM_EDGE + touch ||
      bounds.minY <= TRIM_EDGE + touch ||
      bounds.maxX >= 1 - TRIM_EDGE - touch ||
      bounds.maxY >= 1 - TRIM_EDGE - touch ||
      refs.some((ref) => ref.layer === "prints" && (itemAt(design, ref) as Print).edgeToEdge);
    if (!bleeds) floating.push({ refs, bounds });
    else fixed.push(...(polygons as Polygon[]));
  }
  fixed.push(...(room.keepClear ?? []));

  // Pieces close together move as one, so what is near something stays as
  // near it: a caption by its photograph, a label tucked beside a tilted
  // print. Each made smaller about its own middle, two neighbours could
  // close a gap of a few points between them.
  const NEAR = 0.03;
  const parent = floating.map((_unit, index) => index);
  const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index]!)));
  for (let a = 0; a < floating.length; a += 1) {
    for (let b = a + 1; b < floating.length; b += 1) {
      const one = floating[a]!.bounds;
      const two = floating[b]!.bounds;
      const apart = Math.max(one.minX - two.maxX, two.minX - one.maxX, one.minY - two.maxY, two.minY - one.maxY);
      if (apart < NEAR) parent[find(a)] = find(b);
    }
  }
  const groups = new Map<number, { refs: ElementRef[]; bounds: Bounds }>();
  floating.forEach((unit, index) => {
    const root = find(index);
    const known = groups.get(root);
    groups.set(
      root,
      known
        ? {
            refs: [...known.refs, ...unit.refs],
            bounds: {
              minX: Math.min(known.bounds.minX, unit.bounds.minX),
              minY: Math.min(known.bounds.minY, unit.bounds.minY),
              maxX: Math.max(known.bounds.maxX, unit.bounds.maxX),
              maxY: Math.max(known.bounds.maxY, unit.bounds.maxY),
            },
          }
        : unit,
    );
  });

  for (const { refs, bounds } of groups.values()) {

    // Where its middle goes: smaller about a point on the outer safe line at
    // the piece's own height, so what was at the inner safe line is now at
    // the new one and what was at the outer one has not moved.
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    const dx = outer + scale * (cx - outer) - cx;
    // Never smaller than its words read at. Words already at their smallest
    // keep their size, and the piece is moved rather than shrunk.
    // Measured again after each try: words fitted to their width do not get
    // smaller in exact step with the box.
    let own = scale;
    const readableAt = (factor: number): number =>
      refs.reduce((worst, ref) => {
        if (ref.layer !== "texts") return worst;
        const moved = moveItem(ref, itemAt(design, ref), { dx: 0, dy: 0, scale: factor, rotate: 0, px: cx, py: cy }) as TextBlock;
        return Math.min(worst, legibility(moved));
      }, Infinity);
    for (let attempt = 0; attempt < 6 && own < 1; attempt += 1) {
      const worst = readableAt(own);
      if (!(worst < 1 - 1e-9)) break;
      own = Math.min(1, own / Math.max(1e-6, worst) + 0.001);
    }
    // Already under its smallest as the theme drew it: left the size it was.
    if (readableAt(own) < 1 - 1e-9) own = 1;
    let move = { dx, dy: 0, scale: own, rotate: 0, px: cx, py: cy };
    if (own > scale) {
      // Larger than the rest of the page was made, so kept inside the new
      // safe area where the design had it inside the old one.
      const placed = boundsOf(refs.map((ref) => itemPolygon(ref, moveItem(ref, itemAt(design, ref), move))!));
      const wasInside = bounds.minX >= SAFE - 1e-6 && bounds.maxX <= 1 - SAFE + 1e-6;
      if (wasInside) {
        let shift = 0;
        if (placed.maxX - placed.minX <= safe.maxX - safe.minX) {
          if (placed.minX < safe.minX) shift = safe.minX - placed.minX;
          else if (placed.maxX > safe.maxX) shift = safe.maxX - placed.maxX;
        } else {
          // Wider than the room: its outer edge on the outer safe line, and as
          // far from the binding as it can be.
          shift = room.bound === "left" ? safe.maxX - placed.maxX : safe.minX - placed.minX;
        }
        move = { ...move, dx: move.dx + shift };
      }
    }
    // Moved toward the outer edge, a caption in the column beside a
    // photograph printed to that edge ran into it (Clean Bold). Eased back
    // toward where it was, only as far as it takes to clear what it did not
    // touch before.
    const polygonsAt = (shift: number) =>
      refs.map((ref) => itemPolygon(ref, moveItem(ref, itemAt(design, ref), { ...move, dx: move.dx + shift }))!);
    const original = refs.map((ref) => itemPolygon(ref, itemAt(design, ref))!);
    // With a little room kept between them, as the design had (0.09in).
    const CLEAR = 0.01;
    const touches = (polygons: Polygon[], edge: Polygon, pad: number) =>
      polygons.some((polygon) => polygonsTouch(polygon, edge, pad));
    const newlyTouching = (shift: number) =>
      fixed.some((edge) => {
        if (touches(original, edge, 0)) return false;
        // Never into it; and no nearer than the room kept, where the design kept that much.
        const pad = touches(original, edge, CLEAR) ? 0 : CLEAR;
        return touches(polygonsAt(shift), edge, pad);
      });
    if (fixed.length > 0 && newlyTouching(0)) {
      const back = -move.dx;
      if (!newlyTouching(back)) {
        let low = 0;
        let high = 1;
        for (let step = 0; step < 12; step += 1) {
          const middle = (low + high) / 2;
          if (newlyTouching(back * middle)) low = middle;
          else high = middle;
        }
        move = { ...move, dx: move.dx + back * high };
      } else {
        move = { ...move, dx: 0, scale: 1 };
      }
    }
    for (const ref of refs) putAt(out, ref, moveItem(ref, itemAt(design, ref), move));
  }
  return out;
}

/** The point on the page where the pet's face is in a print, when the design knew. */
function faceOn(print: Print, known: { x: number; y: number } | undefined): { x: number; y: number; r: number } | null {
  if (!known || !print.photoAspect) return null;
  const placed = photoPlacement(print.focus ? print : { ...print, focus: known });
  const lx = placed.x + known.x * placed.w - print.w / 2;
  const ly = placed.y + known.y * placed.h - print.h / 2;
  const radians = (print.rotation * Math.PI) / 180;
  const window = { w: print.w - print.side * 2, h: print.h - print.side - print.bottom };
  return {
    x: print.cx + lx * Math.cos(radians) - ly * Math.sin(radians),
    y: print.cy + lx * Math.sin(radians) + ly * Math.cos(radians),
    r: Math.max(0.02, Math.min(window.w, window.h) * 0.2),
  };
}

function circlePolygon(x: number, y: number, r: number): Polygon {
  return Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r] as Vec;
  });
}

/**
 * How a page's content is drawn after room is made at its bound edge: made
 * `scale` as large about the outer safe line `outer` (`makeRoomAtEdge`).
 * Scale 1 where no room is made.
 */
export function roomOf(args: Pick<EditArgs, "page" | "space" | "surface">): { outer: number; scale: number } {
  if (args.space === "cover") {
    const surface = args.surface ?? "cover";
    const safe = coverSafeBounds(surface);
    return {
      outer: surface === "cover" ? safe.maxX : safe.minX,
      scale: (safe.maxX - safe.minX) / (1 - 2 * SAFE_EDGE.cover),
    };
  }
  const page = args.page;
  if (!page || !((page.gutter ?? 0) > 0)) return { outer: 1 - SAFE, scale: 1 };
  const safe = safeBounds(page);
  return {
    outer: boundEdge(page.pageNumber) === "left" ? safe.maxX : safe.minX,
    scale: (safe.maxX - safe.minX) / (1 - 2 * SAFE),
  };
}

/**
 * The page with the owner's edits on it.
 *
 * Pure: the same design and edits give the same page, on screen and in
 * print. Edits that name an element the page no longer has are ignored, and
 * edits made in another theme keep only their words (`EditedPage.stale`).
 */
export function applyEdits(base: PageDesign, edits: PageEdits | null | undefined, args: EditArgs): EditedPage {
  const design = cloneDesign(base);
  const elements = identifyElements(design, args);
  const problems: EditProblem[] = [];
  const effective: EditedPage["effective"] = {};
  const stale = Boolean(edits?.theme && edits.theme !== args.theme);
  const same = !stale;
  const safe = SAFE_EDGE[args.space];
  // Where words and photographs must stay: the same half inch on every side,
  // and on an interior page more on the side bound into the spine (`gutter.ts`).
  const safeBox =
    args.space === "page" && args.page
      ? safeBounds(args.page)
      : args.space === "cover" && args.surface
        ? coverSafeBounds(args.surface)
        : { minX: safe, minY: safe, maxX: 1 - safe, maxY: 1 - safe };
  const ornamentEdge = ORNAMENT_EDGE[args.space];

  // What the owner stuck on themselves, from the theme's kit. Put where it
  // was put on the page as it was drawn then: if the page's content has
  // since been drawn at another size (room made for the binding of a book
  // that grew), the sticker goes with it, as everything under it did.
  const room = roomOf(args);
  /** The move each sticker took to follow its page, by id, for the editor. */
  const followed = new Map<string, { dx: number; scale: number }>();
  if (same && edits?.added?.length) {
    const { tint } = stickerKit(args.context, args.theme);
    for (const added of edits.added) {
      if (!hasArt(added.art)) continue;
      const ratio = room.scale / (added.placedScale && added.placedScale > 0 ? added.placedScale : 1);
      const placed =
        Math.abs(ratio - 1) > 1e-6
          ? { ...added, cx: room.outer + ratio * (added.cx - room.outer), size: added.size * ratio }
          : added;
      if (placed !== added) followed.set(`a:${added.id}`, { dx: placed.cx - added.cx, scale: ratio });
      const shape = addedShape(placed, tint);
      design.over.push(shape);
      elements.push({
        id: `a:${added.id}`,
        kind: "ornament",
        role: added.sticker ? "sticker" : "ornament",
        label: `${added.sticker ? "Sticker" : "Decoration"}: ${prettyArt(added.art).toLowerCase()} (added)`,
        ref: { layer: "over", index: design.over.length - 1 },
        followers: [],
        added: true,
        box: shapeBox(shape)!,
        polygon: ornamentPolygon(shape),
        edited: true,
      });
    }
  }

  // Something the owner moved on its own no longer goes where the thing it
  // sat on goes: words dragged off a label stay where they were put.
  const movedOnTheirOwn = new Set(
    elements
      .filter((element) => {
        const edit = edits?.elements?.[element.id];
        return same && edit && (edit.dx || edit.dy || (edit.scale && edit.scale !== 1) || edit.rotate);
      })
      .map((element) => `${element.ref.layer}:${element.ref.index}`),
  );
  if (movedOnTheirOwn.size > 0) {
    for (const element of elements) {
      element.followers = element.followers.filter((ref) => !movedOnTheirOwn.has(`${ref.layer}:${ref.index}`));
    }
  }

  const before = new Map(elements.map((element) => [element.id, takeGroup(base, element)]));
  /**
   * Words set again in a new length or face. They take the room they need
   * (below), which can be more than the design gave them, so they go through
   * the same keeping-inside as words the owner moved: retyped as a longer
   * date or place, a label grew past the trim and nothing put it back.
   */
  const relaid = new Set<string>();
  const hiddenRefs = new Set<string>();
  const hidden: PageElement[] = [];
  const moved = new Set<string>();
  const key = (ref: ElementRef) => `${ref.layer}:${ref.index}`;

  for (const element of elements) {
    const edit = element.added ? undefined : edits?.elements?.[element.id];
    if (!edit && !element.added) continue;

    // Words: what they say survives anything; how they look only their own theme.
    if (element.kind === "text" && edit) {
      const block = design.texts[element.ref.index]!;
      let next = block;
      if (edit.text?.some((text) => typeof text === "string")) {
        next = {
          ...next,
          paragraphs: next.paragraphs.map((paragraph, index) => {
            const text = edit.text?.[index];
            return typeof text === "string" ? { ...paragraph, text: text.slice(0, 1200) } : paragraph;
          }),
        };
      }
      if (same) {
        const font = faceOf(edit.font);
        const color = edit.color && /^#[0-9a-f]{6}$/i.test(edit.color) ? edit.color : null;
        if (font || color || edit.align) {
          next = {
            ...next,
            paragraphs: next.paragraphs.map((paragraph) => ({
              ...paragraph,
              ...(font ? { font, ...(paragraph.size < FACES[font].minSize ? { size: FACES[font].minSize } : {}) } : {}),
              ...(color ? { color } : {}),
              ...(edit.align ? { align: edit.align } : {}),
            })),
          };
        }
      }
      if (next !== block) {
        relaid.add(element.id);
        // Longer words, or a wider face, take the room they need rather than running out of the block.
        const used = layoutTextBlock(next).used / 630;
        if (used > next.h + 1e-6 && !next.paragraphs.some((paragraph) => paragraph.fill)) {
          const grow = used - next.h;
          const y = next.valign === "bottom" ? next.y - grow : next.valign === "middle" ? next.y - grow / 2 : next.y;
          next = { ...next, y, h: used };
        }
        design.texts[element.ref.index] = next;
        element.edited = true;
      }
    }

    if (!same) continue;

    if (element.kind === "photo" && edit && design.prints[element.ref.index]) {
      const print = design.prints[element.ref.index]!;
      if ((edit.focus || edit.zoom) && (!edit.photoId || edit.photoId === print.photoId)) {
        const aspect = print.photoAspect ?? (print.photoId ? args.context.aspectOf?.(print.photoId) : undefined);
        if (aspect && aspect > 0) {
          design.prints[element.ref.index] = {
            ...print,
            photoAspect: aspect,
            focus: edit.focus
              ? { x: clampNumber(edit.focus.x, 0, 1), y: clampNumber(edit.focus.y, 0, 1) }
              : (print.focus ?? { x: 0.5, y: 0.5 }),
            ...(edit.zoom ? { zoom: clampNumber(edit.zoom, 1, 4) } : {}),
          };
          element.edited = true;
        }
      }
    }

    if (edit?.hidden && element.kind !== "photo") {
      for (const ref of [element.ref, ...element.followers]) hiddenRefs.add(key(ref));
      hidden.push({ ...element, edited: true });
      continue;
    }

    const wantsMove =
      element.added ||
      relaid.has(element.id) ||
      Boolean(edit && (edit.dx || edit.dy || (edit.scale && edit.scale !== 1) || edit.rotate));
    if (!wantsMove) continue;

    // Moved, grown and turned about its own middle — and everything that goes with it.
    const group = takeGroup(design, element);
    const pivot = { px: element.box.cx, py: element.box.cy };
    let s = element.added ? 1 : clampNumber(edit?.scale ?? 1, MIN_SCALE, MAX_SCALE);
    let dx = element.added ? 0 : (edit?.dx ?? 0);
    let dy = element.added ? 0 : (edit?.dy ?? 0);
    const rotate = element.added ? 0 : clampNumber(edit?.rotate ?? 0, -180, 180);
    const place = (scale: number, x: number, y: number) =>
      group.refs.map((ref, index) => moveItem(ref, group.items[index], { dx: x, dy: y, scale, rotate, ...pivot }));

    let items = place(s, dx, dy);

    // Never smaller than its face reads at — its own words, or the words on it.
    const readable = (list: unknown[]) =>
      list.reduce<number>((worst, item, index) => (group.refs[index]!.layer === "texts" ? Math.min(worst, legibility(item as TextBlock)) : worst), Infinity);
    if (group.refs.some((ref) => ref.layer === "texts")) {
      let raised = false;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const worst = readable(items);
        if (!(worst < 1 - 1e-6)) break;
        s = Math.min(MAX_SCALE, s / worst + 0.002);
        items = place(s, dx, dy);
        raised = true;
      }
      if (raised) problems.push({ id: element.id, kind: "kept-legible", severity: "info", message: "Kept large enough to read in print." });
    }

    // Inside the print-safe area, or no further out than the design put it.
    // Words and photographs keep the print-safe margin; the paper, tape and
    // ornaments that go with them keep the ornaments' own, and a bouquet
    // meant to run off the page keeps only its middle on it. Words win.
    const ornament = element.kind === "ornament" || element.kind === "doodle";
    const isWords = (ref: ElementRef) => ref.layer === "texts" || ref.layer === "prints" || ref.layer === "arcs";
    const sides = [false, true];
    const of = (list: unknown[], words: boolean) =>
      boundsOf(
        list
          .map((item, index) => (isWords(group.refs[index]!) === words ? itemPolygon(group.refs[index]!, item) : null))
          .filter((p): p is Polygon => Boolean(p)),
      );
    const has = (words: boolean) => group.refs.some((ref) => isWords(ref) === words);
    const designed = element.added ? null : before.get(element.id);
    const allowedFor = (words: boolean): Bounds => {
      if (!words && element.bleed) return { minX: -0.2, minY: -0.2, maxX: 1.2, maxY: 1.2 };
      const edge = words
        ? safeBox
        : { minX: ornamentEdge, minY: ornamentEdge, maxX: 1 - ornamentEdge, maxY: 1 - ornamentEdge };
      // A sticker the owner added was never anywhere the design put it.
      const own = designed ? of(designed.items, words) : { minX: 1, minY: 1, maxX: 0, maxY: 0 };
      return {
        minX: Math.min(edge.minX, own.minX),
        minY: Math.min(edge.minY, own.minY),
        maxX: Math.max(edge.maxX, own.maxX),
        maxY: Math.max(edge.maxY, own.maxY),
      };
    };
    const allowed = { false: allowedFor(false), true: allowedFor(true) };
    // Too big for the page: smaller, but never smaller than its words read at.
    let shrink = 1;
    for (const words of sides) {
      if (!has(words)) continue;
      const bounds = of(items, words);
      const room = allowed[`${words}`];
      const width = bounds.maxX - bounds.minX;
      const height = bounds.maxY - bounds.minY;
      if (width > room.maxX - room.minX + 1e-9) shrink = Math.min(shrink, (room.maxX - room.minX) / width);
      if (height > room.maxY - room.minY + 1e-9) shrink = Math.min(shrink, (room.maxY - room.minY) / height);
    }
    if (shrink < 1) {
      const worst = readable(items);
      const floor = Number.isFinite(worst) ? s / Math.max(1e-6, worst) : MIN_SCALE;
      s = Math.max(floor, s * shrink * 0.999);
      items = place(s, dx, dy);
    }
    let shifted = false;
    for (const words of sides) {
      if (!has(words)) continue;
      let shiftX = 0;
      let shiftY = 0;
      if (!words && element.bleed) {
        const [cx, cy] = movePoint(element.box.cx, element.box.cy, { dx, dy, scale: s, rotate, ...pivot });
        shiftX = clampNumber(cx, 0.02, 0.98) - cx;
        shiftY = clampNumber(cy, 0.02, 0.98) - cy;
      } else {
        const bounds = of(items, words);
        const room = allowed[`${words}`];
        if (bounds.minX < room.minX) shiftX = room.minX - bounds.minX;
        else if (bounds.maxX > room.maxX) shiftX = room.maxX - bounds.maxX;
        if (bounds.minY < room.minY) shiftY = room.minY - bounds.minY;
        else if (bounds.maxY > room.maxY) shiftY = room.maxY - bounds.maxY;
      }
      if (Math.abs(shiftX) > 1e-9 || Math.abs(shiftY) > 1e-9) {
        dx += shiftX;
        dy += shiftY;
        items = place(s, dx, dy);
        shifted = true;
      }
    }
    if (shifted) problems.push({ id: element.id, kind: "kept-inside", severity: "info", message: "Kept inside the part of the page that prints safely." });
    if (!ornament && has(true)) {
      const bounds = of(items, true);
      const near =
        bounds.minX < safeBox.minX + NEAR_TRIM ||
        bounds.minY < safeBox.minY + NEAR_TRIM ||
        bounds.maxX > safeBox.maxX - NEAR_TRIM ||
        bounds.maxY > safeBox.maxY - NEAR_TRIM;
      if (near) problems.push({ id: element.id, kind: "near-trim", severity: "info", message: "Close to where the page is trimmed." });
    }

    group.refs.forEach((ref, index) => putAt(design, ref, items[index]));
    // For a sticker the owner added, the correction to its own position.
    // A sticker's correction is to where it is stored, so it carries the
    // move it took to follow its page as well (`followed`).
    const follow = followed.get(element.id);
    effective[element.id] = follow ? { dx: dx + follow.dx, dy, scale: s * follow.scale, rotate } : { dx, dy, scale: s, rotate };
    moved.add(element.id);
    element.edited = true;
  }

  // A sticker the owner moved is never left over the pet's face, where the design knows it.
  const faces = design.prints
    .map((print, index) => faceOn(print, base.prints[index]?.focus))
    .filter((face): face is { x: number; y: number; r: number } => Boolean(face));
  if (faces.length > 0) {
    for (const element of elements) {
      if (element.kind !== "ornament" || !moved.has(element.id) || hiddenRefs.has(key(element.ref))) continue;
      if (element.ref.layer !== "over" && element.ref.layer !== "under") continue;
      const layer = element.ref.layer;
      const shape = design[layer][element.ref.index];
      if (!shape || shape.kind !== "ornament") continue;
      let current = shape;
      let pushed = false;
      for (const face of faces) {
        const zone = circlePolygon(face.x, face.y, face.r);
        let steps = 0;
        while (polygonsTouch(ornamentPolygon(current), zone) && steps < 80) {
          const vx = current.cx - face.x;
          const vy = current.cy - face.y;
          const length = Math.hypot(vx, vy) || 1;
          current = { ...current, cx: current.cx + (vx / length || 0) * 0.008, cy: current.cy + (vy / length || -1) * 0.008 };
          steps += 1;
          pushed = true;
        }
      }
      if (pushed) {
        design[layer][element.ref.index] = current;
        problems.push({ id: element.id, kind: "off-face", severity: "info", message: "Moved off your pet's face." });
        if (effective[element.id]) {
          effective[element.id] = {
            ...effective[element.id]!,
            dx: effective[element.id]!.dx + current.cx - shape.cx,
            dy: effective[element.id]!.dy + current.cy - shape.cy,
          };
        }
      }
    }
  }

  // Where every element is now.
  for (const element of elements) {
    const polygon = polygonOfRef(design, element.ref);
    if (!polygon) continue;
    element.polygon = polygon;
    const item = itemAt(design, element.ref);
    if (element.kind === "text") element.box = textBox(item as TextBlock).box;
    else if (element.kind === "photo") {
      const print = item as Print;
      element.box = { cx: print.cx, cy: print.cy, w: print.w, h: print.h, rotation: print.rotation };
    } else if (element.kind === "ornament") element.box = shapeBox(item as Shape)!;
    else {
      const doodle = item as Doodle;
      element.box = { cx: doodle.cx, cy: doodle.cy, w: doodle.size, h: doodle.size, rotation: doodle.rotation };
    }
  }

  // What still looks wrong: checked for what the owner changed, against what the design drew.
  const visible = elements.filter((element) => !hiddenRefs.has(key(element.ref)));
  const photoPolygons = design.prints.map((print, index) => ({ index, polygon: photoPolygon(print) }));
  const followerKeys = (element: PageElement) => new Set([element.ref, ...element.followers].map(key));
  for (const element of visible) {
    if (!element.edited) continue;
    const mine = followerKeys(element);
    const wasTouching = (other: PageElement): boolean => {
      const then = before.get(element.id);
      const otherThen = before.get(other.id);
      if (!then || !otherThen || element.added || other.added) return false;
      if (!then.items[0] || !otherThen.items[0]) return false;
      const a = itemPolygon(then.refs[0]!, then.items[0]);
      const b = itemPolygon(otherThen.refs[0]!, otherThen.items[0]);
      return Boolean(a && b && polygonsTouch(a, b));
    };
    if (element.kind === "text") {
      for (const photo of photoPolygons) {
        if (polygonsTouch(element.polygon, photo.polygon)) {
          const other = visible.find((entry) => entry.kind === "photo" && entry.ref.index === photo.index);
          if (other && wasTouching(other)) continue;
          problems.push({ id: element.id, kind: "words-over-photo", severity: "warn", message: "These words sit over a photo, which can make both hard to see." });
          break;
        }
      }
      for (const other of visible) {
        if (other === element || other.kind !== "text" || mine.has(key(other.ref))) continue;
        if (followerKeys(other).has(key(element.ref))) continue;
        if (polygonsTouch(element.polygon, other.polygon) && !wasTouching(other)) {
          problems.push({ id: element.id, kind: "words-overlap", severity: "warn", message: "These words run into other words on the page." });
          break;
        }
      }
    } else if (element.kind === "ornament" || element.kind === "doodle") {
      if (element.bleed) continue;
      for (const other of visible) {
        if (other.kind !== "text" || mine.has(key(other.ref))) continue;
        if (polygonsTouch(element.polygon, other.polygon) && !wasTouching(other)) {
          problems.push({ id: element.id, kind: "covers-words", severity: "warn", message: "This sits over words on the page." });
          break;
        }
      }
    } else if (element.kind === "photo" && moved.has(element.id)) {
      const mineWindow = photoPolygon(design.prints[element.ref.index]!);
      for (const photo of photoPolygons) {
        if (photo.index === element.ref.index) continue;
        if (polygonsTouch(mineWindow, photo.polygon)) {
          const other = visible.find((entry) => entry.kind === "photo" && entry.ref.index === photo.index);
          if (other && wasTouching(other)) continue;
          problems.push({ id: element.id, kind: "photos-overlap", severity: "warn", message: "This photo covers part of another one." });
          break;
        }
      }
    }
  }

  // Words that do not fit, whoever wrote them — an introduction made longer
  // in the editor, a note typed into a small card. The engine has set them
  // as small as they read and they still run out of room, so as they are
  // they would print ending on an ellipsis. Never for words within the
  // book's own limits; always worth saying, edited page or not.
  for (const element of visible) {
    if (element.kind !== "text") continue;
    const block = design.texts[element.ref.index];
    const laid = block ? layoutTextBlock(block) : null;
    if (block && laid?.cut) {
      // A block can hold a title and a story together: name the one that is too long.
      const candidates = candidatesFor(args);
      const roles = laid.cutParagraphs
        .map((index) => block.paragraphs[index]?.text ?? "")
        .map((text) => candidates.find((candidate) => matches(text, candidate.text))?.role ?? element.role);
      problems.push({ id: element.id, kind: "words-cut", severity: "warn", message: WORDS_CUT_MESSAGE, roles: [...new Set(roles)] });
    }
  }

  // Words the owner changed that are still past the print-safe line: moved
  // back as far as they go and set as small as they read, and too long for
  // the room even so. As they are they would print into the trim, so it is
  // said, and the order asks first (`edit-check.ts`). Never for the design's
  // own words: the line is the safe area or wherever the design put them.
  for (const element of visible) {
    if (!element.edited || element.kind !== "text") continue;
    if (problems.some((problem) => problem.id === element.id && problem.kind === "words-cut")) continue;
    const now = boundsOf([element.polygon]);
    // The same allowance the keeping-inside gives (above): the safe line, or
    // as far out as the design itself put this group's words and photographs.
    const designed = element.added ? null : before.get(element.id);
    const designedPolygons = designed
      ? designed.items
          .map((item, index) => {
            const ref = designed.refs[index]!;
            return ref.layer === "texts" || ref.layer === "prints" || ref.layer === "arcs" ? itemPolygon(ref, item) : null;
          })
          .filter((polygon): polygon is Polygon => Boolean(polygon))
      : [];
    const was = designedPolygons.length > 0 ? boundsOf(designedPolygons) : { minX: 1, minY: 1, maxX: 0, maxY: 0 };
    const tolerance = 0.002;
    const past =
      now.minX < Math.min(safeBox.minX, was.minX) - tolerance ||
      now.minY < Math.min(safeBox.minY, was.minY) - tolerance ||
      now.maxX > Math.max(safeBox.maxX, was.maxX) + tolerance ||
      now.maxY > Math.max(safeBox.maxY, was.maxY) + tolerance;
    if (past) {
      problems.push({
        id: element.id,
        kind: "past-trim",
        severity: "warn",
        message: "These words reach past where the page is trimmed. Shorten them or make them smaller, or they will print cut off.",
      });
    }
  }

  // Off the page entirely, what the owner took off it; refs closed up behind it.
  const keepIndex = new Map<ElementLayer, number[]>();
  const layers: ElementLayer[] = ["texts", "prints", "under", "over", "doodles", "arcs"];
  const out: PageDesign = { ...design };
  for (const layer of layers) {
    const list = (layer === "arcs" ? (design.arcs ?? []) : design[layer]) as unknown[];
    const map: number[] = [];
    const kept: unknown[] = [];
    list.forEach((item, index) => {
      if (hiddenRefs.has(`${layer}:${index}`)) {
        map.push(-1);
        return;
      }
      map.push(kept.length);
      kept.push(item);
    });
    keepIndex.set(layer, map);
    (out as Record<string, unknown>)[layer] = kept;
  }
  const remap = (ref: ElementRef): ElementRef | null => {
    const index = keepIndex.get(ref.layer)?.[ref.index] ?? -1;
    return index < 0 ? null : { layer: ref.layer, index };
  };
  const shown: PageElement[] = [];
  for (const element of visible) {
    const ref = remap(element.ref);
    if (!ref) continue;
    shown.push({ ...element, origin: element.ref, ref, followers: element.followers.map(remap).filter((entry): entry is ElementRef => Boolean(entry)) });
  }

  return { design: out, elements: shown, hidden, problems, stale: stale && hasPageEdits(edits), effective, contentScale: room.scale };
}
