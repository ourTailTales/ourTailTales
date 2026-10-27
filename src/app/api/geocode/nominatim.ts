import type { PlaceKind, PlaceLabel } from "@/types/book";

/**
 * The reverse geocoder behind `POST /api/geocode`, kept out of the route file
 * so its cache and its queue can be tested with a fake clock and a fake
 * fetch, and so the route only exports what Next.js expects of one.
 *
 * Nominatim is a free service run by volunteers, and its usage policy is the
 * contract for using it: an application that identifies itself, no more than
 * one request a second, and results cached rather than asked for again. Each
 * of those is here, per server instance:
 *
 * - A User-Agent and Referer naming ourTailTales and its site. Never a
 *   person's email address: a header is logged by somebody else's server,
 *   and an address in it is an address handed out.
 * - One request at a time, at least `minIntervalMs` apart, through a queue
 *   that hands out start times in order. A request that would have to wait
 *   longer than `maxWaitMs` for its turn is not made: the chapter loses a
 *   place name and keeps its dates, which is what a failed lookup has always
 *   cost it.
 * - A small least-recently-used cache keyed by the rounded point and the
 *   language, so the same walk in the same park, asked for again by a
 *   regenerated chapter or another customer on the same instance, is never
 *   sent twice.
 *
 * A point just outside a village used to come back as the county or the
 * rural municipality around it, and the book printed "Gila County" and
 * "Sherwood No. 159" on its place tags and back cover. An answer that names
 * nothing finer than a county, a municipality or a state is asked for once
 * more, closer in (`detailZoom`), through the same queue, and the closer
 * answer is kept when it names a city, town, village or hamlet. A numbered
 * division ("Sherwood No. 159") or a hamlet that is really a subdivision
 * ("… Summer Homes Unit #1") is never printed as a place name at all.
 */

/** Re-exported from the shared types, where `PlaceLabel` now carries it. */
export type { PlaceKind } from "@/types/book";

/**
 * A `PlaceLabel` plus what kind of place it is. A superset, so a consumer
 * typed on `PlaceLabel` reads it unchanged and never sees the extra field.
 */
export type GeocodedPlace = PlaceLabel & { kind?: PlaceKind };

/**
 * Where `city` is read from, most specific first. Never a suburb, a
 * neighbourhood or a road: those are on the way to an address, and only a
 * settlement is ever printed.
 */
const SETTLEMENT_KEYS = ["city", "town", "village", "hamlet", "municipality", "county"] as const;

/** Kinds that name a place someone would say they had been to. */
const SETTLEMENT_KINDS: ReadonlySet<PlaceKind> = new Set(["city", "town", "village", "hamlet"]);

/** Kinds worth asking about once more, closer in. */
const COARSE_KINDS: ReadonlySet<PlaceKind> = new Set(["county", "municipality", "state"]);

/**
 * Whether a name reads as a place on a page. A numbered division, such as a
 * Canadian rural municipality ("Sherwood No. 159") or a census division, is
 * an administrative label rather than a name; so is a "hamlet" that OSM
 * tags on a numbered subdivision ("Thompson Draw Summer Homes Unit #1").
 */
function printableName(key: (typeof SETTLEMENT_KEYS)[number], name: string): boolean {
  if (/#|\bNo\.?\s*\d/i.test(name)) return false;
  if (key === "hamlet" && /\d/.test(name)) return false;
  return true;
}

/** The shape of the Nominatim `jsonv2` reverse answer this reads. */
type NominatimReverse = {
  address?: Record<string, string | undefined>;
  error?: string;
};

/**
 * The label for one Nominatim answer, or null when it names nothing.
 *
 * Only city, region and country leave this function, whatever else the
 * answer carried — `addressdetails` returns the whole address, house number
 * and all, and none of it below the settlement is ever wanted.
 */
export function placeFromNominatim(data: NominatimReverse): GeocodedPlace | null {
  const address = data.address ?? {};
  const settlementKey = SETTLEMENT_KEYS.find((key) => {
    const name = address[key]?.trim();
    return Boolean(name) && printableName(key, name!);
  });
  const city = settlementKey ? address[settlementKey]!.trim() : undefined;
  const region = (address.state ?? address.region)?.trim() || undefined;
  const country = address.country?.trim() || undefined;

  if (!city && !region && !country) return null;
  const kind: PlaceKind = settlementKey ?? (region ? "state" : "country");
  return {
    ...(city ? { city } : {}),
    ...(region ? { region } : {}),
    ...(country ? { country } : {}),
    kind,
  };
}

/** A language tag as browsers send them: `da`, `en-US`, `zh-Hans-CN`. */
const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/;
const MAX_LANGUAGES = 3;
export const DEFAULT_LANGUAGE = "en";

/**
 * The customer's languages, for Nominatim's `accept-language`, from the
 * request's own Accept-Language header.
 *
 * Without it Nominatim answers in each place's local language, so a book
 * written in English called Denmark "Danmark". In order of the header's own
 * preference, at most three, with English last as the fallback for a place
 * that has no name in any of them — better than the local script for a
 * reader who could not read it. Anything that is not a plain language tag is
 * dropped: this goes into a URL and into a cache key.
 *
 * The case of each tag is kept as sent. Nominatim matches tags against OSM's
 * `name:<tag>` keys, some of which are mixed case (`zh-Hans`), and adds a
 * tag's bare language (`en` for `en-US`) itself.
 */
export function preferredLanguages(header: string | null | undefined): string {
  const ranked = (header ?? "")
    .split(",")
    .map((part, order) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
      return { tag: tag.trim(), weight: q ? Number(q.slice(2)) : 1, order };
    })
    .filter(
      (entry) =>
        LANGUAGE_TAG.test(entry.tag) && Number.isFinite(entry.weight) && entry.weight > 0,
    )
    .sort((a, b) => b.weight - a.weight || a.order - b.order);

  const tags: string[] = [];
  for (const { tag } of ranked) {
    if (!tags.some((seen) => seen.toLowerCase() === tag.toLowerCase())) tags.push(tag);
    if (tags.length === MAX_LANGUAGES) break;
  }
  if (!tags.some((tag) => tag.toLowerCase().split("-")[0] === DEFAULT_LANGUAGE)) {
    tags.push(DEFAULT_LANGUAGE);
  }
  return tags.join(",");
}

/**
 * A least-recently-used map of at most `capacity` entries. A `Map` keeps
 * insertion order, so a hit is moved to the back and the front is always
 * the entry used longest ago.
 */
export class LruCache<Key, Value> {
  private readonly entries = new Map<Key, Value>();

  constructor(private readonly capacity: number) {}

  get(key: Key): Value | undefined {
    if (!this.entries.has(key)) return undefined;
    const value = this.entries.get(key)!;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  has(key: Key): boolean {
    return this.entries.has(key);
  }

  set(key: Key, value: Value): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.capacity) {
      this.entries.delete(this.entries.keys().next().value as Key);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}

export type GeocoderOptions = {
  /** The reverse endpoint, `GEOCODE_URL` or the public Nominatim one. */
  endpoint: string;
  /** For a hosted Nominatim-compatible provider that takes one. */
  apiKey?: string;
  /** The site the requests come from, for the User-Agent and the Referer. */
  siteUrl: string;
  /**
   * Nominatim zoom. 12 is town and borough level: a village's own name where
   * 10 would have named the county around it, and still nowhere near a
   * street, which starts at 16.
   */
  zoom?: number;
  /**
   * The zoom asked at, once, when the first answer names only a county, a
   * municipality or a state. 15 is "any settlement": the village a point
   * just outside of falls in, still short of a street.
   */
  detailZoom?: number;
  /** Least time between the starts of two requests. Nominatim's policy is one a second. */
  minIntervalMs?: number;
  /** Longest a lookup will wait for its turn before giving up on the name. */
  maxWaitMs?: number;
  /** How long to hold off everybody after the service says it is overloaded. */
  backoffMs?: number;
  /** How many answers to remember. */
  cacheSize?: number;
  /** Per-request timeout. */
  timeoutMs?: number;
  /** Decimal places the cache key is rounded to, matching what the browser sends. */
  precision?: number;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export type Geocoder = {
  /** The place at this point, in these languages, or null. Never throws. */
  lookup(
    lat: number,
    lng: number,
    language: string,
    signal?: AbortSignal,
  ): Promise<GeocodedPlace | null>;
  /** How many answers are cached, for the tests. */
  readonly cached: number;
};

export function createGeocoder(options: GeocoderOptions): Geocoder {
  const {
    endpoint,
    apiKey,
    siteUrl,
    zoom = 12,
    detailZoom = 15,
    minIntervalMs = 1_000,
    maxWaitMs = 10_000,
    backoffMs = 30_000,
    cacheSize = 500,
    timeoutMs = 6_000,
    precision = 2,
  } = options;
  const fetchImpl = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  // Answers, including "nothing here" (the middle of a lake names no town),
  // which is an answer too and just as worth not asking for twice. Failures
  // are never cached: a timeout says nothing about the place.
  const cache = new LruCache<string, GeocodedPlace | null>(cacheSize);
  // The same point asked for twice at once — two chapters of one walk being
  // written side by side — shares one request rather than queueing two.
  const inFlight = new Map<string, Promise<GeocodedPlace | null>>();
  let nextStart = 0;

  /**
   * Reserves the next start time, synchronously so that callers are served
   * in the order they asked, then waits for it. False when the wait would be
   * longer than anybody should be kept for a place name.
   */
  const takeTurn = async (): Promise<boolean> => {
    const at = now();
    const start = Math.max(at, nextStart);
    if (start - at > maxWaitMs) return false;
    nextStart = start + minIntervalMs;
    if (start > at) await sleep(start - at);
    return true;
  };

  const userAgent = `ourTailTales/1.0 (+${siteUrl})`;

  /** One answer from the service: a place, "nothing here" (null), or a failure. */
  const ask = async (
    lat: number,
    lng: number,
    language: string,
    atZoom: number,
    signal?: AbortSignal,
  ): Promise<{ place: GeocodedPlace | null } | "failed"> => {
    if (!(await takeTurn()) || signal?.aborted) return "failed";

    const url = new URL(endpoint);
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("zoom", String(atZoom));
    url.searchParams.set("addressdetails", "1");
    // The place's own OSM tags (`place=village`, `capital=yes`). Nothing
    // reads them yet; they cost nothing extra in the same answer, and are
    // what a finer `kind` would be built from.
    url.searchParams.set("extratags", "1");
    url.searchParams.set("accept-language", language);
    if (apiKey) url.searchParams.set("key", apiKey);

    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetchImpl(url, {
        headers: {
          "User-Agent": userAgent,
          Referer: siteUrl,
          Accept: "application/json",
        },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (response.status === 429 || response.status === 503) {
        // Told to slow down: everyone on this instance waits, rather than
        // the next request finding out the same way a second later.
        nextStart = Math.max(nextStart, now() + backoffMs);
        return "failed";
      }
      if (!response.ok) return "failed";
      return { place: placeFromNominatim((await response.json()) as NominatimReverse) };
    } catch {
      return "failed";
    }
  };

  const request = async (
    lat: number,
    lng: number,
    language: string,
    key: string,
    signal?: AbortSignal,
  ): Promise<GeocodedPlace | null> => {
    const first = await ask(lat, lng, language, zoom, signal);
    // A failed lookup is fine: the chapter falls back to dates alone.
    if (first === "failed") return null;
    const place = first.place;

    if (place?.kind && COARSE_KINDS.has(place.kind) && detailZoom !== zoom) {
      // Only a county, a municipality or a state: once more, closer in.
      const closer = await ask(lat, lng, language, detailZoom, signal);
      if (closer === "failed") {
        // Better than nothing for now, but not remembered: next time the
        // closer answer may come.
        return place;
      }
      if (closer.place?.kind && SETTLEMENT_KINDS.has(closer.place.kind)) {
        cache.set(key, closer.place);
        return closer.place;
      }
    }

    cache.set(key, place);
    return place;
  };

  return {
    async lookup(lat, lng, language, signal) {
      const key = `${lat.toFixed(precision)},${lng.toFixed(precision)}|${language}`;
      if (cache.has(key)) return cache.get(key) ?? null;

      const pending = inFlight.get(key);
      if (pending) return pending;

      const started = request(lat, lng, language, key, signal).finally(() => {
        inFlight.delete(key);
      });
      inFlight.set(key, started);
      return started;
    },
    get cached() {
      return cache.size;
    },
  };
}
