import type { DocumentLink } from "./extract.ts";
export type Hit = { title: string; url: string };
export type Provider = {
  name: "Epochal" | "Exa";
  search: (query: string) => Promise<Hit[]>;
};
export type Enrichment = {
  status: "skipped" | "found" | "unavailable" | "no_match" | "ambiguous";
  basis?: "resume_link" | "name_only";
  provider?: string;
  company?: string;
  website?: string;
  source?: string;
  title?: string;
};

export const eligible = (value: string) =>
  value.length >= 2 &&
  value.length <= 65 &&
  /^[\p{L}\p{N}][\p{L}\p{N} &.'’,-]+$/u.test(value) &&
  !/\d{5}|\b(?:https?|www)\b|\.(?:com|org|net|io|app|edu)\b/i.test(value);

export function apiProvider(keys: {
  EPOCHAL_API_KEY?: string;
  EXA_API_KEY?: string;
}): Provider | undefined {
  const epochal = !!keys.EPOCHAL_API_KEY;
  const key = keys.EPOCHAL_API_KEY || keys.EXA_API_KEY;
  if (!key) return;
  return {
    name: epochal ? "Epochal" : "Exa",
    async search(query) {
      const res = await fetch(epochal ? "https://api.epochal.com/v1/search" : "https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key },
        body: JSON.stringify(
          epochal ? { query, num_results: 3 } : { query, category: "company", numResults: 3 },
        ),
        signal: AbortSignal.timeout(8000),
        redirect: "manual",
      });
      if (!res.ok) throw new Error("Search unavailable");
      const { results } = (await res.json()) as { results: Hit[] };
      return results;
    },
  };
}

export async function enrich(
  provider: Provider | undefined,
  company: string,
  links: DocumentLink[] = [],
): Promise<Enrichment> {
  const base = { company, provider: provider?.name };
  if (!provider || !eligible(company)) return { ...base, status: "unavailable" };
  try {
    const hits = await provider.search(company + " official website");
    const slug = company
      .toLowerCase()
      .replace(/\s+(inc|ltd|corp|llc)\.?$/i, "")
      .replace(/[^a-z0-9]/g, "");
    // Never send the PDF's links or text to the search provider. Compare locally.
    const linked = new Set<string>();
    for (const link of links) {
      if (link.label.toLowerCase() !== company.toLowerCase()) continue;
      try {
        linked.add(new URL(link.url).hostname.replace(/^www\./, ""));
      } catch {
        continue;
      }
    }
    const domains = new Map<string, Enrichment>();
    for (const hit of hits) {
      let url: URL;
      try {
        url = new URL(hit.url);
      } catch {
        continue;
      }
      if (url.protocol !== "https:" || url.username || url.password || url.port) continue;
      const host = url.hostname.replace(/^www\./, "");
      if (!slug || host.split(".")[0].replace(/-/g, "") !== slug || !/^[a-z0-9-]+\.[a-z]{2,}$/.test(host))
        continue;
      if (!domains.has(host))
        domains.set(host, {
          ...base,
          status: "found",
          website: url.origin,
          source: url.origin + url.pathname,
          title: String(hit.title || host).slice(0, 120),
          basis: linked.has(host) ? "resume_link" : "name_only",
        });
    }
    const matches = [...domains.values()];
    const corroborated = matches.filter((m) => m.basis === "resume_link");
    if (corroborated.length === 1) return corroborated[0];
    if (!matches.length) return { ...base, status: "no_match" };
    if (linked.size || matches.length > 1) return { ...base, status: "ambiguous" };
    return matches[0];
  } catch {
    return { ...base, status: "unavailable" };
  }
}
