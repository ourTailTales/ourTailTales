import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelPrintJob,
  findPrintJobByExternalId,
  mapLuluStatus,
  trackingUrlsOf,
} from "@/lib/lulu/client";

describe("trackingUrlsOf", () => {
  it("reads tracking from the line items of a print job, where Lulu puts it", () => {
    expect(
      trackingUrlsOf({
        line_items: [
          { tracking_urls: ["https://track.example/1"], status: { name: "SHIPPED" } },
        ],
      }),
    ).toEqual(["https://track.example/1"]);
  });

  it("reads it from a line item's status messages, and accepts a single string", () => {
    expect(
      trackingUrlsOf({
        line_items: [
          { status: { name: "SHIPPED", messages: { tracking_urls: "https://track.example/2" } } },
        ],
      }),
    ).toEqual(["https://track.example/2"]);
  });

  it("reads it from a status payload's line_item_statuses", () => {
    expect(
      trackingUrlsOf({
        line_item_statuses: [
          { name: "SHIPPED", messages: { tracking_urls: ["https://track.example/3"] } },
        ],
      }),
    ).toEqual(["https://track.example/3"]);
  });

  it("gathers several line items without repeating a link", () => {
    expect(
      trackingUrlsOf({
        line_items: [
          { tracking_urls: ["https://track.example/a"] },
          { tracking_urls: ["https://track.example/a", "https://track.example/b"] },
        ],
      }),
    ).toEqual(["https://track.example/a", "https://track.example/b"]);
  });

  it("is empty when there is nothing to track yet", () => {
    expect(trackingUrlsOf({ line_items: [{ status: { name: "IN_PRODUCTION" } }] })).toEqual([]);
    expect(trackingUrlsOf(null)).toEqual([]);
  });
});

describe("mapLuluStatus", () => {
  it("names every status Lulu publishes", () => {
    for (const status of [
      "CREATED",
      "UNPAID",
      "PAYMENT_IN_PROGRESS",
      "PRODUCTION_DELAYED",
      "PRODUCTION_READY",
      "IN_PRODUCTION",
      "SHIPPED",
      "DELIVERED",
      "REJECTED",
      "ERROR",
      "CANCELED",
    ]) {
      expect(mapLuluStatus(status), status).not.toBeNull();
    }
  });

  it("treats an error at the press as a stop, like a rejection", () => {
    expect(mapLuluStatus("ERROR")).toBe("rejected");
    expect(mapLuluStatus("PRODUCTION_READY")).toBe("submitted");
  });
});

describe("talking to Lulu about one order", () => {
  const calls: { url: string; init?: RequestInit }[] = [];

  beforeEach(() => {
    calls.length = 0;
    process.env.LULU_CLIENT_KEY = "key";
    process.env.LULU_CLIENT_SECRET = "secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (url.includes("/token")) {
          return Response.json({ access_token: "token", expires_in: 3600 });
        }
        if (url.includes("/print-jobs/?")) {
          return Response.json({
            results: [
              { id: 1, external_id: "order-1-r-9" },
              { id: 2, external_id: "order-1" },
            ],
          });
        }
        return Response.json({ name: "CANCELED" });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.LULU_CLIENT_KEY;
    delete process.env.LULU_CLIENT_SECRET;
  });

  it("asks through Lulu's documented search, and keeps only an exact match", async () => {
    const job = await findPrintJobByExternalId("order-1");
    const list = calls.find((call) => call.url.includes("/print-jobs/?"));
    expect(list?.url).toContain("search=order-1");
    expect(list?.url).not.toContain("external_id=");
    expect(job?.id).toBe(2);
  });

  it("cancels through the status endpoint", async () => {
    expect(await cancelPrintJob("42")).toBe(true);
    const put = calls.find((call) => call.init?.method === "PUT");
    expect(put?.url).toMatch(/\/print-jobs\/42\/status\/$/);
    expect(JSON.parse(String(put?.init?.body))).toEqual({ name: "CANCELED" });
  });
});
