import "server-only";
import { requesterAddress } from "@/lib/auth/requester";
import { signInCall } from "@/lib/auth/signInCall";
import { createCookieClient } from "@/utils/supabase/cookieClient";
import { readSupabasePublicEnv } from "@/utils/supabase/env";
import { createClient } from "@/utils/supabase/server";

/** A Supabase client whose sign-in calls count under the visitor's address; signInCall.ts says what `caller` decides. */
export async function createSignInClient(requester: string, caller: "public" | "secret", signal?: AbortSignal) {
  const env = readSupabasePublicEnv();
  if (!env) return createClient();
  const { key, headers } = signInCall(env.anonKey, process.env.SUPABASE_SECRET_KEY?.trim(), requesterAddress(requester), caller);
  return createCookieClient(env.url, key, headers, signal);
}
