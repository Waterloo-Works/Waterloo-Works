import { byTitle, type CorePick } from "../postings/core.ts";
import { classify, selectedRoles } from "./rolePresets.ts";
import { tagCluster } from "./tagClusters.ts";

type Listing = {
  id: string; company: string; position: string; tags: string[]; location: string;
  employmentType: string; core?: CorePick;
};

export const locations = [
  { value: "san francisco", label: "San Francisco" },
  { value: "palo alto", label: "Palo Alto" },
  { value: "new york", label: "New York" },
  { value: "toronto", label: "Toronto" },
  { value: "waterloo", label: "Waterloo" },
  { value: "remote", label: "Remote" },
];

export type Changes = Partial<Record<"tab" | "q" | "type" | "loc" | "tags" | "focus" | "selected" | "shortlist", string>>;
type Params = Pick<URLSearchParams, "has" | "get">;
const csv = (s: string | null) => new Set(s?.split(",").filter(Boolean));
// Older links name original tags (tags=People Ops); each one counts as its cluster.
const clusters = (s: string | null) => new Set([...csv(s)].map(tagCluster).filter(c => c !== null));

// The URL is the whole search: a bare /job-search lists every public job, with no implied city or role.
export function filtersFrom(params: Params) {
  const loc = csv(params.get("loc")?.toLowerCase() ?? null);
  if (loc.delete("sf")) loc.add("san francisco");
  if (params.get("remote") === "true") loc.add("remote");
  return {
    loc, focus: selectedRoles(params.get("focus")),
    type: csv(params.get("type")), tags: clusters(params.get("tags")), q: params.get("q") ?? "",
  };
}

// Clearing filters keeps the search text, so the person's words and the URL's q survive.
export const clearedFilters = { focus: "", type: "", loc: "", tags: "" } satisfies Changes;

export function changeSearch(params: URLSearchParams, changes: Changes) {
  const { loc, focus, tags } = filtersFrom(params);
  params.delete("remote");
  const next = { loc: [...loc].join(","), focus: [...focus].join(","), tags: [...tags].join(","), ...changes };
  for (const [key, value] of Object.entries(next)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
}

export function atLocation(job: Pick<Listing, "location" | "tags">, token: string) {
  switch (token) {
    case "san francisco": return /\b(?:sf|san francisco)\b/i.test(job.location);
    case "new york": return /\b(?:new york|nyc)\b/i.test(job.location);
    case "remote": return /\b(?:remote|wfh|work from home|anywhere)\b/i.test(job.location) ||
      job.tags.some(t => /^remote$/i.test(t));
    default: return job.location.toLowerCase().includes(token);
  }
}

export function filterDirectory<T extends Listing>(jobs: T[], f: ReturnType<typeof filtersFrom>) {
  const terms = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return jobs.filter(job => {
    if (f.type.size && !f.type.has(job.employmentType)) return false;
    if (f.loc.size && ![...f.loc].some(token => atLocation(job, token))) return false;
    if (f.tags.size && !job.tags.some(tag => {
      const cluster = tagCluster(tag);
      return cluster !== null && f.tags.has(cluster);
    })) return false;
    const text = [job.position, job.company, job.location, ...job.tags, job.core?.reason].join(" ").toLowerCase();
    return terms.every(term => term === "sf" ? atLocation(job, "san francisco") : text.includes(term));
  });
}

function byWork(a: Listing, b: Listing) {
  if (a.core && b.core) return a.core.rank - b.core.rank || byTitle(a, b);
  if (a.core || b.core) return a.core ? -1 : 1;
  return Number(classify(b).engineering) - Number(classify(a).engineering) || byTitle(a, b);
}

// The first matching job sets the company's place. Extra openings cannot lift it.
export function groupDirectory<T extends Listing>(jobs: T[], preserveOrder = false) {
  const folders = new Map<string, T[]>();
  for (const job of preserveOrder ? jobs : [...jobs].sort(byWork)) {
    const key = job.company.trim().toLowerCase();
    const folder = folders.get(key);
    if (folder) folder.push(job);
    else folders.set(key, [job]);
  }
  return [...folders.values()];
}
