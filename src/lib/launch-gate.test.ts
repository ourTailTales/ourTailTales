import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { launchGate } from "@/lib/launch-gate";
import { EARLY_ACCESS_COOKIE, isBookMakingPath, mayMakeBooks } from "@/lib/launch";

const KEY = "tester-key-0123456789abcdef";

function request(path: string, cookie?: string): NextRequest {
  const headers = cookie ? { cookie: `${EARLY_ACCESS_COOKIE}=${cookie}` } : undefined;
  return new NextRequest(new URL(path, "https://www.ourtailtales.com"), { headers });
}

afterEach(() => vi.unstubAllEnvs());

describe("launch gate, before launch", () => {
  beforeEach(() => vi.stubEnv("VERCEL_ENV", "production"));

  it("sends /create back to the home page", () => {
    vi.stubEnv("EARLY_ACCESS_KEY", KEY);
    const response = launchGate(request("/create"));
    expect(response?.status).toBe(307);
    expect(new URL(response!.headers.get("location")!).pathname).toBe("/");
  });

  it("refuses the routes that write a book", async () => {
    for (const path of ["/api/story", "/api/profile"]) {
      const response = launchGate(request(path));
      expect(response?.status).toBe(403);
      expect(await response!.json()).toEqual({ error: "Book-making opens on November 1st." });
    }
  });

  it("leaves everything else alone", () => {
    for (const path of ["/", "/book/abc", "/library", "/api/stripe/webhook", "/api/drafts/x", "/creator"]) {
      expect(launchGate(request(path))).toBeNull();
    }
  });

  it("lets a tester in once the link has set the cookie", () => {
    vi.stubEnv("EARLY_ACCESS_KEY", KEY);
    const response = launchGate(request(`/create?access=${KEY}`));
    expect(response?.status).toBe(307);
    expect(response!.headers.get("location")).toBe("https://www.ourtailtales.com/create");
    const set = response!.cookies.get(EARLY_ACCESS_COOKIE);
    expect(set?.value).toBe(KEY);
    expect(set?.httpOnly).toBe(true);

    expect(launchGate(request("/create", KEY))).toBeNull();
    expect(launchGate(request("/api/story", KEY))).toBeNull();
  });

  it("ignores a wrong key, and a key too short to be a secret", () => {
    vi.stubEnv("EARLY_ACCESS_KEY", KEY);
    const wrong = launchGate(request("/create?access=nope"));
    expect(wrong!.cookies.get(EARLY_ACCESS_COOKIE)).toBeUndefined();
    expect(launchGate(request("/create", "nope"))?.status).toBe(307);

    vi.stubEnv("EARLY_ACCESS_KEY", "short");
    expect(mayMakeBooks("short")).toBe(false);
  });

  it("never lets anyone in on an empty cookie when no key is set", () => {
    vi.stubEnv("EARLY_ACCESS_KEY", "");
    expect(mayMakeBooks("")).toBe(false);
    expect(launchGate(request("/create", ""))?.status).toBe(307);
  });
});

describe("launch gate, after launch", () => {
  it("opens book-making to everyone", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_LAUNCH_OPEN", "true");
    expect(launchGate(request("/create"))).toBeNull();
    expect(launchGate(request("/api/story"))).toBeNull();
  });
});

describe("launch gate, outside production", () => {
  it("stays open in local development and on preview deployments", () => {
    for (const env of ["", "development", "preview"]) {
      vi.stubEnv("VERCEL_ENV", env || undefined);
      expect(launchGate(request("/create"))).toBeNull();
      expect(launchGate(request("/api/story"))).toBeNull();
    }
  });
});

describe("isBookMakingPath", () => {
  it("knows the pages and routes that make a book", () => {
    expect(isBookMakingPath("/create")).toBe("page");
    expect(isBookMakingPath("/create/anything")).toBe("page");
    expect(isBookMakingPath("/api/story")).toBe("api");
    expect(isBookMakingPath("/api/profile")).toBe("api");
    expect(isBookMakingPath("/creator")).toBeNull();
    expect(isBookMakingPath("/api/stories")).toBeNull();
  });
});
