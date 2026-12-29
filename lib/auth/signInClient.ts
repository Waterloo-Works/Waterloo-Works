import "server-only";
import { requesterAddress } from "@/lib/auth/requester";
import { createCookieClient } from "@/utils/supabase/cookieClient";
import { readSupabasePublicEnv } from "@/utils/supabase/env";
import { createClient } from "@/utils/supabase/server";

// Supabase Auth limits code checks and code requests per calling address. The sign-in page calls it from the
// Worker, so without a forwarded address everyone shares one limit and one stranger can use it up.
// It believes Sb-Forwarded-For only with a secret key, and only while the project's IP address forwarding is on.
// The secret key also skips Supabase Auth's captcha: check a code request's Turnstile token before sending it here.
export async function createSignInClient(requester: string) {
  const env = readSupabasePublicEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!env || !secretKey) return createClient();
  const address = requesterAddress(requester);
  return createCookieClient(env.url, secretKey, address ? { "Sb-Forwarded-For": address } : {});
}
