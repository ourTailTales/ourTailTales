import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { CheckoutRefused } from "@/components/checkout/CheckoutRefused";
import { CheckoutShell } from "@/components/checkout/CheckoutShell";
import { OrderSummary } from "@/components/checkout/OrderSummary";
import { PaymentStep } from "@/components/checkout/PaymentStep";
import { readEnv } from "@/lib/env";
import { SHIPPING_LEVEL_LABELS } from "@/lib/lulu/client";
import { checkoutAccess, stepHref } from "@/lib/order/checkout-access";
import { deliveryEstimate } from "@/lib/order/delivery-estimate";
import { readPaymentClientSecret, readQuotedDeliveryDays } from "@/lib/order/payment-intent";

export const metadata: Metadata = {
  title: "Payment",
  robots: { index: false, follow: false },
};

export default async function CheckoutPaymentPage({
  searchParams,
}: PageProps<"/checkout/payment">) {
  const access = await checkoutAccess(await searchParams);
  if (!access.ok) {
    return <CheckoutRefused reason={access.reason} orderHref={access.orderHref} />;
  }

  const { order, token, shipping } = access;
  if (!shipping) redirect(stepHref("address", order.id, token));

  // The intent is made when the delivery step is left, and it carries the
  // amount. Without one there is nothing to pay against, so the customer goes
  // back to the step that creates it rather than to an empty card field.
  const clientSecret = await readPaymentClientSecret(order.id);
  if (!clientSecret) redirect(stepHref("shipping", order.id, token));

  // No shipping price means the quote was unlocked by a change made after the
  // amount was fixed. Delivery is where it is fixed again.
  if (order.shippingPrice === null) redirect(stepHref("shipping", order.id, token));

  // When it should arrive if paid for now, on the speed just chosen.
  const estimate = deliveryEstimate(shipping.level, new Date(), await readQuotedDeliveryDays(order.id));
  const delivery = estimate
    ? { speed: SHIPPING_LEVEL_LABELS[shipping.level ?? ""] ?? "Standard", window: estimate.short }
    : null;

  const total =
    order.booksTotal -
    order.creditPrice +
    order.videoMemoryPrice +
    order.shippingPrice +
    order.taxPrice;

  return (
    <CheckoutShell
      current="payment"
      href={(step) => stepHref(step, order.id, token)}
      aside={<OrderSummary order={order} shippingPrice={order.shippingPrice} delivery={delivery} />}
    >
      <PaymentStep
        orderId={order.id}
        orderToken={token}
        total={total}
        clientSecret={clientSecret}
        publishableKey={readEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") ?? null}
        shippingHref={stepHref("shipping", order.id, token)}
        billing={{
          name: shipping.address.name || null,
          email: order.email,
          postalCode: shipping.address.postcode || null,
        }}
      />
    </CheckoutShell>
  );
}
