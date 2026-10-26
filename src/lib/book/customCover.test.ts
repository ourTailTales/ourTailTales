import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { printReadyCustomCoverPdf, validateCustomCoverFile } from "@/lib/book/customCover";

const TARGET = { width: 19.25 * 72, height: 10.25 * 72 };

async function pdfFile(
  build: (pdf: PDFDocument) => void,
  name = "cover.pdf",
): Promise<File> {
  const pdf = await PDFDocument.create();
  build(pdf);
  return new File([(await pdf.save()) as unknown as BlobPart], name, { type: "application/pdf" });
}

const exact = (pdf: PDFDocument) => {
  pdf.addPage([TARGET.width, TARGET.height]);
};

describe("checking an uploaded cover PDF", () => {
  it("accepts one flat page of exactly the right size", async () => {
    const result = await validateCustomCoverFile(await pdfFile(exact), TARGET);
    expect(result).toMatchObject({ ok: true, kind: "pdf" });
    expect(result.ok && result.notice).toBeFalsy();
  });

  it("refuses the wrong size", async () => {
    const result = await validateCustomCoverFile(
      await pdfFile((pdf) => {
        pdf.addPage([TARGET.width - 36, TARGET.height]);
      }),
      TARGET,
    );
    expect(result.ok).toBe(false);
  });

  it("accepts a file with more pages, says only the first prints, and sends that page alone", async () => {
    const file = await pdfFile((pdf) => {
      pdf.addPage([TARGET.width, TARGET.height]);
      pdf.addPage([612, 792]);
      pdf.addPage([612, 792]);
    });
    const result = await validateCustomCoverFile(file, TARGET);
    expect(result.ok).toBe(true);
    expect(result.ok && result.notice).toMatch(/3 pages.*first/);

    const sent = await PDFDocument.load(new Uint8Array(await (await printReadyCustomCoverPdf(file, TARGET)).arrayBuffer()));
    expect(sent.getPageCount()).toBe(1);
    expect(sent.getPage(0).getSize()).toEqual({ width: TARGET.width, height: TARGET.height });
  });

  it("refuses a page set to display rotated, even at the right size", async () => {
    const file = await pdfFile((pdf) => {
      pdf.addPage([TARGET.width, TARGET.height]).setRotation(degrees(90));
    });
    const result = await validateCustomCoverFile(file, TARGET);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.message).toMatch(/rotated 90/);
    await expect(printReadyCustomCoverPdf(file, TARGET)).rejects.toThrow(/rotated/);
  });

  it("refuses a crop or trim box smaller than the page", async () => {
    for (const set of ["setCropBox", "setTrimBox"] as const) {
      const file = await pdfFile((pdf) => {
        pdf.addPage([TARGET.width, TARGET.height])[set](9, 9, TARGET.width - 18, TARGET.height - 18);
      });
      const result = await validateCustomCoverFile(file, TARGET);
      expect(result.ok, set).toBe(false);
      expect(!result.ok && result.message).toMatch(set === "setCropBox" ? /crop box/ : /trim box/);
    }
  });

  it("accepts boxes that agree with the page", async () => {
    const file = await pdfFile((pdf) => {
      const page = pdf.addPage([TARGET.width, TARGET.height]);
      page.setCropBox(0, 0, TARGET.width, TARGET.height);
      page.setTrimBox(0, 0, TARGET.width, TARGET.height);
    });
    expect((await validateCustomCoverFile(file, TARGET)).ok).toBe(true);
  });

  it("refuses a file that is not a PDF at all", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "cover.pdf", { type: "application/pdf" });
    expect((await validateCustomCoverFile(file, TARGET)).ok).toBe(false);
  });
});
