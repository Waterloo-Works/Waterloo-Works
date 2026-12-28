import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { prisma } from "@/utils/prisma";
import { authCookieName, readSupabasePublicEnv } from "@/utils/supabase/env";
import { provisionOAuthUser, type OAuthUser } from "./provision-user";
import { signOutWithFallback } from "./sign-out";

export async function saveAccount(user: OAuthUser) {
  await provisionOAuthUser(user, async account => {
    await prisma.$transaction(async tx => {
      await tx.user.upsert({
        where: { id: account.id }, create: account, update: { email: account.email },
      });
      await tx.userProfile.upsert({
        where: { userId: account.id }, create: { userId: account.id }, update: {},
      });
    });
  });
}

export async function signOutSession(client: SupabaseClient, scope: "local" | "global") {
  // Without public settings the client is the no-op one, which holds no session.
  const env = readSupabasePublicEnv();
  if (env) await signOutWithFallback(client, await cookies(), authCookieName(env.url), scope);
}

/** Returns false, with the visitor signed out, when the new session's account cannot be saved. */
export async function saveOrSignOut(client: SupabaseClient, user: OAuthUser, flow: string) {
  try {
    await saveAccount(user);
    return true;
  } catch (err) {
    console.error(`${flow} provisioning failed`, err instanceof Error ? err.name : "database");
    await signOutSession(client, "local");
    return false;
  }
}
