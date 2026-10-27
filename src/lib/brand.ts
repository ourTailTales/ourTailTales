/**
 * Brand color constants for non-CSS contexts (Stripe appearance, PDF rgb, etc.).
 * Keep in sync with docs/BRAND_GUIDELINES.md and src/app/globals.css.
 */
export const brand = {
  name: "ourTailTales",
  domain: "ourtailtales.com",
  line: "Their life, in chapters.",
  instagram: {
    handle: "officialourtailtales",
    url: "https://www.instagram.com/officialourtailtales/",
  },
  /** Landing / cover title — problem-first hook. */
  title: "Their story is still in your camera roll.",
  /** Hero subtitle — bridges the problem to the free offer. */
  subtitle:
    "Enter your email and we\'ll send their free story straight to your inbox.",
  logo: {
    /** Web-optimized mark for headers and UI. Source master: `logo.png`. */
    src: "/branding/logo-512.png",
    master: "/branding/logo.png",
    alt: "ourTailTales, book with paw print",
  },
  colors: {
    /* The legacy names hold the scrapbook palette, as in globals.css. */
    periwinkle: "#B83F62",
    periwinkleDeep: "#9C3352",
    periwinkleWash: "#FBEAE6",
    memoryBlue: "#DCE6F5",
    lavender: "#E9E0F5",
    sage: "#B4C8A6",
    sageDeep: "#4A6B45",
    petal: "#F4C7C3",
    ink: "#3B2A31",
    inkSoft: "#6A4C57",
    inkFaint: "#785A64",
    line: "#E8D9D3",
    cloud: "#FFF8F4",
    /** Warm page background used across the landing page and the app. */
    cream: "#FCF7F2",
    white: "#FFFFFF",
  },
} as const;

/** pdf-lib rgb helpers (0–1 channels) from brand hex. */
export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace("#", "");
  const n = Number.parseInt(cleaned, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}
