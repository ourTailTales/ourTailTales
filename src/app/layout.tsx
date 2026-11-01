import type { Metadata, Viewport } from "next";
import {
  Caveat,
  Cormorant_Garamond,
  Inter,
  Merienda,
  Playfair_Display,
} from "next/font/google";
import { brand } from "@/lib/brand";
import { SkipLink } from "@/components/SkipLink";
import { bookFontVariables } from "@/components/book-viewer/bookFonts";
import "./globals.css";
import { VercelAnalytics } from "@/components/VercelAnalytics";

const display = Merienda({
  variable: "--font-display-face",
  subsets: ["latin"],
  weight: ["400", "700"],
});

/** Literary cover titles — distinct from UI display. */
const cover = Cormorant_Garamond({
  variable: "--font-cover-face",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  // Italic for the back cover's pull-quote.
  style: ["normal", "italic"],
});

const body = Inter({
  variable: "--font-body-face",
  subsets: ["latin"],
});

/**
 * Extra cover-font options, offered in the cover editor alongside
 * display/cover/body. 400 and 700 also set the Modern and Vintage book
 * designs' headings, matching the faces the PDF embeds.
 */
const playfair = Playfair_Display({
  variable: "--font-playfair-face",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  // Only the book itself uses this face. Not preloaded, so the landing page,
  // checkout and the legal pages do not fetch it before they can paint.
  preload: false,
});

const caveat = Caveat({
  variable: "--font-caveat-face",
  subsets: ["latin"],
  // As above: a book face, fetched when a book is on screen.
  preload: false,
  // 600 is the book's handwriting (captions, the title page); the PDF embeds
  // the same weight.
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: `${brand.name} | ${brand.line}`,
  description:
    "Drop in your pet's photo album. ourTailTales organizes the years, builds the chapters, and creates a hardcover book you can keep forever.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? `https://${brand.domain}`,
  ),
  openGraph: {
    title: `${brand.name} | ${brand.line}`,
    description:
      "Turn their camera roll into the story of their life. A hardcover keepsake from the moments you shared.",
    siteName: brand.name,
    type: "website",
    images: [{ url: brand.logo.src, width: 512, height: 512, alt: brand.name }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf7f2",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${cover.variable} ${body.variable} ${playfair.variable} ${caveat.variable} ${bookFontVariables} brand-atmosphere antialiased`}
    >
      <body className="min-h-dvh flex flex-col text-ink">
        <SkipLink />
        {children}
        <VercelAnalytics />
      </body>
    </html>
  );
}
