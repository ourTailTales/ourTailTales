import { z } from "zod";

import { draftSecretFromRequest } from "@/lib/drafts/token";
import { resolveDraft } from "@/lib/drafts/resolve";
import { claimUrl, draftPdfPath } from "@/lib/drafts/storage";
import { routeError } from "@/lib/env";
import { sendTeaserEmail } from "@/lib/email/send";
import { MAX_CHAPTERS } from "@/lib/pricing";
import { GLOBAL_SUBJECT, LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { PREVIEW_BUCKET, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Emails the customer their first ten pages, with the PDF attached, plus the
 * link that opens the rest.
 *
 * Authenticated with the draft credentials rather than a bare draft id: the
 * link it sends carries the draft secret, so whoever asks for this mail has to
 * already hold that secret. Otherwise anyone who learned a draft id could have
 * a working link posted to an address of their choosing.
 *
 * The bytes are read from storage rather than accepted from the request. The
 * teaser is banked the moment the book is written, and a route handler's body
 * cap is below what a ten-page photo book weighs anyway.
 *
 * Rate limited twice over, because holding a draft is a low bar: anyone can
 * make one. Once against the caller's address, which bounds how many drafts
 * one machine can spin up and mail from, and once against the draft itself,
 * which bounds how many addresses a single book can be posted to. Without the
 * second, one draft plus a list of addresses is an open relay running from our
 * own verified sending domain.
 */

const requestSchema = z.object({
  email: z.email().max(200),
  petName: z.string().max(80).optional().default(""),
  // Bounded by the largest book we sell, not by a round number. These two
  // are rendered straight into the email copy.
  hiddenChapters: z.number().int().min(0).max(MAX_CHAPTERS).optional().default(0),
  hiddenPages: z.number().int().min(0).max(MAX_CHAPTERS * 10).optional().default(0),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const draft = await resolveDraft(request);
    const secret = draftSecretFromRequest(request);
    if (!draft || !secret) {
      return Response.json({ error: "Unknown draft." }, { status: 401 });
    }

    const perCaller = await enforceRateLimit(request, LIMITS.sample);
    if (perCaller) return perCaller;

    const perDraft = await enforceRateLimit(
      request,
      LIMITS.sample,
      `draft:${draft.id}`,
    );
    if (perDraft) return perDraft;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "That email address doesn't look right." },
        { status: 400 },
      );
    }

    const supabase = supabaseAdmin();
    const { data: row } = await supabase
      .from("book_drafts")
      .select("pdf_stored_at, pet_name, lead_email")
      .eq("id", draft.id)
      .maybeSingle();

    // Only send once there is something to attach. Mailing an empty welcome
    // is worse than not mailing at all.
    if (!row?.pdf_stored_at) {
      return Response.json(
        {
          error: "Your book is still being prepared. Please try again shortly.",
          code: "pdf_not_ready",
        },
        { status: 409 },
      );
    }

    // One book, one inbox. Once a book has been mailed, it is only ever
    // mailed to that address again. Left open, anybody holding a draft could
    // have our verified domain send an attachment of their choosing to any
    // address they liked, five times every ten minutes.
    const recipient = parsed.data.email.trim().toLowerCase();
    const sentTo = (row.lead_email ?? "").trim().toLowerCase();
    if (sentTo && sentTo !== recipient) {
      return Response.json(
        {
          error:
            "This book has already been emailed to a different address. Make your free account to open it, or write to hello@ourtailtales.com and we will help.",
        },
        { status: 409 },
      );
    }

    const ceiling = await enforceRateLimit(
      request,
      LIMITS.sampleDaily,
      GLOBAL_SUBJECT,
      { failClosed: true },
    );
    if (ceiling) return ceiling;

    const { data: file, error: downloadError } = await supabase.storage
      .from(PREVIEW_BUCKET)
      .download(draftPdfPath(draft.id, "teaser"));

    if (downloadError || !file) {
      return Response.json(
        {
          error: "Your book is still being prepared. Please try again shortly.",
          code: "pdf_not_ready",
        },
        { status: 409 },
      );
    }

    // The address is claimed before anything is sent, and only if the draft
    // has none. Checking first and saving after a successful send let a
    // burst of parallel requests each pass the check and mail five different
    // addresses before any of them had saved one.
    let claimedHere = false;
    if (!sentTo) {
      const { data: claimedRows, error: claimError } = await supabase
        .from("book_drafts")
        .update({ lead_email: recipient })
        .eq("id", draft.id)
        .is("lead_email", null)
        .select("id");
      if (claimError) throw new Error(claimError.message);
      claimedHere = Boolean(claimedRows && claimedRows.length > 0);
      if (!claimedHere) {
        const { data: now } = await supabase
          .from("book_drafts")
          .select("lead_email")
          .eq("id", draft.id)
          .maybeSingle();
        if ((now?.lead_email ?? "").trim().toLowerCase() !== recipient) {
          return Response.json(
            {
              error:
                "This book has already been emailed to a different address. Make your free account to open it, or write to hello@ourtailtales.com and we will help.",
            },
            { status: 409 },
          );
        }
      }
    }

    const petName = parsed.data.petName || (row.pet_name ?? "");
    const result = await sendTeaserEmail({
      to: parsed.data.email,
      petName,
      claimUrl: claimUrl(draft.id, secret),
      hiddenChapters: parsed.data.hiddenChapters,
      hiddenPages: parsed.data.hiddenPages,
      pdf: new Uint8Array(await file.arrayBuffer()),
      fileName: `ourtailtales-${slug(petName)}-first-pages.pdf`,
    });

    // A send that failed gives the address back, so a typo can be corrected
    // and sent again rather than locking the book to an inbox that never
    // received it.
    if (!result.sent && claimedHere) {
      await supabase
        .from("book_drafts")
        .update({ lead_email: null })
        .eq("id", draft.id)
        .eq("lead_email", recipient)
        .then(
          () => undefined,
          () => undefined,
        );
    }

    // Whether it went, and only a coarse reason: Resend's own error text is
    // for our logs, not for the page.
    return Response.json({
      sent: result.sent,
      ...(result.sent
        ? {}
        : { reason: result.reason === "not_configured" ? "not_configured" : "send_failed" }),
    });
  } catch (error) {
    return routeError(error, "That email could not be sent.");
  }
}

function slug(petName: string): string {
  return (
    petName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "pet"
  );
}
