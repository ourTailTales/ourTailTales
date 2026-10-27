import { z } from "zod";

import { watermarkPdf } from "@/lib/book/watermark";
import {
  libraryPdfFolder,
  libraryPdfPath,
  librarySource,
  type LibraryDraft,
} from "@/lib/books/library-pdf";
import { resolveDraft } from "@/lib/drafts/resolve";
import { routeError } from "@/lib/env";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { createAuthServerClient } from "@/lib/supabase/auth-server";
import { PREVIEW_BUCKET, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Writes the PDF behind a book saved to an account.
 *
 * The browser used to upload this itself, and what it uploaded was the clean
 * whole book. Now it only asks, and the server makes the copy from the draft's
 * own banked files: always the watermarked one. See `library-pdf.ts` for why
 * the path this writes to is what later lets a buyer see the clean file.
 *
 * The caller has to show two things: a signed-in session (whose library) and
 * the draft's secret (which book). Either alone is not enough. The session
 * alone would let anyone file somebody else's draft under their account, and
 * the draft alone says nothing about who is asking.
 */

/** Stamping a hardcover-only clean file is the slow path, as in banking. */
export const maxDuration = 60;

const bodySchema = z.object({ bookId: z.uuid() });

export async function POST(request: Request): Promise<Response> {
  try {
    const supabaseAuth = await createAuthServerClient();
    const { data: authData } = await supabaseAuth.auth.getUser();
    const user = authData.user;
    if (!user) {
      return Response.json({ error: "Sign in to save your book." }, { status: 401 });
    }

    const draft = await resolveDraft(request);
    if (!draft) {
      return Response.json({ error: "Unknown draft." }, { status: 401 });
    }

    const limited = await enforceRateLimit(request, LIMITS.bank, `draft:${draft.id}`);
    if (limited) return limited;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "Unknown book." }, { status: 400 });
    }
    const { bookId } = parsed.data;

    const supabase = supabaseAdmin();

    // A book id already saved by somebody else is theirs. Their row is
    // invisible to this user's own client, so it is looked up here.
    const { data: existing, error: existingError } = await supabase
      .from("book_projects")
      .select("user_id")
      .eq("id", bookId)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing && existing.user_id !== user.id) {
      return Response.json({ error: "Unknown book." }, { status: 403 });
    }

    const { data: row, error: draftError } = await supabase
      .from("book_drafts")
      .select("id, pdf_storage_path, clean_pdf_storage_path, digital_purchased_at")
      .eq("id", draft.id)
      .maybeSingle();
    if (draftError) throw new Error(draftError.message);
    const source = row ? librarySource(row as LibraryDraft) : null;
    if (!source) {
      return Response.json(
        { error: "Your book has not finished saving yet.", code: "not_banked" },
        { status: 409 },
      );
    }

    const storage = supabase.storage.from(PREVIEW_BUCKET);
    const destination = libraryPdfPath(user.id, bookId, draft.id);

    if (source.kind === "copy") {
      // Copy does not overwrite, and a book saved again after it changed is
      // the same destination.
      await storage.remove([destination]);
      const { error } = await storage.copy(source.path, destination);
      if (error) throw new Error(error.message);
    } else {
      const { data: clean, error: downloadError } = await storage.download(source.path);
      if (downloadError || !clean) {
        throw new Error(downloadError?.message ?? "The banked book could not be read.");
      }
      const stamped = await watermarkPdf(new Uint8Array(await clean.arrayBuffer()));
      const { error } = await storage.upload(destination, stamped, {
        upsert: true,
        contentType: "application/pdf",
        cacheControl: "60",
      });
      if (error) throw new Error(error.message);
    }

    // The same book saved from a different draft earlier (a bought draft is
    // never banked over, so a changed book gets a new one) leaves a copy
    // nothing points at any more. Best effort.
    const folder = libraryPdfFolder(user.id, bookId);
    const { data: listed } = await storage.list(folder);
    const stale = (listed ?? [])
      .map((object) => `${folder}/${object.name}`)
      .filter((path) => path !== destination);
    if (stale.length > 0) {
      await storage.remove(stale).then(
        () => undefined,
        () => undefined,
      );
    }

    return Response.json({ path: destination });
  } catch (error) {
    return routeError(error, "Your book could not be saved to your library.");
  }
}
