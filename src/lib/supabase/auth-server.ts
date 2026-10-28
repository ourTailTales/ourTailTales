import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createAuthServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase Auth is not configured.");
  }
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components cannot write cookies; proxy refresh handles it.
        }
      },
    },
  });
}

/**
 * Who is signed in, from the session cookie's own signature.
 *
 * `getUser()` asks the Auth server every time, a round trip before the page can
 * start. `getClaims()` checks the token against the project's published keys,
 * which are fetched once and cached, so it costs nothing on most requests.
 * Reads still go through the visitor's session, so row rules decide what they
 * see either way.
 */
export async function signedInUser(
  supabase: Awaited<ReturnType<typeof createAuthServerClient>>,
): Promise<{ id: string; email: string | undefined } | null> {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };
}
