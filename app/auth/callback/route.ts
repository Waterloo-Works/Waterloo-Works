import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { afterLogin, provisionOAuthUser } from "@/lib/auth/provision-user";
import { PUBLIC_APP_URL } from "@/lib/config";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";

function failure(reason: string) {
  return NextResponse.redirect(new URL("/auth/auth-code-error?error=" + reason, PUBLIC_APP_URL));
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (!code) return failure("no_code");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return failure("exchange_failed");

  try {
    await provisionOAuthUser(data.user, async (account) => {
      await prisma.$transaction(async tx => {
        await tx.user.upsert({
          where: { id: account.id },
          create: account,
          update: { email: account.email },
        });
        await tx.userProfile.upsert({
          where: { userId: account.id },
          create: { userId: account.id },
          update: {},
        });
      });
    });
  } catch (err) {
    console.error("OAuth provisioning failed", err instanceof Error ? err.name : "database");
    await supabase.auth.signOut({ scope: "local" });
    return failure("profile_creation_failed");
  }

  const next = params.get("reset") === "true" ? "/auth/update-password" : params.get("next");
  return NextResponse.redirect(afterLogin(PUBLIC_APP_URL, next));
}
