const key = "lastJobSearch";

// Only a Jobs search address may be restored, so stored text can never send someone elsewhere.
export function jobsHref(stored: string | null | undefined) {
  if (!stored || !/^\/job-search(?:\?[^#\s]*)?$/.test(stored)) return "/job-search";
  const params = new URLSearchParams(stored.split("?")[1] ?? "");
  // An open job and a replayed tour belong to that visit, not to the search.
  params.delete("selected");
  params.delete("onboarding");
  const query = params.toString();
  return "/job-search" + (query ? "?" + query : "");
}

export function rememberSearch(search: string) {
  try {
    sessionStorage.setItem(key, "/job-search" + search);
    // Same-tab storage writes do not notify listeners, so the Jobs link has to be told.
    window.dispatchEvent(new Event("job-search-remembered"));
  } catch {}
}

// Null when this tab has not searched yet.
export function lastSearchHref() {
  try {
    const stored = sessionStorage.getItem(key);
    return stored ? jobsHref(stored) : null;
  } catch { return null; }
}
