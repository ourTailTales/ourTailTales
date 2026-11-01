import type { Metadata, Viewport } from "next";

import { LandingPage } from "@/components/LandingPage";
import { buildFaqs } from "@/components/landing/Faq";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageLd, organizationLd, productLd } from "@/lib/seo/jsonLd";
import { videoMemoriesEnabled } from "@/lib/video-memory/flag";

/**
 * The landing page used to open on a dark photo, so it set a dark status bar
 * and ran the photo up underneath it. It now opens on cream paper with
 * watercolour washes, so the status bar matches the paper instead.
 * `viewport-fit=cover` is kept: the washes run up under the notch, and the
 * hero pads its content by the safe-area inset.
 */
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#fcf7f2",
};

/**
 * Rebuilt at most an hour after it is served, so a sale's price and its end
 * date reach the page without a deploy.
 */
export const revalidate = 3600;

/** Title and description are the site's defaults, set in the root layout. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  appleWebApp: { statusBarStyle: "default" },
};

export default function Home() {
  return (
    <>
      {/* Who we are, the book and its price, and the FAQ exactly as it renders. */}
      <JsonLd
        data={[
          organizationLd(),
          productLd({
            path: "/",
            description:
              "A hardcover book of your pet's life, made from your photos. We sort them into chapters by the times and places of their life and write their story. 8.5 x 8.5 inches, the digital PDF included.",
          }),
          faqPageLd(buildFaqs(videoMemoriesEnabled())),
        ]}
      />
      <LandingPage />
    </>
  );
}
