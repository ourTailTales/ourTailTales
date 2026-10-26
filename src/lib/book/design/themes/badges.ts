import { fitWords, fromPt, lineAt, toPt } from "@/lib/book/design/common";
import { boxPolygon } from "@/lib/book/design/geometry";
import { ORN } from "@/lib/book/design/ornaments";
import { rectPath, roundedRectPath, ticketPath } from "@/lib/book/design/paths";
import { rotateAround, type Shape, type TextBlock } from "@/lib/book/design/primitives";
import { nothingToSay, type Piece, type PlaceFacts } from "@/lib/book/design/themes/pieces";
import type { ThemeStyle } from "@/lib/book/design/themes/styles";

/**
 * The place badges of the five later scrapbook themes — the card on every
 * chapter opener that says where and when it happened:
 *
 * - Wildflower Meadow: a kraft seed packet, a poppy printed on its face.
 * - Cozy Winter: a sewn-in knitted label, fair-isle band and all, hung on
 *   a loop of yarn.
 * - Café in the City: a little paper metro ticket, gold-edged.
 * - Desert Bloom: a green road sign, the place in tall capitals.
 * - Forget-Me-Not: a small envelope, sealed with a heart.
 *
 * Each returns its paper, its words and the outline ornaments keep off,
 * like the badges in `pieces.ts`.
 */

type BadgeArgs = { cx: number; cy: number; w: number; rotation: number; facts: PlaceFacts; style: ThemeStyle };

/** A block of lines placed by its centre in the badge's own turned frame. */
function block(cx: number, cy: number, rotation: number, at: { dx: number; dy: number; w: number; h: number }, paragraphs: TextBlock["paragraphs"]): TextBlock {
  const centre = rotateAround(cx, cy, at.dx, at.dy, rotation);
  return { x: centre.x - at.w / 2, y: centre.y - at.h / 2, w: at.w, h: at.h, valign: "top", rotation, paragraphs };
}

/** A shape of the badge's own size and turn, offset from its centre. */
function part(cx: number, cy: number, rotation: number, at: { dx: number; dy: number; w: number; h: number }, shape: Omit<Extract<Shape, { kind: "path" }>, "cx" | "cy" | "w" | "h" | "rotation" | "kind">): Shape {
  const centre = rotateAround(cx, cy, at.dx, at.dy, rotation);
  return { kind: "path", cx: centre.x, cy: centre.y, w: at.w, h: at.h, rotation, ...shape };
}

/* ------------------------------ Wildflower Meadow ------------------------------ */

/**
 * A seed packet: kraft paper, a zigzag-cut top, a cream label with the
 * place on it and a poppy printed beside the words.
 */
export function seedPacket(args: BadgeArgs): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const h = w * 0.78;
  const wPt = toPt(w);
  const hPt = toPt(h);
  const teeth = 9;
  let top = "M0 6";
  for (let i = 0; i < teeth; i += 1) top += ` L${((i + 0.5) * wPt) / teeth} 0 L${((i + 1) * wPt) / teeth} 6`;
  const outline = `${top} L${wPt} ${hPt} L0 ${hPt} Z`;
  const under: Shape[] = [
    { kind: "path", cx, cy, w, h, rotation, d: outline, fill: "#E6CFA4", pattern: { id: "speckle", ink: "#C4A678" }, shadow: true },
    // The fold across the top.
    part(cx, cy, rotation, { dx: 0, dy: -h / 2 + fromPt(16), w, h: fromPt(2) }, { d: `M0 1 L${wPt} 1`, stroke: { color: "#B89A6A", width: 1, dash: [3, 3] } }),
  ];
  const labelW = w - fromPt(18);
  const labelH = h - fromPt(36);
  under.push(
    part(cx, cy, rotation, { dx: 0, dy: fromPt(10), w: labelW, h: labelH }, { d: rectPath(toPt(labelW), toPt(labelH)), fill: style.colors.card, stroke: { color: style.colors.title, width: 0.9, opacity: 0.7 } }),
  );
  const art = w * 0.3;
  const artAt = rotateAround(cx, cy, labelW / 2 - art * 0.5 - fromPt(4), fromPt(12), rotation);
  const over: Shape[] = [{ kind: "ornament", art: ORN.meadowPoppySprig, cx: artAt.x, cy: artAt.y, size: art * 0.62, rotation: rotation + 6, tint: style.tint }];
  const textW = labelW - art - fromPt(14);
  const lines: TextBlock["paragraphs"] = [
    { text: "GATHERED IN", font: style.fonts.label, size: 7, tracking: 1.6, color: style.colors.title, leading: 10 },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 17, leading: 20, color: style.colors.ink, shrinkTo: 10.5, gap: 2 },
  ];
  if (facts.region) lines.push({ text: facts.region, font: style.fonts.body, size: 8.4, leading: 11, color: style.colors.inkSoft, gap: 1, maxLines: 2 });
  if (facts.name) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 15, color: style.colors.title, gap: 3, maxLines: 1 });
  const text = block(cx, cy, rotation, { dx: -labelW / 2 + fromPt(9) + textW / 2, dy: fromPt(10), w: textW, h: labelH - fromPt(14) }, lines);
  return { under, over, texts: [fitWords({ ...text, valign: "middle" })], blocks: [boxPolygon({ cx, cy, w, h, rotation })] };
}

/* ------------------------------ Cozy Winter ------------------------------ */

/** A knitted label, sewn on: a fair-isle band, stitched edges, the place in chunky type, hung on yarn. */
export function knitLabel(args: BadgeArgs): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const h = w * 0.56;
  const wPt = toPt(w);
  const hPt = toPt(h);
  const band = 18;
  const under: Shape[] = [
    { kind: "path", cx, cy, w, h, rotation, d: roundedRectPath(wPt, hPt, 6), fill: style.colors.card, shadow: true },
    part(cx, cy, rotation, { dx: 0, dy: -h / 2 + fromPt(band / 2 + 4), w: w - fromPt(8), h: fromPt(band) }, {
      d: rectPath(wPt - 8, band),
      fill: style.tint.petal,
      pattern: { id: "fairisle", ink: "#FFFFFF", scale: 0.8 },
    }),
    { kind: "path", cx, cy, w: w - fromPt(8), h: h - fromPt(8), rotation, d: roundedRectPath(wPt - 8, hPt - 8, 4), stroke: { color: style.colors.deep, width: 1.1, opacity: 0.55, dash: [2.4, 2.6] } },
  ];
  // The loop of yarn it hangs from.
  const loop = rotateAround(cx, cy, 0, -h / 2 - fromPt(12), rotation);
  under.unshift({ kind: "path", cx: loop.x, cy: loop.y, w: fromPt(40), h: fromPt(26), rotation, d: "M2 26 C2 2 38 2 38 26", stroke: { color: style.tint.petal, width: 2.2 } });
  const lines: TextBlock["paragraphs"] = [
    { text: "HAND-KNIT IN", font: style.fonts.label, size: 7.4, tracking: 1.8, color: style.colors.title, leading: 10, align: "center" },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 18, leading: 21, color: style.colors.ink, shrinkTo: 10, gap: 2, align: "center" },
  ];
  if (facts.region) lines.push({ text: facts.region, font: style.fonts.body, size: 8.6, leading: 12, color: style.colors.inkSoft, gap: 1, maxLines: 1, align: "center" });
  if (facts.name) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 15, color: style.colors.title, gap: 2, maxLines: 1, align: "center" });
  const inner = w - fromPt(28);
  const text = block(cx, cy, rotation, { dx: 0, dy: fromPt(band / 2 + 2), w: inner, h: h - fromPt(band + 20) }, lines);
  return { under, texts: [fitWords({ ...text, valign: "middle" })], blocks: [boxPolygon({ cx, cy, w, h: h + fromPt(30), rotation })] };
}

/* ------------------------------ Café in the City ------------------------------ */

/** A metro ticket: cream card, gold edge, a black band with the line, the place and the date. */
export function metroTicket(args: BadgeArgs): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const h = w * 0.46;
  const wPt = toPt(w);
  const hPt = toPt(h);
  const bandH = 17;
  const under: Shape[] = [
    { kind: "path", cx, cy, w, h, rotation, d: ticketPath(wPt, hPt, 5), fill: style.colors.card, shadow: true, stroke: { color: style.tint.goldDeep, width: 1.2 } },
    part(cx, cy, rotation, { dx: 0, dy: h / 2 - fromPt(bandH / 2 + 8), w: w - fromPt(12), h: fromPt(bandH) }, { d: rectPath(wPt - 12, bandH), fill: style.colors.ink }),
    part(cx, cy, rotation, { dx: w / 2 - w * 0.2, dy: -fromPt(4), w: fromPt(2), h: h - fromPt(36) }, { d: `M1 0 L1 ${hPt - 36}`, stroke: { color: style.tint.goldDeep, width: 1.1, dash: [1.5, 3.5] } }),
  ];
  const texts: TextBlock[] = [];
  const bandAt = rotateAround(cx, cy, 0, h / 2 - fromPt(bandH / 2 + 8), rotation);
  const bandLine = lineAt({
    baseline: 0,
    w: w - fromPt(28),
    paragraph: { text: `LINE ${String(facts.number).padStart(2, "0")}${facts.year ? `  ·  ${facts.year}` : ""}`, font: style.fonts.label, size: 7.6, tracking: 2.2, color: style.colors.card, align: "center" },
  });
  texts.push({ ...bandLine, x: bandAt.x - (w - fromPt(28)) / 2, y: bandAt.y - bandLine.h / 2 + fromPt(0.6), rotation });
  const stubW = w * 0.2 - fromPt(6);
  const stub = block(cx, cy, rotation, { dx: w / 2 - w * 0.1, dy: -fromPt(14), w: stubW, h: h * 0.4 }, [
    { text: "No.", font: style.fonts.hand, size: style.handSize, leading: 14, color: style.colors.inkSoft, align: "center" },
    { text: String(facts.number).padStart(2, "0"), font: style.fonts.display, size: 17, leading: 20, color: style.colors.ink, align: "center" },
  ]);
  texts.push(stub);
  const mainW = w * 0.8 - fromPt(22);
  const lines: TextBlock["paragraphs"] = [
    { text: "A TICKET TO", font: style.fonts.label, size: 7, tracking: 2, color: style.tint.goldDeep, leading: 10 },
    { text: facts.name ?? facts.when, font: style.fonts.display, size: 17, leading: 20, color: style.colors.ink, shrinkTo: 10, gap: 2 },
    { text: [facts.region, facts.name ? facts.when : null].filter(Boolean).join("  ·  ") || " ", font: style.fonts.body, size: 8.2, leading: 11, color: style.colors.inkSoft, gap: 1, maxLines: 1 },
  ];
  texts.push(fitWords(block(cx, cy, rotation, { dx: -w / 2 + fromPt(12) + mainW / 2, dy: -fromPt(12), w: mainW, h: h - fromPt(44) }, lines)));
  return { under, texts, blocks: [boxPolygon({ cx, cy, w, h, rotation })] };
}

/* ------------------------------ Desert Bloom ------------------------------ */

/** A green road sign on two posts: the place in capitals, the region and the season under it. */
export function roadSignBadge(args: BadgeArgs): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const h = w * 0.5;
  const wPt = toPt(w);
  const hPt = toPt(h);
  const postH = h * 0.42;
  const under: Shape[] = [];
  for (const dx of [-w * 0.28, w * 0.28]) {
    under.push(part(cx, cy, rotation, { dx, dy: h / 2 + postH / 2 - fromPt(2), w: fromPt(7), h: postH }, { d: rectPath(7, toPt(postH)), fill: style.tint.rock }));
  }
  under.push(
    { kind: "path", cx, cy, w, h, rotation, d: roundedRectPath(wPt, hPt, 9), fill: style.colors.deep, shadow: true },
    { kind: "path", cx, cy, w: w - fromPt(8), h: h - fromPt(8), rotation, d: roundedRectPath(wPt - 8, hPt - 8, 6), stroke: { color: style.tint.cream, width: 1.6 } },
  );
  const lines: TextBlock["paragraphs"] = [
    { text: (facts.name ?? facts.when).toUpperCase(), font: style.fonts.label, size: 15, tracking: 1.2, leading: 19, color: style.tint.cream, shrinkTo: 8.5, align: "center" },
  ];
  if (facts.region) lines.push({ text: facts.region, font: style.fonts.body, size: 9, leading: 12, color: style.tint.cream, gap: 2, maxLines: 1, align: "center" });
  if (facts.name) lines.push({ text: facts.when, font: style.fonts.hand, size: style.handSize, leading: 15, color: style.tint.sun, gap: 2, maxLines: 1, align: "center" });
  const text = block(cx, cy, rotation, { dx: 0, dy: 0, w: w - fromPt(26), h: h - fromPt(20) }, lines);
  return { under, texts: [fitWords({ ...text, valign: "middle" })], blocks: [boxPolygon({ cx, cy: cy + postH * 0.45, w, h: h + postH * 0.9, rotation })] };
}

/* ------------------------------ Forget-Me-Not ------------------------------ */

/** A small envelope sealed with a heart, the place and the time written across it. */
export function keepsakeEnvelope(args: BadgeArgs): Piece {
  const { cx, cy, w, rotation, facts, style } = args;
  if (nothingToSay(facts)) return { blocks: [] };
  const h = w * 0.62;
  const wPt = toPt(w);
  const hPt = toPt(h);
  const under: Shape[] = [
    { kind: "path", cx, cy, w, h, rotation, d: rectPath(wPt, hPt), fill: style.colors.card, shadow: true, stroke: { color: style.colors.soft, width: 1 } },
    { kind: "path", cx, cy, w, h, rotation, d: `M0 0 L${wPt / 2} ${hPt * 0.36} L${wPt} 0`, stroke: { color: style.colors.soft, width: 1.2 } },
    { kind: "path", cx, cy, w, h, rotation, d: `M0 ${hPt} L${wPt * 0.36} ${hPt * 0.52} M${wPt} ${hPt} L${wPt * 0.64} ${hPt * 0.52}`, stroke: { color: style.colors.soft, width: 1, opacity: 0.7 } },
  ];
  // The heart seal at the point of the flap.
  const seal = rotateAround(cx, cy, 0, -h / 2 + h * 0.36, rotation);
  under.push({
    kind: "path",
    cx: seal.x,
    cy: seal.y,
    w: fromPt(20),
    h: fromPt(18),
    rotation,
    d: "M10 17 C3 12 0 8 2 4.5 C4 1.5 8 2 10 5 C12 2 16 1.5 18 4.5 C20 8 17 12 10 17Z",
    fill: style.tint.petal,
    stroke: { color: style.tint.petalDeep, width: 0.9 },
  });
  const lines: TextBlock["paragraphs"] = [
    { text: facts.name ?? facts.when, font: style.fonts.hand, size: 17, leading: 20, color: style.colors.ink, shrinkTo: 11, align: "center" },
  ];
  if (facts.region) lines.push({ text: facts.region, font: style.fonts.body, size: 10, leading: 13, color: style.colors.inkSoft, gap: 1, maxLines: 1, align: "center" });
  if (facts.name) lines.push({ text: facts.when, font: style.fonts.label, size: 7.4, tracking: 1.8, leading: 11, color: style.colors.title, gap: 3, maxLines: 1, align: "center", uppercase: true });
  const text = block(cx, cy, rotation, { dx: 0, dy: h * 0.2, w: w - fromPt(22), h: h * 0.5 }, lines);
  return { under, texts: [fitWords({ ...text, valign: "middle" })], blocks: [boxPolygon({ cx, cy, w, h, rotation })] };
}
