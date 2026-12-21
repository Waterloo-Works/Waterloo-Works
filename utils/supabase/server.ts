"use server";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { readSupabasePublicEnv, authCookieOptions } from "@/utils/supabase/env";
import { createNoopSupabaseClient } from "@/utils/supabase/noop";

export async function createClient(): Promise<SupabaseClient> {
  const env = readSupabasePublicEnv();
  if (!env) return createNoopSupabaseClient();

  const cookieStore = await cookies();

  return createServerClient(env.url, env.anonKey, {
    cookieOptions: authCookieOptions(env.url),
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
