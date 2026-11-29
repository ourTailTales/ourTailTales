"use client";

import { AlertTriangle, ArrowLeft, BookHeart, BookOpen, FileHeart, Gift, Loader2, LockKeyhole, Plus, RefreshCcw } from "lucide-react";
import { useMemo, useState } from "react";

import { ClaimAndBuyDigital } from "@/components/ClaimAndBuyDigital";
import { PdfCreditMath, creditDeadline } from "@/components/checkout/PdfCreditMath";
import { Blossom, Sprig } from "@/components/create/Florals";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { ThemePicker } from "@/components/studio/ThemePicker";
import { track } from "@/lib/analytics";
import { unwrittenChapters } from "@/lib/book/unwritten";
import { orderSummary } from "@/lib/order/summary";
import { usePdfCredit } from "@/lib/order/use-pdf-credit";
import {
  DIGITAL_PRICE,
  EXTRA_COPY_DISCOUNT,
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  PDF_CREDIT_DAYS,
  extraCopyPrice,
  formatUsd,
  lengthUpgrades,
  maxSupportedChapters,
  pdfCreditAmount,
} from "@/lib/pricing";
import { selectablePhotos } from "@/lib/photo/dedupe";
import { placedMemoriesReadyForCheckout } from "@/lib/video-memory/checkout-ready";
import { useVideoMemoriesEnabled } from "@/lib/video-memory/flag-context";
import { extensionImpact, useOurTailTalesStore } from "@/store/useOurTailTalesStore";
import type { VideoMemoryPlacement } from "@/types/video-memory";

const NO_PLACEMENTS: VideoMemoryPlacement[] = [];

/**
 * What the hardcover costs and whether it can be ordered right now: the one
 * reading of it shared by the buy sheet and the bar under the book, so the
 * two can never quote different prices.
 */
export function useHardcoverOffer() {
  const pages = useOurTailTalesStore((state) => state.pages);
  const chapterCount = useOurTailTalesStore((state) => state.chapterCount);
  const funnelState = useOurTailTalesStore((state) => state.funnelState);
  const exportMessage = useOurTailTalesStore((state) => state.exportMessage);
  const videoAssets = useOurTailTalesStore((state) => state.videoAssets);
  const storedPlacements = useOurTailTalesStore((state) => state.placements);
  const videoMemoriesEnabled = useVideoMemoriesEnabled();
  const placements = videoMemoriesEnabled ? storedPlacements : NO_PLACEMENTS;
  const draftId = useOurTailTalesStore((state) => state.draftId);
  const draftSecret = useOurTailTalesStore((state) => state.draftSecret);

  const summary = useMemo(
    () => orderSummary({ chapterCount, pageCount: pages.length, placements }),
    [chapterCount, pages.length, placements],
  );
  // A PDF of this book bought in the last 30 days comes off the hardcover.
  // The order works it out again for itself; this is the quote, and both the
  // sheet and the bar under the book show the price after it.
  const pdf = usePdfCredit(draftId, draftSecret);
  const credit = pdf.credit ? pdfCreditAmount(pdf.credit.amount, summary.bookPrice) : 0;
  return {
    summary,
    pdf,
    credit,
    /** What the hardcover comes to before shipping, after any PDF credit. */
    toPay: Math.round((summary.subtotal - credit) * 100) / 100,
    chapterCount,
    placements,
    exportMessage,
    preparing: funnelState === "exporting",
    memoriesReady: placedMemoriesReadyForCheckout(placements, videoAssets),
  };
}

/**
 * The two ways to take the book home, right under the book.
 *
 * This replaces a page that read like an invoice — tier names, a per-chapter
 * rate, "Total before shipping" — shown after the customer had already left
 * the book to go and find it. The moment they want it is the moment they have
 * just seen it, so that is where this is: two clear choices, the hardcover
 * first because it is what most people mean by "the book", the PDF beside it
 * at one flat price, and the length of the book as an add-on rather than a
 * question asked before there was anything to look at.
 *
 * Both buttons go down the paths that already existed: the hardcover through
 * `prepareOrder` to `/checkout`, the PDF through `ClaimAndBuyDigital`, which
 * still asks for the account the PDF has always required — only now in place,
 * under the button, instead of on a page of its own.
 */
export function BuySheet({
  onBuyHardcover,
  prepareDraft,
  onExtend,
  onMakeChanges,
  makeChangesLabel = "Make changes first",
}: {
  onBuyHardcover: () => void;
  prepareDraft: () => Promise<{ draftId: string; secret: string } | null>;
  /** Makes the book this many chapters long, and writes the new ones. */
  onExtend: (chapters: number) => void;
  onMakeChanges: () => void;
  makeChangesLabel?: string;
}) {
  const meta = useOurTailTalesStore((state) => state.meta);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const pages = useOurTailTalesStore((state) => state.pages);
  // A chapter with no words yet would print, and sell as a PDF, as photographs
  // under "Chapter 3". Both buttons wait, and the sheet says which chapters.
  const unwritten = useMemo(() => unwrittenChapters(chapters, pages), [chapters, pages]);
  const photos = useOurTailTalesStore((state) => state.photos);
  const draftId = useOurTailTalesStore((state) => state.draftId);
  const draftSecret = useOurTailTalesStore((state) => state.draftSecret);
  const leadEmail = useOurTailTalesStore((state) => state.leadEmail);
  const { summary, pdf, credit, toPay: hardcoverToPay, chapterCount, preparing, memoriesReady, exportMessage } =
    useHardcoverOffer();
  const onSale = summary.listPrice > summary.bookPrice;
  // The hardcover's print files are made ahead by the buy bar (`BuyBar`),
  // which is on screen the whole time the book is, sheet or no sheet.
  const name = meta.petName.trim();

  const upgrades = useMemo(
    () =>
      lengthUpgrades(
        chapters.length,
        maxSupportedChapters(selectablePhotos(photos).length),
      ),
    [chapters.length, photos],
  );

  return (
    <section
      aria-labelledby="buySheetTitle"
      className="relative mx-auto w-full max-w-3xl rounded-t-[2.25rem] border border-(--ott-line) bg-(--ott-paper) px-4 pb-10 pt-7 shadow-[0_-20px_60px_-40px_rgb(138_52_73/0.6)] sm:rounded-[2.25rem] sm:px-8 sm:pb-8"
    >
      <span aria-hidden className="absolute left-1/2 top-2.5 h-1.5 w-12 -translate-x-1/2 rounded-full bg-(--ott-line) sm:hidden" />
      <Sprig className="absolute -left-1 top-3 size-12 -scale-x-100" />
      <Blossom className="absolute right-4 top-4 size-8" />

      <h2 id="buySheetTitle" className="text-balance px-8 text-center font-display text-[1.45rem] leading-tight text-(--ott-ink) sm:text-3xl">
        {name ? `Bring ${possessive(name)} book home` : "Bring the book home"}
      </h2>
      <p className="mt-1 text-center text-base text-(--ott-ink-soft)">
        {summary.chapterCount} chapters &middot; yours to change until you order
      </p>

      {unwritten ? (
        <div role="status" className="mt-5 rounded-2xl border border-(--ott-blush) bg-(--ott-blush-wash) px-4 py-3 text-sm leading-6 text-(--ott-ink)">
          <p>{unwritten.message}</p>
          {/* Offered even while a chapter says it is being written: a run
              that stopped part way leaves it saying so. */}
          {unwritten.chapters.length > 0 ? (
            <button
              type="button"
              onClick={onMakeChanges}
              className="mt-2 font-semibold text-(--ott-rose-deep) underline decoration-(--ott-blush) underline-offset-4"
            >
              Go to the book
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 grid items-start gap-3 sm:grid-cols-2">
        {/* The hardcover */}
        <div className="relative flex flex-col rounded-3xl border-2 border-(--ott-rose) bg-white p-5 shadow-[0_0_0_4px_rgb(244_199_195/0.5)]">
          <span className={`absolute -top-3 left-5 rounded-full bg-(--ott-rose) px-3 py-1 text-sm font-semibold text-white ${styles.sticker}`}>
            Most loved
          </span>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 font-display text-xl text-(--ott-ink)">
                <BookHeart aria-hidden className="size-5 text-(--ott-rose)" />
                Hardcover
              </p>
              <p className="mt-1 text-sm leading-5 text-(--ott-ink-soft)">
                8.5&Prime; square, printed and bound for you. The PDF is included.
              </p>
            </div>
            <p className="flex flex-col items-end font-display text-2xl leading-tight text-(--ott-ink)">
              {onSale ? (
                <span className="text-base text-(--ott-ink-soft) line-through decoration-(--ott-rose) decoration-2">
                  {formatUsd(summary.subtotal + summary.listPrice - summary.bookPrice)}
                </span>
              ) : null}
              {formatUsd(summary.subtotal)}
            </p>
          </div>
          {onSale ? (
            <p className="mt-2 inline-flex w-fit rounded-full bg-(--ott-blush-wash) px-3 py-1 text-sm font-semibold text-(--ott-rose-deep)">
              {LAUNCH_SALE.name}: {LAUNCH_SALE_PERCENT}% off until {LAUNCH_SALE.lastDayLabel}
            </p>
          ) : null}
          {credit > 0 && pdf.credit ? (
            <div className="mt-3">
              <PdfCreditMath
                hardcover={summary.bookPrice}
                credit={credit}
                caption={`Your PDF counts until ${creditDeadline(pdf.credit.expiresAt)}.`}
                compact
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              track("buy_option_chosen", { option: "hardcover", chapters: chapterCount });
              onBuyHardcover();
            }}
            disabled={preparing || !memoriesReady || Boolean(unwritten)}
            className={`mt-4 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-(--ott-rose) px-5 text-base font-semibold text-white transition-colors hover:enabled:bg-(--ott-rose-deep) disabled:opacity-70 ${styles.sticker}`}
          >
            {preparing ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" />
                Getting it ready&hellip;
              </>
            ) : (
              `Order the hardcover · ${formatUsd(hardcoverToPay)}`
            )}
          </button>
          {preparing ? (
            <PreparingProgress message={exportMessage} />
          ) : (
            <p role="status" className="mt-2 text-sm leading-5 text-(--ott-ink-soft)">
              {!memoriesReady
                ? "One of your videos is still being prepared. Ordering opens as soon as it is."
                : "Shipping (US only) is added at checkout. Nothing prints until you pay."}
            </p>
          )}
        </div>

        {/* The PDF */}
        <div className="flex flex-col rounded-3xl border-2 border-(--ott-line) bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 font-display text-xl text-(--ott-ink)">
                <FileHeart aria-hidden className="size-5 text-(--ott-lilac)" />
                Digital
              </p>
              <p className="mt-1 text-sm leading-5 text-(--ott-ink-soft)">
                The whole book as a PDF, no watermark. Print it or share it anywhere.
              </p>
            </div>
            <p className="font-display text-2xl text-(--ott-ink)">{formatUsd(DIGITAL_PRICE)}</p>
          </div>
          {/* Only for a book whose PDF has not been bought: to anyone else
              the promise would not hold. */}
          {pdf.loaded && !pdf.purchased ? (
            <div className="mt-3">
              <PdfCreditMath
                hardcover={summary.bookPrice}
                credit={DIGITAL_PRICE}
                creditLabel="PDF"
                resultLabel="You'd pay"
                caption={`Want it printed after all? Order the hardcover within ${PDF_CREDIT_DAYS} days and the ${formatUsd(DIGITAL_PRICE)} comes off.${onSale ? " Shown at today's sale price." : ""}`}
                compact
              />
            </div>
          ) : null}
          <ClaimAndBuyDigital
            draftId={draftId}
            secret={draftSecret}
            prepareDraft={prepareDraft}
            price={DIGITAL_PRICE}
            knownEmail={leadEmail}
            label={`Get the PDF · ${formatUsd(DIGITAL_PRICE)}`}
            inlineAuth
            disabled={Boolean(unwritten)}
            className="mt-auto pt-4"
            buttonClassName="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full border-2 border-(--ott-blush) bg-white px-5 text-base font-semibold text-(--ott-rose-deep) transition-colors hover:border-(--ott-rose) disabled:opacity-60"
          />
        </div>
      </div>

      {/* What makes paying feel safe, said where the paying starts rather
          than only on the last checkout page. */}
      <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm text-(--ott-ink-soft)">
        <li className="inline-flex items-center gap-1.5">
          <RefreshCcw aria-hidden className="size-4 text-(--ott-sage-deep)" />
          Free reprint if it arrives damaged
        </li>
        <li className="inline-flex items-center gap-1.5">
          <LockKeyhole aria-hidden className="size-4 text-(--ott-sage-deep)" />
          Secure card payment by Stripe
        </li>
      </ul>

      {/* Add-ons */}
      <div className="mt-6 flex flex-col gap-3">
        {upgrades.length > 0 ? (
          <LengthUpgrade
            name={name}
            upgrades={upgrades}
            current={chapters.length}
            onExtend={onExtend}
          />
        ) : null}

        <div className="flex items-start gap-3 rounded-2xl bg-(--ott-sage-wash) px-4 py-3">
          <Gift aria-hidden className="mt-0.5 size-5 shrink-0 text-(--ott-ink-soft)" />
          <p className="text-sm leading-5 text-(--ott-ink)">
            <span className="font-semibold">Extra copy for family? {Math.round(EXTRA_COPY_DISCOUNT * 100)}% off:</span>{" "}
            {formatUsd(extraCopyPrice(summary.bookPrice))} each. Choose how many at checkout.
          </p>
        </div>
      </div>

      <div className="mt-7 border-t border-(--ott-line) pt-5">
        <ThemePicker meta={meta} chapters={chapters} compact />
      </div>

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={onMakeChanges}
          className="inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-base font-semibold text-(--ott-ink-soft) underline decoration-(--ott-line) underline-offset-4 hover:text-(--ott-rose-deep)"
        >
          {makeChangesLabel === "Back to the book" ? <ArrowLeft aria-hidden className="size-4" /> : <BookOpen aria-hidden className="size-4" />}
          {makeChangesLabel}
        </button>
      </div>
    </section>
  );
}

type Upgrade = { chapters: number; extraPrice: number; total: number };

/**
 * A longer book, offered when buying it rather than asked about up front.
 *
 * Choosing one does not quietly rewrite anything. It says how many chapters
 * will be new, and if any chapter the owner has already changed would be split
 * into new ones, it names them and waits to be told.
 */
function LengthUpgrade({
  name,
  upgrades,
  current,
  onExtend,
}: {
  name: string;
  upgrades: Upgrade[];
  current: number;
  onExtend: (chapters: number) => void;
}) {
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const photos = useOurTailTalesStore((state) => state.photos);
  const originalBook = useOurTailTalesStore((state) => state.originalBook);
  const [picked, setPicked] = useState<number | null>(null);
  const choice = upgrades.find((upgrade) => upgrade.chapters === picked) ?? null;
  // Grouping the album again is real work on a big one, so only when a
  // length has actually been picked.
  const impact = useMemo(
    () => (choice ? extensionImpact({ chapters, photos, originalBook }, choice.chapters) : null),
    [choice, chapters, photos, originalBook],
  );

  return (
    <div className="rounded-2xl border border-(--ott-line) bg-white px-4 py-4">
      <p className="flex items-center gap-2 font-display text-lg text-(--ott-ink)">
        <Plus aria-hidden className="size-5 text-(--ott-rose)" />
        Tell more of {name ? possessive(name) : "their"} story
      </p>
      <p className="mt-0.5 text-sm text-(--ott-ink-soft)">
        You have {current} chapters. Your photos have room for more.
      </p>
      <div role="radiogroup" aria-label="Book length" className="mt-3 flex flex-wrap gap-2">
        {upgrades.slice(0, 6).map((upgrade) => {
          const active = upgrade.chapters === picked;
          return (
            <button
              key={upgrade.chapters}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPicked(active ? null : upgrade.chapters)}
              className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold transition-colors ${
                active
                  ? "border-(--ott-rose) bg-(--ott-blush-wash) text-(--ott-rose-deep)"
                  : "border-(--ott-line) bg-white text-(--ott-ink) hover:border-(--ott-blush)"
              }`}
            >
              {upgrade.chapters} chapters (+{formatUsd(upgrade.extraPrice)})
            </button>
          );
        })}
      </div>

      {choice && impact ? (
        <div className="mt-3 rounded-2xl bg-(--ott-cream) p-3.5">
          {impact.edited.length > 0 ? (
            <p role="alert" className="flex items-start gap-2 text-sm leading-5 text-(--ott-rose-deep)">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                To make room, {impact.edited.length === 1 ? "the chapter" : "the chapters"}{" "}
                {impact.edited.map((chapter) => `“${chapter.title}”`).join(" and ")}{" "}
                will be split and written fresh, so your changes to{" "}
                {impact.edited.length === 1 ? "it" : "them"} won&rsquo;t carry over.
              </span>
            </p>
          ) : null}
          <p className="text-sm leading-5 text-(--ott-ink)">
            We&rsquo;ll write {choice.chapters - impact.kept} new chapters from the photos you
            already added
            {impact.kept === 1
              ? " and keep your other chapter just as it is"
              : impact.kept > 1
                ? ` and keep the other ${impact.kept} just as they are`
                : ""}
            . It takes about a minute. New total: <span className="font-semibold">{formatUsd(choice.total)}</span>.
          </p>
          <button
            type="button"
            onClick={() => {
              track("book_length_upgraded", {
                from: current,
                to: choice.chapters,
                rewritten: impact.rewritten.length,
                edited: impact.edited.length,
              });
              onExtend(choice.chapters);
            }}
            className={`mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-(--ott-rose) px-5 text-base font-semibold text-white hover:bg-(--ott-rose-deep) ${styles.sticker}`}
          >
            {impact.edited.length > 0
              ? `Write the longer book anyway`
              : `Make it ${choice.chapters} chapters`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The wait between "Order the hardcover" and the address form.
 *
 * Every page is drawn again at print resolution in this browser before the
 * order exists (`prepareOrder`). That is usually done already, while this
 * sheet was open (`usePrintPrerender`), and the upload carries on behind
 * the address form, so the wait is often a second or two; tapped straight
 * away on a slow phone it can still be most of a minute. It used to be one
 * small grey line under a greyed button, "Rendering page 13 of 36 at print
 * resolution…", which read like a stall at exactly the moment somebody had
 * decided to buy. This says what is
 * happening in their words, how far along it is, and what comes next.
 */
function PreparingProgress({ message }: { message: string | null }) {
  // Never runs backwards: the same "Setting up your order…" is said at the
  // start and again near the end.
  const [shown, setShown] = useState<{ message: string | null; share: number } | null>(null);
  if (!shown || shown.message !== message) {
    const before = shown?.share ?? 0;
    setShown({ message, share: Math.max(before, progressShare(message, before)) });
  }
  const percent = Math.round((shown?.share ?? 0) * 100);

  return (
    <div className="mt-3 rounded-2xl bg-(--ott-cream) p-3.5">
      <div
        role="progressbar"
        aria-label="Getting your book ready to print"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 w-full overflow-hidden rounded-full bg-(--ott-blush-wash)"
      >
        <span
          className="block h-full rounded-full bg-(--ott-rose) transition-[width] duration-500"
          style={{ width: `${Math.max(4, percent)}%` }}
        />
      </div>
      <p role="status" className="mt-2.5 text-sm font-semibold leading-5 text-(--ott-ink)">
        {friendlyStep(message)}
      </p>
      <p className="mt-1 text-sm leading-5 text-(--ott-ink-soft)">
        Usually a few seconds, sometimes up to a minute. Keep this page open; next you&rsquo;ll add the address.
      </p>
    </div>
  );
}

/** How far along the print files are, from the status `prepareOrder` reports. */
function progressShare(message: string | null, sofar: number): number {
  if (!message) return 0.02;
  const page = /page (\d+) of (\d+)/i.exec(message);
  if (page) return 0.06 + 0.74 * (Number(page[1]) / Math.max(1, Number(page[2])));
  if (/typefaces/i.test(message)) return 0.04;
  if (/laying out/i.test(message)) return 0.05;
  if (/measuring/i.test(message)) return 0.82;
  if (/cover/i.test(message)) return 0.86;
  if (/setting up/i.test(message)) return sofar > 0.5 ? 0.9 : 0.02;
  if (/uploading/i.test(message)) return 0.93;
  if (/pdf/i.test(message)) return 0.97;
  return sofar;
}

/** The same steps, said the way a customer would. */
export function friendlyStep(message: string | null): string {
  if (!message) return "Getting your book ready to print\u2026";
  const page = /page (\d+) of (\d+)/i.exec(message);
  if (page) return `Preparing page ${page[1]} of ${page[2]} for the printer\u2026`;
  if (/cover/i.test(message)) return "Preparing the cover for the printer\u2026";
  if (/uploading/i.test(message)) return "Saving the print files\u2026";
  if (/pdf/i.test(message)) return "Saving your PDF copy\u2026";
  return message;
}
