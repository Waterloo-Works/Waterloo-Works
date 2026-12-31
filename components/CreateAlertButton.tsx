"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "glisse";
import { useToggleRegionAlert } from "@/hooks/useAlerts";
import { actionError } from "@/lib/actionError";
import { useSignedIn } from "@/components/SignedIn";
import posthog from "posthog-js";

const failed = "Couldn’t update alerts. Try again.";

export default function AlertControl({ region, saved }: { region: string; saved: { active: boolean } }) {
  // The server's answer, never the browser's own session check: this part of the page streams in, so that
  // check can finish first, and React then finds a different control than the server drew (error 418).
  const signedIn = useSignedIn();
  // Every answer from the server is a new object, so a press's result stays until the next one. SessionProvider asks for
  // one after a sign-in or account change in another tab. Compare the objects, not their values: the next account's value
  // can equal the last one's, and going Back can cancel a refresh and draw the same answer again.
  const [active, setActive] = useState(saved.active);
  const [drawnFrom, setDrawnFrom] = useState(saved);
  if (drawnFrom !== saved) {
    setDrawnFrom(saved);
    setActive(saved.active);
  }
  const [error, setError] = useState("");
  const { mutateAsync, isPending } = useToggleRegionAlert();
  const router = useRouter();

  async function toggle() {
    if (isPending) return;
    setError("");
    try {
      const result = await mutateAsync(region);
      if (!result.success) {
        if (result.error === "Not authenticated") router.push("/login?next=/labs");
        else setError(failed);
        return;
      }
      setActive(Boolean(result.active));
      posthog.capture("job_alert_toggled", { region, active: result.active });
      router.refresh();
    } catch (err) { setError(actionError(err, failed)); }
  }

  if (!signedIn) return <Link href="/login?next=/labs" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Sign in</Link>;
  return <div className="flex flex-col items-end gap-1">
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <span>{active ? "On" : "Off"}</span>
      <Switch aria-label="Job alerts" checked={active} disabled={isPending} onCheckedChange={toggle} />
    </label>
    {error && <p role="alert" className="text-sm">{error}</p>}
  </div>;
}
