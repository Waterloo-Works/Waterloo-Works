import { companyKey } from "../company.ts";
import { unescapeText } from "../postings/unescapeText.ts";
import { byTitle, type CorePick } from "../postings/core.ts";
import { escapeRegExp as escape, startsWord } from "./words.ts";
import { classify, filterByRole, selectedRoles, type Role } from "./rolePresets.ts";
import { tagCluster } from "./tagClusters.ts";

type Listing = {
  id: string; company: string; position: string; tags: string[]; location: string;
  employmentType: string; core?: CorePick; mentions?: string[]; notes?: string | null;
};

const fixedLocations = [
  { value: "san francisco", label: "San Francisco" },
  { value: "palo alto", label: "Palo Alto" },
  { value: "new york", label: "New York" },
  { value: "toronto", label: "Toronto" },
  { value: "waterloo", label: "Waterloo" },
  { value: "remote", label: "Remote" },
];

export const locations = fixedLocations;

export type Changes = Partial<Record<"tab" | "q" | "type" | "loc" | "tags" | "focus" | "selected" | "shortlist", string>>;
type Params = Pick<URLSearchParams, "has" | "get">;
const csv = (s: string | null) => new Set(s?.split(",").filter(Boolean));
// Older links name original tags (tags=People Ops); each one counts as its cluster.
const clusters = (s: string | null) => new Set([...csv(s)].map(tagCluster).filter(c => c !== null));

// The URL is the whole search. With no focus in it, Jobs opens on Engineering, shown as a picked
// role filter that one click clears ("focus=all"). A link to one job, a shared shortlist or the
// saved tab names its own jobs, so a default role never hides them.
export function savedTab(value: string | string[] | null | undefined) {
  return (Array.isArray(value) ? value[0] : value) === "saved";
}

export function filtersFrom(params: Params) {
  const loc = csv(params.get("loc")?.toLowerCase() ?? null);
  if (loc.delete("sf")) loc.add("san francisco");
  if (params.get("remote") === "true") loc.add("remote");
  const named = params.has("selected") || params.has("shortlist") || savedTab(params.get("tab"));
  const focus = params.has("focus") || named ? selectedRoles(params.get("focus")) : new Set<Role>(["engineering"]);
  return {
    loc, focus,
    type: csv(params.get("type")), tags: clusters(params.get("tags")), q: params.get("q") ?? "",
  };
}

// Clearing filters keeps the search text, so the person's words and the URL's q survive.
export const clearedFilters = { focus: "", type: "", loc: "", tags: "" } satisfies Changes;

export function changeSearch(params: URLSearchParams, changes: Changes) {
  const { loc, focus, tags } = filtersFrom(params);
  params.delete("remote");
  const next = { loc: [...loc].join(","), focus: [...focus].join(","), tags: [...tags].join(","), ...changes };
  // An empty focus is written as "all", because a missing focus means the Engineering default.
  if (!next.focus) next.focus = "all";
  for (const [key, value] of Object.entries(next)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
}

export function atLocation(job: Pick<Listing, "location" | "tags">, token: string) {
  switch (token) {
    case "sf":
    case "san francisco": return /\b(?:sf|san francisco)\b/i.test(job.location);
    case "nyc":
    case "new york": return /\b(?:new york|nyc)\b/i.test(job.location);
    case "remote": return /\b(?:remote|wfh|work from home|anywhere)\b/i.test(job.location) ||
      job.tags.some(t => /^remote$/i.test(t));
    default: return job.location.toLowerCase().includes(token);
  }
}

// Short forms people type for what the listings spell out. "sf" is handled by atLocation.
const aliases: Record<string, string[]> = {
  nyc: ["new york"], ny: ["new york"], ml: ["machine learning"], swe: ["software engineer"],
  pm: ["product manager"], bayarea: ["san francisco", "palo alto", "bay area"],
};
// Own keys only: a typed "constructor" or "__proto__" must be an ordinary word, not an inherited member.
const expansions = (term: string) => Object.hasOwn(aliases, term) ? aliases[term] : [];
// "bay area" is two words but one place, so it is joined before the query is split into terms.
export const searchTerms = (q: string) =>
  q.trim().toLowerCase().replace(/\bbay area\b/g, "bayarea").split(/\s+/).filter(Boolean);
const textOf = (job: Listing) =>
  [job.position, job.company, job.location, ...job.tags, ...(job.mentions ?? []), job.core?.reason, unescapeText(job.notes ?? "")]
    .join(" ").toLowerCase();
function hasTerm(job: Pick<Listing, "location" | "tags">, text: string, term: string) {
  if (term === "sf") return atLocation(job, "san francisco");
  return startsWord(text, term) || expansions(term).some(long => startsWord(text, long));
}

function matchesTerms(job: Pick<Listing, "location" | "tags">, text: string, terms: readonly string[]) {
  return terms.every(term => hasTerm(job, text, term));
}

export function queryMatches(job: Pick<Listing, "location" | "tags">, text: string, q: string) {
  return matchesTerms(job, text, searchTerms(q));
}

// Splits text into pieces, marking those a search term (or its spelled-out form) starts.
export function markMatches(text: string, q: string) {
  const words = searchTerms(q).flatMap(t => t === "sf" ? [] : [t, ...expansions(t)]);
  if (!words.length) return [{ text, hit: false }];
  const pattern = new RegExp("(?<![a-z0-9])(?:" + words.map(escape).join("|") + ")[a-z0-9]*", "gi");
  const parts: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), hit: false });
    parts.push({ text: m[0], hit: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts;
}

export function filterDirectory<T extends Listing>(jobs: T[], f: ReturnType<typeof filtersFrom>) {
  const terms = searchTerms(f.q);
  return jobs.filter(job => {
    if (f.type.size && !f.type.has(job.employmentType)) return false;
    if (f.loc.size && ![...f.loc].some(token => atLocation(job, token))) return false;
    if (f.tags.size && !job.tags.some(tag => {
      const cluster = tagCluster(tag);
      return cluster !== null && f.tags.has(cluster);
    })) return false;
    return !terms.length || matchesTerms(job, textOf(job), terms);
  });
}

type Filters = ReturnType<typeof filtersFrom>;
export function resultsFor<T extends Listing>(jobs: T[], f: Filters) {
  return filterByRole(filterDirectory(jobs, f), f.focus).results;
}

// The fixed cities, then any other city that listings use, most common first. A selected city stays
// in the list even when every listing that names it also matches a fixed city, so it can be removed.
export function locationOptions(jobs: Pick<Listing, "location" | "tags">[], selected: Iterable<string> = []) {
  const extra = new Map<string, { label: string; n: number }>();
  for (const job of jobs) {
    if (fixedLocations.some(l => atLocation(job, l.value))) continue;
    const label = job.location.split(/[,·;(]/)[0].trim();
    const value = label.toLowerCase();
    if (!value) continue;
    extra.set(value, { label, n: (extra.get(value)?.n ?? 0) + 1 });
  }
  const options = [...fixedLocations, ...[...extra].sort((a, b) => b[1].n - a[1].n).map(([value, { label }]) => ({ value, label }))];
  const listed = new Set(options.map(o => o.value));
  const picked = [...selected].filter(value => !listed.has(value))
    .map(value => ({ value, label: value.replace(/\b\w/g, c => c.toUpperCase()) }));
  return [...options, ...picked];
}

// How many roles each option would give if picked on its own, other filters kept. Zero-count options
// are left out by the caller, so the menus only offer choices that find something.
export function optionCounts<T extends Listing>(jobs: T[], f: Filters) {
  const inLoc = resultsFor(jobs, { ...f, loc: new Set() });
  const locations = locationOptions(jobs, f.loc);
  const inType = resultsFor(jobs, { ...f, type: new Set() });
  return {
    loc: Object.fromEntries(locations.map(l => [l.value, inLoc.filter(job => atLocation(job, l.value)).length])),
    type: Object.fromEntries([...new Set(inType.map(j => j.employmentType))].map(t =>
      [t, inType.filter(job => job.employmentType === t).length])),
  };
}

// For an empty result: each active filter, with the roles left if only that one were dropped.
export function removals<T extends Listing>(jobs: T[], f: Filters) {
  const out: { facet: "q" | "loc" | "type" | "focus" | "tags"; count: number }[] = [];
  const blank = { q: "", loc: new Set<string>(), type: new Set<string>(), focus: new Set<Role>(), tags: new Set<string>() };
  for (const facet of ["q", "loc", "type", "focus", "tags"] as const) {
    const active = facet === "q" ? f.q.trim() : f[facet].size;
    if (!active) continue;
    const count = resultsFor(jobs, { ...f, [facet]: blank[facet] }).length;
    if (count) out.push({ facet, count });
  }
  return out;
}

// Edit distance, computed only inside the band of cells that can still reach `limit`. Two rows are
// reused for the whole pair, and each row writes only its band plus the cell either side that the next
// row reads, so the cells scored follow the band rather than the product of the lengths. Any distance
// above `limit` is returned as limit + 1, so the caller's tolerance test gives the same answers.
const distance = (a: string, b: string, limit: number) => {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const cap = limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => (j <= limit ? j : cap));
  let cur = new Array<number>(b.length + 1).fill(cap);
  let lastLo = 0, lastHi = Math.min(b.length, limit);
  for (let i = 1; i <= a.length; i++) {
    const lo = Math.max(1, i - limit), hi = Math.min(b.length, i + limit);
    cur[0] = i <= limit ? i : cap;
    if (lo > 1) cur[lo - 1] = cap;
    if (hi + 1 <= b.length) cur[hi + 1] = cap;
    let rowMin = cur[0];
    for (let j = lo; j <= hi; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > limit) return cap;
    [prev, cur] = [cur, prev];
    lastLo = lo; lastHi = hi;
  }
  // Column 0 is written on every row, so an empty b always reads a value; other columns count only inside the last band.
  const inBand = b.length === 0 || (b.length >= lastLo && b.length <= lastHi);
  return inBand ? Math.min(prev[b.length], cap) : cap;
};

// Offer a corrected search only for a word no listing contains, using words that listings do contain.
export function didYouMean(jobs: Listing[], q: string) {
  const terms = searchTerms(q);
  const texts = jobs.map(textOf);
  const vocabulary = new Map<string, number>();
  for (const text of texts) for (const w of text.match(/[a-z][a-z0-9+#]{2,}/g) ?? []) vocabulary.set(w, (vocabulary.get(w) ?? 0) + 1);
  let changed = false;
  const fixed = terms.map(term => {
    if (term.length < 4 || Object.hasOwn(aliases, term) || texts.some(text => startsWord(text, term))) return term;
    let best: string | undefined, bestScore = Infinity;
    const maxEdits = term.length > 6 ? 2 : 1;
    for (const [word, n] of vocabulary) {
      // Edit distance is at least the length difference, so such words cannot qualify and are skipped unscored.
      if (Math.abs(word.length - term.length) > maxEdits) continue;
      const d = distance(term, word, maxEdits);
      if (d <= maxEdits && d - n / 1000 < bestScore) { best = word; bestScore = d - n / 1000; }
    }
    if (best) changed = true;
    return best ?? term;
  });
  return changed ? fixed.join(" ") : null;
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
    const key = companyKey(job.company);
    const folder = folders.get(key);
    if (folder) folder.push(job);
    else folders.set(key, [job]);
  }
  return [...folders.values()];
}
