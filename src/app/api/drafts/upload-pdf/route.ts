import { z } from "zod";

import {
  chaptersForBankedBook,
  mayRebankPurchasedDraft,
} from "@/lib/drafts/banked-chapters";
import { previewExpiryFrom } from "@/lib/drafts/expiry";
import { resolveDraft } from "@/lib/drafts/resolve";
import { routeError } from "@/lib/env";
import {
  draftIncomingPdfPath,
  draftPdfPath,
  type DraftPdfKind,
} from "@/lib/drafts/storage";
import { pdfPageCount } from "@/lib/book/pdf-pages";
import { TEASER_PAGE_COUNT, TEASER_PDF_MAX_PAGES } from "@/lib/book/teaser";
import { watermarkPdf } from "@/lib/book/watermark";
import { BASE_CHAPTERS, MAX_CHAPTERS } from "@/lib/pricing";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { PREVIEW_BUCKET, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Banks the free preview PDF so it can be opened from a link rather than only
 * from the browser that rendered it.
 *
 * Two steps, because the file is too big to post through a route handler:
 * a full book at preview resolution routinely clears Vercel's 4.5 MB request
 * body cap, and base64 would add a third again on top. So the browser uploads
 * straight to private storage through a scoped, expiring URL.
 *
 *   POST — mint a signed upload URL onto the staging path.
 *   PUT  — the bytes have landed: check them, write the files we will serve,
 *          start the 30-day clock.
 *
 * ## Why the browser never uploads to a path we serve
 *
 * Every upload lands on a staging path, and nothing is ever served from
 * there. The files that are served — `teaser.pdf`, `preview.pdf`,
 * `clean.pdf` — are written by this route from those bytes, after it has
 * looked at them.
 *
 * That indirection is the whole security boundary, and it is worth stating
 * why a simpler shape does not work. The client declares which book it is
 * banking, and one of the two answers, `teaser`, deliberately skips
 * watermarking. If the client uploaded straight to `teaser.pdf`, then checking
 * the page count on arrival would not be enough: the signed URL stays valid
 * afterwards, so the client could bank a real ten-page teaser, pass the check,
 * and then quietly overwrite those same bytes with the whole book. The path
 * has already been recorded as readable and unwatermarked, and every later
 * reader gets the full book for nothing.
 *
 * So the rule is: a client may overwrite its staging file as often as it
 * likes, and it will never be the file anybody reads.
 *
 * ## Why staging is one path per `kind`, not one shared path
 *
 * A teaser is banked automatically, in the background, the moment the story
 * is written. A full/clean bank only happens when a customer buys, and can
 * run in the same browser at nearly the same time — the finishing screen and
 * an emailed link opened in a second tab share a draft. A single shared
 * staging path meant a teaser's bytes could land there *between* the full
 * bank's own upload and its own finalize download, and get read as the whole
 * book instead. The page-count guard below only rejects an upload of
 * `TEASER_PAGE_COUNT` pages or fewer, and the teaser itself can run one page
 * over that (cover, nine pages, a "there is more" notice), so it cleared the
 * guard. Giving each kind its own staging slot makes that collision
 * impossible regardless of timing, without weakening the guard that already
 * exists for a genuinely short real book.
 */

/**
 * Watermarking downloads the whole book, stamps every page with pdf-lib and
 * re-uploads it. That comfortably outruns the default function budget on a long
 * book, and a timeout here leaves `pdf_storage_path` unset — which the book page
 * reads as "not a book" and redirects. 60s is the Hobby ceiling.
 */
export const maxDuration = 60;

/**
 * Which book is being banked.
 *
 * `teaser` is the free ten pages, banked as soon as the book is written so the
 * welcome email has something to attach. It is the one that is not
 * watermarked, because it is the thing that has to make someone want the book,
 * which is exactly why its length is checked rather than taken on trust.
 *
 * `full` is the whole book, banked once the customer has an account. It lands
 * clean and is watermarked here, server-side: the renderer can stamp one too,
 * but a flag the browser controls is a flag the browser can drop.
 *
 * `order` is the whole book banked at hardcover checkout, with no account
 * needed, so the clean PDF that comes with the hardcover exists by the time
 * the payment lands. It writes the clean file and nothing else. Banking it as
 * `full` would have swapped the draft's public link from the free pages to
 * the whole watermarked book, which is the thing an account is asked for, and
 * restarted the draft's expiry as a side effect.
 */
const bankKindSchema = z.enum(["teaser", "full", "order"]).optional().default("full");

const finalizeSchema = z.object({
  petName: z.string().max(80).optional().default(""),
  chapterCount: z.number().int().min(BASE_CHAPTERS).max(MAX_CHAPTERS).optional(),
  kind: bankKindSchema,
});

const signSchema = z.object({ kind: bankKindSchema });

/** Step one: where should the browser put the bytes? */
export async function POST(request: Request): Promise<Response> {
  try {
    const draft = await resolveDraft(request);
    if (!draft) {
      return Response.json({ error: "Unknown draft." }, { status: 401 });
    }

    // Each answer is somewhere to put fifty megabytes, behind a draft anyone
    // can mint, so the asking is counted per draft.
    const limited = await enforceRateLimit(
      request,
      LIMITS.bankSign,
      `draft:${draft.id}`,
    );
    if (limited) return limited;

    // `kind` only picks which staging slot this upload gets — no two kinds
    // ever share one — not which final file it is trusted to become.
    // That trust is still earned at finalize, from the bytes themselves.
    const parsed = signSchema.safeParse(await request.json().catch(() => ({})));
    const kind = parsed.success ? parsed.data.kind : "full";
    const path = draftIncomingPdfPath(draft.id, kind);
    const { data, error } = await supabaseAdmin()
      .storage.from(PREVIEW_BUCKET)
      .createSignedUploadUrl(path, { upsert: true });

    if (error || !data) {
      throw new Error(error?.message ?? "Could not sign the preview upload.");
    }

    return Response.json({ path, signedUrl: data.signedUrl });
  } catch (error) {
    return routeError(error, "Your book could not be prepared for sharing.");
  }
}

/** Step two: the bytes are in staging — check them and write what we serve. */
export async function PUT(request: Request): Promise<Response> {
  try {
    const draft = await resolveDraft(request);
    if (!draft) {
      return Response.json({ error: "Unknown draft." }, { status: 401 });
    }

    // Downloading a whole book, stamping every page and uploading it twice is
    // the most expensive thing this server does, and a draft costs nothing to
    // mint. Counted against the draft rather than the address, since holding
    // one is what gets you in here.
    const limited = await enforceRateLimit(request, LIMITS.bank, `draft:${draft.id}`);
    if (limited) return limited;

    const parsed = finalizeSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "Please check your book details and try again." },
        { status: 400 },
      );
    }

    const supabase = supabaseAdmin();
    const teaser = parsed.data.kind === "teaser";
    const forOrder = parsed.data.kind === "order";
    const stagingPath = draftIncomingPdfPath(draft.id, parsed.data.kind);

    const { data: uploaded, error: downloadError } = await supabase.storage
      .from(PREVIEW_BUCKET)
      .download(stagingPath);

    if (downloadError || !uploaded) {
      return Response.json(
        { error: "Your book has not finished uploading yet." },
        { status: 409 },
      );
    }

    const bytes = new Uint8Array(await uploaded.arrayBuffer());
    const pages = await pdfPageCount(bytes);
    if (pages === null || pages === 0) {
      return Response.json(
        { error: "Your book has not finished uploading yet." },
        { status: 409 },
      );
    }

    // A draft that has been paid for holds the buyer's book. Only a re-save
    // of that same book, no longer than the one paid for, may be written onto
    // it. Anything else used to replace the purchased file with a different
    // book, which was then unwatermarked and permanent without being bought.
    // The browser is told to start a new draft for it.
    const { data: owned, error: ownedError } = await supabase
      .from("book_drafts")
      .select("digital_purchased_at, pet_name, chapter_count, clean_pdf_storage_path, updated_at")
      .eq("id", draft.id)
      .maybeSingle();
    if (ownedError) throw new Error(ownedError.message);
    if (
      owned?.digital_purchased_at &&
      !mayRebankPurchasedDraft({
        purchasedPetName: owned.pet_name,
        purchasedChapters: owned.chapter_count,
        petName: parsed.data.petName,
        // A teaser is short by definition; its length says nothing about the
        // book it is cut from, so only the name is compared for one.
        chapters: teaser
          ? null
          : chaptersForBankedBook(pages, parsed.data.chapterCount),
      })
    ) {
      await supabase.storage
        .from(PREVIEW_BUCKET)
        .remove([stagingPath])
        .then(
          () => undefined,
          () => undefined,
        );
      return Response.json(
        {
          error: "This book has already been bought. A new one is saved separately.",
          code: "draft_purchased",
        },
        { status: 409 },
      );
    }

    const write = async (kind: DraftPdfKind, body: Uint8Array) => {
      const { error } = await supabase.storage
        .from(PREVIEW_BUCKET)
        .upload(draftPdfPath(draft.id, kind), body, {
          upsert: true,
          contentType: "application/pdf",
          // Re-saved under the same name, so never cached for long: an hour
          // of cache showed a corrected book as the old one.
          cacheControl: "60",
        });
      if (error) throw new Error(error.message);
    };

    const purchased = Boolean(owned?.digital_purchased_at);
    const bankedChapters = teaser ? null : chaptersForBankedBook(pages, parsed.data.chapterCount);

    /**
     * Records what is about to be written, before the file is replaced, and
     * only if the draft is exactly as it was read at the top.
     *
     * The other order was a race with a purchase. The file was written first
     * and its length recorded seconds later, after watermarking; a payment
     * landing in between was checked against the old, shorter length and
     * released the new, longer book for the shorter book's price. Written
     * first and conditionally, a purchase landing before this makes it miss
     * (the grant moves `updated_at`), nothing is written, and the browser
     * tries again against the purchased draft. A purchase landing after it
     * is checked against the length of the file about to be written.
     */
    const recordFirst = async (patch: Record<string, unknown>): Promise<boolean> => {
      let query = supabase
        .from("book_drafts")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", draft.id);
      query = owned?.updated_at ? query.eq("updated_at", owned.updated_at) : query;
      const { data, error } = await query.select("id");
      if (error) throw new Error(error.message);
      return Boolean(data && data.length > 0);
    };
    const changedMeanwhile = (): Response =>
      Response.json(
        {
          error: "Your book changed while it was being saved. Please try again.",
          code: "draft_changed",
        },
        { status: 409 },
      );

    let readablePath: DraftPdfKind;
    if (teaser) {
      // The only claim the client makes that has money behind it. A "teaser"
      // longer than the teaser is the whole book asking to skip the watermark.
      // The cap is one page more than the free content itself: the renderer
      // appends a "there is more" notice page whenever the book continues
      // past the teaser, which is true for nearly every real book.
      if (pages > TEASER_PDF_MAX_PAGES) {
        console.error(
          `[ourTailTales] Draft ${draft.id} banked a ${pages}-page file as a teaser.`,
        );
        return Response.json(
          { error: "That is not the free sample. Please try again." },
          { status: 400 },
        );
      }
      await write("teaser", bytes);
      readablePath = "teaser";
    } else if (pages <= TEASER_PAGE_COUNT) {
      // The other half of the same check. `clean_pdf_storage_path` being set
      // is the only thing `checkout-digital` looks at before selling "the
      // complete book", so a teaser banked as the full book would put a
      // ten-page file behind a $4.99 purchase.
      console.error(
        `[ourTailTales] Draft ${draft.id} banked a ${pages}-page file as the whole book.`,
      );
      return Response.json(
        { error: "That is not the whole book. Please try again." },
        { status: 400 },
      );
    } else if (forOrder) {
      // The clean file only. Nothing a reader of the draft's link can see is
      // written, and the bookkeeping is kept just as narrow.
      const recorded = await recordFirst({
        clean_pdf_storage_path: draftPdfPath(draft.id, "clean"),
        // What the clean file is priced and unlocked by, so it follows the
        // file. Left alone on a draft already paid for, which is held to the
        // length that was paid for.
        ...(purchased ? {} : { chapter_count: bankedChapters }),
        // `pdf_storage_path`, `pdf_stored_at`, `expires_at` and
        // `watermarked` are deliberately not here.
      });
      if (!recorded) return changedMeanwhile();
      await write("clean", bytes);

      await supabase.storage
        .from(PREVIEW_BUCKET)
        .remove([stagingPath])
        .then(
          () => undefined,
          () => undefined,
        );

      return Response.json({ draftId: draft.id, expiresAt: null });
    } else {
      readablePath = "preview";
    }

    // The slow part, done before anything is recorded, so the moment between
    // recording the book and writing its files is as short as it can be.
    const previewBytes = teaser ? null : await watermarkPdf(bytes);

    const now = new Date();
    const expiresAt = previewExpiryFrom(now);

    // A draft that has already been paid for keeps whatever it has: re-running
    // this must never re-watermark a bought book or revive its expiry, and
    // never lower the length it was bought at. Saving a shorter version of a
    // bought book used to lower it, and the full-length version the customer
    // had paid for was then refused as "longer than the one bought".
    const recorded = await recordFirst({
      pdf_storage_path: draftPdfPath(draft.id, readablePath),
      // Only set once the whole book is here. Pointing a buyer's download at
      // a ten-page teaser would be the worst bug in the product.
      ...(teaser
        ? {}
        : { clean_pdf_storage_path: draftPdfPath(draft.id, "clean") }),
      pdf_stored_at: now.toISOString(),
      expires_at: purchased ? null : expiresAt.toISOString(),
      watermarked: !purchased && !teaser,
      pet_name: parsed.data.petName.trim(),
      // The digital price is read from this, so it is not taken on trust.
      // A whole book is at least as many chapters as its pages need; a
      // teaser re-banked after the whole book leaves the count alone.
      ...(purchased
        ? {}
        : teaser
          ? owned?.clean_pdf_storage_path
            ? {}
            : { chapter_count: parsed.data.chapterCount ?? null }
          : { chapter_count: bankedChapters }),
    });
    if (!recorded) return changedMeanwhile();

    if (previewBytes) {
      await write("preview", previewBytes);
      // The buyer's copy is written here too, so the file a purchase unlocks
      // is one the server put there rather than one the browser left behind.
      await write("clean", bytes);
    }

    // Staging has done its job and is now a spare copy of the book sitting at
    // a path a client can write. Best effort: the nightly sweep removes it
    // too, and failing to tidy up must not fail a banked book.
    await supabase.storage
      .from(PREVIEW_BUCKET)
      .remove([stagingPath])
      .then(
        () => undefined,
        () => undefined,
      );

    return Response.json({
      draftId: draft.id,
      expiresAt: purchased ? null : expiresAt.toISOString(),
    });
  } catch (error) {
    return routeError(error, "Your book could not be prepared for sharing.");
  }
}
