import { checkLink } from "../postings/jobLink.ts";
import { providerFor } from "../postings/providers.ts";
import { agent, readCapped, type Get } from "../postings/publicFetch.ts";

export type Verdict = "open" | "closed" | "uncertain";
// Admin's words for a closure and the reason an archived job keeps. They say what was read, and never quote
// "Job not found", which Ashby writes only in a visitor's browser.
export const closureReason = "Page and board entry gone";
export const closureEvidence = "Ashby's page for this job was gone and the employer's board no longer listed it.";
export type ClosureTarget = {
  id: string; employer: string; posting: string; application: string; board: string;
};
type AppData = {
  posting: { id?: unknown } | null;
  organization: { hostedJobsPageSlug?: unknown } | null;
  jobBoard: { jobPostings?: unknown } | null;
};
type Page = { status: number; data: AppData };
type Reader = { get: Get; signal?: AbortSignal };

const host = "https://jobs.ashbyhq.com/";
const requestTimeout = 8_000;
const maxBytes = 2_000_000;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// The importer's own reader decides which links name one Ashby posting. Whop's careers links do.
export function closureTarget(contactUrl: string | null): ClosureTarget | undefined {
  const link = checkLink(contactUrl);
  const provider = link && providerFor(link);
  if (!provider || provider === "board" || provider.method !== "ashby-api") return;
  return {
    id: provider.id.toLowerCase(), employer: provider.tenant.toLowerCase(),
    posting: provider.page, application: provider.page + "/application", board: host + provider.tenant,
  };
}

const same = (value: unknown, expected: string) => typeof value === "string" && value.toLowerCase() === expected;

// Ashby's page draws itself in the browser from this one line of data. The words "Job not found" are never in
// the response: the page writes them when `posting` is null and the employer exists.
function appData(html: string): AppData | undefined {
  const line = /^\s*window\.__appData = (\{.*\});\s*$/m.exec(html)?.[1];
  if (!line) return;
  const data = JSON.parse(line);
  if (data.maintenanceMode !== false) return;
  if (["posting", "organization", "jobBoard"].some(key => typeof data[key] !== "object")) return;
  return data;
}

// Every failure reads as nothing, because only a page Ashby served whole can say anything about a job.
async function readPage(url: string, { get, signal }: Reader): Promise<Page | undefined> {
  const timeout = AbortSignal.timeout(requestTimeout);
  const limit = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const res = await get(url, {
      method: "GET", redirect: "manual", credentials: "omit", cache: "no-store", signal: limit,
      headers: { Accept: "text/html", "User-Agent": agent },
    });
    if ((res.status !== 200 && res.status !== 404) || res.redirected || res.headers.has("cf-mitigated") ||
        !res.headers.get("content-type")?.toLowerCase().startsWith("text/html")) {
      await res.body?.cancel();
      return;
    }
    const data = appData(await readCapped(res, maxBytes, limit));
    return data && { status: res.status, data };
  } catch { return; }
}

async function readPosting(url: string, id: string, employer: string, reader: Reader): Promise<"open" | "missing" | undefined> {
  const page = await readPage(url, reader);
  if (!page) return;
  const { posting, organization } = page.data;
  if (page.status === 200 && same(posting?.id, id) && same(organization?.hostedJobsPageSlug, employer)) return "open";
  if (page.status === 404 && posting === null) return "missing";
}

// A missing job and a missing employer get the same 404, so only the employer's live board makes it about this job.
// One job the board lists must also open. If none does, Ashby may be failing rather than closing jobs, and an empty
// board looks the same as one that failed to load its jobs.
async function boardAgrees(target: ClosureTarget, reader: Reader) {
  const page = await readPage(target.board, reader);
  const listed = page?.data.jobBoard?.jobPostings;
  if (page?.status !== 200 || !same(page.data.organization?.hostedJobsPageSlug, target.employer) || !Array.isArray(listed)) return false;
  const ids = listed.map(job => job?.id);
  if (!ids.length || !ids.every(id => typeof id === "string" && uuid.test(id)) || ids.some(id => same(id, target.id))) return false;
  return await readPosting(target.board + "/" + ids[0] + "/application", ids[0].toLowerCase(), target.employer, reader) === "open";
}

// Requests go one at a time, so a run opens no more connections than it has jobs under way.
// The board is read afresh between the two missing pages. A run lasts minutes, and an outage that starts or ends
// partway would otherwise pass for a closure.
export async function checkClosure(target: ClosureTarget, reader: Reader): Promise<Verdict> {
  const application = await readPosting(target.application, target.id, target.employer, reader);
  if (application !== "missing") return application ?? "uncertain";
  if (!await boardAgrees(target, reader)) return "uncertain";
  return await readPosting(target.posting, target.id, target.employer, reader) === "missing" ? "closed" : "uncertain";
}
