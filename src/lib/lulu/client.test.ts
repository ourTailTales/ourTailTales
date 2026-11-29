import { describe, expect, it, vi } from "vitest";

import { LuluError, isMissingPrintJobError, printJobPath } from "@/lib/lulu/client";

describe("telling a lost print job from a failed call", () => {
  const lost = new LuluError("Lulu /print-jobs/123/ failed (404): Not found.", 404, "/print-jobs/123/");

  it("matches a 404 on that order's own print job", () => {
    expect(isMissingPrintJobError(lost, "123")).toBe(true);
    expect(lost.path).toBe(printJobPath("123"));
  });

  it("keeps the message and is still an Error", () => {
    expect(lost).toBeInstanceOf(Error);
    expect(lost.message).toContain("(404)");
    expect(lost.status).toBe(404);
  });

  it("does not match a sign-in failure, whatever its status", () => {
    const auth = new LuluError(
      "Lulu authentication failed (404). Check LULU_CLIENT_KEY and LULU_CLIENT_SECRET.",
      404,
      "/auth/realms/glasstree/protocol/openid-connect/token",
    );
    expect(isMissingPrintJobError(auth, "123")).toBe(false);
  });

  it("does not match a 404 from another call or another job", () => {
    const lookup = new LuluError("nope (404)", 404, "/print-jobs/?external_id=abc");
    expect(isMissingPrintJobError(lookup, "123")).toBe(false);
    expect(isMissingPrintJobError(lost, "1234")).toBe(false);
    expect(isMissingPrintJobError(lost, "12")).toBe(false);
  });

  it("does not match other statuses on the same path", () => {
    for (const status of [401, 403, 429, 500, 503]) {
      expect(
        isMissingPrintJobError(new LuluError("x", status, "/print-jobs/123/"), "123"),
      ).toBe(false);
    }
  });

  it("does not match an order with no print job, or an error that only reads like one", () => {
    expect(isMissingPrintJobError(lost, null)).toBe(false);
    expect(isMissingPrintJobError(lost, "")).toBe(false);
    expect(
      isMissingPrintJobError(new Error("Lulu /print-jobs/123/ failed (404)"), "123"),
    ).toBe(false);
    expect(isMissingPrintJobError("(404)", "123")).toBe(false);
  });
});

describe("the book we buy from Lulu", () => {
  const ENV_KEYS = ["LULU_ENV", "LULU_CLIENT_KEY", "LULU_CLIENT_SECRET", "LULU_CONTACT_EMAIL", "LULU_POD_PACKAGE_ID"] as const;

  async function capture(run: (client: typeof import("@/lib/lulu/client")) => Promise<unknown>) {
    const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    Object.assign(process.env, {
      LULU_ENV: "sandbox",
      LULU_CLIENT_KEY: "key",
      LULU_CLIENT_SECRET: "secret",
      LULU_CONTACT_EMAIL: "orders@example.com",
      // Something else entirely, as a mistaken variable would be.
      LULU_POD_PACKAGE_ID: "0600X0900BWSTDPB060UW444MXX",
    });
    const bodies: Record<string, unknown>[] = [];
    const realFetch = globalThis.fetch;
    const realError = console.error;
    console.error = () => {};
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (String(url).includes("/openid-connect/token")) {
        return new Response(JSON.stringify({ access_token: "t", expires_in: 3600 }), { status: 200 });
      }
      bodies.push(JSON.parse(String(init?.body ?? "{}")));
      const answer = String(url).includes("/cover-dimensions/")
        ? { width: "19.25", height: "10.25", unit: "inch" }
        : String(url).includes("/shipping-options/")
          ? []
          : { id: 1 };
      return new Response(JSON.stringify(answer), { status: 200 });
    }) as typeof fetch;
    try {
      vi.resetModules();
      await run(await import("@/lib/lulu/client"));
    } finally {
      globalThis.fetch = realFetch;
      console.error = realError;
      for (const key of ENV_KEYS) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
    }
    return bodies;
  }

  const address = {
    name: "Ada Lovelace",
    phone: "415-555-0134",
    street1: "12 Market St",
    street2: "",
    city: "Austin",
    state: "TX",
    postcode: "78701",
    country: "US" as const,
  };

  it("is the 8.5in square casewrap, premium colour, 80# coated, matte, on every call", async () => {
    const bodies = await capture(async (client) => {
      expect(client.HARDCOVER_POD_PACKAGE_ID).toBe("0850X0850.FC.PRE.CW.080CW444.MXX");
      await client.fetchCoverDimensions(124);
      await client.fetchShippingOptions(124, address, 1);
      await client.calculatePrintJobCost({ pageCount: 124, address, shippingLevel: "MAIL", email: "a@example.com" });
      await client.createPrintJob({
        orderId: "order-1",
        title: "Biscuit",
        pageCount: 124,
        interiorUrl: "https://files.example/interior.pdf",
        coverUrl: "https://files.example/cover.pdf",
        address,
        email: "a@example.com",
        shippingLevel: "MAIL",
        quantity: 2,
      });
    });
    const packages = bodies.map((body) =>
      "pod_package_id" in body ? body.pod_package_id : (body.line_items as { pod_package_id: string }[])[0]!.pod_package_id,
    );
    expect(packages).toEqual(Array(4).fill("0850X0850.FC.PRE.CW.080CW444.MXX"));
    const job = bodies[3] as { line_items: Record<string, unknown>[]; shipping_level: string };
    expect(job.line_items[0]).toMatchObject({
      quantity: 2,
      interior: { source_url: "https://files.example/interior.pdf" },
      cover: { source_url: "https://files.example/cover.pdf" },
    });
    expect(job.shipping_level).toBe("MAIL");
  });
});
