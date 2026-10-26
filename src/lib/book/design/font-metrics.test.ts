import fs from "node:fs";
import path from "node:path";

import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";

import { FACES, FACE_IDS, LOCAL_FACE_VARIABLES } from "@/lib/book/design/faces";
import { FACE_METRICS, FALLBACK_WIDTH, MEASURED_CHARS } from "@/lib/book/design/font-metrics";
import { FONT_FILES } from "@/lib/book/font-files";

const FONT_DIR = path.join(process.cwd(), "public", "fonts");

describe("the line breaker's font metrics", () => {
  it("are the font files' own, so the screen and the PDF break lines alike", () => {
    // `font-metrics.ts` is generated from these files; this fails when a font
    // file changes and the table was not generated again. Sans is measured
    // with Helvetica's widths, which Arimo is drawn to, and is not re-read.
    for (const id of FACE_IDS) {
      if (id === "sans" || id === "sansBold") continue;
      const file = FONT_FILES[FACES[id].file];
      const face = fontkit.create(fs.readFileSync(path.join(FONT_DIR, file))) as fontkit.Font;
      const metrics = FACE_METRICS[id];
      expect(metrics.ascent, id).toBeCloseTo(face.hhea.ascent / face.unitsPerEm, 3);
      expect(metrics.descent, id).toBeCloseTo(-face.hhea.descent / face.unitsPerEm, 3);
      const widths = [...MEASURED_CHARS].map((character) => {
        const codePoint = character.codePointAt(0)!;
        if (!face.hasGlyphForCodePoint(codePoint)) return FALLBACK_WIDTH;
        return Math.round((face.glyphForCodePoint(codePoint).advanceWidth / face.unitsPerEm) * 1000);
      });
      expect(metrics.widths, id).toEqual(widths);
    }
  });

  it("cover every face a design can name", () => {
    expect(Object.keys(FACE_METRICS).sort()).toEqual([...FACE_IDS].sort());
    for (const id of FACE_IDS) {
      expect(fs.existsSync(path.join(FONT_DIR, FONT_FILES[FACES[id].file])), id).toBe(true);
    }
  });

  it("are loaded on screen from the same files, under the names the faces use", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/components/book-viewer/bookFonts.ts"), "utf8");
    for (const variable of LOCAL_FACE_VARIABLES) {
      const declaration = new RegExp(`src: "\\.\\./\\.\\./\\.\\./public/fonts/([^"]+)",\\s*variable: "${variable}"`).exec(source);
      expect(declaration, variable).not.toBeNull();
      const id = FACE_IDS.find((face) => FACES[face].css.family === `var(${variable})`)!;
      expect(declaration![1], variable).toBe(FONT_FILES[FACES[id].file]);
    }
  });
});
