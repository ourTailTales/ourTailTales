# ourTailTales — handoff

**Date:** 2026-09-23 · **Branch:** `feat/book-link-digital-tier-expiry` · **Commit:** `83be8c6` (on top of `ada3e0c`)
**State:** committed locally, **not pushed** — see [Blocked](#blocked-needs-a-human).

Phases 1–5 of `AGENT_GUIDELINES.md` are implemented. Lint, 106 tests and
typecheck pass. `npm run build` has **never been run successfully anywhere** —
see Blocked.

---

## 1. Read this before trusting AGENT_GUIDELINES.md

That document is accurate about intent and wrong about the codebase in three
places. All three cost real time to discover:

| It says | Reality |
|---|---|
| §6 "Resend email infrastructure (already built)", lists 5 files | **None existed.** No `src/lib/email/`, no `resend` dependency. Phase 2 was new construction, not a refactor. |
| Phase 1 "create `/book/[draftId]`" | `src/app/book/[id]/` already existed. Next.js rejects sibling dynamic segments with different slug names — it is a build error. Resolved by making one route serve both. |
| Phase 1 "API route that accepts a base64-encoded PDF" | Would break in production. A full book at preview resolution clears Vercel's 4.5 MB body cap, and base64 adds a third again. The browser now uploads to storage through a signed URL. |

Also: `supabase/migrations/` was **two migrations ahead of the live database**
when this work started. `book_drafts` and the `book-previews` bucket did not
exist. All migrations are now applied (§3).

---

## 2. What was built

### Phase 1 — bank the PDF, serve it from a link
- `src/lib/book/watermark.ts` — diagonal `PREVIEW — ourtailtales.com`, periwinkle
  15%, 36pt, 45°, centred by measuring the string so it works on any trim.
  Applied **server-side**; the renderer's own `watermark` flag is client-controlled
  and therefore not trustworthy.
- `src/app/api/drafts/upload-pdf/route.ts` — `POST` signs an upload, `PUT`
  watermarks what landed and banks both copies.
- **Both a clean and a watermarked PDF are stored at generation time.** Photos
  never leave the browser, so the server can never re-render a book it did not
  receive. Purchase flips a flag; it does not regenerate.
- `src/app/book/[id]/page.tsx` — free preview when `?k=<secret>` resolves a
  draft, otherwise the pre-existing signed-in `book_projects` view.

### Phase 2 — email
- `src/lib/email/{resend,send,templates}.ts`, `src/app/api/email/send-sample/`.
- Senders are fire-and-forget and **no-op without `RESEND_API_KEY`**.
- `send-sample` authenticates with the **draft secret**, not a bare id: the link
  it sends contains that secret, so a route keyed on id alone would let anyone
  who learned a draft id have a working link mailed anywhere.
- Order-confirmation and shipping emails are now wired into the Stripe and Lulu
  webhooks, each guarded against redelivery.

### Phase 3 — $4.99 digital
- `src/app/api/stripe/checkout-digital/` + `checkout.session.completed` in the
  Stripe webhook. Price from `pricing.ts`; access granted **only** by the webhook.
- Handles the window where Stripe redirects before the webhook lands — otherwise
  a paying customer sees the upgrade button again and assumes failure.

### Phase 4 — expiry
- `src/lib/cron/expire-drafts.ts`. **Anonymises rather than deletes**, because
  `orders.draft_id` and `video_assets.draft_id` both FK into `book_drafts`.
  Keeps `pdf_stored_at`/`expires_at` so an expired link still explains itself.
- Checks `orders` explicitly for a hardcover purchase — a hardcover leaves no
  mark on the draft row, which the plan's predicate missed.

### Phase 5 — no code
Video Memories are behind one server-side flag: env `VIDEO_MEMORIES_ENABLED`,
read by `videoMemoriesEnabled()` in `src/lib/video-memory/flag.ts`. Off unless
exactly `"true"`. While off: no Videos tab, no video upload, no landing copy;
`/api/videos/**`, `/api/placements/**` and `/api/orders/freeze` return 404;
`/api/video-memory/config` returns `{ enabled: false }`; cron skips the video
jobs; checkout ignores any placed videos. Server pages pass the flag to
`Funnel`, which provides it to client components (`flag-context.tsx`). All four
secrets are unset: `VIDEO_MEMORY_WRAP_KEY`, `TURBO_PAYMENT_KEY`, `ARWEAVE_JWK`,
`ARWEAVE_PLAYER_TX`. `encrypt.ts` needs exactly 32 bytes of hex and its own
comment warns that losing the key after archival but before QR printing strands
videos permanently. **Generate it once and back it up.**

### Beyond the plan
- **Cron consolidation.** Hobby allows 2 cron entries; there were 5.
  `src/app/api/cron/daily/` runs every job in one invocation to a 45s budget
  (60s `maxDuration`), isolating failures and skipping the Video Memory jobs
  while the flag is off or their keys are unset. Individual routes still work for manual runs.
- **Analytics leak fixed.** PostHog captures `$current_url` verbatim, so
  `/book/<id>?k=<secret>` was shipping the key to every paid book into analytics.
  `src/lib/analytics-redact.ts` + `sanitize_properties`.
- **Stripe key-mode guard** (`src/lib/stripe.ts`). Live key outside production
  throws; test key in production warns; mismatched secret/publishable pair throws.
  Environment comes from `VERCEL_ENV` only — `NODE_ENV` is deliberately ignored
  because `next build && next start` sets it to `production` on a laptop.
- **`useIsAuthenticated` implemented.** It returned a hardcoded `false`, so every
  signed-in customer saw the signed-out CTA on the landing page.

---

## 3. Infrastructure state

**Supabase** (`alxobaxblbzmchrvvbbz`) — all migrations applied and verified.
`book_drafts` has all 12 columns; partial expiry index present; `book-previews`
bucket private, 50 MB.

**RLS.** Adding policies would have *weakened* things — RLS with no policies is
deny-all. The real hole was underneath: every table granted full CRUD **including
TRUNCATE** to `anon` and `authenticated`, leaving RLS as the only barrier.
`20260923071500_lock_down_api_grants.sql` revokes those grants on all seven
server-only tables. `book_projects` keeps the four verbs its policies cover.
Verified by assuming the roles: `anon`/`authenticated` get `insufficient_privilege`,
`service_role` still reads.

**Stripe.** Test-mode webhook exists on `our-tail-tales.vercel.app/api/stripe/webhook`
(`checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed`).
**No live-mode webhook exists** — creating it was blocked.

**Resend.** Send-only key issued, set in `.env.local` and Vercel. **No verified
domain**, so `EMAIL_FROM` stays on `onboarding@resend.dev`, which delivers only
to the account owner. A test send reported `delivered` but had not appeared in
the inbox within ~5 minutes; the same sender has landed there before, so likely
delay rather than block. **Unresolved — re-check.**

**Vercel.** `NEXT_PUBLIC_SITE_URL` and `RESEND_API_KEY` set; `STRIPE_WEBHOOK_SECRET`
holds the test-mode secret on production+preview.

---

### Added 3 October 2026 (audit fixes)

- **Migration `20261003090000_order_quantity.sql`** adds `orders.quantity`
  (1 to 5, default 1). Apply it before deploying: the code selects the column
  with no fallback. It was added directly to the shared database on 3 October,
  so it is live there but is not in Supabase's recorded migration list.
- **Extra copies.** One order can carry up to five copies of a book. The first
  is full price, each further one is `EXTRA_COPY_DISCOUNT` off
  (`src/lib/pricing.ts`). `book_price` stays the price of one copy.
- **Operator routes**, both `Authorization: Bearer $CRON_SECRET`:
  - `POST /api/admin/orders/<id>/resubmit` sends a paid order that is held with
    no print job to the printer. It checks Stripe first and refuses a refunded
    or disputed payment or a wrong amount (`?force=amount` skips the amount
    check only).
  - `POST /api/admin/orders/<id>/release` puts a held order that already has a
    print job back to `submitted`.
- **`GET /api/orders/payable`** (order token) is what the Pay button asks
  before charging.
- **Env:** `OPS_ALERT_EMAIL` (where stuck paid orders are emailed),
  `VIDEO_MEMORIES_ENABLED` (off unless `true`), optional `ORDER_TOKEN_SECRET`.
- The order page needs `?t=<token>`. Every link we send carries it.

## 4. Blocked — needs a human

1. **Push.** `git push -u origin feat/book-link-digital-tier-expiry` — the agent
   sandbox has no GitHub credentials.
2. **`npm run build` never verified.** The sandbox cannot reach
   `fonts.googleapis.com` (proxy 403) and `layout.tsx` loads five Google fonts.
   **Every build error seen was that and only that.** Vercel will be the first
   real build.
3. **Deployment Protection (SSO) is ON**, `all_except_custom_domains`. Stripe and
   Lulu webhooks cannot authenticate through it, and customers hit a login wall.
   **This breaks the existing hardcover flow too, not just the new work.**
4. **Stripe keys.** `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
   are empty in `.env.local` and Vercel. Reading them was blocked as credential
   materialization. Needs: test pair on Preview+Development, live pair on
   Production, plus a live webhook and its secret on Production.
5. **Roll the live Stripe secret key** — it was pasted into a chat transcript.
6. **UI review never done.** §13 requires inspection at mobile and desktop widths.
   Nothing new has been seen in a browser.

---

## 5. Known gaps not caused by this work

- **`saveBookProject` (`src/lib/books/cloud.ts`) is called from nowhere.** The
  whole "save your book to your account" feature — `book_projects`, the auth-gated
  viewer, its RLS policies, the user-scoped storage policies — exists to serve a
  function nothing invokes. Left in place deliberately; it is half-built, not dead.
- `EmailSampleModal` now downloads the 5-page sample **and** emails a link to the
  full book. Faithful to §3, but the two artifacts differ. Possibly worth
  simplifying to just the link.
- The Stripe success URL and `metadata.draftSecret` put the draft secret in
  Stripe's records. Necessary for the redirect to land on a readable book; a
  one-time exchange token would avoid it.
- Watermark at 15% opacity was only judged over white. **Check it over a
  full-bleed photo** — it may be too faint.

---

## 6. Conventions worth keeping

- Read `AGENTS.md`. Next.js 16 — consult `node_modules/next/dist/docs/`.
- Draft-authenticated routes use `x-draft-id` + `Authorization: Bearer <secret>`
  via `resolveDraft()`.
- Storage paths: `drafts/<id>/{clean,preview}.pdf`. The literal `drafts/` prefix
  can never match a uuid, so the `book-previews` RLS policies make these
  unreachable by any end user — service role only, by design.
- Cron jobs live in `src/lib/cron/`; routes are thin wrappers. Add new jobs to the
  `JOBS` array in `src/app/api/cron/daily/route.ts`, not to `vercel.ts`.
- Secrets never leave the server. The environment selects keys; code only
  verifies the selection.

## Changes of 6 October 2026 (uncommitted at the time of writing)

- **US sales tax.** `src/lib/order/tax.ts` asks Stripe Tax for the tax on a hardcover (books and shipping, delivery address) when the payment is set up, stores it on the order (`tax_price`, `tax_calculation_id`) and adds it to the charge through `expectedOrderAmount`. The payment webhook records the tax transaction (`tax_transaction_id`) and a full refund reverses it. The PDF checkout uses Stripe Checkout's automatic tax. All of it is off unless `STRIPE_TAX_ENABLED=true`, and Stripe adds tax only for states with a registration in the Stripe dashboard. If Stripe Tax cannot answer, the sale goes ahead untaxed and an alert is sent. Apply `supabase/migrations/20261006090000_order_sales_tax.sql` before deploying.
- **Print file check.** After payment, the frozen interior is counted (`src/lib/order/print-file-check.ts`). More pages than the order paid for, or an unreadable file, holds the order for review with an alert. The operator's resubmit route prints it once it has been looked at.
- **Bought PDFs are not overwritten.** `PUT /api/drafts/upload-pdf` refuses a save onto a paid draft unless it is the same pet's book and no longer than the one paid for (`mayRebankPurchasedDraft`). The browser then starts a new draft for the new book.
- **robots.txt and sitemap.xml** are generated by `src/app/robots.ts` and `src/app/sitemap.ts`.
- **Stripe webhook events.** The endpoint must subscribe to five events: `checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`, `charge.dispute.created`.

## Changes of 6 October 2026, second pass (cleanup, security, speed, flow)

- **Payment safety.** The payment webhook prices the order from the row its claim returns, and compares a digest of the address, delivery speed and copies (`src/lib/order/shipping-fingerprint.ts`, stored in the PaymentIntent metadata with the amount) against the delivery details before printing. `/api/stripe/payment-intent` is rate limited per order and refuses to touch a payment that has already succeeded. The resubmit route counts the print file (`?force=pages` to override) and records sales tax. PDF checkout is cards only and releases the file only if the book is no longer than the one paid for. `/api/order-assets` cannot re-point a paid order. The nightly cleanup removes all four of an order's files by name.
- **Speed.** The PDF library and font engine are loaded on demand (`loadSamplePdf`, `loadClaim`, `loadPrepare` in `Funnel.tsx`; `customCover.ts`; `ClaimAndBuyDigital.tsx`). `/create` and `/create/finish` are static behind a Suspense boundary. The two book-only fonts are not preloaded.
- **Flow.** The address given inside the editor is put in the URL so a reload restores the book. Starting over asks first. Both dialogs have a Close button; the email dialog sends from a button. The address step is a form. Transport errors are replaced by plain sentences (`src/lib/customer-message.ts`). Size cards show the price.
- **Removed.** `BackCoverArt`, `src/lib/book/preview-model.ts` and its test, six unused images in `public/marketing` (about 5.4 MB).

## Changes of 6 October 2026, third pass

- **Local drafts.** Photographs are stored once each in a `photos` object store (IndexedDB layout 2, `src/lib/drafts/local.ts`), keyed by draft and photo. The draft record holds only metadata, so an autosave no longer rewrites the album. Records written before this still carry their files, are read as they are, and are moved across by their next save.
- **Library.** `/library` lists the signed-in account's saved books, with sign-out. Linked from the landing header, the footer and the saved-book page.
- **Spend ceilings.** Daily limits across all callers for story, profile and sample-email calls (`storyDaily`, `profileDaily`, `sampleDaily` in `src/lib/rate-limit`), which refuse if the limiter is unreachable. A book's sample email only ever goes to the first address it was sent to. Upload-link signing is rate limited per draft.
- **Cleanup.** `src/lib/cron/reap-uploads.ts` removes abandoned staging uploads and the clean copy of an abandoned checkout. It runs in the daily job.
- **CSP.** `next.config.ts` now sets a full Content-Security-Policy. If something third-party stops loading after a deploy, this is the first place to look.
- **Payments.** Link is hidden in the card form (`wallets.link: "never"`). A partial refund adjusts the recorded sales tax.
- **Editor.** `Funnel` selects only the store fields it renders from; filmstrip thumbnails are memoised. The upload step says how many photographs were set aside and why. The delivery step has a "Try again" after a failed quote.
- **Tests.** The five page-layout tests were rewritten for the "company for a page of one, two at most" rule introduced in `ca76d59`. All tests pass.

## Changes of 26 October 2026 (audit fixes)

A full audit of create → preview → PDF → hardcover found the issues below; all are fixed in code on `claude/relaxed-cray-4d01xs` (three commits). 815 tests, lint, typecheck and `next build` pass; every migration was applied to a fresh Postgres 16.

- **Printed cover.** The spine title printed on the back cover and the front design was laid out on trim + bleed + wrap (name on the bottom trim, off centre). Every panel now comes from `coverPanels()` in `src/lib/book/coverGeometry.ts`. Helvetica was never embedded: the book's sans is now Arimo (metrically identical to Helvetica, OFL) and the "Inter" cover option embeds Inter. Emoji and characters a font cannot draw are filtered, and the editor warns about them. `prepareOrder` renders and checks everything before creating the order and throws `PrintFileProblem` for missing photos or non-embedded fonts.
- **Payments that never reached us.** Fulfilment and the PDF grant moved to `src/lib/order/fulfill-payment.ts` and `src/lib/drafts/grant-digital.ts`. A missed webhook is now recovered by the book page (from the Checkout `session_id` it returns with) and by the reconcile, which sweeps succeeded PaymentIntents on unpaid orders and paid Checkout sessions. A second cron entry runs the reconcile at 15:00 UTC.
- **Money vs. files.** Cleanup cancels an abandoned checkout's PaymentIntent and closes the order (`EXPIRED_CHECKOUT_REASON`) before deleting files; `payable` refuses an order without print files; PDF checkouts expire inside the draft's lifetime; the grant requires the clean file; a second payment for an already-bought PDF is refunded automatically.
- **Refunds and printing.** Submission re-checks `status = 'paid'` just before creating the job and records it only against a paid order (cancelling the job at Lulu otherwise). A refund after submission cancels the Lulu job when Lulu still allows it.
- **Mode guard.** Test Stripe keys with `LULU_ENV=production` now close hardcover checkout (`ALLOW_TEST_PAYMENTS_TO_PRINT=true` for a deliberate test); `rk_live_` counts as live.
- **Lulu** (checked against Lulu's published OpenAPI spec, `api.lulu.com/api-docs/openapi-specs/openapi_public.yml`): tracking is read from line items; the lost-job lookup uses `?search=` (`external_id` is not a list filter); `ERROR`/`PRODUCTION_READY` are mapped; Lulu-side rejections, errors and cancellations hold the order; long `UNPAID` jobs alert. The dotted `pod_package_id` is Lulu's current format (non-dotted support ends 1 February 2027). New operator route: `POST /api/admin/orders/<id>/reprint` (`?damaged=1` for a replacement copy).
- **Addresses.** One server-side schema (`src/lib/order/address-rules.ts`) with Lulu's label limits (name 35, street/city 30), state and ZIP; PO boxes get mail only; a missing shipping cost is refused rather than charged as $0; shipping is not taxed twice under Stripe Tax.
- **Email and alerts.** Resend's returned errors are checked; undelivered order/PDF/shipped emails alert; production on `resend.dev` logs loudly; `OPS_ALERT_WEBHOOK_URL` adds a second alert channel. The "Email me my book" dialog only says sent when it was.
- **Creation flow.** The chapter count (and price) no longer changes when photos are added after the size is chosen; failed chapters are shown to everyone with a retry, retried once automatically, and a book with no words is never emailed; Stop stops; local drafts are keyed per book (migrated in place), so a second book under one email no longer overwrites the first; unreadable photos (HEIC in Chrome, etc.) are explained; two tabs no longer delete each other's photos; missing/soft photos are reported before checkout.
- **Abuse and privacy.** Daily AI ceilings count only valid requests; IPv6 is limited per /64; payment setup is limited per caller; the sample email's one-inbox rule is atomic. Analytics redaction walks arrays and covers `token=`; Vercel Analytics URLs are redacted.
- **Migrations.** `20260924071339` no longer fails on a fresh database. New: `20261026090000_order_reconcile_rotation.sql` (optional; the reconcile falls back without it).

### Needs a human (not code)

Checked on 26 October 2026 through the Vercel and Resend APIs:

- **Already done.** `ourtailtales.com` is verified in Resend and `EMAIL_FROM` is `ourTailTales <hello@ourtailtales.com>` in every environment, so the §3 note about `onboarding@resend.dev` is out of date. `OPS_ALERT_EMAIL` is set. A live Stripe webhook (`ourtailtales-production`, `https://www.ourtailtales.com/api/stripe/webhook`) exists and its secret is in Production. Deployment Protection is "all except custom domains", so `www.ourtailtales.com` and its webhooks are not behind it.
Checked again on 31 October 2026 (Stripe CLI, Supabase CLI and dashboard, Vercel, the Lulu production API, the Cloudflare dashboard):

- **Done since.**
  - Stripe: the live webhook `we_1UIoaaIQwhimE35p3pZj04F2` is enabled and subscribes to exactly the five events (`checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`, `charge.dispute.created`). The old test-mode endpoint on `our-tail-tales.vercel.app` (`we_1UIkuwIQwhimE35pzNJrIirj`) is deleted, so Preview's `STRIPE_WEBHOOK_SECRET` names an endpoint that no longer exists and Preview gets no Stripe test webhooks.
  - Supabase: `20261026090000_order_reconcile_rotation.sql` is applied (`orders_open_reconcile_idx` exists and the reconcile uses it). The upload limit was **not** raised and does not need to be: the org is on Free (50 MB cap), print PDFs go to R2 because the four `R2_*` variables are set in every environment, and draft previews are capped at 50 MB.
  - R2: bucket `ourtailtales-print` has the default multipart-abort lifecycle rule (7 days), enabled.
  - Lulu: production API credentials work. Webhook `e683d15f-3336-4e8d-8435-34a83f9ffcdf` (`PRINT_JOB_STATUS_CHANGED` → `https://www.ourtailtales.com/api/lulu/webhook`) is registered and active. A Lulu test submission on 31 October was answered 200 by the site, so the signature checked out and Production's `LULU_CLIENT_SECRET` matches the account.
  - `ORDER_TOKEN_SECRET` is set (random, Secret type) on Production and Preview, not Development (local work falls back to the service-role key). It takes effect on the next deploy. Changing it breaks the links of orders still mid-checkout.
  - The test orders `0128c609…` and `37c857ab…` are `canceled`.
- **Still to do:**
  1. Vercel: the team is still on Hobby, which is non-commercial. Move to Pro, then make the second cron in `vercel.ts` hourly.
  2. Lulu: keep a card on file. `LULU_ENV` must be `production` in Production alongside the live Stripe keys, or hardcover checkout stays closed by design. Neither was checked on 31 October (`LULU_ENV` is a Secret and cannot be read back).
  3. Place one real live-mode hardcover order end to end (pay, print job created, webhook updates the order) before announcing. No production print job had ever been created as of 31 October.
  4. Optional: `OPS_ALERT_WEBHOOK_URL` (Slack/Discord incoming webhook) as a second alert channel.
  5. Order physical proofs of a 5- and a 12-chapter book in each theme before launch (at least Garden Party, Seaside Summer and Cozy Woodland: their patterned papers and light florals are the colours most likely to shift in print).

## Changes of 26 October 2026, redesign (scrapbook themes and a three-tap flow)

The brief: mostly women buyers, who want something cute, flowery and closer to a scrapbook than a photo book, and who should be able to buy while they are still delighted with what they made. `docs/BRAND_GUIDELINES.md` is rewritten to match.

- **Site skin.** Cream paper, florals, a warm rose (`#B83F62`) for actions, plum-brown ink. The old Tailwind names (`periwinkle`…) hold the new values, so existing screens changed at once; new code uses `rose`, `blush`, `sage`… `src/lib/brand.ts` matches. The landing page is rebuilt around real book renders.
- **Book themes** (`src/lib/book/design/theme.ts`, `themes/`, `ornaments/`): Garden Party (default), Seaside Summer, Cozy Woodland, Clean Classic, Clean Bold. `resolveTheme` = chosen `themeId`, else the old `designId`, else `suggestTheme` (chapter scenes from the AI, place names, the pet's personality). All artwork is our own vector drawing; fonts are OFL and embedded only when used. Screen and print stay within ~5/255.
- **The AI now also returns** the pet's vibe (personality, energy), the best cover photo and each chapter's scene.
- **Pricing.** The PDF is a flat `DIGITAL_PRICE` ($14.99) whatever the length; more chapters are offered as an add-on on the buy sheet (`lengthUpgrades`).
- **Flow.** Landing → start card (name, dog/cat, photos) → the book assembles live (the email is asked here, "in case you step away") → the reveal → the buy sheet. Three taps from the landing page to a price. The password wall stays, written as an invitation. In the editor you tap the page itself to change a photo or words.
- **Known limits.** The woodland "elevation" line says "up we go!" rather than a height (we have no elevation data). (The cover styles were redesigned on 27 October; see below.)
- **Owner action.** No new environment variables or migrations. Proof each theme in print (item 6 above).

## Changes of 26 October 2026, evening (15 themes, story text, full editing)

- **15 themes.** Garden Party, Wildflower Meadow, Cozy Winter, Forget-Me-Not (memorial), Sweet Dreams, Sweet Treats, Seaside Summer, Lake Days, Tropical Getaway, Cozy Woodland, Cafe in the City, Desert Bloom, Road Trip, Clean Classic, Clean Bold. Themes are data (`src/lib/book/design/designs/registry.ts`); a new one is a registration plus its id in `ThemeId` and a card in `THEME_OPTIONS`. Consecutive pages never repeat a layout of stickers or background (tested); photos are framed to their own shape.
- **Theme choice.** `openingTheme` picks once, before the cover shows, and the book keeps it; the picker may offer a better fit afterwards (`themeOffer`), never switching by itself. Road Trip opens only for short multi-place trips (`TRIP_DAYS` in `theme.ts`).
- **Story text.** Every page photo is shown to the model (256px), so captions describe what is on the page. Chapters are written with an outline of the whole book; titles never repeat; the guard trims season-cycling and stock filler and re-asks only when the book would print something broken. The AI also writes the closing line. Cost about $0.06 per 12-chapter book on Flash-Lite. The AI's theme list follows `THEME_IDS` (`src/lib/ai/themes.ts`).
- **Dates.** File modified dates order photos but are never printed or sent to the model (`src/lib/photo/dates.ts`); undated chapters print no date.
- **Editing.** Every element on every page can be moved, resized, rotated, restyled or removed, stickers added, photos reframed; closing line, back cover, chapter and page order are editable. Edits are a layer over the theme's design (`src/lib/book/design/overrides.ts`), so screen and print match and new themes get editing for free. Text and photos are held inside the print safe area; overlaps are flagged in the pre-order check.
- **Generation screen.** Shows the real book appearing in its theme, a checklist of what was learned from the album, a trail of places, and honest time left.
- **Owner action.** Proof a book in a few of the new themes too (Road Trip's fine pinstripes and Cozy Winter's knit papers are the most likely to shift in print).

## Changes of 27 October 2026 (cover styles redesigned)

- **Six cover styles, every one in every theme** (`src/lib/book/coverLayouts.ts`, `src/lib/book/design/covers/`): Classic, Snapshot, Full photo, Collage, Portrait, Monogram. The style is the composition; the theme dresses it (`CoverDressing` in each theme file: its ground, wreath, topper, label cut and portrait frame). Clean Classic and Clean Bold have their own minimal versions of all six. The back cover and spine follow the front's style.
- **One renderer.** The old editor-style covers (`CoverLayoutChrome`, `LayoutThumbnail`, `NamePositionPicker`, the cover-name, scrim and plate code in `cover-pdf.ts`, `gradient-png.ts`) are gone: screen and print both draw the design, so the edit layer works on every cover. An edge-to-edge photograph (`Print.edgeToEdge`) is mirrored into the bleed and board wrap in the print file only.
- **Old drafts.** `coverStyleOf` reads minimal and editorial as Full photo, keepsake as Monogram; `coverLetteringOf` turns an old Caveat choice into the theme's script and the other fonts into its display face (only where the old setting ever showed). The old anchor, size, bold and underline are dropped (`migrateCoverMeta`, applied when a local book is restored).
- **Controls.** The cover panel has the name, the style picker (each style drawn on this book), Script/Display lettering when the theme has two faces, colours and the photo. The name is moved and restyled on the cover itself. Picking a style keeps only the owner's words in the cover's edits.
- **Owner action.** None. Proof a Full photo cover in print: its band and the mirrored wrap are new to the printer.
