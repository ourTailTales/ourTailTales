import { PDFDocument, PDFName, PDFNumber, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { countPdfPagesByRange, RangedCountUnsupported } from "@/lib/book/pdf-ranged-pages";

/** A reader over bytes in memory that keeps count of what it was asked for. */
function rangeOf(bytes: Uint8Array) {
  const stats = { reads: 0, bytes: 0 };
  const read = async (start: number, end: number) => {
    stats.reads += 1;
    stats.bytes += end - start;
    return bytes.slice(start, end);
  };
  return { read, stats };
}

async function book(pages: number, options: { objectStreams?: boolean; image?: boolean } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // Photograph-sized binary streams between the structure objects, as
  // incompressible as a JPEG.
  let seed = 12345;
  const noise = new Uint8Array(200_000).map(() => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed >>> 24;
  });
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([630, 630]);
    page.drawText(`Page ${i + 1}`, { x: 40, y: 40, size: 14, font });
    if (options.image && i % 10 === 0) {
      const stream = doc.context.stream(noise);
      doc.context.register(stream);
    }
  }
  return doc.save({ useObjectStreams: options.objectStreams ?? true });
}

async function count(bytes: Uint8Array) {
  const { read, stats } = rangeOf(bytes);
  const pages = await countPdfPagesByRange(bytes.length, read);
  return { pages, stats };
}

describe("countPdfPagesByRange", () => {
  it.each([1, 5, 33, 124])("agrees with pdf-lib on a %i-page book saved as this app saves it", async (pages) => {
    const bytes = await book(pages, { image: true });
    const loaded = await PDFDocument.load(bytes);
    expect((await count(bytes)).pages).toBe(loaded.getPageCount());
  });

  it("reads classic cross-reference tables too", async () => {
    const bytes = await book(40, { objectStreams: false });
    expect(new TextDecoder("latin1").decode(bytes)).toMatch(/\nxref\n/);
    expect((await count(bytes)).pages).toBe(40);
  });

  it("reads a small part of a long book", async () => {
    const bytes = await book(504, { image: true });
    const { pages, stats } = await count(bytes);
    expect(pages).toBe(504);
    expect(stats.bytes).toBeLessThan(bytes.length / 10);
    expect(stats.reads).toBeLessThan(80);
  });

  it("refuses a root that claims fewer pages than the tree holds", async () => {
    const doc = await PDFDocument.load(await book(12));
    const pagesDict = doc.catalog.Pages();
    pagesDict.set(PDFName.of("Count"), PDFNumber.of(5));
    const bytes = await doc.save({ useObjectStreams: true });
    await expect(count(bytes)).rejects.toBeInstanceOf(RangedCountUnsupported);
  });

  it("walks a nested tree, and is not fooled by a /Type inside a page's resources", async () => {
    const bytes = handBuilt();
    expect((await count(bytes)).pages).toBe(3);
  });

  it("follows an incremental update that adds a page", async () => {
    const bytes = handBuilt({ incremental: true });
    expect((await count(bytes)).pages).toBe(4);
  });

  it("gives up cleanly on bytes that are not a PDF", async () => {
    const junk = new Uint8Array(5000).map((_, i) => (i * 31) % 256);
    await expect(count(junk)).rejects.toBeInstanceOf(RangedCountUnsupported);
    const whole = await book(10, { image: true });
    const truncated = whole.slice(0, whole.length - 400);
    await expect(count(truncated)).rejects.toBeInstanceOf(RangedCountUnsupported);
  });

  it("gives up when a page tree loops back on itself", async () => {
    await expect(count(handBuilt({ loop: true }))).rejects.toBeInstanceOf(RangedCountUnsupported);
  });
});

/**
 * A PDF written by hand with a classic cross-reference table: a root /Pages
 * with a page and a child /Pages of two more. Page 1 carries inline resources
 * with a nested `/Type /ExtGState`, which a regular expression would take for
 * the page's own type.
 */
function handBuilt(options: { incremental?: boolean; loop?: boolean } = {}): Uint8Array {
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 3 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /ExtGState << /G1 << /Type /ExtGState /CA 0.5 >> >> >> >>",
    `<< /Type /Pages /Parent 2 0 R /Kids [5 0 R 6 0 R${options.loop ? " 2 0 R" : ""}] /Count 2 >>`,
    "<< /Type /Page /Parent 4 0 R (a string with ) inside) >>".replace("(a string with ) inside)", "/T (a string with \\) inside)"),
    "<< /Type /Page /Parent 4 0 R >>",
  ];
  let out = "%PDF-1.7\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;

  if (options.incremental) {
    // Object 4 rewritten with a third kid, and the root's count raised.
    const at2 = out.length;
    out += "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 4 >>\nendobj\n";
    const at4 = out.length;
    out += "4 0 obj\n<< /Type /Pages /Parent 2 0 R /Kids [5 0 R 6 0 R 7 0 R] /Count 3 >>\nendobj\n";
    const at7 = out.length;
    out += "7 0 obj\n<< /Type /Page /Parent 4 0 R >>\nendobj\n";
    const xref2 = out.length;
    const entry = (offset: number) => `${String(offset).padStart(10, "0")} 00000 n \n`;
    out += `xref\n2 1\n${entry(at2)}4 1\n${entry(at4)}7 1\n${entry(at7)}`;
    out += `trailer\n<< /Size 8 /Root 1 0 R /Prev ${xrefAt} >>\nstartxref\n${xref2}\n%%EOF\n`;
  }
  return new Uint8Array(Buffer.from(out, "latin1"));
}
