import {
  LAUNCH_SALE,
  LAUNCH_SALE_PERCENT,
  extraCopyPrice,
  formatUsd,
  storedPriceBreakdown,
  storedSaleSaving,
} from "@/lib/pricing";
import type { OrderView } from "@/lib/order/read";

/** What is being bought, beside every step of buying it. */
export function OrderSummary({
  order,
  shippingPrice,
  taxMayApply = false,
  delivery = null,
}: {
  order: OrderView;
  /** Null until a delivery speed has been chosen. */
  shippingPrice: number | null;
  /** Whether sales tax may be added once delivery is chosen. */
  taxMayApply?: boolean;
  /**
   * When the book should arrive on the speed chosen: its name and the
   * window, "Dec 14 – Dec 17" (`lib/order/delivery-estimate`).
   */
  delivery?: { speed: string; window: string } | null;
}) {
  // Tax is locked with the shipping price, so it only counts once that is.
  const taxPrice = shippingPrice === null ? 0 : order.taxPrice;
  const total =
    order.booksTotal -
    order.creditPrice +
    order.videoMemoryPrice +
    (shippingPrice ?? 0) +
    taxPrice;
  // Opened during the launch sale: the list price, then the saving, so the
  // sale reads as money taken off rather than a smaller number.
  const saleSaving = storedSaleSaving(order.chapterCount, order.bookPrice);
  const listPrice = saleSaving === null ? order.bookPrice : order.bookPrice + saleSaving;
  const extraCopies = order.quantity - 1;
  // Chapters are billed band by band; the rate each band was charged at is
  // shown rather than folded into one number.
  // A single band is the whole book price again, which reads as a second
  // charge, so the breakdown is shown only when it explains something.
  const allBands = storedPriceBreakdown(order.chapterCount, order.bookPrice);
  const bands = allBands.length > 1 ? allBands : [];

  return (
    <aside className="h-fit rounded-2xl border border-line bg-white p-6 shadow-lift">
      <h2 className="font-display text-lg text-ink">Your book</h2>
      <dl className="mt-4 space-y-2.5 text-sm">
        <Row label={`${order.petName ?? "Pet"} · hardcover 8.5 × 8.5 in`} />
        <Row label={`${order.chapterCount} chapters · ${order.storyPages} story pages`} />
        <Row label={`Plus 4 complimentary pages (${order.totalPages} total)`} />
        <div className="border-t border-line pt-3" />
        <Row label="Book" value={formatUsd(listPrice)} />
        {bands.map((line) => (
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
        {saleSaving !== null ? (
          <Row
            label={`${LAUNCH_SALE.name}, ${LAUNCH_SALE_PERCENT}% off`}
            value={`−${formatUsd(saleSaving)}`}
            accent
          />
        ) : null}
        {extraCopies > 0 ? (
          <Row
            label={`${extraCopies} more ${extraCopies === 1 ? "copy" : "copies"} at ${formatUsd(extraCopyPrice(order.bookPrice))} each`}
            value={formatUsd(order.booksTotal - order.bookPrice)}
          />
        ) : null}
        {order.creditPrice > 0 ? (
          <Row
            label="Your PDF, already paid for"
            value={`−${formatUsd(order.creditPrice)}`}
            accent
          />
        ) : (
          <Row label="Clean PDF of the book" value="Included" />
        )}
        {order.hasVideoMemories ? (
          <Row
            label={`Video Memories × ${order.videoMemoryPackCount}`}
            value={formatUsd(order.videoMemoryPrice)}
          />
        ) : null}
        <Row
          label={delivery ? `Shipping · ${delivery.speed}` : "Shipping"}
          value={shippingPrice === null ? "Calculated next" : formatUsd(shippingPrice)}
        />
        {delivery && shippingPrice !== null ? (
          <Row label={`Arrives about ${delivery.window}`} indented />
        ) : null}
        {taxPrice > 0 ? (
          <Row label="Sales tax" value={formatUsd(taxPrice)} />
        ) : taxMayApply && shippingPrice === null ? (
          <Row label="Sales tax" value="Calculated at payment" />
        ) : null}
        <div className="border-t border-line pt-3" />
        <Row
          label={shippingPrice === null ? "Total before shipping" : "Total"}
          value={formatUsd(total)}
          strong
        />
      </dl>
      <p className="mt-4 text-xs leading-5 text-ink-faint">
        Printed and bound to order{delivery ? ", and the date includes the printing" : ""}. If it
        arrives damaged or misprinted, tell us within 30 days of delivery and we
        reprint it free.
      </p>
    </aside>
  );
}

function Row({
  label,
  value,
  strong,
  indented,
  accent,
}: {
  label: string;
  value?: string;
  strong?: boolean;
  /** Money taken off: shown in green. */
  accent?: boolean;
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
      {value ? (
        <dd
          className={`${
            strong
              ? "font-display text-lg text-ink"
              : `whitespace-nowrap ${accent ? "font-semibold text-sage-deep" : "text-ink"}`
          }${indented ? " text-xs text-ink-faint" : ""}`}
        >
          {value}
        </dd>
      ) : null}
    </div>
  );
}
