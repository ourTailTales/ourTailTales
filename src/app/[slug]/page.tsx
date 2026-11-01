import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/seo/JsonLd";
import { SearchLandingPage, pageFaqs } from "@/components/seo/SearchLandingPage";
import { brand } from "@/lib/brand";
import { breadcrumbLd, faqPageLd, productLd } from "@/lib/seo/jsonLd";
import { LANDING_PAGES, landingPageBySlug } from "@/lib/seo/landingPages";

/**
 * The pages people reach from search (/dog-memorial-book, /designs, ...),
 * one template filled from `src/lib/seo/landingPages.ts`.
 *
 * Every page is built ahead of time, and any other address at this level is
 * a 404 rather than an attempt to render it: the real top-level routes
 * (api, book, checkout, create, ...) are their own folders and always win
 * over this one.
 */
export const dynamicParams = false;

/** Rebuilt at most an hour after it is served, as the home page is, so a sale's price and end date stay current. */
export const revalidate = 3600;

export function generateStaticParams() {
  return LANDING_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata(
  { params }: PageProps<"/[slug]">,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { slug } = await params;
  const page = landingPageBySlug(slug);
  if (!page) return {};
  const path = `/${page.slug}`;
  // Setting this page's Open Graph and X fields replaces the layout's, so the
  // share image the root `opengraph-image.tsx` made is carried over by hand.
  const inherited = await parent;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path },
    openGraph: {
      title: page.title,
      description: page.description,
      url: path,
      siteName: brand.name,
      type: "website",
      locale: "en_US",
      images: inherited.openGraph?.images,
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: inherited.twitter?.images,
    },
  };
}

export default async function SearchPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const page = landingPageBySlug(slug);
  if (!page) notFound();
  const path = `/${page.slug}`;
  return (
    <>
      <JsonLd
        data={[
          productLd({ path, description: page.description }),
          faqPageLd(pageFaqs(page)),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: page.label, path },
          ]),
        ]}
      />
      <SearchLandingPage page={page} />
    </>
  );
}
