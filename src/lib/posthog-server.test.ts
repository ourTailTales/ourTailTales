import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureServerEvent,
  captureServerException,
  getPostHogClient,
} from "@/lib/posthog-server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function withMissingPostHogConfigInDevelopment(): void {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
}

describe("a missing PostHog token in development", () => {
  it("warns rather than throwing", () => {
    withMissingPostHogConfigInDevelopment();
    const warned = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => getPostHogClient()).not.toThrow();
    expect(getPostHogClient()).toBeNull();
    expect(warned).toHaveBeenCalled();
  });

  /**
   * This is the regression: a webhook that marks an order paid and then
   * records an analytics event must finish regardless of whether analytics
   * is configured. It used to throw here, which stranded an already-charged
   * order between "paid" and ever reaching the printer.
   */
  it("lets captureServerEvent resolve instead of aborting its caller", async () => {
    withMissingPostHogConfigInDevelopment();
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      captureServerEvent("order-1", "order_completed", { revenue: 49.99 }),
    ).resolves.toBeUndefined();
  });

  it("lets captureServerException resolve instead of aborting its caller", async () => {
    withMissingPostHogConfigInDevelopment();
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      captureServerException(new Error("boom"), "order-1"),
    ).resolves.toBeUndefined();
  });
});

describe("where server-side events are recorded", () => {
  function withPostHogConfigured(): void {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
  }

  it("records nothing from a local server, even one built for production", () => {
    withPostHogConfigured();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "");

    expect(getPostHogClient()).toBeNull();
  });

  it("records nothing when VERCEL_ENV comes from a pulled development file", () => {
    withPostHogConfigured();
    vi.stubEnv("VERCEL_ENV", "development");

    expect(getPostHogClient()).toBeNull();
  });

  it.each(["production", "preview"])("records from a %s deployment", (env) => {
    withPostHogConfigured();
    vi.stubEnv("VERCEL_ENV", env);

    expect(getPostHogClient()).not.toBeNull();
  });
});
