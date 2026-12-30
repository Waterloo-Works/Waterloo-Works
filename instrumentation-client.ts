import posthog from "posthog-js"
import { maskJobRequests } from "@/lib/replay";

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
if (posthogKey) posthog.init(posthogKey, {
  api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "/ph",
  ui_host: "https://us.posthog.com",
  defaults: '2025-05-24',
  capture_exceptions: true, // This enables capturing exceptions using Error Tracking, set to false if you don't want this
  debug: false,
  persistence: "memory",
  session_recording: { maskCapturedNetworkRequestFn: maskJobRequests },
});
