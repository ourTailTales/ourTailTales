import { inflateSync } from "node:zlib";

/**
 * Counts a PDF's pages by reading only the parts that say how many there are.
 *
 * The print check used to load the whole interior into memory with pdf-lib,
 * which needs about twice the file's size. A twelve-chapter book of real
 * photographs is a couple of hundred megabytes and the longest we sell is
 * several times that, so every long book was held for a person to look at.
 * This reads the cross-reference table, the catalogue and the page tree in
 * byte ranges, a few hundred kilobytes for a book of any length.
 *
 * It is as strict as pdf-lib's count, which is the number of leaves in the
 * page tree, not what the root claims: every node is visited, and a root
 * `/Count` that disagrees with the leaves is refused rather than believed,
 * since a crafted file could otherwise claim 32 pages and print 500. Anything
 * this does not understand throws `RangedCountUnsupported`, and the caller
 * falls back to reading the whole file.
 */

/** Bytes `[start, end)` of the file. */
export type RangeReader = (start: number, end: number) => Promise<Uint8Array>;

export class RangedCountUnsupported extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RangedCountUnsupported";
  }
}

const unsupported = (message: string): never => {
  throw new RangedCountUnsupported(message);
};

/* --------------------------------- parser -------------------------------- */

type Ref = { ref: [number, number] };
type PdfValue =
  | number
  | boolean
  | null
  | string // a name, as "/Name"
  | { str: string }
  | Ref
  | PdfValue[]
  | Dict;
type Dict = { dict: Map<string, PdfValue> };

const isDict = (value: PdfValue | undefined): value is Dict =>
  typeof value === "object" && value !== null && "dict" in value;
const isRef = (value: PdfValue | undefined): value is Ref =>
  typeof value === "object" && value !== null && "ref" in value;

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set("()<>[]{}/%".split("").map((c) => c.charCodeAt(0)));

/** A minimal reader of PDF objects over a latin1 string. */
class Parser {
  pos = 0;
  constructor(readonly text: string) {}

  private skip(): void {
    for (;;) {
      while (this.pos < this.text.length && WHITESPACE.has(this.text.charCodeAt(this.pos))) this.pos++;
      if (this.text[this.pos] !== "%") return;
      while (this.pos < this.text.length && !"\r\n".includes(this.text[this.pos]!)) this.pos++;
    }
  }

  private regular(): string {
    const start = this.pos;
    while (this.pos < this.text.length) {
      const code = this.text.charCodeAt(this.pos);
      if (WHITESPACE.has(code) || DELIMITERS.has(code)) break;
      this.pos++;
    }
    return this.text.slice(start, this.pos);
  }

  /** The next keyword or number without consuming it, or null. */
  peekWord(): string | null {
    const saved = this.pos;
    this.skip();
    const word = this.regular();
    this.pos = saved;
    return word.length > 0 ? word : null;
  }

  value(depth = 0): PdfValue {
    if (depth > 64) unsupported("Objects nested too deeply.");
    this.skip();
    const c = this.text[this.pos];
    if (c === undefined) return unsupported("Unexpected end of object.");
    if (c === "/") {
      this.pos++;
      return `/${this.regular()}`;
    }
    if (c === "[") {
      this.pos++;
      const items: PdfValue[] = [];
      for (;;) {
        this.skip();
        if (this.text[this.pos] === "]") {
          this.pos++;
          return items;
        }
        if (this.pos >= this.text.length) unsupported("Unterminated array.");
        items.push(this.value(depth + 1));
      }
    }
    if (c === "<" && this.text[this.pos + 1] === "<") {
      this.pos += 2;
      const dict = new Map<string, PdfValue>();
      for (;;) {
        this.skip();
        if (this.text.startsWith(">>", this.pos)) {
          this.pos += 2;
          return { dict };
        }
        const key = this.value(depth + 1);
        if (typeof key !== "string" || !key.startsWith("/")) unsupported("Dictionary key is not a name.");
        dict.set(key as string, this.value(depth + 1));
      }
    }
    if (c === "<") {
      const end = this.text.indexOf(">", this.pos);
      if (end < 0) unsupported("Unterminated hex string.");
      const str = this.text.slice(this.pos + 1, end);
      this.pos = end + 1;
      return { str };
    }
    if (c === "(") {
      let level = 0;
      const start = this.pos;
      for (; this.pos < this.text.length; this.pos++) {
        const ch = this.text[this.pos];
        if (ch === "\\") this.pos++;
        else if (ch === "(") level++;
        else if (ch === ")" && --level === 0) break;
      }
      if (level !== 0) unsupported("Unterminated string.");
      this.pos++;
      return { str: this.text.slice(start + 1, this.pos - 1) };
    }
    const word = this.regular();
    if (word === "") unsupported(`Unexpected character ${JSON.stringify(c)}.`);
    if (word === "true") return true;
    if (word === "false") return false;
    if (word === "null") return null;
    const number = Number(word);
    if (!Number.isFinite(number)) return unsupported(`Unexpected token ${word.slice(0, 20)}.`);
    // "12 0 R" is a reference.
    if (Number.isInteger(number)) {
      const saved = this.pos;
      this.skip();
      const generation = this.regular();
      this.skip();
      if (/^\d+$/.test(generation) && this.text[this.pos] === "R") {
        const after = this.text.charCodeAt(this.pos + 1);
        if (Number.isNaN(after) || WHITESPACE.has(after) || DELIMITERS.has(after)) {
          this.pos++;
          return { ref: [number, Number(generation)] };
        }
      }
      this.pos = saved;
    }
    return number;
  }

  /** "N G obj", returning N. */
  objectHeader(): number {
    this.skip();
    const num = this.regular();
    this.skip();
    const gen = this.regular();
    this.skip();
    const keyword = this.regular();
    if (!/^\d+$/.test(num) || !/^\d+$/.test(gen) || keyword !== "obj") {
      unsupported("Expected an object header.");
    }
    return Number(num);
  }

  /** After a stream dictionary: where the stream's bytes begin. */
  streamStart(): number {
    this.skip();
    if (!this.text.startsWith("stream", this.pos)) return unsupported("Expected a stream.");
    let at = this.pos + "stream".length;
    if (this.text[at] === "\r") at++;
    if (this.text[at] === "\n") at++;
    return at;
  }
}

const latin1 = (bytes: Uint8Array): string => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");

const int = (value: PdfValue | undefined, what: string): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : unsupported(`${what} is not a direct whole number.`);

/* ---------------------------- stream decoding ---------------------------- */

function decodeStream(dict: Map<string, PdfValue>, raw: Uint8Array): Uint8Array {
  const filter = dict.get("/Filter");
  const filters = filter === undefined ? [] : Array.isArray(filter) ? filter : [filter];
  if (filters.length > 1 || (filters.length === 1 && filters[0] !== "/FlateDecode")) {
    unsupported("Only Flate-compressed structure streams are read.");
  }
  let data: Uint8Array = raw;
  if (filters.length === 1) {
    try {
      data = inflateSync(raw);
    } catch {
      unsupported("A structure stream could not be inflated.");
    }
  }
  const parms = dict.get("/DecodeParms");
  if (parms === undefined || parms === null) return data;
  if (!isDict(parms)) return unsupported("Unexpected /DecodeParms.");
  const predictor = parms.dict.get("/Predictor") ?? 1;
  if (predictor === 1) return data;
  if (typeof predictor !== "number" || predictor < 10) return unsupported("Unsupported predictor.");
  const columns = int(parms.dict.get("/Columns") ?? 1, "/Columns");
  return undoPngPredictor(data, columns);
}

/** PNG row filters, one byte per pixel, as cross-reference streams use them. */
function undoPngPredictor(data: Uint8Array, columns: number): Uint8Array {
  const rowLength = columns + 1;
  if (data.length % rowLength !== 0) unsupported("Predicted stream has a ragged last row.");
  const rows = data.length / rowLength;
  const out = new Uint8Array(rows * columns);
  for (let row = 0; row < rows; row++) {
    const type = data[row * rowLength]!;
    for (let col = 0; col < columns; col++) {
      const x = data[row * rowLength + 1 + col]!;
      const left = col > 0 ? out[row * columns + col - 1]! : 0;
      const up = row > 0 ? out[(row - 1) * columns + col]! : 0;
      const upLeft = row > 0 && col > 0 ? out[(row - 1) * columns + col - 1]! : 0;
      let value: number;
      if (type === 0) value = x;
      else if (type === 1) value = x + left;
      else if (type === 2) value = x + up;
      else if (type === 3) value = x + ((left + up) >> 1);
      else if (type === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value = x + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
      } else return unsupported("Unknown PNG row filter.");
      out[row * columns + col] = value & 0xff;
    }
  }
  return out;
}

/* ------------------------------ the counter ------------------------------ */

type XrefEntry = { kind: "offset"; offset: number } | { kind: "packed"; stream: number; index: number };

export type RangedCountOptions = {
  /** Most range requests before giving up (and falling back). */
  maxReads?: number;
  /** Most pages counted before giving up. */
  maxPages?: number;
  /** Ranges fetched at once while walking a level of the tree. */
  concurrency?: number;
};

export async function countPdfPagesByRange(
  size: number,
  readRange: RangeReader,
  options: RangedCountOptions = {},
): Promise<number> {
  const maxReads = options.maxReads ?? 4000;
  const maxPages = options.maxPages ?? 5000;
  const concurrency = options.concurrency ?? 8;
  if (!Number.isInteger(size) || size < 64) unsupported("Too small to be a PDF.");

  let reads = 0;
  const read = async (start: number, end: number): Promise<string> => {
    if (++reads > maxReads) unsupported("Too many reads.");
    const from = Math.max(0, start);
    const to = Math.min(size, end);
    if (to <= from) unsupported("Read outside the file.");
    const bytes = await readRange(from, to);
    if (bytes.length !== to - from) unsupported("A range came back the wrong length.");
    return latin1(bytes);
  };

  /** Text from `offset` far enough to include `marker`, growing the window. */
  const readThrough = async (offset: number, marker: string, initial: number): Promise<string> => {
    for (let length = initial; ; length *= 4) {
      const text = await read(offset, offset + length);
      if (text.includes(marker) || offset + length >= size) return text;
      if (length > 16_000_000) unsupported(`No ${marker} within 16 MB.`);
    }
  };

  const tail = await read(size - 2048, size);
  const startxref = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail.slice(tail.lastIndexOf("startxref")));
  if (!startxref) unsupported("No startxref at the end of the file.");

  // Every cross-reference section, newest first; older ones fill the gaps.
  // A free entry (null) in a newer section hides an older one.
  const entries = new Map<number, XrefEntry | null>();
  let root: Ref | null = null;
  const seenSections = new Set<number>();
  for (let next: number | null = Number(startxref![1]); next !== null; ) {
    if (seenSections.has(next) || seenSections.size >= 16) unsupported("Cross-reference chain loops or runs long.");
    seenSections.add(next);
    const section = await readXrefSection(next);
    for (const [num, entry] of section.entries) if (!entries.has(num)) entries.set(num, entry);
    root ??= section.root;
    next = section.prev;
  }
  if (!root) return unsupported("No document catalogue.");

  async function readXrefSection(offset: number): Promise<{
    entries: Map<number, XrefEntry | null>;
    root: Ref | null;
    prev: number | null;
  }> {
    const head = await readThrough(offset, "\n", 4096);
    if (/^\s*xref/.test(head)) return readClassicXref(offset);
    return readXrefStream(offset);
  }

  async function readClassicXref(offset: number) {
    const text = await readThrough(offset, "startxref", 65_536);
    const trailerAt = text.indexOf("trailer");
    if (trailerAt < 0) unsupported("Classic cross-reference without a trailer.");
    const sections = new Map<number, XrefEntry | null>();
    const lines = text.slice(text.indexOf("xref") + 4, trailerAt).split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; ) {
      const header = /^(\d+)\s+(\d+)$/.exec(lines[i]!);
      if (!header) return unsupported("Malformed cross-reference subsection.");
      const first = Number(header[1]);
      const count = Number(header[2]);
      for (let k = 0; k < count; k++) {
        const entry = /^(\d{10})\s+(\d{5})\s+([nf])$/.exec(lines[i + 1 + k] ?? "");
        if (!entry) return unsupported("Malformed cross-reference entry.");
        sections.set(first + k, entry[3] === "n" ? { kind: "offset", offset: Number(entry[1]) } : null);
      }
      i += 1 + count;
    }
    const parser = new Parser(text.slice(trailerAt + "trailer".length));
    const trailer = parser.value();
    if (!isDict(trailer)) return unsupported("Trailer is not a dictionary.");
    if (trailer.dict.has("/XRefStm")) unsupported("Hybrid cross-reference files are not read.");
    const prev = trailer.dict.get("/Prev");
    const rootRef = trailer.dict.get("/Root");
    return {
      entries: sections,
      root: isRef(rootRef) ? rootRef : null,
      prev: prev === undefined ? null : int(prev, "/Prev"),
    };
  }

  async function readStreamObject(offset: number): Promise<{ dict: Map<string, PdfValue>; data: Uint8Array }> {
    const head = await readThrough(offset, "stream", 4096);
    const parser = new Parser(head);
    parser.objectHeader();
    const dict = parser.value();
    if (!isDict(dict)) return unsupported("Stream object without a dictionary.");
    const dataStart = offset + parser.streamStart();
    const length = int(dict.dict.get("/Length"), "/Length");
    const raw = Buffer.from(await read(dataStart, dataStart + length), "latin1");
    return { dict: dict.dict, data: decodeStream(dict.dict, new Uint8Array(raw)) };
  }

  async function readXrefStream(offset: number) {
    const { dict, data } = await readStreamObject(offset);
    if (dict.get("/Type") !== "/XRef") unsupported("startxref points at neither kind of cross-reference.");
    const widths = dict.get("/W");
    if (!Array.isArray(widths) || widths.length !== 3) return unsupported("Bad /W.");
    const [w0, w1, w2] = widths.map((w) => int(w, "/W entry")) as [number, number, number];
    const rowLength = w0 + w1 + w2;
    if (rowLength === 0 || w1 > 6 || w2 > 6 || w0 > 2) unsupported("Unusual /W widths.");
    const sizeEntry = int(dict.get("/Size"), "/Size");
    const indexValue = dict.get("/Index") ?? [0, sizeEntry];
    if (!Array.isArray(indexValue) || indexValue.length % 2 !== 0) return unsupported("Bad /Index.");
    const field = (row: number, start: number, width: number): number => {
      let value = 0;
      for (let k = 0; k < width; k++) value = value * 256 + data[row * rowLength + start + k]!;
      return value;
    };
    const sections = new Map<number, XrefEntry | null>();
    let row = 0;
    for (let i = 0; i < indexValue.length; i += 2) {
      const first = int(indexValue[i], "/Index");
      const count = int(indexValue[i + 1], "/Index");
      for (let k = 0; k < count; k++, row++) {
        if ((row + 1) * rowLength > data.length) unsupported("Cross-reference stream is short.");
        const type = w0 === 0 ? 1 : field(row, 0, w0);
        const a = field(row, w0, w1);
        const b = field(row, w0 + w1, w2);
        sections.set(
          first + k,
          type === 1 ? { kind: "offset", offset: a } : type === 2 ? { kind: "packed", stream: a, index: b } : null,
        );
      }
    }
    const prev = dict.get("/Prev");
    const rootRef = dict.get("/Root");
    return {
      entries: sections,
      root: isRef(rootRef) ? rootRef : null,
      prev: prev === undefined ? null : int(prev, "/Prev"),
    };
  }

  /* Objects, each read once. */
  const objectStreams = new Map<number, Promise<{ first: number; offsets: [number, number][]; text: string }>>();
  const loadObjectStream = (num: number) => {
    let loaded = objectStreams.get(num);
    if (!loaded) {
      loaded = (async () => {
        const entry = entries.get(num);
        if (!entry || entry.kind !== "offset") return unsupported("Object stream is not stored plainly.");
        const { dict, data } = await readStreamObject(entry.offset);
        if (dict.get("/Type") !== "/ObjStm") unsupported("Expected an object stream.");
        const n = int(dict.get("/N"), "/N");
        const first = int(dict.get("/First"), "/First");
        const text = latin1(data);
        const header = text.slice(0, first).trim().split(/\s+/).map(Number);
        if (header.length < n * 2 || header.some((x) => !Number.isInteger(x))) unsupported("Bad object stream header.");
        const offsets: [number, number][] = [];
        for (let k = 0; k < n; k++) offsets.push([header[2 * k]!, header[2 * k + 1]!]);
        return { first, offsets, text };
      })();
      objectStreams.set(num, loaded);
    }
    return loaded;
  };

  const resolve = async (num: number): Promise<PdfValue> => {
    const entry = entries.get(num);
    if (!entry) return unsupported(`Object ${num} is not in the cross-reference.`);
    if (entry.kind === "packed") {
      const stream = await loadObjectStream(entry.stream);
      const slot = stream.offsets[entry.index];
      if (!slot || slot[0] !== num) return unsupported(`Object ${num} is not where the index says.`);
      const end = stream.offsets[entry.index + 1]?.[1];
      const text = stream.text.slice(stream.first + slot[1], end === undefined ? undefined : stream.first + end);
      return new Parser(text).value();
    }
    const text = await readThrough(entry.offset, "endobj", 4096);
    const parser = new Parser(text);
    if (parser.objectHeader() !== num) unsupported(`Object ${num} is not at its offset.`);
    return parser.value();
  };

  /** Warms the object streams a level of the tree will need, a few at a time. */
  const prefetch = async (nums: number[]) => {
    const streams = [...new Set(nums.map((n) => entries.get(n)).filter((e): e is Extract<XrefEntry, { kind: "packed" }> => e?.kind === "packed").map((e) => e.stream))];
    for (let i = 0; i < streams.length; i += concurrency) {
      await Promise.all(streams.slice(i, i + concurrency).map(loadObjectStream));
    }
  };

  const catalog = await resolve(root.ref[0]);
  if (!isDict(catalog)) return unsupported("Catalogue is not a dictionary.");
  const pagesRef = catalog.dict.get("/Pages");
  if (!isRef(pagesRef)) return unsupported("Catalogue has no page tree.");

  let leaves = 0;
  let rootCount: number | null = null;
  const visited = new Set<number>();
  let level: number[] = [pagesRef.ref[0]];
  while (level.length > 0) {
    await prefetch(level);
    const nextLevel: number[] = [];
    // Resolved a few at a time: plain objects are one read each.
    for (let i = 0; i < level.length; i += concurrency) {
      const nodes = await Promise.all(level.slice(i, i + concurrency).map(async (num) => [num, await resolve(num)] as const));
      for (const [num, node] of nodes) {
        if (visited.has(num)) unsupported("The page tree loops.");
        visited.add(num);
        if (!isDict(node)) return unsupported("A page tree node is not a dictionary.");
        const type = node.dict.get("/Type");
        if (type === "/Page") {
          if (++leaves > maxPages) unsupported("Too many pages.");
        } else if (type === "/Pages") {
          const kids = node.dict.get("/Kids");
          if (!Array.isArray(kids)) return unsupported("A /Pages node has no /Kids.");
          for (const kid of kids) {
            if (!isRef(kid)) return unsupported("A kid is not a reference.");
            nextLevel.push(kid.ref[0]);
          }
          if (num === pagesRef.ref[0]) rootCount = int(node.dict.get("/Count"), "/Count");
        } else {
          return unsupported("A page tree node is neither /Page nor /Pages.");
        }
      }
    }
    level = nextLevel;
  }

  if (rootCount === null) return unsupported("The page tree's root is not a /Pages node.");
  if (rootCount !== leaves) {
    unsupported(`The page tree says ${rootCount} pages and holds ${leaves}.`);
  }
  return leaves;
}
