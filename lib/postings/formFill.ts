// What a read job puts into the create form. A field the person has touched is theirs.
import type { JobFacts } from "./jobFacts.ts";
import { applyLink, website, type JobValues } from "./jobForm.ts";
import { cashSchema, equitySchema, groupAmount } from "./pay.ts";
import { kinds } from "../listings.ts";

export type Suggestion = Partial<JobFacts>;
type Name = keyof JobValues;

// Each pay group is replaced whole or left whole: half a suggested range beside a typed one is a guess.
const cashNames = ["currency", "period", "salaryMin", "salaryMax"] as const;
const equityNames = ["minPct", "maxPct"] as const;

const short = (value: string | undefined) => value && value.length <= 300 ? value : "";
const link = (value: string | undefined, schema: typeof website) => value && schema.safeParse(value).success ? value : "";

// Every untouched field takes the suggestion or empties, so no example or earlier suggestion stays
// behind. `equity` is null when the equity section was touched and stays as it is.
export function formFill(job: Suggestion, touched: ReadonlySet<string>) {
  const cash = cashSchema.safeParse(job.cash).data;
  const equity = equitySchema.safeParse(job.equity).data;
  const next: Record<Exclude<Name, (typeof cashNames | typeof equityNames)[number]>, string> = {
    company: short(job.company),
    companyUrl: link(job.companyUrl, website),
    position: short(job.title),
    location: short(job.location),
    employmentType: kinds.find(kind => kind === job.employmentType) ?? "",
    // Never suggested: a source does not say who should hear from applicants.
    contact: "",
    contactUrl: link(job.applyUrl, applyLink),
    notes: job.description && job.description.length <= 100_000 ? job.description : "",
  };
  const values: JobValues = {};
  for (const [name, value] of Object.entries(next) as [Name, string][]) {
    if (!touched.has(name)) values[name] = value;
  }
  if (!cashNames.some(name => touched.has(name))) {
    values.currency = cash?.currency ?? "CAD";
    values.period = cash?.period ?? "YEAR";
    values.salaryMin = cash?.min ? groupAmount(cash.min) : "";
    values.salaryMax = cash?.max ? groupAmount(cash.max) : "";
  }
  if (touched.has("equity") || equityNames.some(name => touched.has(name))) return { values, equity: null };
  if (equity) {
    values.minPct = equity.minPct ?? "";
    values.maxPct = equity.maxPct ?? "";
  }
  return { values, equity: !!equity };
}
