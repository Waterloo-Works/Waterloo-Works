"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellPlus } from "lucide-react";
import { Button } from "glisse";
import { toast } from "sonner";
import { useToggleRegionAlert } from "@/hooks/useAlerts";
import posthog from "posthog-js";

export default function CreateAlertButton({ region, initialActive }: { region: string; initialActive: boolean }) {
  const [active, setActive] = useState(initialActive);
  const { mutateAsync, isPending } = useToggleRegionAlert();
  const router = useRouter();

  async function onClick() {
    try {
      const res = await mutateAsync(region);
      if (!res.success) {
        if (res.error === "Not authenticated") {
          toast("Sign in to create a job alert.");
          router.push("/login?next=/explore");
        } else toast.error("Couldn’t update your alert. Please try again.");
        return;
      }
      setActive(!!res.active);
      posthog.capture("job_alert_toggled", { region, active: res.active });
      toast(res.active ? "Job alert on" : "Job alert off", {
        description: res.active ? "Find new openings in Inbox under Labs." : undefined,
      });
    } catch {
      toast.error("Couldn’t update your alert. Please try again.");
    }
  }

  return <Button size="lg" onClick={onClick} icon={active ? <Bell /> : <BellPlus />}
    loading={isPending} aria-pressed={active}>
    {active ? "Alert on" : "Create job alert"}
  </Button>;
}
