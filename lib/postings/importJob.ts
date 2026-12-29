// Reads one public role link on demand. Nothing is stored, logged or submitted.
import { ImportError, sameWords, type Imported, type JobFacts, type Method } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { readPage } from "./jobPage.ts";
import { unescapeText } from "./parse.ts";
import { providerFor, type Provider } from "./providers.ts";
import { getJson, getPage, publicEgress, type Get } from "./publicFetch.ts";

type Runtime = { get: Get; userAgent: string | undefined; timeout?: number };

export async function importJobWith(link: unknown, { get, userAgent, timeout = 5000 }: Runtime): Promise<Imported> {
  const url = checkLink(link);
  if (!url) return { ok: false, reason: "invalid-link" };
  const signal = AbortSignal.timeout(timeout);
  try {
    if (!await publicEgress(get, userAgent, signal)) return { ok: false, reason: "unavailable-here" };
    const provider = providerFor(url);
    if (provider === "board") return { ok: false, reason: "not-one-job" };
    if (provider) {
      try {
        const job = provider.read(await getJson(get, provider.api, provider.max, signal));
        return await complete(get, provider, job, signal);
      } catch (error) {
        const gap = error instanceof ImportError && (error.reason === "unreadable" || error.reason === "too-large");
        if (!gap) throw error;
      }
    }
    const page = await readLink(get, provider ? new URL(provider.page) : url, provider?.id, signal);
    return result(page.url, page.job, page.method);
  } catch (error) {
    return { ok: false, reason: error instanceof ImportError ? error.reason : "unreadable" };
  }
}

async function readLink(get: Get, link: URL, id: string | undefined, signal: AbortSignal) {
  const { url, html } = await getPage(get, link, signal);
  // A redirect may tidy an address but not swap the role it names.
  const ids = id ? [id] : (link.pathname + link.search).match(/\d{5,}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi) ?? [];
  if (url.searchParams.get("error") !== "true" && !ids.every(part => (url.pathname + url.search).includes(part)))
    throw new ImportError("mismatch");
  return { url, ...readPage(html, url) };
}

// Lever and Ashby APIs omit the employer. Their public page may name it for the same titled role.
async function complete(get: Get, provider: Provider, job: JobFacts, signal: AbortSignal) {
  const imported = result(new URL(provider.page), job, provider.method);
  if (job.company || !imported.ok) return imported;
  try {
    const page = await readLink(get, new URL(provider.page), provider.id, signal);
    if (page.method === "structured-data" && sameWords(page.job.title, job.title)) {
      for (const field of ["company", "companyUrl"] as const) {
        if (!page.job[field]) continue;
        imported.job[field] = page.job[field];
        imported.source.fields[field] = page.method;
      }
    }
  } catch { /* The employer name is optional; the API facts stand on their own. */ }
  return imported;
}

function result(url: URL, job: JobFacts, method: Method): Imported {
  if (job.description) job = { ...job, description: unescapeText(job.description) };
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
