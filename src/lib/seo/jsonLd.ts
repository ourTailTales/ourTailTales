import { hardcoverFromNow } from "@/components/landing/prices";
import { brand } from "@/lib/brand";
import { SITE_URL } from "@/lib/env";
import { DELIVERY_BUSINESS_DAYS, PRINT_BUSINESS_DAYS, SHIPPING_FROM_USD } from "@/lib/offer";
import { LAUNCH_SALE, launchSaleActive } from "@/lib/pricing";

/**
 * Structured data (schema.org JSON-LD) for the public pages: who we are, what
 * the book is and costs, the questions a page answers, and where a page sits.
 *
 * Only what is true and on the page. No ratings or reviews: there are none to
 * show yet, and made-up ones are worse than none. The price is read when the
 * page is built, from the same helper the pricing section quotes, and the
 * pages that carry it rebuild at least hourly, so a sale ending reaches the
 * structured data as it reaches the page.
 */

type JsonLdObject = Record<string, unknown>;

/** A path on the public site as a full address. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

/** The real covers and the printed book, for the Product's images. */
export const PRODUCT_IMAGES = [
  "/marketing/book/garden-cover.webp",
  "/marketing/hardcover-on-dresser.webp",
] as const;

export function organizationLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: brand.name,
    url: absoluteUrl("/"),
    logo: absoluteUrl(brand.logo.src),
    sameAs: [brand.instagram.url],
  };
}

/** A moment as a date (YYYY-MM-DD) in US Central, the time zone the sale is set in. */
function centralDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

/**
 * Delivery to anywhere in the US on the cheapest option (Lulu's "Mail"), and
 * how long it takes: printing as handling, the carrier as transit, which add
 * up to the delivery estimate the page quotes. Faster options cost more and
 * are chosen at checkout.
 */
function shippingDetailsLd(): JsonLdObject {
  const businessDays = {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((day) => `https://schema.org/${day}`),
  };
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "US" },
    shippingRate: { "@type": "MonetaryAmount", value: SHIPPING_FROM_USD.toFixed(2), currency: "USD" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      businessDays,
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: PRINT_BUSINESS_DAYS.min,
        maxValue: PRINT_BUSINESS_DAYS.max,
        unitCode: "DAY",
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: DELIVERY_BUSINESS_DAYS.min - PRINT_BUSINESS_DAYS.min,
        maxValue: DELIVERY_BUSINESS_DAYS.max - PRINT_BUSINESS_DAYS.max,
        unitCode: "DAY",
      },
    },
  };
}

/**
 * Every book is made to order, so it cannot be sent back for a change of mind
 * (terms, section 6). A book that arrives damaged or misprinted is reprinted
 * free, which is a replacement, not a return, and has no schema.org category.
 */
function returnPolicyLd(): JsonLdObject {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "US",
    returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
  };
}

/**
 * The hardcover, offered from its starting price: five chapters, with any
 * sale taken off, shipped within the United States only.
 *
 * While the sale is on, the price is valid from its first day to its last;
 * after it, the list price is valid from the day the sale ended.
 */
export function productLd({ path, description }: { path: string; description: string }): JsonLdObject {
  const onSale = launchSaleActive();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Hardcover pet memory book",
    description,
    image: PRODUCT_IMAGES.map(absoluteUrl),
    brand: { "@type": "Brand", name: brand.name },
    size: "8.5 x 8.5 in",
    offers: {
      "@type": "Offer",
      url: absoluteUrl(path),
      priceCurrency: "USD",
      price: hardcoverFromNow().toFixed(2),
      validFrom: centralDate(onSale ? LAUNCH_SALE.startsAt : LAUNCH_SALE.endsAt),
      ...(onSale ? { priceValidUntil: centralDate(LAUNCH_SALE.endsAt - 1) } : {}),
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      eligibleRegion: { "@type": "Country", name: "US" },
      shippingDetails: shippingDetailsLd(),
      hasMerchantReturnPolicy: returnPolicyLd(),
      seller: { "@type": "Organization", name: brand.name },
    },
  };
}

export function faqPageLd(faqs: readonly { question: string; answer: string }[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

/** Home, then the page itself. */
export function breadcrumbLd(trail: readonly { name: string; path: string }[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * The data as the text of a `<script type="application/ld+json">`. `<` is
 * escaped so no string in it can close the script tag early.
 */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
