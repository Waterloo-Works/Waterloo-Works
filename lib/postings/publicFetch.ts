import { ImportError } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";

export type Get = (url: string, init?: RequestInit) => Promise<Response>;
export const agent = "WaterlooJobImport/1.0 (+https://waterloo.app)";
const botName = "waterloojobimport";

// Workers omits some browser fields; nothing from the incoming request is ever copied.
function request(get: Get, url: string, accept: string, signal: AbortSignal) {
  return get(url, {
    method: "GET", redirect: "manual", signal, cache: "no-store",
    headers: { Accept: accept, "User-Agent": agent },
  });
}

// Local workerd reports the same user agent and reaches private addresses, so nothing a response says can
// open this. The capability is a Worker secret that only a deployed Worker holds. The probe then checks that
// the edge itself refuses a direct IP fetch, which it does with error 1003.
export const edgeCapability = "cloudflare-public";
const verified = new WeakSet<Get>();
export async function publicEgress(get: Get, userAgent: string | undefined, capability: string | undefined, signal: AbortSignal) {
  if (userAgent !== "Cloudflare-Workers" || capability !== edgeCapability) return false;
  if (verified.has(get)) return true;
  try {
    const res = await request(get, "http://192.0.2.1/", "text/plain",
      AbortSignal.any([signal, AbortSignal.timeout(1500)]));
    if (res.status !== 403 || !/\b1003\b/.test(await readCapped(res, 8_000, signal, true))) return false;
  } catch { return false; }
  verified.add(get);
  return true;
}

export async function readCapped(res: Response, max: number, signal: AbortSignal, truncate = false) {
  if (!res.body) return "";
  if (!truncate && Number(res.headers.get("content-length")) > max) {
    await res.body.cancel();
    throw new ImportError("too-large");
  }
  const charset = /charset="?([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1];
  let decoder: TextDecoder;
  try { decoder = new TextDecoder(charset || "utf-8"); } catch { decoder = new TextDecoder(); }
  const reader = res.body.getReader();
  let abort = () => {};
  const aborted = new Promise<never>((_, reject) => {
    abort = () => reject(new ImportError("timeout"));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  let size = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) return text + decoder.decode();
      size += value.length;
      if (size > max) {
        if (!truncate) throw new ImportError("too-large");
        return text + decoder.decode(value.subarray(0, value.length - (size - max)));
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
  }
}

export function statusError(status: number) {
  if (status === 404 || status === 410) return new ImportError("closed");
  if (status === 401 || status === 403 || status === 429 || status === 451) return new ImportError("denied");
  return new ImportError("unreadable");
}

async function send(get: Get, url: string, accept: string, signal: AbortSignal) {
  try {
    return await request(get, url, accept, signal);
  } catch (error) {
    // A refused host keeps its own reason.
    if (error instanceof ImportError) throw error;
    throw new ImportError(signal.aborted ? "timeout" : "unreadable");
  }
}

// Provider APIs have fixed hosts and never redirect.
export async function getJson(get: Get, url: string, max: number, signal: AbortSignal): Promise<unknown> {
  const res = await send(get, url, "application/json", signal);
  // A challenge page can answer 200, and is a refusal rather than an API gap.
  if (res.headers.has("cf-mitigated")) {
    await res.body?.cancel();
    throw new ImportError("denied");
  }
  if (res.status !== 200 || !res.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    await res.body?.cancel();
    throw statusError(res.status);
  }
  const body = await readCapped(res, max, signal);
  try { return JSON.parse(body); } catch { throw new ImportError("unreadable"); }
}

// `stop` ends the chain at an address before it is fetched, leaving no response. `left` is the redirects still unspent.
async function follow(get: Get, start: URL, accept: string, signal: AbortSignal, allow: (url: URL) => Promise<void>,
  redirects = 2, stop?: (url: URL) => boolean): Promise<{ res: Response | null; url: URL; left: number }> {
  let url = start;
  for (let hop = 0; ; hop++) {
    await allow(url);
    const res = await send(get, url.href, accept, signal);
    if (res.status < 300 || res.status >= 400) return { res, url, left: redirects - hop };
    await res.body?.cancel();
    const location = res.headers.get("location");
    if (hop === redirects || !location) throw new ImportError("unreadable");
    let next: URL | undefined;
    try { next = checkLink(new URL(location, url).href); } catch { /* A malformed target is refused below. */ }
    if (!next) throw new ImportError("denied");
    url = next;
    if (stop?.(url)) return { res: null, url, left: redirects - hop - 1 };
  }
}

// Both sides compare as UTF-8 percent-encoding, with unreserved characters written plainly.
const canonical = (path: string) => path.replace(/[^\x00-\x7f]+/g, encodeURI).replace(/%([0-9a-f]{2})/gi, (escape, hex) => {
  const char = String.fromCharCode(parseInt(hex, 16));
  return /[\w.~-]/.test(char) ? char : escape.toUpperCase();
});

// RFC 9309 matching without regular expressions, so a hostile rule cannot backtrack.
function ruleMatches(rule: string, path: string) {
  const anchored = rule.endsWith("$");
  const parts = (anchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (anchored && i === parts.length - 1) return path.length - parts[i].length >= at && path.endsWith(parts[i]);
    const found = path.indexOf(parts[i], at);
    if (found < 0) return false;
    at = found + parts[i].length;
  }
  return !anchored || at === path.length;
}

export function robotsAllows(robots: string, path: string) {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let group: Group | undefined, naming = false;
  for (const line of robots.split(/\r?\n|\r/)) {
    const [, field, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line) ?? [];
    if (!field) continue;
    const key = field.toLowerCase(), text = value.trim();
    if (key === "user-agent") {
      if (!naming) groups.push(group = { agents: [], rules: [] });
      group!.agents.push(text.toLowerCase());
      naming = true;
    } else if (key === "allow" || key === "disallow") {
      naming = false;
      if (group && text) group.rules.push({ allow: key === "allow", path: canonical(text) });
    }
  }
  let mine = groups.filter(g => g.agents.includes(botName));
  if (!mine.length) mine = groups.filter(g => g.agents.includes("*"));
  const wanted = canonical(path);
  let best = { allow: true, length: 0 };
  for (const rule of mine.flatMap(g => g.rules)) {
    if (!ruleMatches(rule.path, wanted)) continue;
    if (rule.path.length > best.length || (rule.path.length === best.length && rule.allow))
      best = { allow: rule.allow, length: rule.path.length };
  }
  return best.allow;
}

export async function getPage(get: Get, start: URL, signal: AbortSignal, redirects?: number, stop?: (url: URL) => boolean) {
  const robots = new Map<string, string>();
  async function allow(url: URL) {
    let rules = robots.get(url.origin);
    if (rules === undefined) {
      const { res } = await follow(get, new URL("/robots.txt", url.origin), "text/plain", signal, async () => {});
      // No `stop` was given, so this chain ended in a response.
      if (!res) throw new ImportError("unreadable");
      // A missing file permits reading; a challenge, a refusal or a failing server does not.
      if (res.headers.has("cf-mitigated") || res.status >= 500 || [401, 403, 429].includes(res.status)) {
        await res.body?.cancel();
        throw new ImportError("denied");
      }
      if (res.status === 200) rules = await readCapped(res, 500_000, signal);
      else {
        await res.body?.cancel();
        rules = "";
      }
      robots.set(url.origin, rules);
    }
    if (!robotsAllows(rules, url.pathname + url.search)) throw new ImportError("denied");
  }
  const { res, url, left } = await follow(get, start, "text/html", signal, allow, redirects, stop);
  if (!res) return { url, left, html: "" };
  const type = res.headers.get("content-type")?.toLowerCase() ?? "";
  if (res.status !== 200 || res.headers.has("cf-mitigated") || !/^(?:text\/html|application\/xhtml\+xml)/.test(type)) {
    await res.body?.cancel();
    throw res.headers.has("cf-mitigated") ? new ImportError("denied") : statusError(res.status);
  }
  return { url, left, html: await readCapped(res, 1_000_000, signal) };
}
