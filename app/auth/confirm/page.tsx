import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { LoginScreen } from "@/app/login/LoginScreen";
import { linkType } from "@/lib/auth/emailLink";
import { createClient } from "@/utils/supabase/server";
import { ConfirmEmail } from "./ConfirmEmail";

export const metadata = { title: "Sign in · Waterloo.app", robots: { index: false } };

type Params = { type?: string | string[]; next?: string | string[]; token_hash?: string | string[] };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const type = linkType.safeParse(params.type);
  if (!type.success) redirect("/auth/error?error=No%20token%20hash%20or%20type");
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if ((error && !isAuthSessionMissingError(error)) || (user && !user.email)) redirect("/auth/error");

  return <LoginScreen>
    <ConfirmEmail type={type.data} current={user?.email ?? ""}
      legacyToken={typeof params.token_hash === "string" ? params.token_hash : undefined}
      next={typeof params.next === "string" ? params.next : ""} />
  </LoginScreen>;
}
