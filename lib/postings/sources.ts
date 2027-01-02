import { descriptionMarkdown, structuredDescription } from "./parse.ts";

export type SourceRow = {
  id: string; company: string; position: string; contactUrl: string | null;
};
export type Document = { source: string; title: string; company: string; body: string; fetched: string };
export type Snapshot = Record<string, Document>;
export type Source = { url: string; board?: string; key?: string };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// No caller-selected hosts, redirects, credentials or query parameters in outbound requests.
export function sourceFor(raw: string | null): Source | undefined {
  if (!raw || raw.length > 500 || !/^https:\/\/[a-z0-9.]+\/[a-zA-Z0-9_./-]+(?:\?ref=waterloo\.app)?$/.test(raw) ||
      raw.includes("..") || raw.includes("/./")) return;
  const url = new URL(raw);
  url.search = "";
  const path = url.pathname.replace(/\/$/, "");
  const [, slug, key, ...extra] = path.split("/");
  if (url.hostname === "www.ycombinator.com" && /^\/companies\/[a-z0-9-]+\/jobs\/[\w-]+$/.test(path))
    return { url: url.href };
  if (extra.length || !uuid.test(key || "")) return;
  const board = url.hostname === "whop.com" && slug === "careers" ? "whop"
    : url.hostname === "jobs.ashbyhq.com" && /^[a-zA-Z0-9][\w.-]{0,80}$/.test(slug) ? slug : undefined;
  if (board) return { url: url.href, key, board };
}

export function matches(doc: Document | undefined, job: SourceRow): doc is Document {
  if (!doc?.body || doc.title !== job.position) return false;
  const src = sourceFor(job.contactUrl);
  return !!src && doc.source === src.url && (!!src.board || doc.company === job.company);
}

async function fetchText(url: string, board: boolean, get: typeof fetch) {
  const max = board ? 8_000_000 : 1_000_000;
  // Public source URLs only. Let the edge reuse successful public responses between isolates.
  const cache = { cf: { cacheEverything: true, cacheTtlByStatus: { "200": 21600, "400-599": 0 } } };
  const r = await get(url, {
    ...cache,
    redirect: "manual", credentials: "omit", referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(6500), headers: { Accept: board ? "application/json" : "text/html" },
  });
  const challenged = r.headers.has("cf-mitigated");
  // A missing shared board or a challenge says nothing about an individual job.
  if (!board && !challenged && (r.status === 404 || r.status === 410)) {
    // A failure to discard the error page cannot undo the status we already received.
    void r.body?.cancel().catch(() => {});
    return null;
  }
  if (!r.ok || challenged || !r.body || Number(r.headers.get("content-length")) > max ||
    !r.headers.get("content-type")?.toLowerCase().includes(board ? "application/json" : "text/html")) throw Error("Source unavailable");
  let size = 0, body = "";
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw Error("Source too large"); }
    body += decoder.decode(value, { stream: true });
  }
  return body + decoder.decode();
}

type BoardRow = { id: string; title: string; isListed: boolean; jobUrl: string; descriptionHtml: string };
let requestOrder = 0;
export const nextRequestOrder = () => ++requestOrder;

// Only a job's own 404 or 410 counts as removed. A page or board that answers without its text is in neither set.
export type Result = { docs: Snapshot; failed: Set<string>; removed?: Set<string>; started?: Map<string, number> };
export async function scrape(rows: SourceRow[], get: typeof fetch = fetch): Promise<Result> {
  const groups = new Map<string, Array<{ job: SourceRow; src: Source }>>();
  for (const job of rows) {
    const src = sourceFor(job.contactUrl);
    if (!src) continue;
    const url = src.board ? "https://api.ashbyhq.com/posting-api/job-board/" + src.board : src.url;
    const group = groups.get(url) ?? [];
    group.push({ job, src });
    groups.set(url, group);
  }
  const docs: Snapshot = Object.create(null);
  const failed = new Set<string>();
  const removed = new Set<string>();
  const started = new Map<string, number>();
  const queue = Array.from(groups);
  async function run() {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const [url, group] = entry;
      // A queued board can start after a later search or detail read has already finished.
      const order = nextRequestOrder();
      for (const { job } of group) started.set(job.id, order);
      try {
        const board = !!group[0].src.board;
        const page = await fetchText(url, board, get);
        if (page === null) {
          for (const { job } of group) removed.add(job.id);
          continue;
        }
        const items: BoardRow[] = board ? JSON.parse(page).jobs : [];
        if (!Array.isArray(items)) throw Error("Invalid board");
        const jobs = new Map(items.map(row => [row.id, row]));
        for (const { job, src } of group) {
          const title = job.position, company = job.company;
          let body = "";
          if (src.key) {
            const item = jobs.get(src.key);
            if (item?.isListed === true && item.title?.trim() === title.trim() &&
                item.jobUrl === "https://jobs.ashbyhq.com/" + src.board + "/" + src.key &&
                typeof item.descriptionHtml === "string") body = descriptionMarkdown(item.descriptionHtml);
          } else body = structuredDescription(page, { url, title, company });
          if (body) docs[job.id] = { source: src.url, title, company, body, fetched: new Date().toISOString() };
        }
      } catch { for (const { job } of group) failed.add(job.id); }
    }
  }
  await Promise.all(Array.from({length: Math.min(queue.length, 4)}, run));
  return { docs, failed, removed, started };
}
