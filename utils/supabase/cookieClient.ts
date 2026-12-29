import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions } from "@/utils/supabase/env";

/** A Supabase client that keeps the visitor's session in this request's cookies. */
export async function createCookieClient(url: string, key: string, headers: Record<string, string> = {}) {
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    global: { headers },
    cookieOptions: authCookieOptions(url),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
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
    },
  });
}
