import type { CapturedNetworkRequest } from "posthog-js";
import { savedTab } from "./search/directory.ts";

// PostHog can turn on network recording remotely. In-app navigation fetches private
// page content too, so masking only API calls would still expose it.
function parsed(name: string) {
  try {
    return new URL(name, "https://waterloo.app");
  } catch {
    return null;
  }
}

export function maskJobRequests(request: CapturedNetworkRequest): CapturedNetworkRequest {
  const url = parsed(request.name);
  if (!url) return request;
  const path = url.pathname.replace(/\/$/, "") || "/";
  const method = (request.method ?? "GET").toUpperCase();
  const savedSearch = path === "/job-search" && savedTab(url.searchParams.get("tab"));
  const savedPage = path === "/bookmarks";
  const admin = path === "/admin" || path === "/admin/archived";
  const archivePost = method === "POST" && /\/jobs\/[^/]+$/.test(path);
  const listed = path === "/my-jobs" || path === "/api/jobs/import" || path === "/api/jobs/submit" || /\/jobs\/[^/]+\/edit$/.test(path);
  const profile = /^\/(?:api\/)?profile(?:\/|$)/.test(path);
  if (!(profile || savedSearch || savedPage || admin || archivePost || listed)) return request;
  return { ...request, requestBody: undefined, responseBody: undefined };
}
