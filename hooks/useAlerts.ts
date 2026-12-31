"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { setRegionAlert } from "@/app/actions/alerts";

export function useRegionAlerts() {
  return useQuery<{ map: Record<string, boolean> }>({
    queryKey: ["alerts", "regions"],
    queryFn: async () => {
      const res = await fetch("/api/alerts/regions", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load alerts");
      return res.json();
    },
  });
}

export function useToggleRegionAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ region, active }: { region: string; active: boolean }) => await setRegionAlert(region, active),
    onMutate: async ({ region, active }) => {
      await qc.cancelQueries({ queryKey: ["alerts", "regions"] });
      const prev = qc.getQueryData<{ map: Record<string, boolean> }>(["alerts", "regions"]);
      if (prev) {
        qc.setQueryData(["alerts", "regions"], { map: { ...prev.map, [region]: active } });
      }
      return { prev } as const;
    },
    onError: (_err, _region, ctx) => {
      if (ctx?.prev) qc.setQueryData(["alerts", "regions"], ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["alerts", "regions"] }),
  });
}

