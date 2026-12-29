// Which links may leave the server. Address syntax only: the Cloudflare edge enforces where a name resolves.
const ownHosts = /(?:^|\.)(?:waterloo\.app|waterloo\.works|workers\.dev|supabase\.co)$/;
const privateNames = /\.(?:local|localhost|internal|intranet|lan|home|corp|private|arpa|test|invalid|example|onion)$/;
// Compared without case or separators, so api-key, auth_token and clientSecret are all caught.
const secret = /(?:token|secret|password|passwd|apikey|accesskey|signature|credentials?|sessionid)$|^(?:auth.*|key|pwd|sig|sid|session|jwt|otp|code|email|xamz.*|xgoog.*)$/;
const tracking = /^(?:utm_.*|lever-.*|mc_[ce]id|gclid|fbclid|msclkid|dclid|_ga|_gl|ref|referrer|referer|source|src|gh_src|trk|trackingid|refid)$/i;

export function checkLink(raw: unknown): URL | undefined {
  if (typeof raw !== "string" || raw.length > 2000 || !/^https:\/\/[^\s\\\p{Cc}\p{Cf}]+$/iu.test(raw)) return;
  // URL drops a default port and empty credentials, so read the authority before it is normalized.
  const authority = raw.slice(8).split(/[/?#]/)[0];
  if (/[@:%]/.test(authority)) return;
  let url: URL;
  try { url = new URL(raw); } catch { return; }
  const host = url.hostname;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$/.test(host) ||
      ownHosts.test(host) || privateNames.test(host)) return;
  const fragment = new URLSearchParams(url.hash.replace(/^#(?:[^?]*\?|\/)?/, ""));
  for (const [name, value] of [...url.searchParams, ...fragment]) {
    if (secret.test(name.toLowerCase().replace(/[^a-z0-9]/g, "")) || /^eyJ[\w-]{10,}\./.test(value)) return;
  }
  for (const name of [...url.searchParams.keys()]) if (tracking.test(name)) url.searchParams.delete(name);
  url.hash = "";
  return url;
}

// The same role page, ignoring scheme, tracking, parameter order and a trailing slash.
export function roleKey(value: string | URL, base?: URL) {
  // Page metadata reaches here; the loops below cost the square of its length.
  if (typeof value === "string" && value.length > 2000) return "";
  try {
    const url = new URL(value, base);
    for (const name of [...url.searchParams.keys()]) if (tracking.test(name)) url.searchParams.delete(name);
    url.searchParams.sort();
    return url.hostname + url.pathname.replace(/\/+$/, "") + url.search;
  } catch { return ""; }
}
