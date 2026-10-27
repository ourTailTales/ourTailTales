import {
  captionWords,
  closingLineOf,
  fittedWords,
  chapterPlace,
  fromPt,
  heroOf,
  imprintTexts,
  isEmptyNote,
  lineAt,
  nameLines,
  noteParagraphs,
  pageNotes,
  textHeight,
  type BookDesign,
} from "@/lib/book/design/common";
import {
  emptyDesign,
  flatPrint,
  lifespanText,
  numberWord,
  type DesignContext,
  type LineShape,
  type PageDesign,
  type Print,
} from "@/lib/book/design/primitives";
import { ORN } from "@/lib/book/design/ornaments";
import { solidTint } from "@/lib/book/design/ornaments/art";
import {
  SAFE,
  gridSlots,
  isCaptionLayout,
  isPhotoLayout,
  layoutRegions,
} from "@/lib/book/layouts";
import { mixHex } from "@/lib/book/palette";
import { titlePageHeading } from "@/lib/book/pagination";
import type { BookPage, PhotoLayoutId, Slot } from "@/types/book";
import type { Orientation } from "@/types/photo";

/**
 * Classic: the gallery book.
 *
 * Photos sit perfectly straight on generous white space with a hairline
 * around them, singles run to the edge of the page, and the words are set in
 * centred Cormorant with small tracked capitals and thin rules — the quiet,
 * timeless look of a lay-flat wedding album.
 */

const MARGIN = 0.1;
const FRAME: Slot = { x: MARGIN, y: MARGIN, w: 1 - MARGIN * 2, h: 1 - MARGIN * 2 };
const GRID = {
  gutter: 0.028,
  feature: 0.62,
  lead: 0.56,
  framed: { w: 0.8, h: 0.78, y: 0.02 },
  noteShare: 0.32,
  noteGap: 0.042,
};

/** Space kept clear on either side of a note, points. */
const NOTE_PAD = 10;

function keyline(context: DesignContext): Print["keyline"] {
  return { color: context.palette.ink, width: 0.5, opacity: 0.28 };
}

function framedPrint(rect: Slot, photoId: string | undefined, context: DesignContext): Print {
  return flatPrint(rect, photoId, { keyline: keyline(context) });
}

/** A rectangle of a photo's own shape, centred in `area`. */
function fitted(area: Slot, orientation: Orientation | undefined): Slot {
  const aspect = orientation === "portrait" ? 3 / 4 : orientation === "square" ? 1 : 4 / 3;
  let w = area.w;
  let h = w / aspect;
  if (h > area.h) {
    h = area.h;
    w = h * aspect;
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

/**
 * A caption page's slot, or the photograph's own shape inside it when the
 * two are far apart: a landscape picture in the tall slot beside a column of
 * words kept a third of its width, and in one book the dog's head with it.
 * Classic is quiet type and white space, so the room left over is the look.
 */
function ownShape(slot: Slot, photoId: string, context: DesignContext): Slot {
  const aspect = context.aspectOf?.(photoId);
  const slotAspect = slot.w / slot.h;
  if (!aspect || !(slotAspect > 0)) return slot;
  const apart = aspect > slotAspect ? aspect / slotAspect : slotAspect / aspect;
  if (apart < 1.45) return slot;
  let w = slot.w;
  let h = w / aspect;
  if (h > slot.h) {
    h = slot.h;
    w = h * aspect;
  }
  return { x: slot.x + (slot.w - w) / 2, y: slot.y + (slot.h - h) / 2, w, h };
}

function rule(cy: number, half: number, context: DesignContext): LineShape {
  return {
    kind: "line",
    x1: 0.5 - half,
    y1: cy,
    x2: 0.5 + half,
    y2: cy,
    color: context.palette.accent,
    width: 0.75,
    opacity: 0.7,
  };
}

function designPage(page: BookPage, context: DesignContext): PageDesign {
  const { palette, meta, chapter } = context;
  const design = emptyDesign(palette.paper);
  const photoId = heroOf(page);
  const orientation = photoId ? context.orientationOf(photoId) : undefined;

  switch (page.kind) {
    case "title": {
      const years = lifespanText(meta);
      design.prints = [framedPrint(fitted({ x: 0.2, y: 0.4, w: 0.6, h: 0.44 }, orientation), photoId, context)];
      design.under = [rule(0.335, 0.035, context)];
      design.texts = [
        // A long name takes two lines, the first above.
        nameLines({
          baseline: 0.235,
          x: 0.1,
          oneLine: 28,
          paragraph: {
            text: titlePageHeading(meta.petName),
            font: "serif",
            size: 54,
            color: palette.ink,
            align: "center",
          },
        }),
        lineAt({
          baseline: 0.912,
          paragraph: { text: "ourTailTales", font: "jost", size: 8.5, tracking: 3.4, color: palette.inkFaint, align: "center" },
        }),
      ];
      if (years) {
        design.texts.push(
          lineAt({
            baseline: 0.3,
            paragraph: {
              text: years,
              font: "jostMedium",
              size: 9,
              tracking: 3,
              uppercase: true,
              color: palette.inkSoft,
              align: "center",
            },
          }),
        );
      }
      return design;
    }

    case "chapter-opener": {
      // The split opener: the chapter's photograph down the right half,
      // running off the page, and its words in a column on the paper —
      // a large pale numeral, the title, a pin and the place, the dates.
      design.prints = [flatPrint({ x: 0.5, y: 0, w: 0.5, h: 1 }, photoId)];
      if (!chapter) return design;
      const place = chapterPlace(chapter);
      const left = SAFE + 0.025;
      const width = 0.5 - left - 0.05;
      design.texts.push(
        lineAt({
          baseline: 0.27,
          x: left - 0.006,
          w: width,
          paragraph: {
            text: String(chapter.index + 1).padStart(2, "0"),
            font: "serif",
            size: 92,
            color: mixHex(palette.ink, palette.paper, 0.82),
          },
        }),
      );
      const head = {
        x: left,
        y: 0.32,
        w: width,
        h: 0.24,
        valign: "top" as const,
        paragraphs: [
          {
            text: `Chapter ${numberWord(chapter.index + 1)}`,
            font: "jostMedium" as const,
            size: 8,
            leading: 12,
            tracking: 3,
            uppercase: true,
            color: palette.accent,
          },
          { text: chapter.title, font: "serif" as const, size: 31, leading: 34, maxLines: 3, color: palette.ink, gap: 10 },
        ],
      };
      design.texts.push(head);
      let y = head.y + textHeight(head) + fromPt(16);
      design.under.push({ kind: "line", x1: left, y1: y, x2: left + 0.05, y2: y, color: palette.ink, width: 0.9, opacity: 0.85 });
      y += fromPt(22);
      if (place.name) {
        design.over.push({
          kind: "ornament",
          art: ORN.pin,
          cx: left + fromPt(4.5),
          cy: y - fromPt(3.4),
          size: fromPt(8),
          rotation: 0,
          tint: solidTint(palette.accent),
        });
        design.texts.push(
          lineAt({
            baseline: y,
            x: left + fromPt(14),
            w: width - fromPt(14),
            paragraph: {
              text: [place.name, place.region?.split(",")[0]].filter(Boolean).join(", "),
              font: "jost",
              size: 10,
              color: palette.ink,
              shrinkTo: 7,
            },
          }),
        );
        y += fromPt(17);
      }
      design.texts.push(
        lineAt({
          baseline: y,
          x: left + (place.name ? fromPt(14) : 0),
          w: width,
          paragraph: { text: chapter.dateLabel, font: "jost", size: 10, color: palette.inkSoft },
        }),
      );
      y += fromPt(30);
      design.texts.push({
        x: left,
        y,
        w: width,
        h: Math.max(0.05, 1 - SAFE - y),
        valign: "top",
        paragraphs: [{ text: chapter.blurb, font: "serifItalic", size: 14, leading: 19.5, color: palette.ink, fill: true }],
      });
      return design;
    }

    case "closing": {
      design.prints = [framedPrint(fitted({ x: 0.14, y: 0.1, w: 0.72, h: 0.64 }, orientation), photoId, context)];
      design.under = [rule(0.815, 0.03, context)];
      design.texts = [
        fittedWords({
          paragraph: { text: closingLineOf(context.meta), font: "serifItalic", size: 24, color: palette.ink, align: "center" },
          minSize: 14,
          x: SAFE,
          w: 1 - SAFE * 2,
          centre: 0.873,
          room: 0.086,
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
  if (written) return captionedPlate(page, context, design, written);

  if (page.layoutId === "full-bleed") {
    // The one place Classic lets a photo off the leash: a single, edge to edge.
    design.prints = [flatPrint({ x: 0, y: 0, w: 1, h: 1 }, page.photoIds[0])];
    return design;
  }

  const slots = gridSlots(page.layoutId, FRAME, GRID);
  design.prints = page.photoIds.flatMap((id, index) => {
    const slot = slots[index];
    return slot ? [framedPrint(slot, id, context)] : [];
  });

  if (page.layoutId === "single-framed") {
    const photo = design.prints[0];
    const caption = page.photoIds[0] ? context.captionOf(page.photoIds[0]) : null;
    if (photo && caption) {
      design.texts = [
        lineAt({
          baseline: photo.cy + photo.h / 2 + fromPt(28),
          paragraph: { text: caption, font: "serifItalic", size: 14, color: context.palette.inkSoft, align: "center" },
        }),
      ];
    }
  }
  return design;
}

/**
 * A page of photographs alone with the line written for it: the plate's
 * caption, centred in italic under a short rule below the photographs, with
 * the date in small capitals under it. A single still runs to the edge,
 * above a white foot that holds the words.
 */
function captionedPlate(page: BookPage, context: DesignContext, design: PageDesign, written: string): PageDesign {
  const { palette } = context;
  const date = (page.photoIds[0] ? context.captionOf(page.photoIds[0]) : null) ?? context.chapter?.dateLabel ?? null;
  const words = captionWords({
    caption: written,
    date,
    x: FRAME.x,
    w: FRAME.w,
    top: 0,
    bottom: 0.11,
    body: { font: "serifItalic", size: 15, color: palette.ink, minSize: 12 },
    meta: { font: "jostMedium", size: 7.5, tracking: 3, uppercase: true, color: palette.inkSoft },
  });
  const foot = 1 - SAFE - 0.008;
  let top: number;
  if (page.layoutId === "full-bleed") {
    const h = foot - words.h - 0.05;
    design.prints = [flatPrint({ x: 0, y: 0, w: 1, h }, page.photoIds[0])];
    top = h + 0.045;
  } else {
    const area = { ...FRAME, h: FRAME.h - words.h - 0.05 };
    const slots = gridSlots(page.layoutId as PhotoLayoutId, area, GRID);
    design.prints = page.photoIds.flatMap((id, index) => {
      const slot = slots[index];
      return slot ? [framedPrint(slot, id, context)] : [];
    });
    const lowest = Math.max(...design.prints.map((print) => print.cy + print.h / 2));
    top = Math.min(lowest + 0.045, foot - words.h);
  }
  design.under.push({ kind: "line", x1: 0.472, y1: top - fromPt(11), x2: 0.528, y2: top - fromPt(11), color: palette.accent, width: 0.75, opacity: 0.7 });
  design.texts.push({ ...words, y: top });
  return design;
}

/**
 * Words on a gallery page: set centred in italic under a hairline rule, the
 * way a plate is captioned in a catalogue. Nothing is boxed and nothing is
 * tilted — the note is another quiet element on the same grid.
 */
function captionPage(page: BookPage, context: DesignContext, design: PageDesign): PageDesign {
  const { palette } = context;
  const regions = layoutRegions(page.layoutId as PhotoLayoutId, FRAME, GRID);

  design.prints = page.photoIds.flatMap((id, index) => {
    const slot = regions.photos[index];
    return slot ? [framedPrint(ownShape(slot, id, context), id, context)] : [];
  });

  pageNotes(page, context).forEach((note, index) => {
    const slot = regions.texts[index];
    if (!slot || isEmptyNote(note)) return;

    const paragraphs = noteParagraphs(note, {
      body: { font: "serifItalic", size: 14, leading: 20, color: palette.ink, maxLines: 11 },
      meta: { font: "jostMedium", size: 7.5, tracking: 3, uppercase: true, color: palette.inkSoft },
      alone: { font: "serifItalic", size: 16, color: palette.inkSoft },
      align: "center",
    });

    const block = {
      x: slot.x + fromPt(NOTE_PAD),
      y: slot.y,
      w: slot.w - fromPt(NOTE_PAD * 2),
      h: slot.h,
      valign: "middle" as const,
      paragraphs,
    };
    const top = slot.y + slot.h / 2 - textHeight(block) / 2;
    design.under.push({
      kind: "line",
      x1: slot.x + slot.w / 2 - 0.028,
      y1: top - fromPt(16),
      x2: slot.x + slot.w / 2 + 0.028,
      y2: top - fromPt(16),
      color: palette.accent,
      width: 0.75,
      opacity: 0.7,
    });
    design.texts.push(block);
  });

  return design;
}

export const classic: BookDesign = {
  id: "classic",
  name: "Classic",
  tagline: "Clean white space, straight lines, timeless type.",
  designPage,
};
