import { describe, expect, it } from "vitest";

import { redactProperties, redactUrl } from "@/lib/analytics-redact";

describe("redactUrl", () => {
  it("strips the draft secret from an absolute book URL", () => {
    expect(
      redactUrl("https://ourtailtales.com/book/abc-123?k=supersecret"),
    ).toBe("https://ourtailtales.com/book/abc-123?k=redacted");
  });

  it("keeps other parameters intact", () => {
    const out = redactUrl(
      "https://ourtailtales.com/book/abc?k=secret&purchased=true",
    );
    expect(out).toContain("purchased=true");
    expect(out).not.toContain("secret");
  });

  it("handles relative paths without inventing an origin", () => {
    expect(redactUrl("/book/abc?k=secret")).toBe("/book/abc?k=redacted");
  });

  it("leaves untouched anything with no secret in it", () => {
    const plain = "https://ourtailtales.com/create";
    expect(redactUrl(plain)).toBe(plain);
  });

  it("strips the order token from a checkout URL", () => {
    expect(
      redactUrl("https://ourtailtales.com/checkout?order=abc-123&t=ordertoken"),
    ).toBe("https://ourtailtales.com/checkout?order=abc-123&t=redacted");
    // The checkout is a page per step now, and the token rides on every one.
    for (const step of ["address", "shipping", "payment"]) {
      expect(
        redactUrl(`https://ourtailtales.com/checkout/${step}?order=abc&t=ordertoken`),
      ).toBe(`https://ourtailtales.com/checkout/${step}?order=abc&t=redacted`);
    }
  });
});

describe("redactProperties", () => {
  it("scrubs every URL-bearing property, not just $current_url", () => {
    const out = redactProperties({
      $current_url: "https://ourtailtales.com/book/a?k=secret",
      $referrer: "https://ourtailtales.com/book/a?k=secret",
      $initial_current_url: "https://ourtailtales.com/book/a?k=secret",
      chapters: 5,
    });

    expect(JSON.stringify(out)).not.toContain("secret");
    expect(out.chapters).toBe(5);
  });

  it("does not disturb non-string values", () => {
    const out = redactProperties({ chapters: 5, ok: true, missing: null });
    expect(out).toEqual({ chapters: 5, ok: true, missing: null });
  });

  it("catches the order token even with no draft secret present", () => {
    const out = redactProperties({
      $current_url: "https://ourtailtales.com/checkout?order=abc&t=ordertoken",
    });
    expect(JSON.stringify(out)).not.toContain("ordertoken");
  });

  it("keeps lead addresses out of URLs, including the person's initial URL", () => {
    const out = redactProperties({
      $current_url: "https://ourtailtales.com/create?email=a%40b.com",
      $set_once: {
        $initial_current_url: "https://ourtailtales.com/create?email=a%40b.com&utm_source=ig",
      },
    });
    const json = JSON.stringify(out);
    expect(json).not.toContain("a%40b.com");
    expect(json).toContain("utm_source=ig");
  });
});

describe("secrets in arrays and inside text", () => {
  it("redacts an autocaptured element's href", () => {
    const properties = {
      $elements: [{ tag_name: "a", attr__href: "/claim/abc?k=s3cret" }],
    };
    redactProperties(properties);
    expect(properties.$elements[0]?.attr__href).toBe("/claim/abc?k=redacted");
  });

  it("redacts a link inside a longer string", () => {
    const properties = {
      $elements_chain: 'a:attr__href="/book/x?k=s3cret&purchased=true"nth-child="1"',
    };
    redactProperties(properties);
    expect(properties.$elements_chain).not.toContain("s3cret");
    expect(properties.$elements_chain).toContain("purchased=true");
  });

  it("redacts the token on a signed file link", () => {
    const properties = {
      $external_click_url:
        "https://x.supabase.co/storage/v1/object/sign/book-previews/drafts/a/clean.pdf?token=eyJabc",
    };
    redactProperties(properties);
    expect(properties.$external_click_url).toContain("token=redacted");
  });
});
