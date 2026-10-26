import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  LIMITS: { geocode: { name: "geocode", limit: 1000, windowSeconds: 60 } },
  enforceRateLimit: async () => null,
}));

import { POST } from "@/app/api/geocode/route";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const post = (points: { lat: number; lng: number }[], headers: Record<string, string> = {}) =>
  POST(
    new Request("https://ourtailtales.example/api/geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ points }),
    }),
  );

describe("POST /api/geocode", () => {
  it("asks in the customer's language and returns the kind of place beside the label", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          address: { road: "Strandvejen", village: "Skagen", country: "Denmark" },
        }),
      ),
    );
    const response = await post([{ lat: 57.72, lng: 10.58 }], {
      "Accept-Language": "en-GB,en;q=0.9,da;q=0.5",
    });

    const url = fetchMock.mock.calls[0]![0] as URL;
    expect(url.searchParams.get("accept-language")).toBe("en-GB,en,da");
    expect(await response.json()).toEqual({
      places: [{ city: "Skagen", country: "Denmark", kind: "village" }],
    });
  });

  it("asks in English when the browser sent no language", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ address: { country: "Denmark" } })));
    await post([{ lat: 56.11, lng: 9.01 }]);
    expect((fetchMock.mock.calls[0]![0] as URL).searchParams.get("accept-language")).toBe("en");
  });

  it("re-rounds the point before it leaves", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ address: { country: "Denmark" } })));
    await post([{ lat: 55.123456, lng: 12.987654 }], { "Accept-Language": "sv" });
    const url = fetchMock.mock.calls[0]![0] as URL;
    expect(url.searchParams.get("lat")).toBe("55.12");
    expect(url.searchParams.get("lon")).toBe("12.99");
  });

  it("refuses coordinates that are not coordinates", async () => {
    const response = await post([{ lat: 200, lng: 0 }]);
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
