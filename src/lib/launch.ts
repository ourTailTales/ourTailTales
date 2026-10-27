/**
 * Book-making is closed to the public until launch, while the owner tests
 * the whole flow on the live site.
 *
 * - Only production is locked (`VERCEL_ENV=production`); `next dev`, local
 *   builds and preview deployments are always open.
 * - `NEXT_PUBLIC_LAUNCH_OPEN=true` opens production to everyone. It is read
 *   at build time by the landing page, so turning it on needs a redeploy.
 * - Until then a tester holding `EARLY_ACCESS_KEY` gets in by opening any
 *   page with `?access=<key>` once; `proxy.ts` swaps that for a cookie.
 *
 * Only making a book is gated: `/create` and the two AI routes that write
 * one. Books already made, sign-in and checkout keep working.
 */

export const LAUNCH_DATE_LABEL = "November 1st";

export const EARLY_ACCESS_COOKIE = "ott_early_access";
export const EARLY_ACCESS_PARAM = "access";
/** Sixty days: long enough to test across the launch without re-opening the link. */
export const EARLY_ACCESS_MAX_AGE = 60 * 60 * 24 * 60;

type Env = Record<string, string | undefined>;

export function launchOpen(env: Env = process.env): boolean {
  if (env.NEXT_PUBLIC_LAUNCH_OPEN === "true") return true;
  // Only the live site is locked: local development and preview deployments
  // stay open, so the flow can be tested end to end before launch.
  return (env.VERCEL_ENV ?? env.NEXT_PUBLIC_VERCEL_ENV) !== "production";
}

/** The tester key, or null when none is set or it is too short to be a secret. */
export function earlyAccessKey(env: Env = process.env): string | null {
  const key = env.EARLY_ACCESS_KEY?.trim();
  return key && key.length >= 16 ? key : null;
}

/** Compares without stopping at the first difference, so timing says nothing. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isEarlyAccessKey(candidate: string | null | undefined, env: Env = process.env): boolean {
  const key = earlyAccessKey(env);
  return Boolean(key && candidate && sameSecret(candidate, key));
}

export function mayMakeBooks(cookie: string | null | undefined, env: Env = process.env): boolean {
  return launchOpen(env) || isEarlyAccessKey(cookie, env);
}

/** The pages and API routes that make a book. */
export function isBookMakingPath(pathname: string): "page" | "api" | null {
  if (pathname === "/create" || pathname.startsWith("/create/")) return "page";
  if (pathname === "/api/story" || pathname === "/api/profile") return "api";
  return null;
}
