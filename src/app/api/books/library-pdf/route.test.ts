import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { pagesWithoutWatermark, watermarkPdf } from "@/lib/book/watermark";
import { libraryPdfPath, libraryPdfToServe, parseLibraryPdfPath } from "@/lib/books/library-pdf";
import { draftPdfPath } from "@/lib/drafts/storage";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
const BOOK = "33333333-3333-4333-8333-333333333333";
const DRAFT = "44444444-4444-4444-8444-444444444444";

type DraftRow = {
  id: string;
  pdf_storage_path: string | null;
  clean_pdf_storage_path: string | null;
  digital_purchased_at: string | null;
};

const state = {
  user: null as { id: string } | null,
  draftHeld: true,
  drafts: new Map<string, DraftRow>(),
  projects: new Map<string, { user_id: string }>(),
  files: new Map<string, Uint8Array>(),
};

vi.mock("@/lib/rate-limit", () => ({
  LIMITS: { bank: { name: "bank", limit: 1000, windowSeconds: 60 } },
  enforceRateLimit: async () => null,
}));

vi.mock("@/lib/supabase/auth-server", () => ({
  createAuthServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}));

vi.mock("@/lib/drafts/resolve", () => ({
  resolveDraft: async () => (state.draftHeld ? { id: DRAFT } : null),
}));

vi.mock("@/lib/supabase/server", () => {
  const table = (name: string) => ({
    select: () => ({
      eq: (_column: string, id: string) => ({
        maybeSingle: async () => ({
          data:
            (name === "book_drafts" ? state.drafts.get(id) : state.projects.get(id)) ?? null,
          error: null,
        }),
      }),
    }),
  });
  const bucket = {
    remove: async (paths: string[]) => {
      paths.forEach((path) => state.files.delete(path));
      return { data: [], error: null };
    },
    copy: async (from: string, to: string) => {
      const bytes = state.files.get(from);
      if (!bytes) return { data: null, error: new Error("Object not found") };
      if (state.files.has(to)) return { data: null, error: new Error("exists") };
      state.files.set(to, bytes);
      return { data: { path: to }, error: null };
    },
    download: async (path: string) => {
      const bytes = state.files.get(path);
      return bytes
        ? { data: new Blob([bytes as BlobPart]), error: null }
        : { data: null, error: new Error("Object not found") };
    },
    upload: async (path: string, body: Uint8Array) => {
      state.files.set(path, body);
      return { data: { path }, error: null };
    },
    list: async (folder: string) => ({
      data: [...state.files.keys()]
        .filter((path) => path.startsWith(`${folder}/`))
        .map((path) => ({ name: path.slice(folder.length + 1) })),
      error: null,
    }),
  };
  return {
    PREVIEW_BUCKET: "book-previews",
    supabaseAdmin: () => ({ from: table, storage: { from: () => bucket } }),
  };
});

import { POST } from "@/app/api/books/library-pdf/route";

async function cleanBook(pages = 12): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) document.addPage([630, 630]);
  return document.save();
}

const save = (bookId: string = BOOK) =>
  POST(
    new Request("https://ourtailtales.example/api/books/library-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId }),
    }),
  );

/** Banks a book the way `upload-pdf` does: watermarked preview plus clean file. */
async function bankFull(purchased: boolean) {
  const clean = await cleanBook();
  state.files.set(draftPdfPath(DRAFT, "clean"), clean);
  state.files.set(draftPdfPath(DRAFT, "preview"), await watermarkPdf(clean));
  state.drafts.set(DRAFT, {
    id: DRAFT,
    pdf_storage_path: draftPdfPath(DRAFT, "preview"),
    clean_pdf_storage_path: draftPdfPath(DRAFT, "clean"),
    digital_purchased_at: purchased ? "2026-10-27T00:00:00Z" : null,
  });
}

beforeEach(() => {
  state.user = { id: USER };
  state.draftHeld = true;
  state.drafts.clear();
  state.projects.clear();
  state.files.clear();
});

describe("POST /api/books/library-pdf", () => {
  it("gives a free account a watermarked library copy on every page", async () => {
    await bankFull(false);

    const response = await save();
    expect(response.status).toBe(200);
    const { path } = (await response.json()) as { path: string };
    expect(path).toBe(libraryPdfPath(USER, BOOK, DRAFT));

    const stored = state.files.get(path)!;
    expect(await pagesWithoutWatermark(stored)).toEqual({ pages: 12, unmarked: [] });

    // And the page shows that copy, not the clean file.
    expect(libraryPdfToServe(path, state.drafts.get(DRAFT)!)).toEqual({ path, clean: false });
  });

  it("shows a buyer the clean file, while the stored library copy stays watermarked", async () => {
    await bankFull(true);

    const { path } = (await (await save()).json()) as { path: string };
    expect((await pagesWithoutWatermark(state.files.get(path)!)).unmarked).toEqual([]);

    const served = libraryPdfToServe(path, state.drafts.get(DRAFT)!);
    expect(served).toEqual({ path: draftPdfPath(DRAFT, "clean"), clean: true });
    const cleanPages = await pagesWithoutWatermark(state.files.get(served.path)!);
    expect(cleanPages.unmarked).toHaveLength(12);
  });

  it("stamps a book banked only at hardcover checkout rather than copying it clean", async () => {
    state.files.set(draftPdfPath(DRAFT, "clean"), await cleanBook());
    state.drafts.set(DRAFT, {
      id: DRAFT,
      pdf_storage_path: draftPdfPath(DRAFT, "teaser"),
      clean_pdf_storage_path: draftPdfPath(DRAFT, "clean"),
      digital_purchased_at: null,
    });

    const { path } = (await (await save()).json()) as { path: string };
    expect(await pagesWithoutWatermark(state.files.get(path)!)).toEqual({
      pages: 12,
      unmarked: [],
    });
  });

  it("replaces an earlier copy of the same book", async () => {
    await bankFull(false);
    expect((await save()).status).toBe(200);
    expect((await save()).status).toBe(200);
    expect([...state.files.keys()].filter((path) => path.startsWith("library/"))).toEqual([
      libraryPdfPath(USER, BOOK, DRAFT),
    ]);
  });

  it("refuses without a session, without the draft, or for somebody else's book", async () => {
    await bankFull(false);

    state.user = null;
    expect((await save()).status).toBe(401);

    state.user = { id: USER };
    state.draftHeld = false;
    expect((await save()).status).toBe(401);

    state.draftHeld = true;
    state.projects.set(BOOK, { user_id: OTHER_USER });
    expect((await save()).status).toBe(403);

    expect([...state.files.keys()].some((path) => path.startsWith("library/"))).toBe(false);
  });

  it("writes nothing for a draft whose whole book was never banked", async () => {
    state.drafts.set(DRAFT, {
      id: DRAFT,
      pdf_storage_path: draftPdfPath(DRAFT, "teaser"),
      clean_pdf_storage_path: null,
      digital_purchased_at: null,
    });
    const response = await save();
    expect(response.status).toBe(409);
    expect(state.files.size).toBe(0);
  });
});

describe("parseLibraryPdfPath", () => {
  it("reads back what libraryPdfPath wrote", () => {
    expect(parseLibraryPdfPath(libraryPdfPath(USER, BOOK, DRAFT))).toEqual({
      userId: USER,
      bookId: BOOK,
      draftId: DRAFT,
    });
  });

  it("does not take an owner-writable or draft path for a library copy", () => {
    expect(parseLibraryPdfPath(`${USER}/${BOOK}/preview.pdf`)).toBeNull();
    expect(parseLibraryPdfPath(draftPdfPath(DRAFT, "clean"))).toBeNull();
    expect(parseLibraryPdfPath(`library/${USER}/${BOOK}/../${DRAFT}.pdf`)).toBeNull();
  });
});

describe("libraryPdfToServe", () => {
  const path = libraryPdfPath(USER, BOOK, DRAFT);

  it("serves the watermarked copy when the draft is gone or has no clean file", () => {
    expect(libraryPdfToServe(path, null)).toEqual({ path, clean: false });
    expect(
      libraryPdfToServe(path, {
        id: DRAFT,
        pdf_storage_path: null,
        clean_pdf_storage_path: null,
        digital_purchased_at: "2026-10-27T00:00:00Z",
      }),
    ).toEqual({ path, clean: false });
  });
});
