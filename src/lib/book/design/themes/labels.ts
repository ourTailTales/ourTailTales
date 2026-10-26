import { fitWords, fromPt, lineAt, wordsFit } from "@/lib/book/design/common";
import { labelBlock, ornamentHeight, ornamentPolygon, textPolygon, type Polygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { rotateAround, type OrnamentShape, type TextBlock } from "@/lib/book/design/primitives";
import { nothingToSay, type Piece, type PlaceFacts } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";

/**
 * The place badges of Sweet Dreams, Lake Days, Tropical Getaway, Road Trip
 * and Sweet Treats: each a drawn label from the theme's own library with the
 * place written in its writing area (`ArtDef.textBoxes`, set by
 * `labelBlock`), so the words turn and sit with the drawing.
 *
 * - Sweet Dreams: a stitched cloud, "dreaming in" and the place.
 * - Lake Days: a felt camp pennant with the place across it, the season in
 *   hand beneath.
 * - Tropical Getaway: a coral ribbon banner, the place on it, the season
 *   under it.
 * - Road Trip: a kraft luggage tag with the place, and a mile marker with
 *   the chapter's number.
 * - Sweet Treats: a lace doily with the place in its middle.
 */

type LabelArgs = { cx: number; cy: number; size: number; rotation: number; facts: PlaceFacts; style: ThemeStyle; flip?: boolean };

function shape(art: string, args: LabelArgs): OrnamentShape {
  return { kind: "ornament", art, cx: args.cx, cy: args.cy, size: args.size, rotation: args.rotation, tint: args.style.tint, ...(args.flip ? { flip: true } : {}) };
}

function piece(label: OrnamentShape, texts: (TextBlock | null)[], extra: Polygon[] = []): Piece {
  // Fitted to the drawing's writing area, the longest place name included.
  const kept = texts.filter((text): text is TextBlock => Boolean(text)).map((text) => fitWords(text));
  return { under: [label], texts: kept, blocks: [ornamentPolygon(label), ...extra] };
}

/**
 * A label drawn a little bigger, a step at a time, when its words would not
 * fit its writing area at its own size — a long place and a long date on a
 * small cloud — up to a third bigger, about the same middle.
 */
function grown(args: LabelArgs, draw: (args: LabelArgs) => Piece): Piece {
  let drawn = draw(args);
  for (const grow of [1.08, 1.16, 1.24, 1.33]) {
    if ((drawn.texts ?? []).every((text) => wordsFit(text))) break;
    drawn = draw({ ...args, size: args.size * grow });
  }
  return drawn;
}

/** A line of hand lettering under a label, turned with it. */
function under(label: OrnamentShape, text: string, style: ThemeStyle, gap: number, size = style.handSize * 1.25): TextBlock {
  const h = ornamentHeight(label);
  const at = rotateAround(label.cx, label.cy, 0, h / 2 + gap, label.rotation);
  const w = label.size * 0.9;
  return lineAt({
    baseline: at.y + fromPt(size * 0.32),
    x: at.x - w / 2,
    w,
    rotation: label.rotation,
    paragraph: { text, font: style.fonts.hand, size, color: style.colors.title, align: "center", shrinkTo: style.handSize },
  });
}

/** Sweet Dreams: the place on a stitched cloud. */
export function cloudBadge(args: LabelArgs): Piece {
  return grown(args, drawCloudBadge);
}

function drawCloudBadge(args: LabelArgs): Piece {
  const { facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const label = shape(ORN.dreamsCloudLabel, args);
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ? "DREAMING IN" : "ONCE UPON", font: style.fonts.label, size: 7.2, tracking: 1.8, color: style.colors.title, leading: 10, align: "center" },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 16, leading: 19, color: style.colors.ink, shrinkTo: 10, gap: 1, align: "center", maxLines: 1 },
  ];
  if (facts.name && facts.when) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize * 1.05, leading: 15, color: style.colors.title, gap: 1, align: "center", maxLines: 1 });
  return piece(label, [labelBlock(label, "label", lines)]);
}

/** Lake Days: a felt pennant with the place across it and the season written beneath. */
export function pennantBadge(args: LabelArgs): Piece {
  return grown(args, drawPennantBadge);
}

function drawPennantBadge(args: LabelArgs): Piece {
  const { facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const label = shape(ORN.lakePennant, args);
  const name = (facts.name ?? facts.when).toUpperCase();
  const text = labelBlock(label, "name", [
    { text: name, font: style.fonts.label, size: 12, tracking: 1.6, color: style.tint.cream, shrinkTo: 7, align: "center", maxLines: 1 },
  ]);
  const when = facts.name && facts.when ? under(label, facts.when, style, fromPt(10)) : null;
  return piece(label, [text, when], when ? [textPolygon(when)!].filter(Boolean) : []);
}

/** Tropical Getaway: the place on a coral ribbon banner, the season beneath it. */
export function bannerBadge(args: LabelArgs): Piece {
  return grown(args, drawBannerBadge);
}

function drawBannerBadge(args: LabelArgs): Piece {
  const { facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const label = shape(ORN.tropicalBanner, args);
  const name = (facts.name ?? facts.when).toUpperCase();
  const text = labelBlock(label, "label", [
    { text: name, font: style.fonts.label, size: 11.5, tracking: 2, color: "#FFFDF6", shrinkTo: 7, align: "center", maxLines: 1 },
  ]);
  const second = [facts.region?.split(",")[0], facts.name ? facts.when : null].filter(Boolean).join(" · ");
  const when = second ? under(label, second, style, fromPt(8)) : null;
  return piece(label, [text, when], when ? [textPolygon(when)!].filter(Boolean) : []);
}

/** Road Trip: a kraft luggage tag with the place on it. */
export function kraftTagBadge(args: LabelArgs): Piece {
  return grown(args, drawKraftTagBadge);
}

function drawKraftTagBadge(args: LabelArgs): Piece {
  const { facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const label = shape(ORN.roadKraftTag, args);
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ? "BOUND FOR" : "ON THE ROAD", font: style.fonts.body, size: 7.6, tracking: 1.6, color: style.colors.title, leading: 9 },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 15, leading: 18, color: style.colors.ink, shrinkTo: 9, gap: 1, maxLines: 1 },
  ];
  if (facts.region) lines.push({ text: facts.region.split(",")[0]!, font: style.fonts.body, size: 7.6, leading: 10, color: style.colors.inkSoft, gap: 1, maxLines: 1 });
  if (facts.name && facts.when) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 14, color: style.colors.title, gap: 1, maxLines: 1 });
  return piece(label, [labelBlock(label, "label", lines)]);
}

/** Road Trip: a mile marker with the chapter's number on its plate. */
export function mileMarker(args: Omit<LabelArgs, "facts"> & { number: number }): Piece {
  const { style } = args;
  const label: OrnamentShape = { kind: "ornament", art: ORN.roadMileMarker, cx: args.cx, cy: args.cy, size: args.size, rotation: args.rotation, tint: style.tint };
  const text = labelBlock(label, "plate", [
    { text: "MILE", font: style.fonts.label, size: 12, tracking: 1, color: style.tint.cream, align: "center", leading: 13 },
    { text: String(args.number), font: style.fonts.label, size: 22, color: style.tint.cream, align: "center", leading: 22, shrinkTo: 12 },
  ]);
  return piece(label, [text]);
}

/** Sweet Treats: the place in the plain middle of a lace doily. */
export function doilyBadge(args: LabelArgs): Piece {
  return grown(args, drawDoilyBadge);
}

function drawDoilyBadge(args: LabelArgs): Piece {
  const { facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const label = shape(ORN.treatsDoily, args);
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ? "A SWEET DAY IN" : "A SWEET TIME", font: style.fonts.label, size: 7, tracking: 1.4, color: style.colors.title, leading: 10, align: "center" },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 15, leading: 17, color: style.colors.ink, shrinkTo: 9, gap: 2, align: "center", maxLines: 2 },
  ];
  if (facts.name && facts.when) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 14, color: style.colors.title, gap: 2, align: "center", maxLines: 1 });
  return piece(label, [labelBlock(label, "label", lines)]);
}
