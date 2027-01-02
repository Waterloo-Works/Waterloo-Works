// Fixed public job APIs for Lever, Greenhouse and Ashby. One requested role; every other row is dropped.
import { decodeEntities, descriptionMarkdown } from "./parse.ts";
import { cashFromData, employment, equityFrom, ImportError, notBasePay, plain, type Cash, type Equity, type JobFacts, type Method } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { sourceFor } from "./sources.ts";

export type Provider = {
  method: Method; api: string; max: number; tenant: string; id: string; page: string;
  read(data: unknown): JobFacts;
};
type Row = Record<string, unknown>;
const record = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const list = (value: unknown) => Array.isArray(value) ? value.map(record) : [];
const string = (value: unknown) => typeof value === "string" ? value : "";
const slug = /^[a-zA-Z0-9][\w.-]{0,80}$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// A response that is not the documented shape is an API gap, so the public page may answer instead.
function title(value: unknown) {
  const text = plain(value);
  if (!text) throw new ImportError("unreadable");
  return text;
}

// The path alone names a role, so a leftover query never steers a link past its API.
export function providerFor(url: URL): Provider | "board" | undefined {
  const parts = url.pathname.split("/").filter(Boolean);
  const host = url.hostname;
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const [site, id, apply, ...rest] = parts;
    if (parts.length < 2) return "board";
    if (!slug.test(site) || !uuid.test(id) || (apply && apply !== "apply") || rest.length) return;
    return lever(host === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co", "https://" + host + "/" + site + "/" + id, site, id);
  }
  if (host === "job-boards.greenhouse.io" || host === "boards.greenhouse.io") {
    const [token, jobs, id, ...rest] = parts;
    if (token === "embed") return;
    if (parts.length < 2) return "board";
    if (!slug.test(token) || jobs !== "jobs" || !/^\d{1,20}$/.test(id ?? "") || rest.length) return;
    return greenhouse("https://" + host + "/" + token + "/jobs/" + id, token, id);
  }
  if (host === "jobs.ashbyhq.com" && parts.length < 2) return "board";
  if (host === "jobs.ashbyhq.com" || host === "whop.com") {
    // The saved-job reader owns which Ashby and Whop addresses name one role.
    const source = sourceFor("https://" + host + url.pathname.replace(/\/application\/?$/, ""));
    if (source?.board && source.key) return ashby(source.board, source.key);
  }
}

function lever(apiHost: string, page: string, site: string, id: string): Provider {
  return {
    method: "lever-api", tenant: site, id, page, max: 1_000_000,
    api: "https://" + apiHost + "/v0/postings/" + site + "/" + id,
    read(data) {
      const job = record(data), categories = record(job.categories), pay = record(job.salaryRange);
      if (typeof job.id !== "string" || typeof job.hostedUrl !== "string") throw new ImportError("unreadable");
      if (job.id !== id || job.hostedUrl !== page) throw new ImportError("mismatch");
      const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const html = [string(job.description), ...list(job.lists).map(l =>
        "<h3>" + escape(string(l.text)) + "</h3><ul>" + string(l.content) + "</ul>"),
        string(job.additional), string(job.salaryDescription)].join("");
      const name = title(job.text), description = descriptionMarkdown(html, true) || undefined;
      const interval = pay.interval === "per-year-salary" ? "YEAR" : pay.interval === "per-hour-wage" ? "HOUR" : undefined;
      return {
        title: name, description, applyUrl: page,
        location: plain(categories.location),
        employmentType: employment(categories.commitment),
        cash: notBasePay(name, description ?? "") ? undefined : cashFromData(pay.min, pay.max, pay.currency, interval),
      };
    },
  };
}

// Greenhouse states no unit beside its cents, so the employer's words must tie one to the pay itself.
const yearly = /\b(?:annual(?:ized)?|yearly) (?:base )?(?:salary|pay|wage|compensation)\b|\b(?:salary|pay|wage)(?: range)?(?: is)?[ :(,-]{0,3}(?:per (?:year|annum)|annual(?:ly)?|yearly)\b/i;
const hourly = /\bhourly (?:base )?(?:rate|pay|wage|salary|range)\b|\b(?:salary|pay|wage|rate)(?: range)?(?: is)?[ :(,-]{0,3}(?:hourly|per hour)\b/i;
const dollars = (cents: unknown) => cents === undefined || cents === null ? undefined
  : Number.isSafeInteger(cents) ? (cents as number) / 100 : "not cents";

function greenhousePay(name: string, ranges: Row[]): Cash | undefined {
  const found = new Set<string>();
  let cash: Cash | undefined;
  for (const range of ranges) {
    const note = string(range.title) + ". " + descriptionMarkdown(decodeEntities(string(range.blurb)), true);
    const year = yearly.test(note), hour = hourly.test(note);
    const period = year === hour ? undefined : year ? "YEAR" : "HOUR";
    cash = notBasePay(name, note) ? undefined
      : cashFromData(dollars(range.min_cents), dollars(range.max_cents), range.currency_type, period);
    found.add(JSON.stringify(cash ?? null));
  }
  if (found.size === 1) return cash;
}

function greenhouse(page: string, token: string, id: string): Provider {
  return {
    method: "greenhouse-api", tenant: token, id, page, max: 1_000_000,
    api: "https://boards-api.greenhouse.io/v1/boards/" + token + "/jobs/" + id + "?pay_transparency=true",
    read(data) {
      const job = record(data);
      if (typeof job.id !== "number" || typeof job.absolute_url !== "string") throw new ImportError("unreadable");
      const listed = checkLink(job.absolute_url);
      if (!listed) throw new ImportError("mismatch");
      // Employers may list the role on their own site, which then carries the job ID.
      const own = /(?:^|\.)greenhouse\.io$/.test(listed.hostname)
        ? listed.pathname === "/" + token + "/jobs/" + id
        : listed.searchParams.get("gh_jid") === id || listed.pathname.split("/").includes(id);
      if (String(job.id) !== id || !own) throw new ImportError("mismatch");
      if (Date.parse(string(job.application_deadline)) < Date.now()) throw new ImportError("closed");
      const name = title(job.title);
      const description = descriptionMarkdown(decodeEntities(string(job.content)), true) || undefined;
      return {
        title: name, description, applyUrl: listed.href,
        company: plain(job.company_name, 120),
        location: plain(record(job.location).name),
        cash: greenhousePay(name, list(job.pay_input_ranges)),
      };
    },
  };
}

function ashbyPay(name: string, compensation: Row, description: string): { cash?: Cash; equity?: Equity } {
  const tiers = list(compensation.compensationTiers);
  const cash = new Set<string>(), equity = new Set<string>();
  for (const tier of tiers) {
    const components = list(tier.components);
    const salary = components.filter(c => c.compensationType === "Salary");
    const onTarget = notBasePay(name, [tier.title, tier.tierSummary, tier.additionalInformation,
      ...salary.map(c => c.summary)].map(string).join(". ") + ". " + description);
    const base = salary.length === 1 && !onTarget ? cashFromData(salary[0].minValue, salary[0].maxValue, salary[0].currencyCode,
      salary[0].interval === "1 YEAR" ? "YEAR" : salary[0].interval === "1 HOUR" ? "HOUR" : undefined) : undefined;
    cash.add(JSON.stringify(base ?? null));
    const shares = components.filter(c => c.compensationType === "EquityPercentage" || c.compensationType === "EquityCashValue");
    const percentages = shares.filter(c => c.compensationType === "EquityPercentage");
    const offered = !shares.length ? undefined
      : percentages.length === 1 ? equityFrom(percentages[0].minValue, percentages[0].maxValue)
      : percentages.length ? undefined : { offered: true as const };
    equity.add(JSON.stringify(offered ?? null));
  }
  // Tiers that disagree are never merged.
  const agreed = (values: Set<string>) => values.size === 1 ? JSON.parse([...values][0]) ?? undefined : undefined;
  return { cash: agreed(cash), equity: agreed(equity) };
}

// The form drops a location longer than 300 characters, so later places stop before that and the first place stays.
function statedPlaces(job: Row) {
  const seen = new Set<string>();
  const places: string[] = [];
  for (const value of [job.location, ...list(job.secondaryLocations).map(place => place.location)]) {
    const text = plain(value);
    if (!text || seen.has(text)) continue;
    const joined = places.length ? `${places.join("; ")}; ${text}` : text;
    if (places.length && joined.length > 300) break;
    seen.add(text);
    places.push(text);
  }
  return places.join("; ") || undefined;
}

function ashby(board: string, id: string): Provider {
  const page = "https://jobs.ashbyhq.com/" + board + "/" + id;
  return {
    method: "ashby-api", tenant: board, id, page, max: 8_000_000,
    api: "https://api.ashbyhq.com/posting-api/job-board/" + board + "?includeCompensation=true",
    read(data) {
      const jobs = record(data).jobs;
      if (!Array.isArray(jobs)) throw new ImportError("unreadable");
      const matches = list(jobs).filter(row => row.id === id);
      // The public board leaves out roles that still take applications by link, so missing or unlisted is not closed.
      if (!matches.length) throw new ImportError("unlisted");
      const [job] = matches;
      if (matches.length > 1 || job.jobUrl !== page) throw new ImportError("mismatch");
      if (job.isListed !== true) throw new ImportError("unlisted");
      const name = title(job.title);
      const description = descriptionMarkdown(string(job.descriptionHtml), true) || undefined;
      return {
        title: name, description, applyUrl: page,
        // isRemote and workplaceType are flags, not places. A hybrid city must not become Remote.
        location: statedPlaces(job),
        employmentType: employment(job.employmentType),
        ...(job.shouldDisplayCompensationOnJobPostings !== false &&
          ashbyPay(name, record(job.compensation), description ?? "")),
      };
    },
  };
}
