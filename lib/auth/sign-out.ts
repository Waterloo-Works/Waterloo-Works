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
export async function signOutLocally(client: SupabaseClient, jar: CookieJar, cookieName: string) {
  const { error } = await client.auth.signOut({ scope: "local" });
  if (!error) return;
  console.error("Supabase sign-out failed; expiring the session cookies", error.name);
  for (const { name } of jar.getAll()) {
    if (name.startsWith(cookieName)) jar.set(name, "", { path: "/", maxAge: 0 });
  }
}
