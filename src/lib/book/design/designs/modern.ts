import {
  captionWords,
  closingLineOf,
  fittedWords,
  fromPt,
  heroOf,
  imprintTexts,
  isEmptyNote,
  lineAt,
  nameLines,
  noteParagraphs,
  pageNotes,
  textHeight,
  whenAndWhere,
  type BookDesign,
} from "@/lib/book/design/common";
import {
  emptyDesign,
  flatPrint,
  lifespanText,
  type DesignContext,
  type PageDesign,
  type RectShape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { textPolygon } from "@/lib/book/design/geometry";
import {
  SAFE,
  gridSlots,
  isCaptionLayout,
  isPhotoLayout,
  layoutRegions,
} from "@/lib/book/layouts";
import type { BookPage, PhotoLayoutId, Slot } from "@/types/book";

/**
 * Modern: the magazine book.
 *
 * Photos run straight off the edge of the page with only a thin white seam
 * between them, and the words are big and graphic — Playfair numerals, tracked
 * capitals, a bar of the book's accent color. Fewer frills, more photograph.
 */

const WHOLE: Slot = { x: 0, y: 0, w: 1, h: 1 };
const SEAM = 0.012;
const GRID = { gutter: SEAM, feature: 0.62, lead: 0.58, framed: { w: 1, h: 0.74, y: 0 } };
/**
 * Modern's photographs run off the edge of the page; its type never does.
 * The words keep the page's safe margin to themselves, and a wider gap from
 * the pictures than the seam between two photographs.
 */
const CAPTION_GRID = {
  ...GRID,
  gutter: SEAM,
  noteShare: 0.33,
  noteGap: 0.03,
  noteInset: SAFE,
};

/**
 * The name on the title page, under the bar: one line, or a long one on two
 * lines whose first stays clear of the bar.
 */
function titleName(name: string, color: string): TextBlock {
  let size = 60;
  let block = nameLines({ baseline: 0.8, x: SAFE, oneLine: 28, paragraph: { text: name, font: "displayBold", size, color } });
  while (size > 14 && block.paragraphs[0]?.maxLines === 2 && (textPolygon(block) ?? []).some(([, y]) => y < 0.718)) {
    size -= 1;
    block = nameLines({ baseline: 0.8, x: SAFE, oneLine: 28, paragraph: { text: name, font: "displayBold", size, color } });
  }
  return block;
}

/** The accent bar every Modern text page leads with. */
function bar(context: DesignContext, y: number, x = SAFE): RectShape {
  return { kind: "rect", cx: x + 0.045, cy: y, w: 0.09, h: 0.01, rotation: 0, fill: context.palette.accent };
}

function designPage(page: BookPage, context: DesignContext): PageDesign {
  const { palette, meta, chapter } = context;
  const design = emptyDesign(palette.paper);
  const photoId = heroOf(page);

  switch (page.kind) {
    case "title": {
      const years = lifespanText(meta);
      const name = meta.petName.trim() || "Their Story";
      design.prints = [flatPrint({ x: 0, y: 0, w: 1, h: 0.64 }, photoId)];
      design.under = [bar(context, 0.7)];
      design.texts = [
        // A long name takes two lines, the first above, kept under the bar.
        titleName(name, palette.ink),
        lineAt({
          baseline: 0.912,
          x: SAFE,
          paragraph: { text: "ourTailTales", font: "sans", size: 8.5, tracking: 3.4, color: palette.inkFaint },
        }),
      ];
      if (years) {
        design.texts.push(
          lineAt({
            baseline: 0.855,
            x: SAFE,
            paragraph: { text: years, font: "sansBold", size: 10, tracking: 2.6, color: palette.accent },
          }),
        );
      }
      return design;
    }

    case "chapter-opener": {
      design.prints = [flatPrint({ x: 0, y: 0, w: 1, h: 0.54 }, photoId)];
      if (!chapter) return design;
      design.texts = [
        lineAt({
          baseline: 0.665,
          x: SAFE,
          paragraph: {
            text: String(chapter.index + 1).padStart(2, "0"),
            font: "displayBold",
            size: 64,
            color: palette.accent,
          },
        }),
        {
          x: SAFE,
          y: 0.69,
          w: 1 - SAFE * 2,
          h: 0.245,
          valign: "top",
          paragraphs: [
            {
              text: whenAndWhere(chapter),
              font: "sansBold",
              size: 8.5,
              leading: 12,
              tracking: 2.6,
              uppercase: true,
              color: palette.inkSoft,
              maxLines: 1,
            },
            {
              text: chapter.title,
              font: "displayBold",
              size: 26,
              leading: 30,
              maxLines: 2,
              color: palette.ink,
              gap: 6,
            },
            {
              text: chapter.blurb,
              font: "sans",
              size: 10,
              leading: 15,
              color: palette.inkSoft,
              gap: 8,
              fill: true,
            },
          ],
        },
      ];
      return design;
    }

    case "closing": {
      design.prints = [flatPrint({ x: 0, y: 0, w: 1, h: 0.76 }, photoId)];
      design.under = [bar(context, 0.82)];
      design.texts = [
        fittedWords({
          paragraph: { text: closingLineOf(context.meta), font: "displayBold", size: 26, color: palette.ink },
          minSize: 14,
          x: SAFE,
          w: 1 - SAFE * 2,
          centre: 0.88,
          room: 0.088,
          maxLines: 2,
        }),
      ];
      return design;
    }

    case "imprint":
      design.texts = imprintTexts(context);
      return design;

    default:
      return photoPage(page, context, design);
  }
}

function photoPage(page: BookPage, context: DesignContext, design: PageDesign): PageDesign {
  if (!isPhotoLayout(page.layoutId)) return design;
  if (page.photoIds.length === 0) return design;

  if (isCaptionLayout(page.layoutId)) return captionPage(page, context, design);
  const written = page.caption?.replace(/\s+/g, " ").trim();
  if (written) return captionedSpread(page, context, design, written);

  const slots = gridSlots(page.layoutId, WHOLE, GRID);
  design.prints = page.photoIds.flatMap((id, index) => {
    const slot = slots[index];
    return slot ? [flatPrint(slot, id)] : [];
  });

  if (page.layoutId === "single-framed") {
    // The photo takes the top of the page; the foot is left for its date.
    const caption = page.photoIds[0] ? context.captionOf(page.photoIds[0]) : null;
    design.under = [bar(context, 0.8)];
    if (caption) {
      design.texts = [
        lineAt({
          baseline: 0.8 + fromPt(34),
          x: SAFE,
          paragraph: {
            text: caption,
            font: "sansBold",
            size: 11,
            tracking: 2.6,
            uppercase: true,
            color: context.palette.ink,
          },
        }),
      ];
    }
  }
  return design;
}

/**
 * A page of photographs alone with the line written for it: the pictures
 * still run off the top and sides, and the foot of the page is white for
 * the accent bar, the line in Playfair and the date in tracked capitals.
 */
function captionedSpread(page: BookPage, context: DesignContext, design: PageDesign, written: string): PageDesign {
  const { palette } = context;
  const date = (page.photoIds[0] ? context.captionOf(page.photoIds[0]) : null) ?? context.chapter?.dateLabel ?? null;
  const foot = 1 - SAFE - 0.006;
  const words = captionWords({
    caption: written,
    date,
    x: SAFE,
    w: 1 - SAFE * 2,
    top: 0,
    bottom: 0.1,
    body: { font: "displayBold", size: 17, color: palette.ink, minSize: 12, leading: 1.18 },
    meta: { font: "sansBold", size: 8.5, tracking: 2.6, uppercase: true, color: palette.accent },
    align: "left",
  });
  // The single keeps its place at the top of the page; anything else gives up the foot.
  const framed = page.layoutId === "single-framed";
  const area = framed ? WHOLE : { ...WHOLE, h: foot - words.h - 0.06 };
  const slots = gridSlots(page.layoutId as PhotoLayoutId, area, GRID);
  design.prints = page.photoIds.flatMap((id, index) => {
    const slot = slots[index];
    return slot ? [flatPrint(slot, id)] : [];
  });
  const lowest = Math.max(...design.prints.map((print) => print.cy + print.h / 2));
  const top = Math.min(lowest + 0.05, foot - words.h);
  design.under.push(bar(context, top - 0.022));
  design.texts.push({ ...words, y: top });
  return design;
}

/**
 * Words in a magazine: the accent bar, then the note set ragged-right in the
 * column beside the photographs, with the date under it in tracked capitals.
 */
function captionPage(page: BookPage, context: DesignContext, design: PageDesign): PageDesign {
  const { palette } = context;
  const regions = layoutRegions(page.layoutId as PhotoLayoutId, WHOLE, CAPTION_GRID);

  design.prints = page.photoIds.flatMap((id, index) => {
    const slot = regions.photos[index];
    return slot ? [flatPrint(slot, id)] : [];
  });

  pageNotes(page, context).forEach((note, index) => {
    const slot = regions.texts[index];
    if (!slot || isEmptyNote(note)) return;

    const paragraphs = noteParagraphs(note, {
      body: { font: "sans", size: 10.5, leading: 16, color: palette.ink, maxLines: 14 },
      meta: { font: "sansBold", size: 8.5, tracking: 2.6, uppercase: true, color: palette.accent },
      alone: { font: "displayBold", size: 20, color: palette.ink },
    });

    const block = {
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      valign: "middle" as const,
      paragraphs,
    };
    design.under.push({
      kind: "rect",
      cx: slot.x + 0.045,
      cy: slot.y + slot.h / 2 - textHeight(block) / 2 - fromPt(16),
      w: 0.09,
      h: 0.01,
      rotation: 0,
      fill: palette.accent,
    });
    design.texts.push(block);
  });

  return design;
}

export const modern: BookDesign = {
  id: "modern",
  name: "Modern",
  tagline: "Edge-to-edge photos and bold, graphic type.",
  designPage,
};
