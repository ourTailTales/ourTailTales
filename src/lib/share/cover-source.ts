import { parseLibraryPdfPath } from "@/lib/books/library-pdf";
import { PREVIEW_BUCKET, supabaseAdmin } from "@/lib/supabase/server";

type SavedBookRow = {
  id: string;
  user_id: string;
  preview_pdf_path: string | null;
  cover_preview_path: string | null;
};

/**
 * The cover photo saved with a book, found from the draft it was made from,
 * as a short-lived link: the source for the share images on the pages a
 * buyer reaches with that draft's secret or their order's token.
 *
 * The saved book's library copy sits at `library/<user>/<book>/<draft>.pdf`
 * (`library-pdf.ts`), and only the server writes there, after the draft's
 * secret was shown, so a saved book whose copy names this draft was made from
 * it. Null when the book was never saved with a cover, or anything fails:
 * the share images are a nicety and never stop a page.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Long enough to tap a button after reading the page for a while. */
const COVER_URL_TTL_SECONDS = 60 * 60;

export async function shareCoverUrlForDraft(draftId: string | null | undefined): Promise<string | null> {
  if (!draftId || !UUID.test(draftId)) return null;
  try {
    const admin = supabaseAdmin();
    const storage = admin.storage.from(PREVIEW_BUCKET);
    const { data, error } = await admin
      .from("book_projects")
      .select("id, user_id, preview_pdf_path, cover_preview_path")
      .like("preview_pdf_path", `library/%/%/${draftId.toLowerCase()}.pdf`)
      .not("cover_preview_path", "is", null)
      .order("updated_at", { ascending: false })
      .limit(3);
    if (error || !data) return null;

    for (const row of data as SavedBookRow[]) {
      // `preview_pdf_path` is written by the browser, so it is believed only
      // when it names this row's owner, this book and this draft, and the
      // library copy is really there (only the server writes those).
      const library = parseLibraryPdfPath(row.preview_pdf_path ?? "");
      if (!library || !row.cover_preview_path) continue;
      if (library.userId !== row.user_id || library.bookId !== row.id) continue;
      if (library.draftId !== draftId.toLowerCase()) continue;
      // The cover path is browser-written too, and this signs with the
      // service role, so it must be this owner's own cover thumbnail and
      // nothing else in the bucket.
      if (!ownCoverPath(row)) continue;
      const { data: copy } = await storage.createSignedUrl(row.preview_pdf_path!, 60);
      if (!copy) continue;
      const { data: signed } = await storage.createSignedUrl(row.cover_preview_path, COVER_URL_TTL_SECONDS);
      if (signed?.signedUrl) return signed.signedUrl;
    }
    return null;
  } catch (error) {
    console.error("[ourTailTales] Share cover lookup failed", draftId, error);
    return null;
  }
}

/** Whether the row's cover is `<owner>/<book>/cover.jpg|webp`, as the storage rules allow. */
export function ownCoverPath(row: Pick<SavedBookRow, "id" | "user_id" | "cover_preview_path">): boolean {
  return (
    row.cover_preview_path === `${row.user_id}/${row.id}/cover.jpg` ||
    row.cover_preview_path === `${row.user_id}/${row.id}/cover.webp`
  );
}

/** The same, for a hardcover order. */
export async function shareCoverUrlForOrder(orderId: string): Promise<string | null> {
  try {
    const { data } = await supabaseAdmin()
      .from("orders")
      .select("draft_id")
      .eq("id", orderId)
      .maybeSingle();
    return await shareCoverUrlForDraft((data as { draft_id?: string | null } | null)?.draft_id);
  } catch (error) {
    console.error("[ourTailTales] Share cover lookup failed", orderId, error);
    return null;
  }
}
