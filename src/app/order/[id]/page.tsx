import Link from "next/link";
import type { Metadata } from "next";

import { BrandMark } from "@/components/BrandMark";
import { InstagramLink } from "@/components/InstagramLink";
import { readOrder, type OrderView } from "@/lib/order/read";
import { AutoRefresh } from "@/components/checkout/AutoRefresh";
import { SHIPPING_LEVEL_LABELS } from "@/lib/lulu/client";
import { EXPIRED_CHECKOUT_REASON, REFUNDED_ORDER_REASON } from "@/lib/order/checkout-access";
import { deliveryEstimate, type DeliveryEstimate } from "@/lib/order/delivery-estimate";
import { includedPdfUrl, pdfCopyExpected } from "@/lib/order/included-pdf";
import { readPaymentState, readQuotedDeliveryDays, type PaymentState } from "@/lib/order/payment-intent";
import { readOrderShipping } from "@/lib/order/shipping";
import { orderTokenValid } from "@/lib/order/token";
import { ShareImages } from "@/components/share/ShareImages";
import { shareCoverUrlForOrder } from "@/lib/share/cover-source";
import {
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  extraCopyPrice,
  formatUsd,
  storedPriceBreakdown,
  storedSaleSaving,
} from "@/lib/pricing";
import {
  VIDEO_MEMORIES_PROCESSING_CUSTOMER,
  VIDEO_MEMORIES_STUCK_CUSTOMER,
} from "@/lib/video-memory/config";
import type { OrderStatus } from "@/types/order";
import type { FulfillmentStage } from "@/types/video-memory";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
};

const TIMELINE: { status: OrderStatus; label: string; body: string }[] = [
  {
    status: "paid",
    label: "Payment confirmed",
    body: "Your book is locked in and nothing else is needed from you.",
  },
  {
    status: "submitted",
    label: "Sent to the printer",
    body: "The interior and cover are with our print partner for checks.",
  },
  {
    status: "production",
    label: "Being printed and bound",
    body: "Pages are printed, the cover is wrapped, and the book is bound.",
  },
  {
    status: "shipped",
    label: "On its way",
    body: "It has left the bindery and is heading to you.",
  },
  {
    status: "delivered",
    label: "Delivered",
    body: "The carrier marked your book as delivered.",
  },
];

const ORDER: OrderStatus[] = [
  "pending_payment",
  "paid",
  "submitted",
  "production",
  "shipped",
  "delivered",
];

/**
 * One order, for whoever holds its link.
 *
 * The link carries the order's token as well as its id. The id alone used to
 * be enough, and for an unpaid order this page then minted the token and
 * printed it in a link, so anybody who learned an id could open the checkout,
 * read the name, phone and address on it, and change where the book went.
 */
export default async function OrderPage({
  params,
  searchParams,
}: PageProps<"/order/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const token = typeof query.t === "string" ? query.t : null;
  const allowed = Boolean(token && orderTokenValid(id, token));
  const order = allowed ? await readOrder(id) : null;
  const payment: PaymentState =
    order?.status === "pending_payment" ? await readPaymentState(order.id) : "none";
  const pdfUrl = order ? await includedPdfUrl(order.id, order.status) : null;
  // The share images come with the PDF: a paid order whose book was saved
  // with a cover photo.
  const shareCover = order && pdfUrl ? await shareCoverUrlForOrder(order.id) : null;
  // Stripe's return from a card check (3D Secure) says how it went. A failed
  // one used to land here as a plain "hasn't been paid yet", with no word
  // about why.
  const cardCheckFailed = query.redirect_status === "failed";
  // When it should arrive, on the speed chosen, counted from the payment.
  // Shown from payment until the carrier says it is delivered.
  const inTransit = order && order.paidAt && ["paid", "submitted", "production", "shipped"].includes(order.status);
  const shipping = inTransit ? await readOrderShipping(order.id) : null;
  const quoted = inTransit ? await readQuotedDeliveryDays(order.id) : null;
  const estimate = inTransit && order.paidAt ? deliveryEstimate(shipping?.level, new Date(order.paidAt), quoted) : null;
  const speed = shipping?.level ? (SHIPPING_LEVEL_LABELS[shipping.level] ?? null) : null;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-24 pt-10 sm:pt-16">
      <header className="flex items-center justify-between gap-4">
        <BrandMark href="/" size="md" />
        <p className="text-xs font-medium tracking-wide text-ink-faint">
          Your order
        </p>
      </header>

      {!order ? (
        <section className="mt-12 rounded-2xl border border-line bg-white p-8 shadow-lift">
          <h1 className="font-display text-2xl text-ink">
            We couldn&rsquo;t find that order
          </h1>
          <p className="mt-3 text-sm leading-6 text-ink-soft">
            Check the link in your confirmation email, or{" "}
            <Link
              href="/"
              className="underline decoration-line underline-offset-4"
            >
              start a new book
            </Link>
            .
          </p>
        </section>
      ) : (
        <OrderDetail
          order={order}
          token={token ?? ""}
          payment={payment}
          pdfUrl={pdfUrl}
          shareCover={shareCover}
          cardCheckFailed={cardCheckFailed}
          estimate={estimate}
          speed={speed}
        />
      )}
    </main>
  );
}

const ARCHIVAL_STAGES = new Set<FulfillmentStage>([
  "pending_archive",
  "archiving",
  "preparing_print",
]);

function OrderDetail({
  order,
  token,
  payment,
  pdfUrl,
  shareCover,
  cardCheckFailed,
  estimate,
  speed,
}: {
  order: OrderView;
  token: string;
  payment: PaymentState;
  /** A short-lived link to the clean PDF that comes with the hardcover. */
  pdfUrl: string | null;
  /** The book's saved cover photo, for the share images. */
  shareCover: string | null;
  /** Stripe sent the customer back from a card check that did not pass. */
  cardCheckFailed: boolean;
  /** When it should arrive (`lib/order/delivery-estimate`); null when not on its way. */
  estimate: DeliveryEstimate | null;
  /** The delivery speed's name, "Economy mail". */
  speed: string | null;
}) {
  const extraCopies = order.quantity - 1;
  const currentIndex = ORDER.indexOf(order.status);
  const needsAttention =
    order.status === "needs_review" ||
    order.status === "rejected" ||
    order.status === "canceled";
  const preparingMemories =
    order.hasVideoMemories &&
    order.status === "paid" &&
    order.fulfillmentStage !== null &&
    ARCHIVAL_STAGES.has(order.fulfillmentStage);
  const stuckMemories =
    needsAttention &&
    (order.reviewReason === "video_memory_prepare_failed" ||
      order.reviewReason === VIDEO_MEMORIES_STUCK_CUSTOMER);
  const canceled = order.status === "canceled";
  const expired = canceled && order.reviewReason === EXPIRED_CHECKOUT_REASON;
  const refunded = canceled && order.reviewReason === REFUNDED_ORDER_REASON;
  const paidTotal =
    order.booksTotal - order.creditPrice + order.videoMemoryPrice + (order.shippingPrice ?? 0) + order.taxPrice;

  return (
    <>
      <section className="mt-10">
        <h1 className="font-display text-3xl text-ink">
          {order.petName ? `${order.petName}\u2019s book` : "Your book"}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          {order.chapterCount} chapters · {order.storyPages} story pages plus 4
          complimentary pages · {order.totalPages} printed pages
        </p>
      </section>

      {order.status === "pending_payment" && payment === "confirming" && (
        <Callout tone="warn" title="Payment received">
          Thank you. We are confirming your order now. This page updates by
          itself in a moment, and a confirmation email is on its way.
          <AutoRefresh
            fallback={
              <span className="mt-2 block">
                This is taking longer than usual. Your payment is safe and your
                order will go through: reload this page in a few minutes, or
                write to hello@ourtailtales.com.
              </span>
            }
          />
        </Callout>
      )}

      {order.status === "pending_payment" && payment !== "confirming" && (
        <Callout
          tone="warn"
          title={
            cardCheckFailed
              ? "Your bank didn't approve the payment"
              : "This order hasn't been paid yet"
          }
        >
          {cardCheckFailed
            ? "The card check with your bank did not go through, so nothing was charged. "
            : null}
          <Link
            href={`/checkout?order=${order.id}&t=${encodeURIComponent(token)}`}
            className="underline decoration-line underline-offset-4"
          >
            Finish checkout
          </Link>{" "}
          to send it to print.
        </Callout>
      )}

      {expired && (
        <Callout tone="warn" title="This checkout expired">
          It was left unpaid for a week, so we closed it and nothing was
          charged. Open your book in the browser you made it in to order it
          again.
        </Callout>
      )}

      {refunded && (
        <Callout tone="warn" title="This order was cancelled and refunded">
          Your payment of {formatUsd(paidTotal)} has gone back to the card you paid
          with, and nothing will be printed or charged. Refunds usually show on
          your statement within 5 to 10 business days. Questions? Email
          hello@ourtailtales.com.
        </Callout>
      )}

      {needsAttention && !expired && !refunded && (
        <Callout
          tone="warn"
          title={canceled ? "This order has been stopped" : "We're looking into this order"}
        >
          {/*
            `review_reason` is deliberately not printed here any more. It is
            an operator's note — "No shipping address was recorded", "Print
            files were missing at submission time", and at one point a literal
            error code — and it was being shown to the customer word for word,
            including instructions meant for us about cancelling things at the
            printer.
          */}
          {stuckMemories
            ? VIDEO_MEMORIES_STUCK_CUSTOMER
            : canceled
              ? "Nothing more will be printed or charged."
              : "Something on this order needed a person to look at it. Your book is safe and is not being printed yet."}{" "}
          We&rsquo;ll email you at {order.email ?? "your address"}. You don&rsquo;t
          need to do anything, and you won&rsquo;t be charged twice.
        </Callout>
      )}

      {preparingMemories && (
        <Callout tone="warn" title="Preparing Video Memories">
          {VIDEO_MEMORIES_PROCESSING_CUSTOMER}
        </Callout>
      )}

      {/* The first thing seen after paying. It opened straight on a status
          timeline, with no thank-you and no word about when the book comes
          or where the confirmation went. */}
      {!needsAttention &&
        (order.status === "paid" || order.status === "submitted" || order.status === "production") && (
          <section className="mt-8 rounded-2xl border border-periwinkle/20 bg-periwinkle-wash/40 p-6">
            <h2 className="font-display text-2xl text-ink">
              Thank you! {order.petName ? `${order.petName}\u2019s` : "Your"} book is ordered.
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink-soft">
              It is printed and bound to order, which takes a few days, and we&rsquo;ll
              email you again when it ships.
              {order.email ? (
                <>
                  {" "}Your confirmation is on its way to{" "}
                  <strong className="font-semibold text-ink">{order.email}</strong>.
                </>
              ) : null}{" "}
              This page always shows where it is.
            </p>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              While it prints, come say hi on Instagram:{" "}
              <InstagramLink className="inline-flex items-center gap-1.5 font-semibold text-periwinkle-deep underline decoration-2 underline-offset-4" />
            </p>
          </section>
        )}

      {!needsAttention && !preparingMemories && estimate ? (
        <p className="mt-8 rounded-xl bg-periwinkle-wash/40 px-4 py-3 text-sm leading-6 text-ink">
          <span className="font-semibold">Estimated delivery:</span> {estimate.between.replace(" and ", " to ")}
          <span className="block text-ink-soft">
            {speed ? `${speed}, ` : ""}about {estimate.min} to {estimate.max} business days from your order, printing included.
          </span>
        </p>
      ) : null}

      {!needsAttention && !preparingMemories && order.status !== "pending_payment" && (
        <ol className="mt-8 space-y-1">
          {TIMELINE.map((entry) => {
            const entryIndex = ORDER.indexOf(entry.status);
            const done = currentIndex >= entryIndex;
            const active = order.status === entry.status;

            return (
              <li
                key={entry.status}
                className={`flex gap-4 rounded-xl px-4 py-3.5 ${
                  active ? "bg-periwinkle-wash/50" : ""
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                    done ? "bg-periwinkle" : "bg-line"
                  }`}
                />
                <span>
                  <span
                    className={`block text-sm ${
                      done ? "font-medium text-ink" : "text-ink-faint"
                    }`}
                  >
                    {entry.label}
                  </span>
                  <span className="mt-0.5 block text-sm leading-6 text-ink-soft">
                    {entry.body}
                  </span>
                  {active &&
                    entry.status === "shipped" &&
                    order.trackingUrls.length > 0 && (
                      <span className="mt-2 block space-y-1">
                        {order.trackingUrls.map((url) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="block text-sm text-periwinkle-deep underline decoration-line underline-offset-4"
                          >
                            Track shipment
                          </a>
                        ))}
                      </span>
                    )}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {pdfUrl && (
        <section className="mt-8 rounded-2xl border border-line bg-white p-6 shadow-lift">
          <h2 className="font-display text-lg text-ink">Your PDF copy</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">
            The clean PDF of the book comes with your hardcover. Save a copy
            somewhere of your own.
          </p>
          <a
            href={pdfUrl}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white transition-colors hover:bg-periwinkle-deep"
          >
            Download the PDF
          </a>
        </section>
      )}

      {pdfUrl && shareCover ? (
        <ShareImages coverUrl={shareCover} petName={order.petName ?? ""} className="mt-8" />
      ) : null}

      {!pdfUrl && order.hasDraft && pdfCopyExpected(order.status) && (
        <p className="mt-8 text-sm leading-6 text-ink-faint">
          Your PDF copy is not ready yet. Open your book again on the device
          you made it on and it will finish saving, then reload this page. Or
          email hello@ourtailtales.com and we will send it to you.
        </p>
      )}

      <dl className="mt-10 space-y-2.5 rounded-2xl border border-line bg-white p-6 text-sm shadow-lift">
        <Row
          label="Book"
          value={formatUsd(
            order.bookPrice + (storedSaleSaving(order.chapterCount, order.bookPrice) ?? 0),
          )}
        />
        {/* The bands the chapters were billed at, so the receipt explains its
            own total rather than asserting one. */}
        {/* Only when there is more than one band: a single one repeats the
            book price and reads as a second charge. */}
        {storedPriceBreakdown(order.chapterCount, order.bookPrice)
          .filter((_, __, all) => all.length > 1)
          .map((line) => (
          <Row
            key={line.tier.id}
            label={
              line.includedInBase
                ? `${line.tier.name} · ${line.chapters} chapters, included`
                : `${line.tier.name} · ${line.chapters} × ${formatUsd(line.ratePerChapter)} a chapter`
            }
            value={formatUsd(line.subtotal)}
            indented
          />
        ))}
        {storedSaleSaving(order.chapterCount, order.bookPrice) !== null && (
          <Row
            label={`${LAUNCH_SALE.name}, ${LAUNCH_SALE_PERCENT}% off`}
            value={`\u2212${formatUsd(storedSaleSaving(order.chapterCount, order.bookPrice) ?? 0)}`}
          />
        )}
        {extraCopies > 0 && (
          <Row
            label={`${extraCopies} more ${extraCopies === 1 ? "copy" : "copies"} at ${formatUsd(extraCopyPrice(order.bookPrice))} each`}
            value={formatUsd(order.booksTotal - order.bookPrice)}
          />
        )}
        {order.creditPrice > 0 && (
          <Row
            label="Your PDF, already paid for"
            value={`\u2212${formatUsd(order.creditPrice)}`}
          />
        )}
        {order.hasVideoMemories && (
          <Row
            label={`Video Memories × ${order.videoMemoryPackCount}`}
            value={formatUsd(order.videoMemoryPrice)}
          />
        )}
        <Row
          label="Shipping"
          value={
            order.shippingPrice === null
              ? "Not chosen yet"
              : formatUsd(order.shippingPrice)
          }
        />
        {order.taxPrice > 0 && (
          <Row label="Sales tax" value={formatUsd(order.taxPrice)} />
        )}
        <div className="border-t border-line pt-3" />
        <Row
          label="Total"
          value={formatUsd(
            order.booksTotal -
              order.creditPrice +
              order.videoMemoryPrice +
              (order.shippingPrice ?? 0) +
              order.taxPrice,
          )}
          strong
        />
      </dl>

      <p className="mt-6 text-xs leading-5 text-ink-faint">
        Order reference {order.id.slice(0, 8)}. Questions about this order?
        Email hello@ourtailtales.com.
      </p>
    </>
  );
}

function Callout({
  tone,
  title,
  children,
}: {
  tone: "warn";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      role="status"
      className={`mt-8 rounded-2xl border p-6 ${
        tone === "warn" ? "border-periwinkle/30 bg-periwinkle-wash/40" : "border-line"
      }`}
    >
      <h2 className="font-display text-lg text-ink">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-ink-soft">{children}</p>
    </section>
  );
}

function Row({
  label,
  value,
  strong,
  indented,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** A band of the line above it, not a charge of its own. */
  indented?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt
        className={`${strong ? "font-medium text-ink" : "text-ink-soft"}${
          indented ? " pl-4 text-xs text-ink-faint" : ""
        }`}
      >
        {label}
      </dt>
      <dd
        className={`${strong ? "font-display text-lg text-ink" : "text-ink"}${
          indented ? " text-xs text-ink-faint" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
