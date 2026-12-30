import type { CapturedNetworkRequest } from "posthog-js";

// Network recording is switched on from the PostHog project, not here, so the requests that carry an
// unpublished job lose their bodies whatever that setting says. That includes the pages that list or
// edit one, which in-app navigation fetches.
export function maskJobRequests(request: CapturedNetworkRequest): CapturedNetworkRequest {
  if (!/\/(?:api\/jobs\/(?:import|submit)|my-jobs|admin|jobs\/[^/?]+\/edit)\/?(?:\?|$)/.test(request.name)) return request;
  return { ...request, requestBody: undefined, responseBody: undefined };
}
