/**
 * Watermarks the clean PDFs that saved books used to store in their owner's
 * own folder.
 *
 * Until library copies were made on the server, saving a book to an account
 * uploaded the whole clean book from the browser to
 * `book-previews/<userId>/<bookId>/preview.pdf`, and the book page served it
 * to any free account. This stamps the preview watermark onto each of those
 * files, in place, unless the book looks bought.
 *
 * Dry run unless `--apply` is passed. Idempotent: a file whose every page is
 * already watermarked is left alone, and books saved the new way (under
 * `library/`) are never touched.
 *
 * "Looks bought": those old rows recorded no link to the draft they came from,
 * so the only way to find one is a draft whose lead email is the owner's
 * address and whose pet name matches. If any such draft has been bought (the
 * PDF, or a hardcover with a paid order) the file is skipped and listed, and
 * left to a person: watermarking a buyer's copy is worse than leaving one free
 * copy clean.
 *
 *   npx vite-node --config vitest.config.ts scripts/backfill-library-watermarks.ts
 *   ... -- --user <uuid> --book <uuid>       limit to one user and/or book
 *   ... -- --apply                           actually write
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example
 * with `node --env-file=.env.local`, or exported in the shell).
 */
import { createClient } from "@supabase/supabase-js";

import { pagesWithoutWatermark, watermarkPdf } from "@/lib/book/watermark";
import { parseLibraryPdfPath } from "@/lib/books/library-pdf";

const BUCKET = "book-previews";
const PAID_ORDER = new Set(["paid", "submitted", "production", "shipped", "delivered", "needs_review"]);

function flag(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? null) : null;
}

const apply = process.argv.includes("--apply");
const onlyUser = flag("--user");
const onlyBook = flag("--book");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}
const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const storage = supabase.storage.from(BUCKET);

/**
 * The file as stored now, not as cached. These were uploaded with an hour of
 * cache, and `storage.download` handed back the clean original for a file that
 * had just been stamped, which would make a re-run stamp it a second time.
 */
async function downloadFresh(path: string): Promise<Uint8Array | null> {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `${url}/storage/v1/object/authenticated/${BUCKET}/${encoded}?fresh=${Date.now()}`,
    { headers: { Authorization: `Bearer ${key}`, apikey: key! }, cache: "no-store" },
  );
  if (!response.ok) return null;
  return new Uint8Array(await response.arrayBuffer());
}

type Row = { id: string; user_id: string; pet_name: string; preview_pdf_path: string };

async function looksBought(row: Row, emails: Map<string, string | null>): Promise<string | null> {
  if (!emails.has(row.user_id)) {
    const { data } = await supabase.auth.admin.getUserById(row.user_id);
    emails.set(row.user_id, data.user?.email ?? null);
  }
  const email = emails.get(row.user_id);
  if (!email) return null;

  const { data: drafts, error } = await supabase
    .from("book_drafts")
    .select("id, pet_name, digital_purchased_at")
    .ilike("lead_email", email);
  if (error) throw new Error(error.message);
  const name = row.pet_name.trim().toLowerCase();
  const matching = (drafts ?? []).filter(
    (draft) => (draft.pet_name ?? "").trim().toLowerCase() === name,
  );
  const bought = matching.find((draft) => draft.digital_purchased_at);
  if (bought) return `draft ${bought.id} bought`;
  if (matching.length === 0) return null;

  const { data: orders, error: orderError } = await supabase
    .from("orders")
    .select("id, draft_id, status")
    .in("draft_id", matching.map((draft) => draft.id));
  if (orderError) throw new Error(orderError.message);
  const paid = (orders ?? []).find((order) => PAID_ORDER.has(order.status));
  return paid ? `order ${paid.id} (${paid.status}) for draft ${paid.draft_id}` : null;
}

async function main(): Promise<void> {
  let query = supabase
    .from("book_projects")
    .select("id, user_id, pet_name, preview_pdf_path")
    .order("created_at", { ascending: true });
  if (onlyUser) query = query.eq("user_id", onlyUser);
  if (onlyBook) query = query.eq("id", onlyBook);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];

  const emails = new Map<string, string | null>();
  const counts = { rows: rows.length, newScheme: 0, alreadyMarked: 0, bought: 0, missing: 0, toWatermark: 0, watermarked: 0 };
  console.log(`${apply ? "APPLY" : "DRY RUN"}: ${rows.length} saved book(s)`);

  for (const row of rows) {
    const label = `${row.id} (user ${row.user_id}, ${JSON.stringify(row.pet_name)})`;
    if (parseLibraryPdfPath(row.preview_pdf_path)) {
      counts.newScheme += 1;
      continue;
    }

    const bytes = await downloadFresh(row.preview_pdf_path);
    if (!bytes) {
      counts.missing += 1;
      console.log(`  missing   ${label}: ${row.preview_pdf_path}`);
      continue;
    }
    const before = await pagesWithoutWatermark(bytes);
    if (before.unmarked.length === 0) {
      counts.alreadyMarked += 1;
      console.log(`  marked    ${label}: all ${before.pages} pages already watermarked`);
      continue;
    }

    const bought = await looksBought(row, emails);
    if (bought) {
      counts.bought += 1;
      console.log(`  SKIP      ${label}: looks bought (${bought}), left clean for review`);
      continue;
    }

    counts.toWatermark += 1;
    console.log(
      `  ${apply ? "stamping" : "would stamp"} ${label}: ${before.unmarked.length}/${before.pages} pages unmarked`,
    );
    if (!apply) continue;

    const stamped = await watermarkPdf(bytes);
    const check = await pagesWithoutWatermark(stamped);
    if (check.unmarked.length > 0 || check.pages !== before.pages) {
      throw new Error(`Stamping ${row.id} did not mark every page; nothing written for it.`);
    }
    const { error: uploadError } = await storage.upload(row.preview_pdf_path, stamped, {
      upsert: true,
      contentType: "application/pdf",
      cacheControl: "60",
    });
    if (uploadError) throw new Error(`${row.id}: ${uploadError.message}`);
    counts.watermarked += 1;
  }

  console.log(JSON.stringify(counts));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
