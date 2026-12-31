import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginScreen } from "@/app/login/LoginScreen";
import { confirmationAccount } from "@/lib/auth/confirmationAccount";
import { linkType } from "@/lib/auth/emailLink";
import { readSupabasePublicEnv } from "@/utils/supabase/env";
import { createClient } from "@/utils/supabase/server";
import { ConfirmEmail } from "./ConfirmEmail";

export const metadata = { title: "Sign in · Waterloo.app", robots: { index: false } };

type Params = { type?: string | string[]; next?: string | string[]; token_hash?: string | string[] };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const type = linkType.safeParse(params.type);
  // A redirect without a fragment inherits the invitation's address and token on the error page.
  if (!type.success) redirect("/auth/error?error=No%20token%20hash%20or%20type#retry");
  const env = readSupabasePublicEnv();
  if (!env) redirect("/auth/error#retry");
  const current = await confirmationAccount(await createClient(), env.url, (await cookies()).getAll());
  if (current === null) redirect("/auth/error#retry");

  return <LoginScreen>
    <ConfirmEmail type={type.data} current={current}
      legacyToken={typeof params.token_hash === "string" ? params.token_hash : undefined}
      next={typeof params.next === "string" ? params.next : ""} />
  </LoginScreen>;
}
