import type { Metadata, Viewport } from "next";
import {
  Caveat,
  Cormorant_Garamond,
  Inter,
  Merienda,
  Playfair_Display,
} from "next/font/google";
import { brand } from "@/lib/brand";
import { TEASER_PAGE_COUNT } from "@/lib/book/teaser";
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

/** The home page's title and description, also used when a page is shared. */
const DEFAULT_TITLE = "Pet Memory Book From Your Photos, Hardcover | ourTailTales";
const DEFAULT_DESCRIPTION =
  `Drop in your dog or cat's photos. We sort them into chapters, write their story and print a hardcover. See a free ${TEASER_PAGE_COUNT}-page preview first.`;

/**
 * Every page's title is "<its own title> | ourTailTales" unless it says
 * otherwise; the home page takes the default. The share image comes from
 * `opengraph-image.tsx` and `twitter-image.tsx` beside this file.
 */
export const metadata: Metadata = {
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${brand.name}`,
  },
  description: DEFAULT_DESCRIPTION,
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? `https://${brand.domain}`,
  ),
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    siteName: brand.name,
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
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
