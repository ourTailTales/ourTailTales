"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { redactUrl } from "@/lib/analytics-redact";

/**
 * Vercel's page analytics, with the same credentials taken out of each URL
 * that PostHog's are.
 *
 * Both record the address of every page viewed, and a free book's address
 * carries its secret (`?k=`), a checkout's its order token (`?t=`). PostHog
 * was redacted and these were not, so the key to every book went to a second
 * analytics pipeline. A client component of its own because a function
 * cannot be handed from the server layout to these.
 */
export function VercelAnalytics() {
  // Their scripts are served by Vercel's edge at /_vercel/*, which does not
  // exist under `next dev`: every page there logged two 404s and two refused
  // scripts. `next build` sets production for both Vercel environments.
  if (process.env.NODE_ENV !== "production") return null;
  return (
    <>
      <Analytics beforeSend={(event) => ({ ...event, url: redactUrl(event.url) })} />
      <SpeedInsights beforeSend={(event) => ({ ...event, url: redactUrl(event.url) })} />
    </>
  );
}
