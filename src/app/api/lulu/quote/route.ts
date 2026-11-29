import { z } from "zod";

import { routeError } from "@/lib/env";
import {
  PO_BOX_LEVELS,
  addressRequestError,
  customerShippingPrice,
  isPostOfficeBox,
  usAddressSchema,
} from "@/lib/order/address-rules";
import {
  calculatePrintJobCost,
  fetchShippingOptions,
  isOfferedShippingLevel,
  OFFERED_SHIPPING_LEVELS,
  SHIPPING_LEVEL_LABELS,
  type LuluCostCalculation,
  type LuluShippingOption,
} from "@/lib/lulu/client";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { ShippingAddress, ShippingOption } from "@/types/order";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";
import { requireOrderToken } from "@/lib/order/token";
import { clampCopies } from "@/lib/pricing";

// The customer is waiting on this at checkout, and it makes a shipping-options
// call and a print-cost call at Lulu, up to fifteen seconds each. The platform
// default could cut that off with a 504 on a slow day.
export const maxDuration = 60;

/**
 * Shipping quote for one order.
 *
 * Only the customer's shipping price is ever returned. Lulu's manufacturing
 * cost stays on the server.
 */

const requestSchema = z.object({
  orderId: z.string().uuid(),
  email: z.string().email().max(200),
  address: usAddressSchema,
});

export async function POST(request: Request): Promise<Response> {
  try {
    const limited = await enforceRateLimit(request, LIMITS.lulu);
    if (limited) return limited;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: addressRequestError(parsed.error, "Please check the delivery address.") },
        { status: 400 },
      );
    }

    const { orderId, email, address } = parsed.data;

    // Each quote is several calls to the printer on our account, so an order
    // id alone is not enough to ask for one.
    const unauthorized = requireOrderToken(request, orderId);
    if (unauthorized) return unauthorized;

    const { data: order, error } = await supabaseAdmin()
      .from("orders")
      .select("id, total_pages, status, quantity")
      .eq("id", orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!order) {
      return Response.json({ error: "Unknown order." }, { status: 404 });
    }

    const quantity = clampCopies(order.quantity);
    const available = await fetchShippingOptions(
      order.total_pages,
      address as ShippingAddress,
      quantity,
    );

    // Couriers do not deliver to PO boxes or military addresses, so only the
    // postal service's own speeds are offered there.
    const poBox = isPostOfficeBox(address);
    const chosen = cheapestPerLevel(available).filter(
      (option) => !poBox || PO_BOX_LEVELS.has(option.level),
    );
    if (chosen.length === 0) {
      return Response.json(
        {
          error:
            "We could not find a delivery option for that address. Please double-check it.",
        },
        { status: 422 },
      );
    }

    const options: ShippingOption[] = [];
    let addressWarning: string | undefined;
    let suggestedAddress: Partial<ShippingAddress> | undefined;

    for (const option of chosen) {
      const cost = await calculatePrintJobCost({
        pageCount: order.total_pages,
        address: address as ShippingAddress,
        shippingLevel: option.level,
        email,
        quantity,
      });

      // The same figure the payment is set up with, so the price shown is
      // the price charged. A level Lulu would not price is not offered.
      const shippingPrice = customerShippingPrice(cost);
      if (shippingPrice === null) continue;

      const feedback = extractAddressFeedback(cost, address as ShippingAddress);
      if (!addressWarning && feedback.warning) {
        addressWarning = feedback.warning;
      }
      if (!suggestedAddress && feedback.suggested) {
        suggestedAddress = feedback.suggested;
      }

      options.push({
        level: option.level,
        label: SHIPPING_LEVEL_LABELS[option.level] ?? option.level,
        price: Math.round(shippingPrice * 100) / 100,
        minDeliveryDays: option.total_days_min,
        maxDeliveryDays: option.total_days_max,
      });
    }

    if (options.length === 0) {
      return Response.json(
        {
          error:
            "We couldn't price delivery to that address just now. Please try again in a moment.",
        },
        { status: 502 },
      );
    }

    options.sort((a, b) => a.price - b.price);

    return Response.json({ options, addressWarning, suggestedAddress });
  } catch (error) {
    return routeError(error, "We could not calculate shipping for that address.");
  }
}

function cheapestPerLevel(options: LuluShippingOption[]): LuluShippingOption[] {
  const best = new Map<string, LuluShippingOption>();

  for (const option of options) {
    if (!isOfferedShippingLevel(option.level)) continue;
    const current = best.get(option.level);
    if (!current || cost(option) < cost(current)) best.set(option.level, option);
  }

  return OFFERED_SHIPPING_LEVELS.map((level) => best.get(level)).filter(
    (option): option is LuluShippingOption => option !== undefined,
  );
}

function cost(option: LuluShippingOption): number {
  return Number(option.cost_excl_tax ?? Number.MAX_SAFE_INTEGER);
}

function extractAddressFeedback(
  costResult: LuluCostCalculation,
  entered: ShippingAddress,
): {
  warning?: string;
  suggested?: Partial<ShippingAddress>;
} {
  const warningMessages = [
    ...(costResult.warnings ?? []),
    ...(costResult.shipping_address?.warnings ?? []),
  ]
    .map((item) => item.message)
    .filter((message): message is string => Boolean(message));

  const raw = costResult.shipping_address?.suggested_address;
  let suggested: Partial<ShippingAddress> | undefined;

  if (raw) {
    const candidate: Partial<ShippingAddress> = {
      street1: raw.street1 ?? undefined,
      street2: raw.street2 ?? undefined,
      city: raw.city ?? undefined,
      state: raw.state_code ?? undefined,
      postcode: raw.postcode ?? undefined,
      country: raw.country_code === "US" ? "US" : undefined,
    };

    const differs =
      (candidate.street1 && candidate.street1 !== entered.street1) ||
      (candidate.city && candidate.city !== entered.city) ||
      (candidate.state && candidate.state !== entered.state) ||
      (candidate.postcode &&
        normalizePostcode(candidate.postcode) !==
          normalizePostcode(entered.postcode));

    if (differs) suggested = candidate;
  }

  // Lulu describes a correction as "street1: 123 Main St -> 123 N Main", which
  // is written for developers. Next to a suggested address it says nothing
  // the suggestion does not, so it is dropped; on its own it becomes a line a
  // customer can act on.
  const isFieldChange = (message: string) => /^\s*[a-z_0-9]+\s*:\s.*->/i.test(message);
  const plain = warningMessages.filter((message) => !isFieldChange(message));
  const warning =
    plain[0] ??
    (!suggested && warningMessages.some(isFieldChange)
      ? "Our printer's address check flagged part of this address. Please double-check it before paying."
      : undefined);

  return {
    warning,
    suggested,
  };
}

function normalizePostcode(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}
