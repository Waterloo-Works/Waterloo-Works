import { signOutEverywhere } from "@/app/actions/auth";
import { LogOutForm } from "@/components/LogOutForm";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  return (
    <LogOutForm action={signOutEverywhere}>
      <Button type="submit">Logout</Button>
    </LogOutForm>
  );
}
