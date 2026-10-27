import { NextResponse, type NextRequest } from "next/server";

import {
  EARLY_ACCESS_COOKIE,
  EARLY_ACCESS_MAX_AGE,
  EARLY_ACCESS_PARAM,
  LAUNCH_DATE_LABEL,
  isBookMakingPath,
  isEarlyAccessKey,
  mayMakeBooks,
} from "@/lib/launch";

/**
 * The pre-launch gate, run by `proxy.ts` before every request. Returns a
 * response when the request is stopped or answered here, otherwise null.
 */
export function launchGate(request: NextRequest): NextResponse | null {
  const url = request.nextUrl;

  // A tester's link: swap the key in the address for a cookie, so it does
  // not sit in history, analytics or a screenshot.
  const offered = url.searchParams.get(EARLY_ACCESS_PARAM);
  if (offered !== null) {
    const clean = url.clone();
    clean.searchParams.delete(EARLY_ACCESS_PARAM);
    const response = NextResponse.redirect(clean);
    if (isEarlyAccessKey(offered)) {
      response.cookies.set(EARLY_ACCESS_COOKIE, offered, {
        httpOnly: true,
        secure: url.protocol === "https:",
        sameSite: "lax",
        path: "/",
        maxAge: EARLY_ACCESS_MAX_AGE,
      });
    }
    return response;
  }

  const kind = isBookMakingPath(url.pathname);
  if (!kind || mayMakeBooks(request.cookies.get(EARLY_ACCESS_COOKIE)?.value)) return null;

  if (kind === "api") {
    return NextResponse.json(
      { error: `Book-making opens on ${LAUNCH_DATE_LABEL}.` },
      { status: 403 },
    );
  }
  const home = url.clone();
  home.pathname = "/";
  home.search = "";
  return NextResponse.redirect(home);
}
