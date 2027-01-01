import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers as requestHeaders } from "next/headers";
import { authCookieOptions } from "@/utils/supabase/env";
import { visitorAuth } from "@/utils/supabase/visitorAuth";

/** A Supabase client that keeps the visitor's session in this request's cookies. */
export async function createCookieClient(url: string, key: string, headers: Record<string, string> = {}, signal?: AbortSignal) {
  const cookieStore = await cookies();
  const visitor = visitorAuth((await requestHeaders()).get("cf-connecting-ip"));

  return createServerClient(url, key, {
    global: {
      headers,
      fetch: signal ? (input, init) => visitor.fetch(input, { ...init, signal }) : visitor.fetch,
    },
    cookieOptions: authCookieOptions(url),
    cookies: visitor.cookies({
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // Auth writes the session before verifyOtp returns. Ignore a late success after the check timed out.
        if (signal?.aborted) return;
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    }),
  });
}
