import { isAuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import { authCookieName } from "@/utils/supabase/env";

// A refused refresh leaves the session cookie names in the request but hides their values.
// Only an absent session is signed out (""); null means we cannot safely offer or accept a switch.
export async function confirmationAccount(client: SupabaseClient, url: string, cookies: { name: string }[]) {
  const { data: { user }, error } = await client.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) return null;
  if (user) return user.email || null;
  const key = authCookieName(url);
  return cookies.some(({ name }) => name === key || name.startsWith(key + ".")) ? null : "";
}
