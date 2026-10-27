import { z } from "zod";

import { CENTROID_PRECISION } from "@/lib/geo";
import { SITE_URL, readEnv, routeError } from "@/lib/env";
import { LIMITS, enforceRateLimit } from "@/lib/rate-limit";

import { createGeocoder, preferredLanguages } from "@/app/api/geocode/nominatim";

/**
 * Reverse geocoding for chapter place labels.
 *
 * Only reduced-precision cluster centroids arrive here — never individual photo
 * coordinates. Only city, region, and country are returned, so the book can
 * name a place without ever exposing a home address.
 *
 * Each place also carries `kind` — which sort of settlement `city` names
 * (`city`, `town`, `village`, `hamlet`, …; see `PlaceKind`). It is an extra
 * field on the same object, so a consumer reading `PlaceLabel` is unchanged.
 *
 * Names come back in the customer's language, read from the request's own
 * Accept-Language header (which the browser sends with every fetch). The
 * lookups themselves keep to Nominatim's usage policy — see `./nominatim`.
 */

const requestSchema = z.object({
  points: z
    .array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }))
    .max(5),
});

/**
 * One per server instance, so its cache and its one-a-second queue are
 * shared by every request this instance serves. That is the unit the usage
 * policy can be kept at without a shared store: a few warm instances each
 * keeping to one a second is still far inside what the service tolerates
 * from an application this size, and the cache is what keeps it there.
 */
const geocoder = createGeocoder({
  endpoint: readEnv("GEOCODE_URL") ?? "https://nominatim.openstreetmap.org/reverse",
  apiKey: readEnv("GEOCODE_API_KEY"),
  siteUrl: SITE_URL,
  precision: CENTROID_PRECISION,
});

export async function POST(request: Request): Promise<Response> {
  try {
    const limited = await enforceRateLimit(request, LIMITS.geocode);
    if (limited) return limited;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Invalid coordinates." }, { status: 400 });
    }

    const language = preferredLanguages(request.headers.get("accept-language"));
    const places = [];
    for (const point of parsed.data.points) {
      places.push(
        await geocoder.lookup(coarsen(point.lat), coarsen(point.lng), language, request.signal),
      );
    }

    return Response.json({ places: places.filter((place) => place !== null) });
  } catch (error) {
    return routeError(error, "Could not look up those places.");
  }
}

/** Defence in depth: re-round on the server before calling out. */
function coarsen(value: number): number {
  const factor = 10 ** CENTROID_PRECISION;
  return Math.round(value * factor) / factor;
}
