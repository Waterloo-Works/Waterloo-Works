"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "glisse";
import { useToggleRegionAlert } from "@/hooks/useAlerts";
import { useSession } from "@/providers/SessionProvider";
import posthog from "posthog-js";

export default function AlertControl({ region, initialActive }: { region: string; initialActive: boolean }) {
  const { user, loading } = useSession();
  const [active, setActive] = useState(initialActive);
  const [error, setError] = useState(false);
  const { mutateAsync, isPending } = useToggleRegionAlert();
  const router = useRouter();

  async function toggle() {
    if (isPending) return;
    setError(false);
    try {
      const result = await mutateAsync(region);
      if (!result.success) {
        if (result.error === "Not authenticated") router.push("/login?next=/labs");
        else setError(true);
        return;
      }
      setActive(Boolean(result.active));
      posthog.capture("job_alert_toggled", { region, active: result.active });
      router.refresh();
    } catch { setError(true); }
  }

  if (loading) return <span className="h-11 w-16" />;
  if (!user) return <Link href="/login?next=/labs" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Sign in</Link>;
  return <div className="flex flex-col items-end gap-1">
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <span>{active ? "On" : "Off"}</span>
      <Switch aria-label="Job alerts" checked={active} disabled={isPending} onCheckedChange={toggle} />
    </label>
    {error && <p role="alert" className="text-sm">Couldn’t update alerts. Try again.</p>}
  </div>;
}
