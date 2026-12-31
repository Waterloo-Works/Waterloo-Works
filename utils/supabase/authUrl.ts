// The server handles sign-in returns. @supabase/ssr 0.7 forces URL detection on in browsers;
// even a failed implicit return can erase a good session. A leftover PKCE verifier also makes `code` active.
export function withoutBrowserAuth(href: string) {
  const url = new URL(href);
  const keys = ["access_token", "refresh_token", "error_description", "code"];
  function clean(part: string) {
    const kept = part.slice(1).split("&").filter(field => {
      const params = new URLSearchParams(field);
      return !keys.some(key => params.has(key));
    });
    return kept.length ? part.slice(0, 1) + kept.join("&") : "";
  }
  url.search = clean(url.search);
  url.hash = clean(url.hash);
  return url.href;
}

export function clearBrowserAuth() {
  if (typeof window === "undefined") return;
  const clean = withoutBrowserAuth(window.location.href);
  if (clean !== window.location.href) window.history.replaceState(window.history.state, "", clean);
}
