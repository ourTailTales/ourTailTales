import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LruCache,
  createGeocoder,
  placeFromNominatim,
  preferredLanguages,
  type GeocoderOptions,
} from "@/app/api/geocode/nominatim";

const SITE = "https://ourtailtales.example";

/**
 * Real timers would make the one-a-second queue a slow test, and a clock the
 * test moves by hand would move at the wrong moment for requests that
 * reserve their turns together. Vitest's fake timers are both: `Date.now`
 * and `setTimeout` move together, and only when the test says so.
 */
function fakeClock() {
  const sleeps: number[] = [];
  return {
    now: () => Date.now(),
    sleep: (ms: number) => {
      sleeps.push(ms);
      return new Promise<void>((resolve) => setTimeout(resolve, ms));
    },
    advance: (ms: number) => vi.advanceTimersByTime(ms),
    sleeps,
  };
}

/** Runs the lookups to completion, letting fake time pass as they wait. */
async function settle<T>(work: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return work;
}

const odense = {
  address: {
    house_number: "12",
    road: "Vestergade",
    suburb: "Centrum",
    city: "Odense",
    state: "Region of Southern Denmark",
    country: "Denmark",
    postcode: "5000",
  },
};

function geocoder(fetchImpl: GeocoderOptions["fetch"], extra: Partial<GeocoderOptions> = {}) {
  const clock = fakeClock();
  const instance = createGeocoder({
    endpoint: "https://nominatim.example/reverse",
    siteUrl: SITE,
    fetch: fetchImpl,
    now: clock.now,
    sleep: clock.sleep,
    ...extra,
  });
  return { instance, clock };
}

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("preferredLanguages", () => {
  it("reads the header in its own order of preference, with English as the fallback", () => {
    expect(preferredLanguages("da-DK,da;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("da-DK,da,en-US");
    expect(preferredLanguages("de;q=0.5, fr")).toBe("fr,de,en");
    expect(preferredLanguages("en-GB,en;q=0.9")).toBe("en-GB,en");
  });

  it("defaults to English", () => {
    expect(preferredLanguages(null)).toBe("en");
    expect(preferredLanguages("")).toBe("en");
    expect(preferredLanguages("*")).toBe("en");
  });

  it("drops anything that is not a language tag, and refused languages", () => {
    expect(preferredLanguages("da&zoom=18,<script>,sv;q=0,nb")).toBe("nb,en");
    expect(preferredLanguages("zh-Hans-CN")).toBe("zh-Hans-CN,en");
  });

  it("keeps at most three, ignoring repeats", () => {
    expect(preferredLanguages("da,DA,sv,nb,fi")).toBe("da,sv,nb,en");
  });
});

describe("placeFromNominatim", () => {
  it("keeps the settlement, the region and the country, and nothing nearer", () => {
    expect(placeFromNominatim(odense)).toEqual({
      city: "Odense",
      region: "Region of Southern Denmark",
      country: "Denmark",
      kind: "city",
    });
  });

  it("says what kind of place the name is", () => {
    expect(placeFromNominatim({ address: { village: "Skagen", country: "Denmark" } })).toEqual({
      city: "Skagen",
      country: "Denmark",
      kind: "village",
    });
    expect(placeFromNominatim({ address: { hamlet: "Lille Vildmose" } })?.kind).toBe("hamlet");
    expect(placeFromNominatim({ address: { town: "A", village: "B" } })).toMatchObject({
      city: "A",
      kind: "town",
    });
    expect(placeFromNominatim({ address: { state: "Tyrol", country: "Austria" } })?.kind).toBe(
      "state",
    );
    expect(placeFromNominatim({ address: { country: "Denmark" } })?.kind).toBe("country");
  });

  it("is null for an answer that names nothing", () => {
    expect(placeFromNominatim({ error: "Unable to geocode" })).toBeNull();
    expect(placeFromNominatim({ address: { road: "Somewhere" } })).toBeNull();
  });
});

describe("LruCache", () => {
  it("forgets the entry used longest ago", () => {
    const cache = new LruCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.has("a")).toBe(true);
    expect(cache.has("b")).toBe(false);
    expect(cache.size).toBe(2);
  });
});

describe("createGeocoder", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks in the customer's language, at village zoom, as ourTailTales", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock);
    await instance.lookup(55.4, 10.39, "da-DK,da,en");

    const [url, init] = fetchMock.mock.calls[0]! as unknown as [URL, RequestInit];
    expect(url.searchParams.get("accept-language")).toBe("da-DK,da,en");
    expect(url.searchParams.get("zoom")).toBe("12");
    expect(url.searchParams.get("addressdetails")).toBe("1");
    expect(url.searchParams.get("extratags")).toBe("1");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    const headers = init.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe(`ourTailTales/1.0 (+${SITE})`);
    expect(headers.Referer).toBe(SITE);
    expect(headers["User-Agent"]).not.toMatch(/@/);
  });

  it("answers a repeat from the cache, per language", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock);

    const first = await settle(instance.lookup(55.4, 10.39, "en"));
    const again = await settle(instance.lookup(55.4, 10.39, "en"));
    expect(again).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await settle(instance.lookup(55.4, 10.39, "da,en"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(instance.cached).toBe(2);
  });

  it("caches an answer that names nothing, but never a failure", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(ok({ error: "Unable to geocode" }))
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(ok(odense));
    const { instance } = geocoder(fetchMock);

    expect(await settle(instance.lookup(0, 0, "en"))).toBeNull();
    expect(await settle(instance.lookup(0, 0, "en"))).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(await settle(instance.lookup(55.4, 10.39, "en"))).toBeNull();
    expect(await settle(instance.lookup(55.4, 10.39, "en"))).toBeNull();
    expect(await settle(instance.lookup(55.4, 10.39, "en"))).toMatchObject({ city: "Odense" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("keeps at most one request a second", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock);
    const starts: number[] = [];
    fetchMock.mockImplementation(async () => {
      starts.push(Date.now());
      return ok(odense);
    });

    await settle(
      Promise.all([
        instance.lookup(1, 1, "en"),
        instance.lookup(2, 2, "en"),
        instance.lookup(3, 3, "en"),
      ]),
    );
    expect(starts).toHaveLength(3);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(1_000);
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(1_000);
  });

  it("does not wait once the next request is a second away already", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance, clock } = geocoder(fetchMock);
    await settle(instance.lookup(1, 1, "en"));
    clock.advance(5_000);
    await settle(instance.lookup(2, 2, "en"));
    expect(clock.sleeps).toEqual([]);
  });

  it("gives up on a name rather than keep someone waiting too long for a turn", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock, { maxWaitMs: 1_500 });
    const results = await settle(
      Promise.all([1, 2, 3, 4].map((n) => instance.lookup(n, n, "en"))),
    );
    // Turns at 0 s, 1 s and 2 s would be waited for; 3 s is past the limit.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(results.filter((place) => place === null)).toHaveLength(2);
  });

  it("holds everybody off after the service says it is overloaded", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValue(ok(odense));
    const { instance, clock } = geocoder(fetchMock, { backoffMs: 30_000, maxWaitMs: 60_000 });

    expect(await settle(instance.lookup(1, 1, "en"))).toBeNull();
    await settle(instance.lookup(2, 2, "en"));
    expect(clock.sleeps.at(-1)).toBeGreaterThanOrEqual(29_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shares one request between two asks for the same point at once", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock);
    const [a, b] = await Promise.all([
      instance.lookup(55.4, 10.39, "en"),
      instance.lookup(55.4, 10.39, "en"),
    ]);
    expect(a).toEqual(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends the provider key only when there is one", async () => {
    const fetchMock = vi.fn(async () => ok(odense));
    const { instance } = geocoder(fetchMock, { apiKey: "k" });
    await instance.lookup(1, 1, "en");
    const [url] = fetchMock.mock.calls[0]! as unknown as [URL];
    expect(url.searchParams.get("key")).toBe("k");
  });
});
