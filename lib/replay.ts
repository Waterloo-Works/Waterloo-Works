import type { CapturedNetworkRequest } from "posthog-js";

// Network recording is switched on from the PostHog project, not here, so the requests that carry an
// unpublished job lose their bodies whatever that setting says. That includes the pages that list or
// edit one, which in-app navigation fetches.
function pathOf(name: string) {
  try {
    return new URL(name).pathname + new URL(name).search;
  } catch {
    return name;
  }
}

export function maskJobRequests(request: CapturedNetworkRequest): CapturedNetworkRequest {
  const name = pathOf(request.name);
  const method = (request.method ?? "GET").toUpperCase();
  const savedSearch = /\/job-search\/?(?:\?|$)/.test(name) && /(?:\?|&)tab=saved(?:&|$)/.test(name);
  const savedPage = /\/bookmarks\/?(?:\?|$)/.test(name);
  const admin = /\/admin(?:\/archived)?\/?(?:\?|$)/.test(name);
  const archivePost = method === "POST" && /\/jobs\/[^/?]+\/?(?:\?|$)/.test(name);
  const listed = /\/(?:api\/jobs\/(?:import|submit)|my-jobs|jobs\/[^/?]+\/edit)\/?(?:\?|$)/.test(name);
  if (!(savedSearch || savedPage || admin || archivePost || listed)) return request;
  return { ...request, requestBody: undefined, responseBody: undefined };
}
