import { closingLineOf, fittedWords, lineAt } from "@/lib/book/design/common";
import { placesVisited } from "@/lib/book/design/designs/scrapbook";
import { aspectOfPhoto, themeOf } from "@/lib/book/design/index";
import { PAGE_PT, emptyDesign, photoCaption, type DesignContext, type PageDesign, type Shape } from "@/lib/book/design/primitives";
import { rectPath } from "@/lib/book/design/paths";
import { applyEdits, hasPageEdits, withSpineSpace, type EditedPage } from "@/lib/book/design/overrides";
import { designStyledBack, designStyledFront, designStyledSpine, dressFor, type CoverSpine } from "@/lib/book/design/covers";
import { subjectZone } from "@/lib/book/design/covers/parts";
import type { FaceId } from "@/lib/book/design/faces";
import { BOARD_OVERHANG_INCHES } from "@/lib/book/coverGeometry";
import { coverStyleOf } from "@/lib/book/coverLayouts";
import { contrastRatio, parseHex, resolvePalette } from "@/lib/book/palette";
import { brand } from "@/lib/brand";
import { cameraDate } from "@/lib/photo/dates";
import type { BookMeta, Chapter, CoverLettering } from "@/types/book";
import type { PhotoAsset } from "@/types/photo";

/**
 * The cover, in the book's theme and the owner's style.
 *
 * The style (`coverLayouts.ts`) is the composition — the theme's own cover
 * ("Classic"), one big snapshot, the photograph edge to edge under a paper
 * band, a collage of the chapters' best photographs, a framed portrait, a
 * monogram — and the theme dresses it in its paper, type, tape and
 * flowers (`design/covers`). A scrapbook theme's classic cover is its title
 * composition round the cover photograph: a floral arch (Garden Party), a
 * postcard over the shore (Seaside Summer), a stitched round patch among
 * ferns (Cozy Woodland), and so on.
 *
 * The back carries the places they've been: a postmark for each, with the
 * years, in the scrapbook themes; a quiet typeset list in the clean ones —
 * on the same ground as the front, so the wrap reads as one cover.
 *
 * Both are `PageDesign`s laid out on the 8.5in trim square, drawn by the
 * same renderers as every page — `DesignView` on screen, `drawDesign` in the
 * print file — so the cover the editor shows is the cover that is printed,
 * and the owner's edits (`overrides.ts`) work on every cover.
 */

/** Everything a cover design needs, from the book. */
export function coverContext(args: {
  meta: BookMeta;
  chapters?: readonly Chapter[];
  photos?: Map<string, PhotoAsset>;
}): DesignContext {
  const { chapters = [], photos } = args;
  const meta = withCoverPhoto(args.meta, photos);
  const context: DesignContext = {
    meta,
    chapter: undefined,
    chapters,
    palette: resolvePalette(meta),
    orientationOf: (id) => photos?.get(id)?.orientation,
    aspectOf: (id) => aspectOfPhoto(photos?.get(id)),
    captionOf: (id) => photoCaption(cameraDate(photos?.get(id))),
  };
  return { ...context, theme: themeOf(context) };
}

/**
 * The photograph the cover shows: the one picked, or — with none picked —
 * the album's first, as the editor has always shown it
 * and the print file prints it (`prepareOrder`).
 */
function withCoverPhoto(meta: BookMeta, photos?: Map<string, PhotoAsset>): BookMeta {
  if (meta.coverPhotoId || !photos) return meta;
  const first = [...photos.values()].find((photo) => photo.thumbUrl);
  return first ? { ...meta, coverPhotoId: first.id } : meta;
}

/** The front cover, in the book's style and theme, with the owner's edits. */
export function designFrontCover(context: DesignContext): PageDesign {
  return withEdits(baseFrontCover(context), "cover", context);
}

/** The back cover: the places they've been, the closing line and the colophon. */
export function designBackCover(context: DesignContext): PageDesign {
  return withEdits(baseBackCover(context), "back", context);
}

/** The front cover with the owner's edits, and its elements for the editor. */
export function editableFrontCover(context: DesignContext): EditedPage {
  return applyEdits(baseFrontCover(context), context.meta.pageEdits?.cover, editArgs("cover", context));
}

/** The back cover with the owner's edits, and its elements for the editor. */
export function editableBackCover(context: DesignContext): EditedPage {
  return applyEdits(baseBackCover(context), context.meta.pageEdits?.back, editArgs("back", context));
}

/** The front cover before the owner's edits. */
export function baseFrontCover(context: DesignContext): PageDesign {
  return onTheBoard(designStyledFront(coverStyleOf(context.meta), context), "cover", context);
}

/** The back cover before the owner's edits: in the front's style, on its ground. */
export function baseBackCover(context: DesignContext): PageDesign {
  return onTheBoard(designStyledBack(coverStyleOf(context.meta), context, cleanBack), "back", context);
}

/** How far past the trim the board shows, as a share of the 8.5in square (`coverGeometry.ts`). */
const OVERHANG = BOARD_OVERHANG_INCHES / 8.5;
/** Past the board wrap altogether (0.875in past the trim is the sheet's edge). */
const PAST_THE_WRAP = 0.15;

/**
 * A board as it is bound: room at the hinge, and its face carried out to
 * the edge of the board that shows.
 *
 * - What sits on the board keeps Lulu's 0.625in from the spine
 *   (`withSpineSpace`).
 * - A photograph that runs to the edge reaches a quarter inch past the trim
 *   on the head, tail and fore-edge, the part of the board that shows on the
 *   closed book (`BOARD_OVERHANG_INCHES`). The print file mirrors a picture
 *   only past that, into the wrap that folds under the board; it used to
 *   mirror from the trim, so the reflection showed along three edges.
 * - A plain or graded ground that already runs past the trim runs on past
 *   the wrap, so no line of paper shows between it and the board's edge.
 *
 * Applied before the owner's edits, to screen and print alike. The screen
 * shows the trim, so on screen only the crop of an edge-to-edge photograph
 * changes, a little, and it changes in print the same way.
 */
function onTheBoard(design: PageDesign, surface: "cover" | "back", context: DesignContext): PageDesign {
  // The pet in an edge-to-edge photograph stays clear of anything moved.
  const pets = design.prints.filter((print) => print.edgeToEdge).map((print) => subjectZone(print));
  const roomy = withSpineSpace(design, { surface, context, theme: themeOf(context) }, pets);
  const near = 1e-3;
  // The spine is on the front's left and the back's right; the board does not overhang there.
  const spineLeft = surface === "cover";
  const prints = roomy.prints.map((print) => {
    if (!print.edgeToEdge || (print.rotation ?? 0) !== 0) return print;
    let left = print.cx - print.w / 2;
    let right = print.cx + print.w / 2;
    let top = print.cy - print.h / 2;
    let bottom = print.cy + print.h / 2;
    if (left <= near && !spineLeft) left -= OVERHANG;
    if (right >= 1 - near && spineLeft) right += OVERHANG;
    if (top <= near) top -= OVERHANG;
    if (bottom >= 1 - near) bottom += OVERHANG;
    return { ...print, cx: (left + right) / 2, cy: (top + bottom) / 2, w: right - left, h: bottom - top };
  });
  // A rectangle drawn as a path ("M0 0L643 0L643 643L0 643Z"), the way a
  // patterned paper covering the whole board is (`themes/backgrounds.ts`).
  const PLAIN_RECTANGLE = /^M0 0L[\d.]+ 0L[\d.]+ [\d.]+L0 [\d.]+Z$/;
  const ground = (shape: Shape): Shape => {
    const turned = shape.kind === "rect" || shape.kind === "path" ? (shape.rotation ?? 0) !== 0 : false;
    if (turned) return shape;
    if (shape.kind === "path" && !PLAIN_RECTANGLE.test(shape.d)) return shape;
    if (shape.kind !== "rect" && shape.kind !== "gradient" && shape.kind !== "path") return shape;
    const box =
      shape.kind === "gradient"
        ? { left: shape.x, right: shape.x + shape.w, top: shape.y, bottom: shape.y + shape.h }
        : { left: shape.cx - shape.w / 2, right: shape.cx + shape.w / 2, top: shape.cy - shape.h / 2, bottom: shape.cy + shape.h / 2 };
    // Reaching the trim, or past it: a ground meant to cover to the edge.
    const reaches = {
      left: box.left <= near,
      right: box.right >= 1 - near,
      top: box.top <= near,
      bottom: box.bottom >= 1 - near,
    };
    // A plain path only when it is the whole board's paper.
    if (shape.kind === "path" && !(reaches.left && reaches.right && reaches.top && reaches.bottom)) return shape;
    if (!reaches.left && !reaches.right && !reaches.top && !reaches.bottom) return shape;
    const next = {
      left: reaches.left ? Math.min(box.left, -PAST_THE_WRAP) : box.left,
      right: reaches.right ? Math.max(box.right, 1 + PAST_THE_WRAP) : box.right,
      top: reaches.top ? Math.min(box.top, -PAST_THE_WRAP) : box.top,
      bottom: reaches.bottom ? Math.max(box.bottom, 1 + PAST_THE_WRAP) : box.bottom,
    };
    const w = next.right - next.left;
    const h = next.bottom - next.top;
    if (shape.kind === "gradient") return { ...shape, x: next.left, y: next.top, w, h };
    const cx = (next.left + next.right) / 2;
    const cy = (next.top + next.bottom) / 2;
    if (shape.kind === "path") return { ...shape, cx, cy, w, h, d: rectPath(w * PAGE_PT, h * PAGE_PT) };
    return { ...shape, cx, cy, w, h };
  };
  return { ...roomy, prints, under: roomy.under.map(ground) };
}

/**
 * What the spine is printed in, in the front's style (`design/covers`): on
 * the back cover's own ground, with the theme's ink that reads best on it.
 *
 * Lulu's guide: "Keep the spine the same color/graphic as the rest of the
 * cover", because the folds can land up to an eighth of an inch off. A
 * photograph cover was bound in the theme's deep colour between a cream
 * back and the photograph, so a shift showed as a dark sliver on a board or
 * a pale one on the spine. On the back's ground the back fold has no edge
 * to show at all.
 */
export function designSpine(context: DesignContext): CoverSpine {
  const layout = coverStyleOf(context.meta);
  const styled = designStyledSpine(layout, context);
  const paper = baseBackCover(context).paper;
  if (paper.toLowerCase() === styled.paper.toLowerCase()) return styled;
  const { style } = dressFor(context, layout);
  const ground = parseHex(paper);
  if (!ground) return styled;
  const inks = [styled.ink, style.colors.title, style.colors.ink, style.colors.deep, style.colors.inkSoft];
  const ink = inks.reduce((best, candidate) => {
    const a = parseHex(candidate);
    const b = parseHex(best);
    if (!a) return best;
    if (!b) return candidate;
    return contrastRatio(a, ground) > contrastRatio(b, ground) ? candidate : best;
  }, styled.ink);
  return { ...styled, paper, ink };
}

/** A cover board is laid out on its trim square, so it keeps the cover's own safe margin (`overrides.ts`). */
export function editArgs(surface: "cover" | "back", context: DesignContext) {
  return { page: null, surface, context, theme: themeOf(context), space: "cover" as const };
}

function withEdits(base: PageDesign, surface: "cover" | "back", context: DesignContext): PageDesign {
  const edits = context.meta.pageEdits?.[surface];
  return hasPageEdits(edits) ? applyEdits(base, edits, editArgs(surface, context)).design : base;
}

/** Clean Classic's and Clean Bold's back: the closing line, the places in small capitals, the colophon. */
function cleanBack(context: DesignContext): PageDesign {
  const { palette } = context;
  const design = emptyDesign(palette.paper);
  const places = placesVisited(context.chapters ?? []).slice(0, 10);
  const bold = themeOf(context) === "bold";
  design.texts.push(
    fittedWords({
      paragraph: {
        text: `“${closingLineOf(context.meta)}”`,
        font: bold ? "displayBold" : "serifItalic",
        size: bold ? 20 : 22,
        color: palette.ink,
        align: "center",
      },
      minSize: 13,
      x: 0.12,
      w: 0.76,
      // Above the rule and the places; on its own, the middle of the page.
      centre: places.length > 0 ? 0.33 : 0.47,
      room: places.length > 0 ? 0.16 : 0.3,
      maxLines: 3,
    }),
  );
  if (places.length > 0) {
    design.under.push({ kind: "line", x1: 0.47, y1: 0.42, x2: 0.53, y2: 0.42, color: palette.accent, width: 0.9, opacity: 0.8 });
    design.texts.push({
      x: 0.15,
      y: 0.46,
      w: 0.7,
      h: 0.32,
      valign: "top",
      paragraphs: [
        { text: "The places", font: bold ? "sansBold" : "jostMedium", size: 8, tracking: 3, uppercase: true, color: palette.accent, align: "center", leading: 14 },
        ...places.map((place, index) => ({
          text: [place.name, place.years].filter(Boolean).join("  ·  "),
          font: bold ? ("sans" as const) : ("serif" as const),
          size: bold ? 10 : 13,
          leading: bold ? 16 : 19,
          color: palette.inkSoft,
          align: "center" as const,
          gap: index === 0 ? 6 : 0,
          maxLines: 1,
        })),
      ],
    });
  }
  design.texts.push(
    lineAt({ baseline: 0.86, x: 0.1, paragraph: { text: brand.name, font: "sansBold", size: 9, color: palette.inkSoft, align: "center" } }),
    lineAt({ baseline: 0.885, x: 0.1, paragraph: { text: brand.domain, font: "sans", size: 7.5, color: palette.inkFaint, align: "center" } }),
  );
  return design;
}

/**
 * The two letterings a theme offers for the name on its cover — its script
 * and its display face — and which of them the cover sets it in now. One
 * face, for a theme whose script is its display face (Seaside's Pacifico).
 */
export function coverLetterings(context: DesignContext): { faces: Record<CoverLettering, FaceId>; current: CoverLettering | null } {
  const layout = coverStyleOf(context.meta);
  const { style, name } = dressFor(context, layout);
  const faces = { script: style.fonts.script, display: style.fonts.display };
  const block = designFrontCover(context).texts.find((entry) => entry.paragraphs.some((paragraph) => paragraph.text === name));
  const font = block?.paragraphs[0]?.font;
  return { faces, current: font === faces.script ? "script" : font === faces.display ? "display" : null };
}
