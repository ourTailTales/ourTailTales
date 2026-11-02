import { hardcoverFromNow } from "@/components/landing/prices";
import { brand } from "@/lib/brand";
import { SITE_URL } from "@/lib/env";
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

/** The last day of the sale as a date (YYYY-MM-DD), in the US Central time the sale is set in. */
function saleLastDay(): string {
  return new Date(LAUNCH_SALE.endsAt - 1).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

/**
 * The hardcover, offered from its starting price: five chapters, with any
 * sale taken off, shipped within the United States only.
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
      ...(onSale ? { priceValidUntil: saleLastDay() } : {}),
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      eligibleRegion: { "@type": "Country", name: "US" },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "US" },
      },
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
