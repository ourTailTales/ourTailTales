import { serializeJsonLd } from "@/lib/seo/jsonLd";

/** Structured data for search engines, one script per object. Renders nothing visible. */
export function JsonLd({ data }: { data: readonly Record<string, unknown>[] }) {
  return (
    <>
      {data.map((item, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }}
        />
      ))}
    </>
  );
}
