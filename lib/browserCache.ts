// Retire old page and asset responses without touching accounts, drafts or preferences.
// Limit this migration to one real page load per browser during the rollout.
const until = Date.UTC(2027, 0, 22);
export const cacheCookie = "__Host-wl-cache";
export const cacheVersion = "labs-1";

export function cacheResetLifetime(request: Request, seen?: string, now = Date.now()) {
  if (now >= until || seen === cacheVersion || request.method !== "GET") return 0;
  const url = new URL(request.url);
  if (url.protocol !== "https:" || /^\/(?:api|auth|_next|share|ph|ingest)(?:\/|$)/.test(url.pathname)) return 0;
  const headers = request.headers;
  if (headers.get("sec-fetch-dest") !== "document" ||
      !headers.get("accept")?.includes("text/html") ||
      headers.has("rsc") || headers.has("next-router-prefetch") ||
      headers.has("next-action") || url.searchParams.has("_rsc") ||
      /prefetch|prerender/i.test([headers.get("purpose"), headers.get("sec-purpose")].join(" "))) return 0;
  return Math.ceil((until - now) / 1000);
}
