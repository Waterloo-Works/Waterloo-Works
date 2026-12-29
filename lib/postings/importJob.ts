// Reads one public role link on demand. Nothing is stored, logged or submitted.
import { ImportError, sameWords, withoutContact, type Imported, type JobFacts, type Method } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { readPage } from "./jobPage.ts";
import { unescapeText } from "./parse.ts";
import { providerFor, type Provider } from "./providers.ts";
import { getJson, getPage, publicEgress, type Get } from "./publicFetch.ts";

type Runtime = { get: Get; userAgent: string | undefined; capability: string | undefined; timeout?: number };
type Found = Extract<Imported, { ok: true }>;

export async function importJobWith(link: unknown, { get, userAgent, capability, timeout = 5000 }: Runtime): Promise<Imported> {
  const url = checkLink(link);
  if (!url) return { ok: false, reason: "invalid-link" };
  const signal = AbortSignal.timeout(timeout);
  try {
    if (!await publicEgress(get, userAgent, capability, signal)) return { ok: false, reason: "unavailable-here" };
    const provider = providerFor(url);
    if (provider === "board" || (!provider && onAshby(url))) return { ok: false, reason: "not-one-job" };
    if (provider) return await fromProvider(get, provider, signal);
    const page = await readLink(get, url, undefined, signal);
    // A link that lands on Ashby still needs the board to say the role is listed.
    const landed = providerFor(page.url);
    if (landed && landed !== "board" && landed.method === "ashby-api") return await fromProvider(get, landed, signal);
    if (onAshby(page.url)) return { ok: false, reason: "not-one-job" };
    const { job, method } = readPage(page.html, page.url);
    return result(page.url, job, method);
  } catch (error) {
    return { ok: false, reason: error instanceof ImportError ? error.reason : "unreadable" };
  }
}

const onAshby = (url: URL) => url.hostname === "jobs.ashbyhq.com" ||
  (url.hostname === "whop.com" && /^\/careers\//.test(url.pathname));

async function fromProvider(get: Get, provider: Provider, signal: AbortSignal): Promise<Found> {
  let job: JobFacts;
  try {
    job = provider.read(await getJson(get, provider.api, provider.max, signal));
  } catch (error) {
    const gap = error instanceof ImportError && (error.reason === "unreadable" || error.reason === "too-large");
    // Only the Ashby board says whether a role is listed, so its page cannot stand in.
    if (!gap || provider.method === "ashby-api") throw error;
    const page = await readLink(get, new URL(provider.page), provider, signal);
    const read = readPage(page.html, page.url);
    return result(page.url, read.job, read.method);
  }
  return complete(get, provider, job, signal);
}

// A redirect may tidy an address but not swap the employer or the role it names.
function sameRole(start: URL, end: URL, provider: Provider | undefined) {
  if (end.searchParams.get("error") === "true") return true;
  // A provider's path names the tenant and role, whatever query follows it.
  const named = (url: URL) => providerFor(new URL(url.origin + url.pathname));
  const role = provider ?? named(start);
  if (role && role !== "board") {
    const landed = named(end);
    if (landed) return landed !== "board" && landed.method === role.method &&
      landed.tenant === role.tenant && landed.id === role.id;
    return !/(?:^|\.)(?:lever\.co|greenhouse\.io|ashbyhq\.com)$/.test(end.hostname) &&
      [...end.pathname.split("/"), ...end.searchParams.values()].includes(role.id);
  }
  // A UUID is tried first, or its leading digits would pass for the whole ID.
  const ids = (url: URL): string[] => (url.pathname + url.search).match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}|\d{5,}/gi) ?? [];
  const found = ids(end);
  return ids(start).every(id => found.includes(id));
}

async function readLink(get: Get, link: URL, provider: Provider | undefined, signal: AbortSignal) {
  const page = await getPage(get, link, signal);
  if (!sameRole(link, page.url, provider)) throw new ImportError("mismatch");
  return page;
}

// Lever and Ashby APIs omit the employer. Their public page may name it for the same role.
async function complete(get: Get, provider: Provider, job: JobFacts, signal: AbortSignal) {
  const imported = result(new URL(provider.page), job, provider.method);
  if (job.company) return imported;
  try {
    const link = await readLink(get, new URL(provider.page), provider, signal);
    const page = readPage(link.html, link.url, job.title);
    if (!sameWords(page.job.title, job.title)) throw new ImportError("mismatch");
    if (page.method === "structured-data") {
      for (const field of ["company", "companyUrl"] as const) {
        if (!page.job[field]) continue;
        imported.job[field] = page.job[field];
        imported.source.fields[field] = page.method;
      }
    }
  } catch (error) {
    // An unread page only leaves the employer blank. One that is blocked, closed or names another role does not.
    if (error instanceof ImportError && ["denied", "closed", "mismatch"].includes(error.reason)) throw error;
  }
  return imported;
}

function result(url: URL, job: JobFacts, method: Method): Found {
  if (job.description) job = { ...job, description: withoutContact(unescapeText(job.description)) };
  const stated = Object.entries(job).filter(([, value]) => value !== undefined);
  return {
    ok: true,
    job: Object.fromEntries(stated) as JobFacts,
    source: {
      url: url.href, fetched: new Date().toISOString(),
      fields: Object.fromEntries(stated.map(([field]) => [field, method])),
    },
  };
}
