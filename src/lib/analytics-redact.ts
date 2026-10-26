/**
 * Keeps live credentials out of analytics.
 *
 * A free book opens at `/book/<id>?k=<secret>`, and each step of the checkout
 * at `/checkout/<step>?order=<id>&t=<orderToken>` — both query parameters are the
 * whole credential, not a lookup key, so anyone holding one can read the
 * book or touch the order. PostHog captures `$current_url` and `$referrer`
 * verbatim, so without this the key to every book and order sits in the
 * analytics pipeline. Wired into `posthog.init`'s `before_send` in
 * `instrumentation-client.ts`, which runs on every event, not only the ones
 * this app calls `track()` on — autocapture and pageviews go through it too.
 *
 * Exported separately from `analytics.ts` so it can be unit tested without
 * pulling posthog-js into the test run.
 */

/**
 * Query parameters that must never leave the browser in an event property.
 * `email` is not a credential, but `/create?email=` put every lead's address
 * into `$current_url` on every event from that page. The address reaches
 * PostHog once, deliberately, as a person property.
 */
const SECRET_PARAMS = ["k", "t", "email", "token"];

/**
 * The same parameters wherever they sit inside a longer string: an
 * autocaptured element's `href` inside `$elements_chain`, or a link in an
 * exception message. `token` is the signature on a Supabase signed URL,
 * which opens the clean PDF it points at for as long as it lasts.
 */
const SECRET_IN_TEXT = new RegExp(
  `([?&](?:${SECRET_PARAMS.join("|")})=)[^&#"'\\s<>]+`,
  "g",
);

const REDACTED = "redacted";

export function redactUrl(value: string): string {
  // Events carry relative paths as well as absolute URLs, so parse against a
  // throwaway base and put back whichever form came in.
  let url: URL;
  try {
    url = new URL(value, "https://redacted.invalid");
  } catch {
    return value;
  }

  let changed = false;
  for (const param of SECRET_PARAMS) {
    if (url.searchParams.has(param)) {
      url.searchParams.set(param, REDACTED);
      changed = true;
    }
  }
  // Not a URL of its own, but text with one in it.
  if (!changed) return value.replace(SECRET_IN_TEXT, `$1${REDACTED}`);

  return /^[a-z][a-z0-9+.-]*:/i.test(value)
    ? url.toString()
    : `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Applied to every outgoing event. Any string property that carries a
 * redactable parameter is rewritten, rather than listing PostHog's URL
 * properties by name — that list grows, and missing one leaks a key.
 *
 * Nested objects are walked too: `$set` and `$set_once` carry the person's
 * initial URL and referrer, which are the same URLs one level down. So are
 * arrays, which they were not: autocapture's `$elements` and the exception
 * list are arrays of objects, and an element's `attr__href` went out with the
 * book's secret in it.
 */
export function redactProperties<T extends Record<string, unknown>>(
  properties: T,
): T {
  for (const [key, value] of Object.entries(properties)) {
    (properties as Record<string, unknown>)[key] = redactValue(value);
  }
  return properties;
}

function redactValue(value: unknown): unknown {
  if (typeof value === "string") {
    return SECRET_PARAMS.some((param) => value.includes(`${param}=`))
      ? redactUrl(value)
      : value;
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      value[index] = redactValue(value[index]);
    }
    return value;
  }
  if (value && typeof value === "object") {
    return redactProperties(value as Record<string, unknown>);
  }
  return value;
}
