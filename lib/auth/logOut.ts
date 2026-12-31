import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";
import { actionError } from "@/lib/actionError";

/** Runs a log out action. One that fails says so on the page it was pressed on, instead of replacing it with an error page. */
export async function logOut(action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    // Next ends a log out that worked by rejecting with the redirect, which its own boundary has to receive.
    unstable_rethrow(error);
    toast.error(actionError(error, "Couldn't log out. Try again."));
  }
}
