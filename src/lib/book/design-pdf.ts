import {
  LineCapStyle,
  LineJoinStyle,
  PDFDict,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  TextRenderingMode,
  appendBezierCurve,
  beginText,
  clip,
  closePath,
  concatTransformationMatrix,
  degrees,
  drawObject,
  endPath,
  endText,
  fill,
  fillAndStroke,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setDashPattern,
  setFillingRgbColor,
  setFontAndSize,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  stroke,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";

import { FACES } from "@/lib/book/design/faces";
import { layoutArc, photoPlacement, printCaption, printOutline } from "@/lib/book/design/geometry";
import { artOf, layersFor, paintOf, tintKey, type ArtLayer } from "@/lib/book/design/ornaments/art";
import { IDENTITY, multiply, normalizePath, type Matrix, type PathCommand } from "@/lib/book/design/paths";
import { paperTile, tapeTile, type Tile } from "@/lib/book/design/patterns";
import {
  DEFAULT_CAPTION_COLOR,
  DOODLE_PATHS,
  DOODLE_STROKE,
  TAPE_OUTLINE,
  cornerTriangles,
  photoWindow,
  type ArcText,
  type Box,
  type Doodle,
  type FontRole,
  type GradientShape,
  type OrnamentShape,
  type PageDesign,
  type PathShape,
  type Print,
  type Shape,
  type Tape,
  type TextBlock,
} from "@/lib/book/design/primitives";
import { faceFor, layoutTextBlock } from "@/lib/book/design/text";
import type { FontRoleName } from "@/lib/book/font-files";
import { drawable, type BookFonts } from "@/lib/book/pdf-fonts";
import { brand, hexToRgb01 } from "@/lib/brand";

/**
 * Draws a `PageDesign` into a pdf-lib page — any design's, since a design is
 * only ever these primitives.
 *
 * Every piece is drawn in its own frame: the origin moved to the piece's
 * centre and the axes turned by its tilt, so the piece itself is always drawn
 * level around (0, 0). pdf-lib's own `rotate` options pivot on a corner, which
 * would make every tilt drift; a transform around the centre is the same
 * rotation CSS applies on screen.
 *
 * Ornaments and patterned papers are drawn once per file as form XObjects
 * and placed by reference wherever a page uses them, so a book with a
 * bouquet on forty pages carries one bouquet. Everything is flat colour
 * with constant alpha — no blends, no soft masks — which is what a print
 * RIP flattens without surprises.
 */

export function hex(color: string) {
  const { r, g, b } = hexToRgb01(color);
  return rgb(r, g, b);
}

const INK = hex(brand.colors.ink);
const PLACEHOLDER = hex(brand.colors.memoryBlue);

/**
 * Where a design is drawn: the page, the size its 0..1 square is drawn at,
 * and — when the design is not drawn straight onto the page's own space,
 * as a cover board is — the transform that places it. Patterns need the
 * whole of it: a PDF tiling pattern is positioned in the page's space, not
 * in whatever transform is current when it is painted.
 */
export type Frame = { page: PDFPage; pagePt: number; base?: Matrix };

/** Runs `draw` with the origin at a box's centre and the axes turned by `rotation`. */
export function inFrame(
  frame: Frame,
  box: Pick<Box, "cx" | "cy">,
  rotation: number,
  draw: () => void,
): void {
  const { page, pagePt } = frame;
  // Clockwise on the page is negative in PDF space, where y runs up.
  const radians = (-rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(cos, sin, -sin, cos, box.cx * pagePt, pagePt - box.cy * pagePt),
  );
  try {
    draw();
  } finally {
    page.pushOperators(popGraphicsState());
  }
}

/** The file a face is embedded from. */
export function faceFile(role: FontRole): FontRoleName {
  return FACES[role].file;
}

export function fontFor(fonts: BookFonts, role: FontRole): PDFFont {
  return fonts.face(faceFile(role));
}

/** Every face a page sets, so they can be embedded before it is drawn. */
export function facesOf(design: PageDesign): Set<FontRoleName> {
  const names = new Set<FontRoleName>();
  for (const block of design.texts) {
    for (const line of layoutTextBlock(block).lines) names.add(faceFile(line.font));
  }
  for (const arc of design.arcs ?? []) names.add(faceFile(faceFor(arc.font, arc.text)));
  for (const print of design.prints) {
    const caption = printCaption(print);
    if (caption) names.add(faceFile(caption.font));
  }
  return names;
}

/**
 * Draws a whole page: paper, what lies under the photos, the photos, their
 * tape and corners, what lies over them, doodles, then the words.
 * `imageFor` supplies each print's embedded photo, one at a time.
 */
export async function drawDesign(
  frame: Frame,
  design: PageDesign,
  args: { fonts: BookFonts; imageFor: (print: Print) => Promise<PDFImage | null> },
): Promise<void> {
  const { page, pagePt } = frame;
  await args.fonts.load(facesOf(design));
  page.drawRectangle({ x: 0, y: 0, width: pagePt, height: pagePt, color: hex(design.paper) });

  for (const shape of design.under) drawShape(frame, shape);
  for (const print of design.prints) {
    drawPrint(frame, print, { image: await args.imageFor(print), fonts: args.fonts });
  }
  // After every print, so a strip of tape can lie across a neighbour.
  for (const print of design.prints) {
    for (const tape of print.tapes) drawTape(frame, tape);
    drawCorners(frame, print);
  }
  for (const shape of design.over) drawShape(frame, shape);
  for (const doodle of design.doodles) drawDoodle(frame, doodle);
  for (const block of design.texts) drawTextBlock(frame, block, args.fonts);
  for (const arc of design.arcs ?? []) drawArc(frame, arc, args.fonts);
}

/**
 * PDF has no blur, so the shadow is two offset, very faint layers: enough to
 * lift a print off the page without a hard grey edge.
 */
function drawShadow(page: PDFPage, w: number, h: number): void {
  page.drawRectangle({ x: -w / 2 + 1.6, y: -h / 2 - 3, width: w + 1, height: h + 1, color: INK, opacity: 0.05 });
  page.drawRectangle({ x: -w / 2 + 0.8, y: -h / 2 - 1.6, width: w, height: h, color: INK, opacity: 0.09 });
}

export function drawShape(frame: Frame, shape: Shape): void {
  const { page, pagePt } = frame;
  switch (shape.kind) {
    case "rect": {
      const w = shape.w * pagePt;
      const h = shape.h * pagePt;
      inFrame(frame, shape, shape.rotation, () => {
        if (shape.shadow) drawShadow(page, w, h);
        page.drawRectangle({
          x: -w / 2,
          y: -h / 2,
          width: w,
          height: h,
          ...(shape.fill ? { color: hex(shape.fill), opacity: shape.opacity ?? 1 } : {}),
          ...(shape.stroke
            ? {
                borderColor: hex(shape.stroke.color),
                borderWidth: shape.stroke.width,
                borderOpacity: shape.stroke.opacity ?? 1,
              }
            : {}),
        });
      });
      return;
    }
    case "circle": {
      const r = shape.r * pagePt;
      const x = shape.cx * pagePt;
      const y = pagePt - shape.cy * pagePt;
      if (shape.shadow) page.drawCircle({ x: x + 0.8, y: y - 1.4, size: r, color: INK, opacity: 0.1 });
      page.drawCircle({
        x,
        y,
        size: r,
        ...(shape.fill ? { color: hex(shape.fill), opacity: shape.opacity ?? 1 } : {}),
        ...(shape.stroke
          ? {
              borderColor: hex(shape.stroke.color),
              borderWidth: shape.stroke.width,
              borderOpacity: shape.stroke.opacity ?? 1,
              ...(shape.stroke.dash ? { borderDashArray: [shape.stroke.dash, shape.stroke.dash] } : {}),
            }
          : {}),
      });
      return;
    }
    case "line":
      page.drawLine({
        start: { x: shape.x1 * pagePt, y: pagePt - shape.y1 * pagePt },
        end: { x: shape.x2 * pagePt, y: pagePt - shape.y2 * pagePt },
        thickness: shape.width,
        color: hex(shape.color),
        opacity: shape.opacity ?? 1,
      });
      return;
    case "tape":
      drawTape(frame, shape);
      return;
    case "path":
      drawPathShape(frame, shape);
      return;
    case "gradient":
      drawGradient(frame, shape);
      return;
    case "ornament":
      drawOrnament(frame, shape);
      return;
  }
}

/* ------------------------------ low-level paths ------------------------------ */

type Mapper = (x: number, y: number) => [number, number];

/** A normalized path's commands as PDF path operators, each point through `map`. */
function pathOperators(commands: readonly PathCommand[], map: Mapper): PDFOperator[] {
  const operators: PDFOperator[] = [];
  for (const command of commands) {
    switch (command.op) {
      case "M": {
        const [x, y] = map(command.x, command.y);
        operators.push(moveTo(x, y));
        break;
      }
      case "L": {
        const [x, y] = map(command.x, command.y);
        operators.push(lineTo(x, y));
        break;
      }
      case "C": {
        const [x1, y1] = map(command.x1, command.y1);
        const [x2, y2] = map(command.x2, command.y2);
        const [x, y] = map(command.x, command.y);
        operators.push(appendBezierCurve(x1, y1, x2, y2, x, y));
        break;
      }
      case "Z":
        operators.push(closePath());
        break;
    }
  }
  return operators;
}

const PARSED = new Map<string, PathCommand[]>();

/** Parsed once per distinct outline: ornaments and labels repeat a great deal. */
function commandsOf(d: string): PathCommand[] {
  let commands = PARSED.get(d);
  if (!commands) {
    commands = normalizePath(d);
    if (PARSED.size > 4000) PARSED.clear();
    PARSED.set(d, commands);
  }
  return commands;
}

function rgbOperands(color: string): [number, number, number] {
  const { r, g, b } = hexToRgb01(color);
  return [r, g, b];
}

/* ------------------------------ graphics states ------------------------------ */

const PAGE_STATES = new WeakMap<PDFPage, Map<string, PDFName>>();

/** A page-level graphics state for a fill and stroke alpha, made once per page. */
function pageAlpha(page: PDFPage, fillAlpha: number, strokeAlpha: number): PDFName {
  let states = PAGE_STATES.get(page);
  if (!states) {
    states = new Map();
    PAGE_STATES.set(page, states);
  }
  const key = `${fillAlpha.toFixed(3)}|${strokeAlpha.toFixed(3)}`;
  let name = states.get(key);
  if (!name) {
    const dict = page.doc.context.obj({ Type: "ExtGState", ca: fillAlpha, CA: strokeAlpha });
    name = page.node.newExtGState("GS", dict);
    states.set(key, name);
  }
  return name;
}

/* ------------------------------ form XObjects ------------------------------ */

type FormCache = { forms: Map<string, PDFRef> };
const DOCUMENT_FORMS = new WeakMap<PDFDocument, FormCache>();
const PAGE_FORMS = new WeakMap<PDFPage, Map<PDFRef, PDFName>>();

function formsOf(pdf: PDFDocument): FormCache {
  let cache = DOCUMENT_FORMS.get(pdf);
  if (!cache) {
    cache = { forms: new Map() };
    DOCUMENT_FORMS.set(pdf, cache);
  }
  return cache;
}

/** A form XObject, built once per document under `key`. */
function form(
  pdf: PDFDocument,
  key: string,
  build: () => { operators: PDFOperator[]; bbox: [number, number, number, number]; alphas: Map<string, [number, number]> },
): PDFRef {
  const cache = formsOf(pdf);
  let ref = cache.forms.get(key);
  if (ref) return ref;
  const { operators, bbox, alphas } = build();
  const states = pdf.context.obj({});
  for (const [name, [fillAlpha, strokeAlpha]] of alphas) {
    states.set(PDFName.of(name), pdf.context.obj({ Type: "ExtGState", ca: fillAlpha, CA: strokeAlpha }));
  }
  const stream = pdf.context.formXObject(operators, {
    BBox: bbox,
    Resources: alphas.size ? { ExtGState: states } : {},
  });
  ref = pdf.context.register(stream);
  cache.forms.set(key, ref);
  return ref;
}

/** Places a form on the page under its own resource name. */
function placeForm(page: PDFPage, ref: PDFRef): PDFName {
  let names = PAGE_FORMS.get(page);
  if (!names) {
    names = new Map();
    PAGE_FORMS.set(page, names);
  }
  let name = names.get(ref);
  if (!name) {
    name = page.node.newXObject("Fm", ref);
    names.set(ref, name);
  }
  return name;
}

/** Layers → operators inside a form, alpha states named locally. */
function layerOperators(
  layers: readonly ArtLayer[],
  paint: (layer: Extract<ArtLayer, { kind: "shape" }>) => { fill?: string; stroke?: string },
  alphas: Map<string, [number, number]>,
): PDFOperator[] {
  const operators: PDFOperator[] = [];
  const identity: Mapper = (x, y) => [x, y];
  for (const layer of layers) {
    if (layer.kind === "clip") {
      operators.push(pushGraphicsState(), ...pathOperators(commandsOf(layer.d), identity), clip(), endPath());
      continue;
    }
    if (layer.kind === "unclip") {
      operators.push(popGraphicsState());
      continue;
    }
    const { fill: fillColor, stroke: strokeColor } = paint(layer);
    if (!fillColor && !strokeColor) continue;
    const fillAlpha = fillColor ? (layer.op ?? 1) : 1;
    const strokeAlpha = strokeColor ? (layer.sop ?? 1) : 1;
    operators.push(pushGraphicsState());
    if (fillAlpha < 1 || strokeAlpha < 1) {
      const key = `A${Math.round(fillAlpha * 1000)}_${Math.round(strokeAlpha * 1000)}`;
      alphas.set(key, [fillAlpha, strokeAlpha]);
      operators.push(setGraphicsState(key));
    }
    if (fillColor) operators.push(setFillingRgbColor(...rgbOperands(fillColor)));
    if (strokeColor) {
      operators.push(setStrokingRgbColor(...rgbOperands(strokeColor)), setLineWidth(layer.width ?? 1));
      operators.push(setLineCap(layer.cap === "round" ? LineCapStyle.Round : LineCapStyle.Butt));
      operators.push(setLineJoin(layer.join === "round" ? LineJoinStyle.Round : LineJoinStyle.Miter));
      if (layer.dash) operators.push(setDashPattern([layer.dash[0], layer.dash[1]], 0));
    }
    operators.push(...pathOperators(commandsOf(layer.d), identity));
    operators.push(fillColor && strokeColor ? fillAndStroke() : fillColor ? fill() : stroke());
    operators.push(popGraphicsState());
  }
  return operators;
}

/* ------------------------------ ornaments ------------------------------ */

export function drawOrnament(frame: Frame, shape: OrnamentShape): void {
  const { page, pagePt } = frame;
  const def = artOf(shape.art);
  const sticker = Boolean(shape.sticker);
  const ref = form(page.doc, `orn|${def.id}|${sticker ? 1 : 0}|${tintKey(def, shape.tint)}`, () => {
    const alphas = new Map<string, [number, number]>();
    const operators = layerOperators(
      layersFor(def, sticker),
      (layer) => ({ fill: paintOf(layer.fill, shape.tint), stroke: paintOf(layer.stroke, shape.tint) }),
      alphas,
    );
    const reach = Math.max(def.w, def.h) * 2;
    return { operators, bbox: [-reach, -reach, def.w + reach, def.h + reach], alphas };
  });
  const name = placeForm(page, ref);
  const k = (shape.size * pagePt) / def.w;
  const flip = shape.flip ? -1 : 1;
  inFrame(frame, shape, shape.rotation, () => {
    page.pushOperators(pushGraphicsState());
    if (shape.opacity !== undefined && shape.opacity < 1) {
      page.pushOperators(setGraphicsState(pageAlpha(page, shape.opacity, shape.opacity)));
    }
    // Art units, y down from the art box's corner → the frame, y up from its centre.
    page.pushOperators(
      concatTransformationMatrix(k * flip, 0, 0, -k, (-def.w / 2) * k * flip, (def.h / 2) * k),
      drawObject(name),
      popGraphicsState(),
    );
  });
}

/* ------------------------------ patterns ------------------------------ */

/** The transform `inFrame` sets up for a box, as a matrix. */
function frameMatrix(frame: Frame, box: Pick<Box, "cx" | "cy">, rotation: number): Matrix {
  const { pagePt } = frame;
  const radians = (-rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return multiply(frame.base ?? IDENTITY, [cos, sin, -sin, cos, box.cx * pagePt, pagePt - box.cy * pagePt]);
}

const PAGE_PATTERNS = new WeakMap<PDFPage, PDFDict>();

/** The page's /Pattern resources, made on first use. */
function patternResources(page: PDFPage): PDFDict {
  let patterns = PAGE_PATTERNS.get(page);
  if (!patterns) {
    const resources = page.node.normalizedEntries().Resources;
    patterns = page.doc.context.obj({});
    resources.set(PDFName.of("Pattern"), patterns);
    PAGE_PATTERNS.set(page, patterns);
  }
  return patterns;
}

/**
 * Fills an outline with a pattern, as a PDF tiling pattern: the tile once,
 * a kilobyte or so, which the printer repeats. Its matrix puts the tile's
 * corner at the box's top-left, with y running down, exactly where the
 * screen's SVG pattern starts — so the two repeat in step. `alpha` scales
 * every shape of the tile (tape prints its pattern through its own
 * translucency).
 *
 * Call inside the box's own frame (`inFrame`), with `box` the same box.
 */
function drawPattern(
  frame: Frame,
  box: Pick<Box, "cx" | "cy">,
  rotation: number,
  outline: readonly PathCommand[],
  w: number,
  h: number,
  tile: Tile,
  alpha = 1,
): void {
  const { page } = frame;
  const context = page.doc.context;
  const states = context.obj({});
  const operators: PDFOperator[] = [];
  tile.shapes.forEach((shape, index) => {
    const op = (shape.op ?? 1) * alpha;
    operators.push(pushGraphicsState());
    if (op < 1) {
      const name = `A${index}`;
      states.set(PDFName.of(name), context.obj({ Type: "ExtGState", ca: op, CA: op }));
      operators.push(setGraphicsState(name));
    }
    operators.push(setFillingRgbColor(...rgbOperands(shape.fill)), ...pathOperators(commandsOf(shape.d), (x, y) => [x, y]), fill(), popGraphicsState());
  });
  // Pattern space: the tile's own units, y down from the box's top-left.
  const matrix = multiply(frameMatrix(frame, box, rotation), [1, 0, 0, -1, -w / 2, h / 2]);
  const pattern = context.contentStream(operators, {
    Type: "Pattern",
    PatternType: 1,
    PaintType: 1,
    TilingType: 1,
    BBox: [0, 0, tile.w, tile.h],
    XStep: tile.w,
    YStep: tile.h,
    Matrix: [...matrix],
    Resources: { ExtGState: states },
  });
  const ref = context.register(pattern);
  const patterns = patternResources(page);
  const name = patterns.uniqueKey("P");
  patterns.set(name, ref);
  const toFrame: Mapper = (x, y) => [x - w / 2, h / 2 - y];
  page.pushOperators(
    pushGraphicsState(),
    PDFOperator.of(PDFOperatorNames.NonStrokingColorspace, [PDFName.of("Pattern")]),
    PDFOperator.of(PDFOperatorNames.NonStrokingColorN, [name]),
    ...pathOperators(outline, toFrame),
    fill(),
    popGraphicsState(),
  );
}

/* ------------------------------ path shapes ------------------------------ */

function drawPathShape(frame: Frame, shape: PathShape): void {
  const { page, pagePt } = frame;
  const w = shape.w * pagePt;
  const h = shape.h * pagePt;
  const commands = commandsOf(shape.d);
  const toFrame: Mapper = (x, y) => [x - w / 2, h / 2 - y];
  inFrame(frame, shape, shape.rotation, () => {
    if (shape.shadow) {
      for (const [dx, dy, alpha] of [
        [1.6, -3, 0.05],
        [0.8, -1.6, 0.09],
      ] as const) {
        page.pushOperators(
          pushGraphicsState(),
          setGraphicsState(pageAlpha(page, alpha, alpha)),
          setFillingRgbColor(...rgbOperands(brand.colors.ink)),
          ...pathOperators(commands, (x, y) => [x - w / 2 + dx, h / 2 - y + dy]),
          fill(),
          popGraphicsState(),
        );
      }
    }
    if (shape.fill) {
      page.pushOperators(pushGraphicsState());
      if ((shape.opacity ?? 1) < 1) page.pushOperators(setGraphicsState(pageAlpha(page, shape.opacity!, 1)));
      page.pushOperators(setFillingRgbColor(...rgbOperands(shape.fill)), ...pathOperators(commands, toFrame), fill(), popGraphicsState());
    }
    if (shape.pattern) drawPattern(frame, shape, shape.rotation, commands, w, h, paperTile(shape.pattern));
    if (shape.stroke) {
      const { color, width, opacity = 1, dash } = shape.stroke;
      page.pushOperators(pushGraphicsState());
      if (opacity < 1) page.pushOperators(setGraphicsState(pageAlpha(page, 1, opacity)));
      page.pushOperators(
        setStrokingRgbColor(...rgbOperands(color)),
        setLineWidth(width),
        setLineCap(dash ? LineCapStyle.Round : LineCapStyle.Butt),
        setLineJoin(LineJoinStyle.Round),
        ...(dash ? [setDashPattern([dash[0], dash[1]], 0)] : []),
        ...pathOperators(commands, toFrame),
        stroke(),
        popGraphicsState(),
      );
    }
  });
}

/**
 * A sky: thin opaque bands, each the colour the screen's gradient has at
 * that height. A point and a half apart, the step from one to the next is
 * well under one level of 8-bit colour, so no band shows.
 */
function drawGradient(frame: Frame, shape: GradientShape): void {
  const { page, pagePt } = frame;
  const from = hexToRgb01(shape.from);
  const to = hexToRgb01(shape.to);
  const height = shape.h * pagePt;
  const bands = Math.max(2, Math.ceil(height / 1.5));
  const step = height / bands;
  const top = pagePt - shape.y * pagePt;
  for (let index = 0; index < bands; index += 1) {
    const t = (index + 0.5) / bands;
    page.drawRectangle({
      x: shape.x * pagePt,
      // Each band overlaps the next by a hair, so no seam of paper shows between them.
      y: top - (index + 1) * step - 0.05,
      width: shape.w * pagePt,
      height: step + 0.1,
      color: rgb(from.r + (to.r - from.r) * t, from.g + (to.g - from.g) * t, from.b + (to.b - from.b) * t),
    });
  }
}

/* ------------------------------ prints ------------------------------ */

/**
 * One print: shadow, border, the photo (or a placeholder field), a keyline,
 * and the caption on a deep bottom border. Tape and corners are drawn
 * separately, after every print. A shaped print — rounded, oval, an arch —
 * cuts its border and its photograph to that shape.
 */
export function drawPrint(
  frame: Frame,
  print: Print,
  args: { image: PDFImage | null; fonts: BookFonts },
): void {
  const { page, pagePt } = frame;
  const w = print.w * pagePt;
  const h = print.h * pagePt;
  const window = photoWindow(print);
  const windowPt = {
    x: -w / 2 + window.x * pagePt,
    // The window is measured from the top; PDF y runs up from the bottom.
    y: h / 2 - (window.y + window.h) * pagePt,
    width: window.w * pagePt,
    height: window.h * pagePt,
  };
  const shaped = print.shape && print.shape !== "rect";
  const toFrame: Mapper = (x, y) => [x - w / 2, h / 2 - y];
  // The photograph itself: the window, or the whole picture slid to keep its subject in it.
  const placed = photoPlacement(print);
  const imagePt = {
    x: -w / 2 + placed.x * pagePt,
    y: h / 2 - (placed.y + placed.h) * pagePt,
    width: placed.w * pagePt,
    height: placed.h * pagePt,
  };

  inFrame(frame, print, print.rotation, () => {
    if (shaped) {
      const outer = commandsOf(printOutline(print, "outer"));
      const inner = commandsOf(printOutline(print, "window"));
      if (print.shadow) {
        for (const [dx, dy, alpha] of [
          [1.6, -3, 0.05],
          [0.8, -1.6, 0.09],
        ] as const) {
          page.pushOperators(
            pushGraphicsState(),
            setGraphicsState(pageAlpha(page, alpha, alpha)),
            setFillingRgbColor(...rgbOperands(brand.colors.ink)),
            ...pathOperators(outer, (x, y) => [x - w / 2 + dx, h / 2 - y + dy]),
            fill(),
            popGraphicsState(),
          );
        }
      }
      if (print.side > 0 || print.bottom > 0) {
        page.pushOperators(pushGraphicsState(), setFillingRgbColor(...rgbOperands(print.border)), ...pathOperators(outer, toFrame), fill(), popGraphicsState());
      }
      page.pushOperators(pushGraphicsState(), ...pathOperators(inner, toFrame), clip(), endPath());
      if (args.image) page.drawImage(args.image, imagePt);
      else page.drawRectangle({ ...windowPt, color: PLACEHOLDER, opacity: 0.6 });
      page.pushOperators(popGraphicsState());
      if (print.keyline) {
        page.pushOperators(
          pushGraphicsState(),
          setGraphicsState(pageAlpha(page, 1, print.keyline.opacity)),
          setStrokingRgbColor(...rgbOperands(print.keyline.color)),
          setLineWidth(print.keyline.width),
          ...pathOperators(inner, toFrame),
          stroke(),
          popGraphicsState(),
        );
      }
    } else {
      if (print.shadow) drawShadow(page, w, h);
      if (print.side > 0 || print.bottom > 0) {
        page.drawRectangle({ x: -w / 2, y: -h / 2, width: w, height: h, color: hex(print.border) });
      }
      if (args.image && placed.whole) {
        page.pushOperators(pushGraphicsState(), ...pathOperators(commandsOf(rectPathPt(windowPt)), (x, y) => [x, y]), clip(), endPath());
        page.drawImage(args.image, imagePt);
        page.pushOperators(popGraphicsState());
      } else if (args.image) {
        page.drawImage(args.image, windowPt);
      } else {
        page.drawRectangle({ ...windowPt, color: PLACEHOLDER, opacity: 0.6 });
      }
      if (print.keyline) {
        page.drawRectangle({
          ...windowPt,
          borderColor: hex(print.keyline.color),
          borderWidth: print.keyline.width,
          borderOpacity: print.keyline.opacity,
        });
      }
    }

    const caption = printCaption(print);
    if (caption) {
      const font = fontFor(args.fonts, caption.font);
      const text = drawable(font, caption.text);
      const width = font.widthOfTextAtSize(text, caption.size);
      page.drawText(text, {
        x: -width / 2,
        y: -h / 2 + caption.baselineFromBottom,
        size: caption.size,
        font,
        color: hex(print.captionColor ?? DEFAULT_CAPTION_COLOR),
        opacity: 0.85,
      });
    }
  });
}

/** A rectangle given PDF-style (bottom-left origin) as a path in the same frame. */
function rectPathPt(rect: { x: number; y: number; width: number; height: number }): string {
  const { x, y, width, height } = rect;
  return `M${x} ${y}L${x + width} ${y}L${x + width} ${y + height}L${x} ${y + height}Z`;
}

function drawCorners(frame: Frame, print: Print): void {
  if (!print.corners) return;
  const pagePt = frame.pagePt;
  const w = print.w * pagePt;
  const h = print.h * pagePt;
  const color = hex(print.corners.color);
  inFrame(frame, print, print.rotation, () => {
    for (const triangle of cornerTriangles(print)) {
      const path =
        triangle
          .map(([x, y], index) => `${index === 0 ? "M" : "L"}${(x * pagePt).toFixed(2)} ${(y * pagePt).toFixed(2)}`)
          .join(" ") + " Z";
      // drawSvgPath's origin is the path's top-left corner, with y running down.
      frame.page.drawSvgPath(path, { x: -w / 2, y: h / 2, color, opacity: print.corners!.opacity });
    }
  });
}

export function drawTape(frame: Frame, tape: Tape): void {
  const { page } = frame;
  const w = tape.w * frame.pagePt;
  const h = tape.h * frame.pagePt;
  const path =
    TAPE_OUTLINE.map(
      ([x, y], index) => `${index === 0 ? "M" : "L"}${(x * w).toFixed(2)} ${(y * h).toFixed(2)}`,
    ).join(" ") + " Z";
  inFrame(frame, tape, tape.rotation, () => {
    page.drawSvgPath(path, {
      x: -w / 2,
      y: h / 2,
      color: hex(tape.color),
      opacity: tape.opacity,
    });
    if (tape.pattern) {
      // The print on the tape, as translucent as the tape itself.
      drawPattern(frame, tape, tape.rotation, commandsOf(path), w, h, tapeTile(tape.pattern.id, tape.pattern.ink), tape.opacity * 0.8);
    }
  });
}

export function drawDoodle(frame: Frame, doodle: Doodle): void {
  const size = doodle.size * frame.pagePt;
  const scale = size / 24;
  const { d, fill: filledByDefault } = DOODLE_PATHS[doodle.kind];
  const filled = doodle.fill ?? filledByDefault;
  const color = hex(doodle.color);
  inFrame(frame, doodle, doodle.rotation, () => {
    frame.page.drawSvgPath(d, {
      x: -size / 2,
      y: size / 2,
      scale,
      ...(filled ? { color, opacity: doodle.outline ? 1 : 0.85 } : {}),
      // A sticker keeps its cut edge; a pen drawing is only the line.
      ...(doodle.outline
        ? { borderColor: hex(doodle.outline), borderWidth: DOODLE_STROKE * 1.6, borderLineCap: 1 }
        : filled
          ? {}
          : {
              borderColor: color,
              // The stroke is scaled along with the path.
              borderWidth: DOODLE_STROKE,
              borderLineCap: 1,
              borderOpacity: 0.9,
            }),
    });
  });
}

/* ------------------------------ words ------------------------------ */

/**
 * The size a line has to be set at to stay inside its box.
 *
 * Lines are measured and broken in the book's own typefaces
 * (`design/font-metrics`). If the face that actually embedded is a wider one
 * — a font file that fails to load falls back to Helvetica or Times — the
 * words would run out of their box and across the page. They are set a
 * little smaller instead, which is invisible next to text lying over a
 * photograph.
 */
export function fitToWidth(
  size: number,
  maxWidth: number,
  span: (size: number) => number,
): number {
  let fitted = size;
  let width = span(fitted);
  for (let attempt = 0; attempt < 4 && width > maxWidth && fitted > 4; attempt += 1) {
    fitted *= maxWidth / width;
    width = span(fitted);
  }
  return fitted;
}

const PAGE_FONT_KEYS = new WeakMap<PDFPage, Map<PDFFont, PDFName>>();

function fontKey(page: PDFPage, font: PDFFont): PDFName {
  let keys = PAGE_FONT_KEYS.get(page);
  if (!keys) {
    keys = new Map();
    PAGE_FONT_KEYS.set(page, keys);
  }
  let key = keys.get(font);
  if (!key) {
    key = page.node.newFontDictionary(font.name, font.ref);
    keys.set(font, key);
  }
  return key;
}

/**
 * Text drawn as an outline, or as fill and outline — the sign-painter edge
 * and the solid shadow under a cover name. pdf-lib's `drawText` only fills,
 * so these few runs are set with the text operators directly.
 */
function paintedText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  at: { x: number; y: number; size: number },
  paint: { mode: TextRenderingMode; fill?: string; stroke?: string; width?: number },
): void {
  page.pushOperators(
    pushGraphicsState(),
    beginText(),
    setFontAndSize(fontKey(page, font), at.size),
    setTextRenderingMode(paint.mode),
    ...(paint.fill ? [setFillingRgbColor(...rgbOperands(paint.fill))] : []),
    ...(paint.stroke
      ? [setStrokingRgbColor(...rgbOperands(paint.stroke)), setLineWidth(paint.width ?? 1), setLineJoin(LineJoinStyle.Round)]
      : []),
    setTextMatrix(1, 0, 0, 1, at.x, at.y),
    showText(font.encodeText(text)),
    endText(),
    popGraphicsState(),
  );
}

/**
 * Draws the lines `layoutTextBlock` laid out. Line breaks and baselines come
 * from the shared layout; only the horizontal placement inside each line uses
 * the embedded font's own widths, so centred text is centred exactly.
 */
export function drawTextBlock(frame: Frame, block: TextBlock, fonts: BookFonts): void {
  const laid = layoutTextBlock(block);
  if (laid.lines.length === 0) return;
  const { page, pagePt } = frame;
  const centre = { cx: (laid.left + laid.width / 2) / pagePt, cy: (laid.top + laid.height / 2) / pagePt };
  // Block-relative points (y down from the block's top) → the centred frame.
  const fx = (x: number): number => x - laid.width / 2;
  const fy = (y: number): number => laid.height / 2 - y;

  inFrame(frame, centre, laid.rotation, () => {
    for (const rule of laid.rules) {
      page.drawLine({
        start: { x: fx(rule.x1), y: fy(rule.y) },
        end: { x: fx(rule.x2), y: fy(rule.y) },
        thickness: 0.5,
        color: hex(rule.color),
        opacity: rule.opacity,
      });
    }

    for (const pill of laid.pills) {
      const r = pill.h / 2;
      const straight = Math.max(0, pill.w - pill.h);
      page.drawSvgPath(
        `M${r} 0 L${r + straight} 0 A${r} ${r} 0 0 1 ${r + straight} ${pill.h} L${r} ${pill.h} A${r} ${r} 0 0 1 ${r} 0 Z`,
        {
          x: fx(pill.cx - pill.w / 2),
          y: fy(pill.cy - pill.h / 2),
          borderColor: hex(pill.color),
          borderWidth: 1,
          borderOpacity: pill.opacity,
        },
      );
    }

    for (const line of laid.lines) {
      const font = fontFor(fonts, line.font);
      const text = drawable(font, line.text);
      if (!text) continue;
      const characters = [...text];
      const span = (size: number): number =>
        font.widthOfTextAtSize(text, size) + line.tracking * Math.max(0, characters.length - 1);

      const size = fitToWidth(line.size, line.width, span);
      const width = span(size);

      const x =
        line.align === "center"
          ? line.left + (line.width - width) / 2
          : line.align === "right"
            ? line.left + line.width - width
            : line.left;
      // Each run of the line: the whole line, or — tracked — a letter at a time.
      const runs: { text: string; x: number }[] = [];
      if (line.tracking) {
        let cursor = x;
        for (const character of characters) {
          runs.push({ text: character, x: cursor });
          cursor += font.widthOfTextAtSize(character, size) + line.tracking;
        }
      } else {
        runs.push({ text, x });
      }
      if (line.shadow) {
        const { dx, dy, color } = line.shadow;
        for (const run of runs) {
          paintedText(page, font, run.text, { x: fx(run.x) + dx, y: fy(line.baseline) - dy, size }, {
            mode: line.outline ? TextRenderingMode.FillAndOutline : TextRenderingMode.Fill,
            fill: color,
            stroke: color,
            width: line.outline?.width ?? 0,
          });
        }
      }
      if (line.outline) {
        for (const run of runs) {
          paintedText(page, font, run.text, { x: fx(run.x), y: fy(line.baseline), size }, {
            mode: TextRenderingMode.Outline,
            stroke: line.outline.color,
            width: line.outline.width,
          });
        }
      }
      const options = { font, size, color: hex(line.color), opacity: line.opacity };
      for (const run of runs) page.drawText(run.text, { ...options, x: fx(run.x), y: fy(line.baseline) });
    }
  });
}

/** Words round a circle, a letter at a time, each turned to the curve. */
export function drawArc(frame: Frame, arc: ArcText, fonts: BookFonts): void {
  const { page, pagePt } = frame;
  const font = fontFor(fonts, faceFor(arc.font, arc.text));
  const text = drawable(font, arc.text);
  if (!text) return;
  const scale = pagePt / 630;
  for (const glyph of layoutArc({ ...arc, text })) {
    if (!glyph.char.trim()) continue;
    page.drawText(glyph.char, {
      x: glyph.x * scale,
      y: pagePt - glyph.y * scale,
      size: arc.size * scale,
      font,
      color: hex(arc.color),
      opacity: arc.opacity ?? 1,
      rotate: degrees(-glyph.rotation),
    });
  }
}
