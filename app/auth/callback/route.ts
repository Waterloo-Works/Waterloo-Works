import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { afterLogin } from "@/lib/auth/provision-user";
import { PUBLIC_APP_URL } from "@/lib/config";
import { saveAccount } from "@/lib/auth/account";

export const dynamic = "force-dynamic";

function failure(reason: string) {
  return NextResponse.redirect(new URL("/auth/auth-code-error?error=" + reason, PUBLIC_APP_URL));
}

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (!code) return failure("no_code");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return failure("exchange_failed");

  try {
    await saveAccount(data.user);
  } catch (err) {
    console.error("OAuth provisioning failed", err instanceof Error ? err.name : "database");
    await supabase.auth.signOut({ scope: "local" });
    return failure("profile_creation_failed");
  }

  const next = params.get("reset") === "true" ? "/auth/update-password" : params.get("next") ?? request.cookies.get("waterloo_next")?.value ?? null;
  const response = NextResponse.redirect(afterLogin(PUBLIC_APP_URL, next));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set("waterloo_next", "", { path: "/auth/callback", maxAge: 0 });
  return response;
}
