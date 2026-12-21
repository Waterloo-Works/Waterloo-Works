"use client";

import { type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useSession } from "@/providers/SessionProvider";
import { TourGate } from "./TourGate";

export function OnboardingWrapper({ initialHasSource, children }: {
  initialHasSource: boolean;
  children: ReactNode;
}) {
  const { user, loading } = useSession();
  const path = usePathname();
  const query = useSearchParams();
  const forced = query.get("onboarding") === "forced";
  const automatic = !!user && !loading && path === "/explore" && !initialHasSource;
  const key = "tour-dismissed-" + (user?.id ?? "guest");
  return <>
    {children}
    {(path === "/explore" || path === "/job-search" || path === "/labs/board") &&
      <TourGate key={key} storageKey={key} automatic={automatic} forced={!loading && forced} />}
  </>;
}
