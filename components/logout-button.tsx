import { signOutEverywhere } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  return (
    <form action={signOutEverywhere}>
      <Button type="submit">Logout</Button>
    </form>
  );
}
