import { PDFArray, PDFDict, PDFName, PDFRef, type PDFDocument } from "pdf-lib";

/**
 * Every font a PDF uses, and which of them it does not carry.
 *
 * pdf-lib embeds a TrueType face as a Type0 font whose descendant's
 * descriptor holds the font file itself (`FontFile2`). A standard font is a
 * bare Type1 dictionary that only names the face and leaves the printer to
 * supply one, which is what Lulu's preflight flags. Read from the file
 * rather than from what the renderer meant to do, so a check built on this
 * checks what is actually sent.
 */
export function fontEmbedding(pdf: PDFDocument): { fonts: string[]; unembedded: string[] } {
  const lookup = (value: unknown): unknown =>
    value instanceof PDFRef ? pdf.context.lookup(value) : value;
  const fonts: string[] = [];
  const unembedded: string[] = [];
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || object.get(PDFName.of("Type")) !== PDFName.of("Font")) {
      continue;
    }
    const subtype = object.get(PDFName.of("Subtype"));
    // A Type0 font's descendant is read through its parent below.
    if (subtype === PDFName.of("CIDFontType2") || subtype === PDFName.of("CIDFontType0")) continue;
    const name = String(object.get(PDFName.of("BaseFont")) ?? "(unnamed)").replace(/^\//, "");
    fonts.push(name);

    const descriptorOf = (font: PDFDict): PDFDict | undefined => {
      if (font.get(PDFName.of("Subtype")) === PDFName.of("Type0")) {
        const descendants = lookup(font.get(PDFName.of("DescendantFonts")));
        const descendant = descendants instanceof PDFArray ? lookup(descendants.get(0)) : undefined;
        return descendant instanceof PDFDict ? descriptorOf(descendant) : undefined;
      }
      const descriptor = lookup(font.get(PDFName.of("FontDescriptor")));
      return descriptor instanceof PDFDict ? descriptor : undefined;
    };
    const descriptor = descriptorOf(object);
    const carried = ["FontFile", "FontFile2", "FontFile3"].some((key) =>
      descriptor?.get(PDFName.of(key)),
    );
    if (!carried) unembedded.push(name);
  }
  return { fonts, unembedded };
}
