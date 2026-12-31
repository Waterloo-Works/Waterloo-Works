import { createServerClient } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { saveAccount } from "@/lib/auth/account";
import { confirmation } from "@/lib/auth/emailLink";
import { afterLogin } from "@/lib/auth/provision-user";
import { PUBLIC_APP_URL } from "@/lib/config";
import { authCookieOptions, readSupabasePublicEnv } from "@/utils/supabase/env";
import { visitorAuth } from "@/utils/supabase/visitorAuth";

function failure(reason = "Email confirmation failed") {
  const url = new URL("/auth/error", PUBLIC_APP_URL);
  url.searchParams.set("error", reason);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(PUBLIC_APP_URL).origin) return new Response(null, { status: 403 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length")) > 16384) return new Response(null, { status: 400 });
  const env = readSupabasePublicEnv();
  const form = await request.formData().catch(() => null);
  const parsed = confirmation.safeParse(form && Object.fromEntries(form));
  if (!env || !parsed.success) return failure("No token hash or type");
  const { type, token_hash, email, current, next } = parsed.data;

  // verifyOtp writes cookies before returning the identity. Only the success response may carry them:
  // the address in a link is a label, not proof, and a failed switch must keep the original session.
  const success = NextResponse.redirect(afterLogin(PUBLIC_APP_URL, next), 303);
  const visitor = visitorAuth(request.headers.get("cf-connecting-ip"));
  const client = createServerClient(env.url, env.anonKey, {
    global: { fetch: visitor.fetch },
    cookieOptions: authCookieOptions(env.url),
    cookies: visitor.cookies({
      getAll: () => request.cookies.getAll(),
      setAll: list => list.forEach(({ name, value, options }) => success.cookies.set(name, value, options)),
    }),
  });
  const prior = await client.auth.getUser();
  if (prior.error && !isAuthSessionMissingError(prior.error)) return failure();
  if ((prior.data.user ? prior.data.user.email : "") !== current) return failure();

  const { data, error } = await client.auth.verifyOtp({ type, token_hash });
  if (error || !data.session || !data.user) return failure();
  if (data.user.email?.toLowerCase() !== email.toLowerCase()) {
    await client.auth.signOut({ scope: "local" });
    return failure();
  }
  try {
    await saveAccount(data.user);
  } catch {
    await client.auth.signOut({ scope: "local" });
    return failure("Account setup failed");
  }
  return success;
}
