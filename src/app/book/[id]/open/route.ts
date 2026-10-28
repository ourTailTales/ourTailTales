import { NextResponse, type NextRequest } from "next/server";

import { parseLibraryPdfPath } from "@/lib/books/library-pdf";
import { draftLeadEmail } from "@/lib/drafts/lead";
import { createAuthServerClient, signedInUser } from "@/lib/supabase/auth-server";

/**
 * A book on the library shelf, opened to read, change and order.
 *
 * The book itself lives in the browser that made it, filed under the address
 * it was made for, and the editor finds it by that address and its id. The
 * shelf knows neither, so this looks them up for the signed-in owner and
 * sends them on to the editor's preview of it (`?view=book`). A browser that
 * does not hold the book is sent from there to the saved copy's own page
 * (`/book/[id]`), as is anything that cannot be looked up here.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/book/[id]/open">) {
  const { id } = await ctx.params;
  const savedCopy = new URL(`/book/${encodeURIComponent(id)}`, request.url);

  try {
    const supabase = await createAuthServerClient();
    const user = await signedInUser(supabase);
    if (!user) return NextResponse.redirect(savedCopy);

    // Through the owner's own client: RLS answers whose it is.
    const { data } = await supabase
      .from("book_projects")
      .select("local_draft_id, preview_pdf_path")
      .eq("id", id)
      .maybeSingle();
    const book = data as { local_draft_id: string | null; preview_pdf_path: string | null } | null;
    if (!book?.local_draft_id) return NextResponse.redirect(savedCopy);

    // The address the draft was made for. A draft with none on record (and a
    // book saved before library copies existed, which has no draft to ask)
    // was made under the account's own address: the editor fills that in for
    // a signed-in owner. Without an address the editor looks for a book made
    // anonymously, finds nothing, and opens an empty start page.
    const library = book.preview_pdf_path ? parseLibraryPdfPath(book.preview_pdf_path) : null;
    const leadEmail = library ? await draftLeadEmail(library.draftId) : null;
    const email = leadEmail ?? user.email ?? null;

    const editor = new URL("/create", request.url);
    if (email) editor.searchParams.set("email", email);
    editor.searchParams.set("book", book.local_draft_id);
    editor.searchParams.set("view", "book");
    return NextResponse.redirect(editor);
  } catch (error) {
    console.error("[ourTailTales] Could not open a library book", id, error);
    return NextResponse.redirect(savedCopy);
  }
}
