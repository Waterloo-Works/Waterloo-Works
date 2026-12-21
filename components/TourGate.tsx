"use client";

import { useEffect, useState, type ReactNode } from "react";
import { OnboardingTour } from "./OnboardingTour";

const dismissed = new Set<string>();

export function TourGate({ automatic, forced, storageKey }: {
  automatic: boolean; forced: boolean; storageKey: string;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let seen = dismissed.has(storageKey);
    try { seen ||= localStorage.getItem(storageKey) === "true"; } catch { /* In-memory fallback */ }
    setOpen(forced || (automatic && !seen));
    const replay = () => setOpen(true);
    window.addEventListener("waterloo:tour", replay);
    return () => window.removeEventListener("waterloo:tour", replay);
  }, [storageKey, automatic, forced]);

  function close() {
    dismissed.add(storageKey);
    setOpen(false);
    try { localStorage.setItem(storageKey, "true"); } catch { /* Private browsing */ }
    if (forced) {
      const url = new URL(window.location.href);
      url.searchParams.delete("onboarding");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }
  return open ? <OnboardingTour onCompleted={close} /> : null;
}

export function QuickTour({ children, className }: { children: ReactNode; className: string }) {
  return <button type="button" className={className} aria-haspopup="dialog"
    onClick={() => window.dispatchEvent(new Event("waterloo:tour"))}>{children}</button>;
}
