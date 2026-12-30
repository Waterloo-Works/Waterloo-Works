import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readSupabasePublicEnv, authCookieOptions } from "@/utils/supabase/env";
import { createNoopSupabaseClient } from "@/utils/supabase/noop";
import { keepRefusedSession } from "@/utils/supabase/refresh";

export const createClient = (): SupabaseClient => {
  const env = readSupabasePublicEnv();
  if (!env) return createNoopSupabaseClient();
  return createBrowserClient(env.url, env.anonKey, {
    cookieOptions: authCookieOptions(env.url),
    global: { fetch: keepRefusedSession },
  });
};
