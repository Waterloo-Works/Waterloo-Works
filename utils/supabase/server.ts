"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createCookieClient } from "@/utils/supabase/cookieClient";
import { readSupabasePublicEnv } from "@/utils/supabase/env";
import { createNoopSupabaseClient } from "@/utils/supabase/noop";

export async function createClient(): Promise<SupabaseClient> {
  const env = readSupabasePublicEnv();
  return env ? createCookieClient(env.url, env.anonKey) : createNoopSupabaseClient();
}
