import { draftPdfPath } from "@/lib/drafts/storage";

/**
 * Where the PDF behind a saved book (a `book_projects` row) lives, and which
 * file a signed-in owner is shown.
 *
 * ## Why the browser no longer uploads it
 *
 * A saved book used to carry a PDF the browser uploaded to the owner's own
 * folder, `<userId>/<bookId>/preview.pdf`. That was the clean, whole book,
 * and the book page served it to anyone with a free account: the $14.99
 * digital copy, for nothing.
 *
 * Now the server writes the library copy, from the draft's own files, after
 * checking the session and the draft's secret. It is always watermarked. A
 * buyer is shown the clean file straight from the draft at the moment they
 * look, so a purchase that lands after the book was saved (or a refund that
 * takes one back) is reflected without the library copy changing.
 *
 * ## Why the path is the proof
 *
 * Library copies sit under a literal `library/` prefix. The `book-previews`
 * RLS policies match the first path segment against the caller's uid, so no
 * end user can read or write anything there; only the server can. The path
 * names the owner, the saved book and the draft it was made from, and the
 * server writes one only after the caller has shown both that session and that
 * draft's secret. So an object existing at
 * `library/<userId>/<bookId>/<draftId>.pdf` is proof that this user held that
 * draft, which is what lets the book page release the draft's clean file to
 * them once it is bought.
 *
 * `book_projects.preview_pdf_path` is still written by the browser and can say
 * anything. The page trusts it only when it parses as a library path for this
 * user and this book, and the object is really there.
 */

const LIBRARY_PREFIX = "library";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LIBRARY_PATH = new RegExp(
  `^${LIBRARY_PREFIX}/(${UUID})/(${UUID})/(${UUID})\\.pdf$`,
);

export function libraryPdfFolder(userId: string, bookId: string): string {
  return `${LIBRARY_PREFIX}/${userId}/${bookId}`;
}

export function libraryPdfPath(userId: string, bookId: string, draftId: string): string {
  return `${libraryPdfFolder(userId, bookId)}/${draftId}.pdf`;
}

export function parseLibraryPdfPath(
  path: string,
): { userId: string; bookId: string; draftId: string } | null {
  const match = LIBRARY_PATH.exec(path);
  if (!match) return null;
  return { userId: match[1], bookId: match[2], draftId: match[3] };
}

export type LibraryDraft = {
  id: string;
  pdf_storage_path: string | null;
  clean_pdf_storage_path: string | null;
  digital_purchased_at: string | null;
};

/**
 * What the library copy is made from.
 *
 * `copy` is the draft's watermarked whole book, used as it is. `watermark` is
 * the clean file, stamped on the way in: a book banked only at hardcover
 * checkout has no watermarked copy, and the library copy is watermarked
 * whether or not the book has been bought, so that it never becomes the one
 * clean file a refund forgets. Null when the whole book has not been banked.
 */
export function librarySource(
  draft: LibraryDraft,
): { kind: "copy" | "watermark"; path: string } | null {
  const preview = draftPdfPath(draft.id, "preview");
  if (draft.pdf_storage_path === preview) return { kind: "copy", path: preview };
  if (draft.clean_pdf_storage_path) {
    return { kind: "watermark", path: draft.clean_pdf_storage_path };
  }
  return null;
}

/**
 * The file a signed-in owner is shown for a saved book.
 *
 * Bought, by the PDF itself or with a hardcover (which records the same
 * purchase on the draft), and there is a clean file: the clean file. Anything
 * else: the watermarked library copy. Decided from the database row, never
 * from anything the browser said.
 */
export function libraryPdfToServe(
  libraryPath: string,
  draft: LibraryDraft | null,
): { path: string; clean: boolean } {
  if (draft?.digital_purchased_at && draft.clean_pdf_storage_path) {
    return { path: draft.clean_pdf_storage_path, clean: true };
  }
  return { path: libraryPath, clean: false };
}
