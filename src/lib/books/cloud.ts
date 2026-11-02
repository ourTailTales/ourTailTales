import * as assetStore from "@/lib/photo/assetStore";
import { createBookProjectSnapshot } from "@/lib/books/snapshot";
import { renderSavedCover } from "@/lib/photo/pipeline";
import { getLocalDraftId } from "@/lib/drafts/local";
import { createAuthBrowserClient } from "@/lib/supabase/auth-browser";
import { draftHeaders, type StoredDraft } from "@/lib/video-memory/client";
import type { OurTailTalesStore } from "@/store/useOurTailTalesStore";

type SaveableBook = Pick<
  OurTailTalesStore,
  "meta" | "chapters" | "pages" | "photos"
>;

/**
 * Saves the book on screen to the signed-in account's library.
 *
 * `banked` is the draft the whole book was just banked onto. The PDF the
 * library shows is not uploaded from here: this browser holds the clean book,
 * and anything it put in storage would be the clean book too. The server makes
 * the library copy from that draft instead, watermarked, and shows the owner
 * the clean one only once the draft has been bought. See `library-pdf.ts`.
 *
 * The cover thumbnail still goes up from here, since it only exists here.
 */
export async function saveBookProject(
  state: SaveableBook,
  banked: StoredDraft,
): Promise<string> {
  const localDraftId = getLocalDraftId();
  if (!localDraftId) {
    throw new Error("Finish creating the free preview before saving your book.");
  }

  const supabase = createAuthBrowserClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    throw new Error("Sign in to save and open your book.");
  }

  const userId = authData.user.id;
  const bookId = localDraftId;
  const basePath = `${userId}/${bookId}`;

  const response = await fetch("/api/books/library-pdf", {
    method: "POST",
    headers: {
      ...draftHeaders(banked.draftId, banked.secret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ bookId }),
  });
  const saved = (await response.json().catch(() => ({}))) as {
    path?: string;
    error?: string;
  };
  if (!response.ok || !saved.path) {
    throw new Error(saved.error ?? "Your book could not be saved to your library.");
  }

  const coverId =
    state.meta.coverPhotoId ?? state.chapters[0]?.heroPhotoId ?? null;
  const coverBlob = coverId ? await savedCoverBlob(coverId) : undefined;
  let coverPath: string | null = null;
  if (coverBlob) {
    const extension = coverBlob.type === "image/webp" ? "webp" : "jpg";
    coverPath = `${basePath}/cover.${extension}`;
    const { error: coverError } = await supabase.storage
      .from("book-previews")
      .upload(coverPath, coverBlob, {
        upsert: true,
        contentType: coverBlob.type || "image/jpeg",
        cacheControl: "3600",
      });
    if (coverError) throw coverError;
  }

  const { error: projectError } = await supabase.from("book_projects").upsert(
    {
      id: bookId,
      user_id: userId,
      local_draft_id: localDraftId,
      pet_name: state.meta.petName.trim(),
      status: "ready",
      book_snapshot: createBookProjectSnapshot(state),
      preview_pdf_path: saved.path,
      cover_preview_path: coverPath,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (projectError) throw projectError;

  return bookId;
}

/**
 * The cover photo to save with the book: a larger copy made from the
 * original file, so the share images a buyer gets are sharp, or the
 * browsing thumbnail when the original is not in this browser.
 */
async function savedCoverBlob(photoId: string): Promise<Blob | undefined> {
  const file = assetStore.getFile(photoId);
  if (file) {
    try {
      return await renderSavedCover(file);
    } catch (error) {
      console.warn("[ourTailTales] Larger cover could not be made; saving the thumbnail", error);
    }
  }
  return assetStore.getThumbBlob(photoId);
}
