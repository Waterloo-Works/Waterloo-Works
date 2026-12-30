import type { CapturedNetworkRequest } from "posthog-js";

// Network recording is switched on from the PostHog project, not here, so the requests that carry an
// unpublished job lose their bodies whatever that setting says. That includes the pages that list or
// edit one, which in-app navigation fetches.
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
  const savedSearch = path === "/job-search" && url.searchParams.get("tab") === "saved";
  const savedPage = path === "/bookmarks";
  const admin = path === "/admin" || path === "/admin/archived";
  const archivePost = method === "POST" && /\/jobs\/[^/]+$/.test(path);
  const listed = path === "/my-jobs" || path === "/api/jobs/import" || path === "/api/jobs/submit" || /\/jobs\/[^/]+\/edit$/.test(path);
  if (!(savedSearch || savedPage || admin || archivePost || listed)) return request;
  return { ...request, requestBody: undefined, responseBody: undefined };
}
