// Which links may leave the server. Address syntax only: the Cloudflare edge enforces where a name resolves.
const ownHosts = /(?:^|\.)(?:waterloo\.app|waterloo\.works|workers\.dev|supabase\.co)$/;
const privateNames = /\.(?:local|localhost|internal|intranet|lan|home|corp|private|arpa|test|invalid|example|onion)$/;
const secret = /^(?:access_?token|refresh_?token|id_token|token|auth|authorization|api_?key|key|secret|client_secret|password|passwd|pwd|sig|signature|session|session_?id|sid|jwt|otp|code|email|x-amz-.*|x-goog-.*)$/i;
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
    if (secret.test(name) || /^eyJ[\w-]{10,}\./.test(value)) return;
  }
  for (const name of [...url.searchParams.keys()]) if (tracking.test(name)) url.searchParams.delete(name);
  url.hash = "";
  return url;
}

// The same role page, ignoring scheme, tracking, parameter order and a trailing slash.
export function roleKey(value: string | URL, base?: URL) {
  try {
    const url = new URL(value, base);
    for (const name of [...url.searchParams.keys()]) if (tracking.test(name)) url.searchParams.delete(name);
    url.searchParams.sort();
    return url.hostname + url.pathname.replace(/\/+$/, "") + url.search;
  } catch { return ""; }
}
