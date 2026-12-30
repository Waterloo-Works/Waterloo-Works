import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { signOutSession } from "@/lib/auth/account";
import { createClient } from "@/utils/supabase/server";

export function LogoutButton() {
  async function logout() {
    "use server";
    await signOutSession(await createClient(), "global");
    redirect("/auth/login");
  }

  return (
    <form action={logout}>
      <Button type="submit">Logout</Button>
    </form>
  );
}
