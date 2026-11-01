import type { Metadata, Viewport } from "next";

import { LandingPage } from "@/components/LandingPage";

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

export const metadata: Metadata = {
  appleWebApp: { statusBarStyle: "default" },
};

export default function Home() {
  return <LandingPage />;
}
