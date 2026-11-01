import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/env";
import { LANDING_PAGES } from "@/lib/seo/landingPages";

/** The public pages, and nothing that belongs to one customer. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    // The pages people reach from search, and the designs page.
    ...LANDING_PAGES.map((page) => ({
      url: `${SITE_URL}/${page.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
