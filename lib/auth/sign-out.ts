import type { SupabaseClient } from "@supabase/supabase-js";

type CookieJar = {
  getAll(): { name: string }[];
  set(name: string, value: string, options: { path: string; maxAge: number }): unknown;
};

/**
 * auth-js keeps the stored session when the logout request fails with anything but 401, 403
 * or 404, so the session cookies, their chunks (.0, .1, …) and the PKCE code verifier are
 * expired here instead.
 */
export async function signOutWithFallback(
  client: SupabaseClient,
  jar: CookieJar,
  cookieName: string,
  scope: "local" | "global",
) {
  try {
    const { error } = await client.auth.signOut({ scope });
    if (error) throw error;
  } catch (error) {
    console.error("Supabase sign-out failed; expiring the session cookies", error instanceof Error ? error.name : "unknown");
    for (const { name } of jar.getAll()) {
      if (name.startsWith(cookieName)) jar.set(name, "", { path: "/", maxAge: 0 });
    }
  }
}
