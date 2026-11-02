import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { THEMES, designById, designPage, designPageAlt, hasSamples } from "@/components/landing/designs";
import { parseStartPreset } from "@/lib/book/startPreset";
import { LANDING_PAGES, designStartPath, landingPageBySlug, startPath } from "@/lib/seo/landingPages";

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Every piece of customer copy a page carries. */
const copyOf = (page: (typeof LANDING_PAGES)[number]) => [
  page.title,
  page.description,
  page.label,
  page.eyebrow,
  page.h1,
  page.designsHeading,
  page.designsNote,
  ...page.intro,
  ...page.faqs.flatMap((faq) => [faq.question, faq.answer]),
];

describe("search landing pages", () => {
  it("have unique slugs that no real route uses", () => {
    const slugs = LANDING_PAGES.map((page) => page.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const routes = readdirSync(join(process.cwd(), "src/app"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("["))
      .map((entry) => entry.name);
    for (const slug of slugs) {
      expect(routes).not.toContain(slug);
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("show only designs that exist, and the designs page shows all of them", () => {
    for (const page of LANDING_PAGES) {
      expect(page.designs.length).toBeGreaterThan(0);
      for (const id of page.designs) expect(() => designById(id)).not.toThrow();
    }
    const all = LANDING_PAGES.find((page) => page.slug === "designs");
    expect(all?.designs).toEqual(THEMES.map((theme) => theme.id));
  });

  it("carry 150 to 300 words of copy and 3 to 5 questions of their own", () => {
    for (const page of LANDING_PAGES) {
      const count = words(page.intro.join(" "));
      expect(count, page.slug).toBeGreaterThanOrEqual(150);
      expect(count, page.slug).toBeLessThanOrEqual(300);
      // A price question is added at render time, for 4 to 6 in all.
      expect(page.faqs.length, page.slug).toBeGreaterThanOrEqual(3);
      expect(page.faqs.length, page.slug).toBeLessThanOrEqual(5);
    }
  });

  it("keep titles and descriptions to a length search results show", () => {
    for (const page of LANDING_PAGES) {
      // The layout adds " | ourTailTales" (15 characters).
      expect(page.title.length + 15, page.slug).toBeLessThanOrEqual(66);
      expect(page.description.length, page.slug).toBeLessThanOrEqual(160);
    }
  });

  it("follow the brand's copy rules", () => {
    for (const page of LANDING_PAGES) {
      for (const text of copyOf(page)) {
        // No dashes used as pauses.
        expect(text, page.slug).not.toMatch(/[–—]| - /);
        // The brand is written one way.
        expect(text, page.slug).not.toMatch(/\bTail Tales\b/i);
        for (const name of text.match(/ourtailtales/gi) ?? []) expect(name, page.slug).toBe("ourTailTales");
        // Nothing the brand avoids.
        expect(text.toLowerCase(), page.slug).not.toMatch(/rainbow bridge|angel|funeral|\bai\b|artificial intelligence|algorithm|\breviews?\b|\bratings?\b|\bstars? out of/);
      }
    }
  });

  it("start the book in the design each page leads with", () => {
    const starts = Object.fromEntries(LANDING_PAGES.map((page) => [page.slug, startPath(page)]));
    expect(starts).toEqual({
      "dog-memorial-book": "/create?design=forgetmenot&species=dog",
      "cat-memorial-book": "/create?design=meadow&species=cat",
      "dog-photo-book": "/create?design=seaside&species=dog",
      "cat-photo-book": "/create?design=cafe&species=cat",
      "pet-loss-gift": "/create?design=forgetmenot",
      "puppy-first-year-book": "/create?design=treats&species=dog",
      designs: "/create",
    });
    // Every link a page makes is one the create page reads back.
    for (const page of LANDING_PAGES) {
      for (const id of page.designs) {
        const path = designStartPath(page, id);
        const preset = parseStartPreset(new URL(path, "https://example.com").searchParams);
        expect(preset?.design, `${page.slug} ${id}`).toBe(id);
      }
    }
  });

  it("show cats' sample pages on the pages about cats, and the dog's everywhere else", () => {
    for (const page of LANDING_PAGES) {
      const samples = page.samples ?? "dog";
      expect(samples === "cat", page.slug).toBe(page.slug.startsWith("cat-"));
      for (const id of page.designs) {
        expect(hasSamples(id, samples), `${page.slug} ${id}`).toBe(true);
        for (const which of ["opener", "photos"] as const) {
          const src = designPage(id, which, samples);
          expect(existsSync(join(process.cwd(), "public", src)), src).toBe(true);
          if (samples === "cat") {
            expect(src).toMatch(/\/themes\/cat\//);
            expect(designPageAlt(designById(id), which, samples)).toMatch(/\bcat\b/);
            expect(designPageAlt(designById(id), which, samples)).not.toMatch(/\bdog\b/);
          }
        }
      }
    }
  });

  it("never say the samples show a dog on the pages about cats", () => {
    for (const slug of ["cat-memorial-book", "cat-photo-book"]) {
      const page = landingPageBySlug(slug)!;
      const copy = copyOf(page).join(" ");
      expect(copy, slug).not.toMatch(/show a dog|dog's book|dog's photos/i);
      expect(page.designsNote, slug).toMatch(/sample cat's book/);
    }
  });
});
