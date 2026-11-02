import { AutoRefresh } from "@/components/checkout/AutoRefresh";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink, LockKeyhole, Pencil } from "lucide-react";

import { Orn } from "@/components/landing/Orn";
import { PaperCard, PaperPage } from "@/components/landing/PaperPage";
import { SavedBookSignIn } from "@/components/auth/SavedBookSignIn";
import { BookViewAnalytics } from "@/components/create/BookViewAnalytics";
import { ShareImages } from "@/components/share/ShareImages";
import { shareCoverUrlForDraft } from "@/lib/share/cover-source";
import { PdfFrame } from "./PdfFrame";
import { UpgradeActions } from "./UpgradeActions";
import { grantDigitalAccess, type GrantOutcome } from "@/lib/drafts/grant-digital";
import { draftLeadEmail } from "@/lib/drafts/lead";
import { loadDraftPreview, type DraftPreview } from "@/lib/drafts/preview";
import { createPathForEmail } from "@/components/auth/auth-flow";
import { PdfCreditMath, creditDeadline } from "@/components/checkout/PdfCreditMath";
import { pdfCreditForDraft, type PdfCredit } from "@/lib/order/pdf-credit";
import {
  BASE_CHAPTERS,
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  bookPrice,
  chargedPrice,
  digitalPriceFor,
  formatUsd,
  pdfCreditAmount,
} from "@/lib/pricing";
import { stripeClient } from "@/lib/stripe";
import { createAuthServerClient, signedInUser } from "@/lib/supabase/auth-server";
import { PREVIEW_BUCKET, supabaseAdmin } from "@/lib/supabase/server";
import {
  libraryPdfToServe,
  parseLibraryPdfPath,
  type LibraryDraft,
} from "@/lib/books/library-pdf";
import { unlockFromSettledOrder } from "@/lib/order/included-pdf";

/** As long as a free preview link: the frame reads a long book in pieces. */
const SAVED_BOOK_URL_TTL_SECONDS = 60 * 60;


export const metadata: Metadata = {
  title: "Your book",
  robots: { index: false, follow: false },
};

type BookProjectRow = {
  id: string;
  pet_name: string;
  preview_pdf_path: string;
  cover_preview_path: string | null;
  updated_at: string;
};

/**
 * One book URL, two kinds of book.
 *
 * A free preview is identified by its draft secret in `?k=`, is public to
 * anyone holding that link, and is what the emailed "view your book" link
 * points at. Everything else is a saved book project, which still requires the
 * owner to be signed in. The draft lookup runs first and returns null for a
 * missing or wrong key, so a bad link is indistinguishable from an unknown id.
 */
export default async function BookPage({
  params,
  searchParams,
}: PageProps<"/book/[id]">) {
  const { id } = await params;
  const { k, purchased, session_id: sessionId, elsewhere } = await searchParams;
  const secret = typeof k === "string" && k.length > 0 ? k : null;

  let draft = await loadDraftPreview(id, secret);
  let grant: GrantOutcome | null = null;
  if (draft && purchased === "true" && !draft.purchased && typeof sessionId === "string") {
    // Stripe sends the buyer back the moment it takes the money, usually
    // before its webhook, and sometimes the webhook never comes. The session
    // it sends them back with says whether they paid, so it is asked here
    // and the PDF released by the same claim the webhook uses.
    grant = await confirmCheckout(id, sessionId);
    if (grant === "granted" || grant === "already") {
      draft = (await loadDraftPreview(id, secret)) ?? draft;
    }
  }
  if (draft) {
    const knownEmail = await draftLeadEmail(id);
    // A bought PDF counts toward the hardcover for 30 days; the page says so
    // with the sum, where somebody reading their book decides on paper.
    // A bought book also gets its share images, made from the cover photo
    // saved with it, when it was saved to an account with one.
    const [pdfCredit, shareCover] = draft.purchased
      ? await Promise.all([pdfCreditForDraft(id), shareCoverUrlForDraft(id)])
      : [null, null];
    return (
      <FreeBookPreview
        draft={draft}
        secret={secret!}
        justPurchased={purchased === "true" && grant !== "reversed"}
        held={grant === "held"}
        knownEmail={knownEmail}
        pdfCredit={pdfCredit}
        shareCover={shareCover}
      />
    );
  }

  return <SavedBookProject id={id} elsewhere={elsewhere === "1"} />;
}

/** Releases a paid PDF from the Checkout Session Stripe redirected back with. */
async function confirmCheckout(draftId: string, sessionId: string): Promise<GrantOutcome | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  try {
    const session = await stripeClient().checkout.sessions.retrieve(sessionId);
    // Only a session opened for this book. The id in the URL is the buyer's,
    // but a link can be edited.
    if (session.metadata?.draftId !== draftId) return null;
    return await grantDigitalAccess(session);
  } catch (error) {
    // The webhook and the nightly reconcile still stand behind this.
    console.error("[ourTailTales] Could not confirm a PDF checkout", draftId, error);
    return null;
  }
}

/**
 * `elsewhere`: sent here from "Edit this book" by a browser that does not hold
 * the book's photographs, which only the device it was made on has.
 */
async function SavedBookProject({ id, elsewhere }: { id: string; elsewhere: boolean }) {
  const supabase = await createAuthServerClient();
  const user = await signedInUser(supabase);
  if (!user) {
    return (
      <PaperPage width="medium">
        <SavedBookSignIn />
      </PaperPage>
    );
  }

  const { data, error } = await supabase
    .from("book_projects")
    .select("id, pet_name, preview_pdf_path, cover_preview_path, updated_at")
    .eq("id", id)
    .single();
  if (error || !data) notFound();
  const book = data as BookProjectRow;

  // The PDF and the cover are signed side by side, not one after the other.
  const [pdf, coverUrl] = await Promise.all([
    savedBookPdf(book, user.id),
    book.cover_preview_path
      ? supabase.storage
          .from("book-previews")
          .createSignedUrl(book.cover_preview_path, 600)
          .then(({ data: coverData }) => coverData?.signedUrl ?? null)
      : Promise.resolve(null),
  ]);
  if (pdf === "missing") notFound();
  if (pdf === "unavailable") return <BookUnavailable />;

  const title = book.pet_name.trim()
    ? `${possessive(book.pet_name)} story`
    : "Your pet’s story";

  return (
    <PaperPage
      width="wide"
      right={
        <>
          <Link href="/library" className="ott-btn-soft">
            Your books
          </Link>
          <Link href="/create" className="ott-btn-soft">
            Create another book
          </Link>
        </>
      }
    >
      <BookViewAnalytics />

      <section className="ott-card mt-8 overflow-hidden">
        <div className="flex flex-col gap-5 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived private signed URL
              <img
                src={coverUrl}
                alt=""
                className="size-16 rounded-lg object-cover shadow-sm"
              />
            ) : null}
            <div>
              <p className="ott-eyebrow">
                {pdf.watermarked ? "Your private preview" : "Your private book"}
              </p>
              <h1 className="mt-1 text-balance font-display text-3xl font-bold text-ink sm:text-4xl">
                {title}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-faint">
                <LockKeyhole aria-hidden className="size-3.5" />
                Only your signed-in account can open this link
              </p>
              {!pdf.watermarked ? null : (
                <p className="mt-1 text-sm text-ink-faint">
                  This copy carries a preview watermark. Buying the PDF removes it.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {elsewhere ? null : (
              // A route that sends on to the editor: a plain link, never prefetched.
              <a href={`/book/${encodeURIComponent(book.id)}/open`} className="ott-btn">
                <Pencil aria-hidden className="size-4" />
                Edit this book
              </a>
            )}
            <a
              href={pdf.url}
              target="_blank"
              rel="noreferrer"
              className={elsewhere ? "ott-btn" : "ott-btn-soft"}
            >
              Open PDF
              <ExternalLink aria-hidden className="size-4" />
            </a>
          </div>
        </div>
        {elsewhere ? (
          <p role="status" className="border-b border-line bg-butter-wash/60 px-5 py-3 text-sm leading-6 text-ink sm:px-7">
            This book&rsquo;s photos are kept on the device it was made on, so it can only be
            changed and ordered there. Open ourTailTales on that device, sign in, and pick it
            from Your books.
          </p>
        ) : null}

        <div className="bg-blush-wash/60 p-3 sm:p-6">
          <PdfFrame title={title} src={`${pdf.url}#view=FitH`} />
        </div>
      </section>

      {!pdf.watermarked && coverUrl ? (
        <ShareImages coverUrl={coverUrl} petName={book.pet_name} className="mt-8" />
      ) : null}
    </PaperPage>
  );
}

/**
 * The PDF a signed-in owner is shown for a saved book, already signed.
 *
 * The row has been read through the owner's own client, so RLS has already
 * said it is theirs. Its `preview_pdf_path` was written by their browser,
 * though, so it is only believed when it parses as this user's library copy of
 * this book and that object exists: only the server writes there, and only
 * after the draft's secret was shown (see `library-pdf.ts`). Then the draft
 * decides: bought, the clean file; otherwise the watermarked library copy.
 *
 * Books saved before library copies existed point at
 * `<userId>/<bookId>/preview.pdf` in the owner's own folder. Those have no
 * draft to look up, are watermarked by the backfill unless they were bought,
 * and are served as they were, worded as they always were. They are signed by
 * the server so that narrowing what owners may read from their own folder
 * (the covers only) does not lock them out.
 */
async function savedBookPdf(
  book: BookProjectRow,
  userId: string,
): Promise<{ url: string; watermarked: boolean } | "missing" | "unavailable"> {
  const admin = supabaseAdmin();
  const storage = admin.storage.from(PREVIEW_BUCKET);

  const library = parseLibraryPdfPath(book.preview_pdf_path);
  if (!library) {
    if (book.preview_pdf_path !== `${userId}/${book.id}/preview.pdf`) return "missing";
    const { data } = await storage.createSignedUrl(
      book.preview_pdf_path,
      SAVED_BOOK_URL_TTL_SECONDS,
    );
    return data ? { url: data.signedUrl, watermarked: false } : "missing";
  }
  if (library.userId !== userId || library.bookId !== book.id) return "missing";

  const loadDraft = async (): Promise<LibraryDraft | null> => {
    const { data } = await admin
      .from("book_drafts")
      .select("id, pdf_storage_path, clean_pdf_storage_path, digital_purchased_at")
      .eq("id", library.draftId)
      .maybeSingle();
    return (data as LibraryDraft | null) ?? null;
  };
  // Signing fails for an object that is not there, which is the proof. The
  // draft is read alongside it rather than after.
  const [{ data: copy }, loadedDraft] = await Promise.all([
    storage.createSignedUrl(book.preview_pdf_path, SAVED_BOOK_URL_TTL_SECONDS),
    loadDraft().catch(() => null),
  ]);
  if (!copy) return "missing";
  let draft = loadedDraft;
  // Bought with a hardcover whose order page has not been opened since: the
  // same unlock that page would have made.
  if (draft && !draft.digital_purchased_at && draft.clean_pdf_storage_path) {
    if (await unlockFromSettledOrder(draft.id)) draft = (await loadDraft().catch(() => null)) ?? draft;
  }

  const serve = libraryPdfToServe(book.preview_pdf_path, draft);
  if (!serve.clean) return { url: copy.signedUrl, watermarked: true };

  const { data: clean } = await storage.createSignedUrl(serve.path, SAVED_BOOK_URL_TTL_SECONDS);
  // Bought, and the file will not open. Not the watermarked copy, and not a
  // 404: they paid for this.
  return clean ? { url: clean.signedUrl, watermarked: false } : "unavailable";
}

function BookUnavailable() {
  return (
    <PaperPage width="medium">
      <PaperCard className="mt-10 p-8 text-center sm:p-10">
        <h1 className="text-balance font-display text-3xl font-bold text-ink">
          Your book could not be opened just now
        </h1>
        <p className="mx-auto mt-3 max-w-md text-pretty text-base leading-7 text-ink-soft">
          It is yours and it is kept. Try this page again in a minute. If it
          still will not open, write to{" "}
          <a className="font-semibold text-rose underline" href="mailto:hello@ourtailtales.com">
            hello@ourtailtales.com
          </a>{" "}
          and we will send it to you.
        </p>
      </PaperCard>
    </PaperPage>
  );
}

function possessive(name: string): string {
  return /s$/i.test(name.trim()) ? `${name.trim()}’` : `${name.trim()}’s`;
}

function FreeBookPreview({
  draft,
  secret,
  justPurchased,
  held,
  knownEmail,
  pdfCredit,
  shareCover,
}: {
  draft: DraftPreview;
  secret: string;
  justPurchased: boolean;
  /** Paid, and the file could not be released. A person has been told. */
  held: boolean;
  knownEmail: string | null;
  /** What the bought PDF still takes off the hardcover, if anything. */
  pdfCredit: PdfCredit | null;
  /** The saved cover photo, for the share images, once bought. */
  shareCover: string | null;
}) {
  // Stripe redirects the moment it takes the money, which can beat the webhook
  // that actually grants access. Showing the upgrade CTA to someone who has
  // just paid reads as though the payment failed, so this waits it out.
  const settling = justPurchased && !draft.purchased;
  const title = draft.petName
    ? `${possessive(draft.petName)} story`
    : "Your pet’s story";

  // A bought book whose file could not be opened. "This preview has expired"
  // is the wrong thing to tell somebody who has paid for it.
  if (draft.purchased && !draft.pdfUrl) return <BookUnavailable />;

  if (draft.expired || !draft.pdfUrl) {
    return (
      <PaperPage width="medium">
        <PaperCard className="mt-10 p-8 text-center sm:p-10">
          <h1 className="text-balance font-display text-3xl font-bold text-ink">
            This preview has expired
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-base leading-7 text-ink-soft">
            Free previews are kept for 30 days. This one has passed that, so the
            file has been deleted.
          </p>
          <Link
            href="/create"
            className="ott-btn mt-7"
          >
            Make a new book
          </Link>
        </PaperCard>
      </PaperPage>
    );
  }

  return (
    <PaperPage
      width="wide"
      right={
        <Link href="/create" className="ott-btn-soft">
          Create another book
        </Link>
      }
    >
      <BookViewAnalytics />

      {draft.expiresAt && !draft.purchased && !settling ? (
        <p className="mt-6 text-sm leading-6 text-ink-soft">
          We keep this preview link for 30 days.{" "}
          <Link
            href={`/claim/${draft.draftId}?k=${encodeURIComponent(secret)}`}
            className="font-semibold text-rose underline decoration-blush underline-offset-4 hover:text-rose-deep"
          >
            A free account
          </Link>{" "}
          saves your book to your library.
        </p>
      ) : null}

      <section className="ott-card mt-8 overflow-hidden">
        <div className="flex flex-col gap-5 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="ott-eyebrow">
              {draft.purchased ? "Your book" : "Your first pages"}
            </p>
            <h1 className="mt-1 text-balance font-display text-3xl font-bold text-ink sm:text-4xl">
              {title}
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              {draft.chapterCount
                ? `${draft.chapterCount} chapters`
                : "Their life, in chapters."}
            </p>
          </div>
          <a
            href={draft.pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="ott-btn-soft"
          >
            <Download aria-hidden className="size-4" />
            Download PDF
          </a>
        </div>

        <div className="bg-blush-wash/60 p-3 sm:p-6">
          <iframe
            title={title}
            src={`${draft.pdfUrl}#view=FitH`}
            className="h-[72dvh] min-h-[34rem] w-full rounded-xl bg-white shadow-[0_8px_24px_-12px_rgb(59_42_49/0.35)]"
          />
        </div>
      </section>

      {settling && held && (
        <section className="mt-6 rounded-[1.5rem] border border-sage bg-sage-wash p-5 sm:p-7">
          <h2 className="font-display text-xl font-bold text-ink">
            Payment received, thank you
          </h2>
          <p className="mt-1.5 max-w-prose text-base leading-7 text-ink-soft">
            We couldn&rsquo;t unlock your clean copy automatically, and
            we&rsquo;ve been told. We&rsquo;ll sort it out and email you within
            one working day, or refund you in full. You can also write to{" "}
            <a className="font-semibold text-rose underline" href="mailto:hello@ourtailtales.com">
              hello@ourtailtales.com
            </a>
            .
          </p>
        </section>
      )}

      {settling && !held && (
        <section className="mt-6 rounded-[1.5rem] border border-sage bg-sage-wash p-5 sm:p-7">
          <h2 className="font-display text-xl font-bold text-ink">
            Payment received, thank you
          </h2>
          <p className="mt-1.5 max-w-prose text-base leading-7 text-ink-soft">
            Your clean copy is being unlocked now. This page updates by
            itself in a moment and the watermark will be gone.
          </p>
          <AutoRefresh
            fallback={
              <p className="mt-3 max-w-prose text-sm leading-6 text-ink-soft">
                This is taking longer than it should. Your payment is safe:
                reload this page in a few minutes, or write to{" "}
                <a className="font-semibold text-rose underline" href="mailto:hello@ourtailtales.com">
                  hello@ourtailtales.com
                </a>{" "}
                and we will send you your book.
              </p>
            }
          />
        </section>
      )}

      {draft.purchased && shareCover ? (
        <ShareImages coverUrl={shareCover} petName={draft.petName} className="mt-8" />
      ) : null}

      {draft.purchased && pdfCredit ? (
        <HardcoverCredit
          chapterCount={draft.chapterCount ?? BASE_CHAPTERS}
          credit={pdfCredit}
          knownEmail={knownEmail}
        />
      ) : null}

      {!draft.purchased && !settling && (
        <PaperCard className="mt-10 overflow-hidden p-6 sm:p-8">
          <Orn name="posy-wide" className="pointer-events-none absolute -right-14 -top-10 w-36 rotate-[200deg] sm:w-44" />
          <p className="ott-eyebrow">The rest is already written</p>
          <h2 className="mt-1.5 font-display text-2xl font-bold text-ink sm:text-3xl">
            Read the whole book
          </h2>
          <p className="mt-1.5 max-w-prose text-base leading-7 text-ink-soft">
            These are the first pages. The rest is already written. Make your
            free account and every page opens, stays in your library, and
            becomes yours to change.
          </p>
          <Link
            href={`/claim/${draft.draftId}?k=${encodeURIComponent(secret)}`}
            className="ott-btn mt-5"
          >
            Open the whole book
          </Link>

          <div className="mt-6 border-t border-dashed border-line pt-5">
            <p className="max-w-prose text-sm leading-6 text-ink-soft">
              Or go straight to the printed one.
            </p>
            <div className="mt-4">
              <UpgradeActions
                draftId={draft.draftId}
                secret={secret}
                digitalPrice={digitalPriceFor(draft.chapterCount ?? BASE_CHAPTERS)}
                hardcoverPrice={chargedPrice(BASE_CHAPTERS)}
                knownEmail={knownEmail}
              />
            </div>
          </div>
        </PaperCard>
      )}
    </PaperPage>
  );
}


/**
 * The hardcover, offered to somebody who has bought the PDF, with what they
 * paid for the PDF visibly taken off it.
 */
function HardcoverCredit({
  chapterCount,
  credit,
  knownEmail,
}: {
  chapterCount: number;
  credit: PdfCredit;
  knownEmail: string | null;
}) {
  const price = chargedPrice(chapterCount);
  const list = bookPrice(chapterCount);
  const taken = pdfCreditAmount(credit.amount, price);
  return (
    <PaperCard className="mt-10 overflow-hidden p-6 sm:p-8">
      <Orn name="posy-wide" className="pointer-events-none absolute -right-14 -top-10 w-36 rotate-[200deg] sm:w-44" />
      <p className="ott-eyebrow">Your PDF counts toward it</p>
      <h2 className="mt-1.5 font-display text-2xl font-bold text-ink sm:text-3xl">
        Hold it in your hands
      </h2>
      <p className="mt-1.5 max-w-prose text-base leading-7 text-ink-soft">
        Order this book as a hardcover by {creditDeadline(credit.expiresAt)} and
        the {formatUsd(taken)} you paid for the PDF comes off. Same pages, printed
        and bound, 8.5 inches square.
      </p>
      <div className="mt-5 max-w-xl">
        <PdfCreditMath
          hardcover={price}
          credit={taken}
          caption={
            price < list
              ? `Hardcover shown at the ${LAUNCH_SALE.name.toLowerCase()} price, ${LAUNCH_SALE_PERCENT}% off until ${LAUNCH_SALE.lastDayLabel}. Shipping is added at checkout.`
              : "Shipping is added at checkout."
          }
        />
      </div>
      <a href={createPathForEmail(knownEmail)} className="ott-btn mt-6">
        Order the hardcover for {formatUsd(Math.round((price - taken) * 100) / 100)}
      </a>
      <p className="mt-2 text-sm leading-6 text-ink-faint">
        Open it on the device you made the book on. Your photos are kept there.
      </p>
    </PaperCard>
  );
}
