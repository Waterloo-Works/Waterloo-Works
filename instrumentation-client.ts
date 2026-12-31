import posthog from "posthog-js"
import { maskJobRequests } from "@/lib/replay";
import { clearBrowserAuth } from "@/utils/supabase/authUrl";

// Next remembers the initial URL during hydration and can write it back after the first render.
clearBrowserAuth();

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
if (posthogKey && !location.pathname.startsWith("/auth/confirm")) posthog.init(posthogKey, {
  api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "/ph",
  ui_host: "https://us.posthog.com",
  defaults: '2025-05-24',
  capture_exceptions: true, // This enables capturing exceptions using Error Tracking, set to false if you don't want this
  debug: false,
  persistence: "memory",
  session_recording: { maskCapturedNetworkRequestFn: maskJobRequests },
});
