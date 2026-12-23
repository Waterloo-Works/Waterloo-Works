// Use one constant source marker. Never copy query parameters from the visitor.
export function referred(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { return raw; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
    /(^|\.)waterloo\.app$/i.test(url.hostname)) return raw;
  const params = Array.from(url.searchParams.keys(), k => k.toLowerCase());
  if (params.some(k => /^(x-amz-|x-goog-|signature$|sig$|expires$|token$|access_token$|key-pair-id$|policy$|session$|auth$|state$)/.test(k))) return raw;
  // Keep existing referrals and preserve the destination's own byte encoding.
  if (params.includes("ref") && (url.searchParams.get("ref") === "waterloo.app" || params.includes("utm_source"))) return raw;
  if (url.searchParams.get("utm_source") === "waterloo.app") return raw;
  const tag = params.includes("ref") ? "utm_source=waterloo.app" : "ref=waterloo.app";
  const end = raw.indexOf("#");
  const before = end < 0 ? raw : raw.slice(0, end);
  return before + (before.includes("?") ? /[?&]$/.test(before) ? "" : "&" : "?") + tag + raw.slice(before.length);
}

export function listingLink(id: string) {
  return "/job-search?selected=" + encodeURIComponent(id) + "&ref=waterloo.app";
}
