"use client"

import React, { useEffect } from "react"
import posthog from "posthog-js"
import { PostHogProvider as PHProvider } from "posthog-js/react"

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Prefer a short path "/ph" to avoid some content blockers.
    const apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST || "/ph";
    const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
    if (!posthogKey) return;
    try {
      posthog.init(posthogKey, {
        api_host: apiHost,
        ui_host: "https://us.posthog.com",
        defaults: '2025-05-24',
        capture_exceptions: true,
        // Keep debug off to avoid noisy console errors when blockers are active
        debug: false,
        persistence: "memory",
      });
    } catch {
      // If a content blocker interferes, gracefully disable capturing
      posthog.opt_out_capturing();
    }
  }, [])

  return (
    <PHProvider client={posthog}>
      {children}
    </PHProvider>
  )
}
