"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Switch } from "glisse";
import { Route } from "lucide-react";
import { requestTour, tourRequested } from "@/lib/tour";

export function TourSettings() {
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const sync = () => setEnabled(tourRequested());
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return <section aria-labelledby="tour-title" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card px-5 py-4 sm:mt-4 sm:px-6">
    <Route className="size-7 shrink-0 text-sidebar-primary" aria-hidden />
    <div className="min-w-0 flex-1">
      <h2 id="tour-title" className="font-header text-2xl tracking-tight-02">Job search tour</h2>
      <div className="mt-2 flex items-center gap-2.5">
        <Switch id="next-tour" aria-labelledby="next-tour-label" checked={enabled} onCheckedChange={next => {
          const saved = requestTour(next);
          if (saved) setEnabled(next);
          setError(!saved);
        }} />
        <label htmlFor="next-tour" id="next-tour-label" className="cursor-pointer text-sm text-muted-foreground">
          Show on my next visit to Jobs
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm">Browser storage is unavailable. You can still replay the tour now.</p>}
    </div>
    <Link prefetch={false} href="/job-search?onboarding=forced"
      className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 sm:w-auto">
      Replay tour
    </Link>
  </section>;
}
