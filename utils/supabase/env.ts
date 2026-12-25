/** Public Supabase settings required by @supabase/ssr. Empty values count as missing. */
export function readSupabasePublicEnv(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

// Keep the original project cookie through the custom auth domain cutover.
export function authCookieOptions(url: string) {
  return new URL(url).hostname === "auth.waterloo.app"
    ? { name: "sb-ticqpegxanrszrgpgend-auth-token" }
    : undefined;
}

// supabase-js names the session cookie sb-<first host label>-auth-token unless cookieOptions.name overrides it.
export function authCookieName(url: string) {
  return authCookieOptions(url)?.name ?? `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
}
