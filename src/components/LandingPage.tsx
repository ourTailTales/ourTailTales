import { BookPeek } from "@/components/landing/BookPeek";
import { Faq, FinalCta } from "@/components/landing/Faq";
import { FloralSprite } from "@/components/landing/Florals";
import { Footer } from "@/components/landing/Footer";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingMotion } from "@/components/landing/LandingMotion";
import { LandingHero } from "@/components/landing/LandingHero";
import { ProductListing } from "@/components/landing/ProductListing";
import { ReelSection } from "@/components/landing/ReelSection";
import { ThemeShowcase } from "@/components/landing/ThemeShowcase";
import { videoMemoriesEnabled } from "@/lib/video-memory/flag";

/**
 * The landing page, in the order a visitor's questions come up:
 *
 * 1. What is it? The promise, the book itself, and one button.
 * 2. How much do I have to do? A twenty-second film of the app on a phone.
 *    Only its poster loads until it is near the screen.
 * 3. Is it nice? Flip through real pages.
 * 4. How does it work? Three steps, ending in their hands.
 * 5. Will it feel like *my* pet? The same chapter in three designs.
 * 6. What does it cost, and what if something goes wrong? Prices and promises.
 * 7. Anything else? The FAQ, then the button one last time.
 *
 * Every button on it says the same thing and goes to the same place: /create.
 *
 * The reviews section (`landing/Testimonials.tsx`) is deliberately not
 * rendered. Until real customers have sent real reviews it could only show
 * three empty dashed boxes, and an empty "reviews" section reads as "nobody
 * has bought this" at exactly the moment we are asking someone to. Put it back
 * here, between pricing and the FAQ, once it has real words to show.
 */
export function LandingPage() {
  return (
    // `main-content` is where the skip link points.
    <main id="main-content" className="relative w-full flex-1 overflow-x-clip">
      {/* The flowers every section draws from. Once per page. */}
      <FloralSprite />
      {/* Things rising into place as they scroll into view. */}
      <LandingMotion />

      <LandingHero />
      <ReelSection />
      <BookPeek />
      <HowItWorks videoMemoriesEnabled={videoMemoriesEnabled()} />
      <ThemeShowcase />
      <ProductListing />
      <Faq />
      <FinalCta />
      <Footer />
    </main>
  );
}
