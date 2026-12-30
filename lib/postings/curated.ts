// Fills an employer's name and website from the curated Company list when exactly one entry matches.
import type { Employer } from "../drafts/policy.ts";
import { fold, type JobFacts } from "./jobFacts.ts";
import { website } from "./jobForm.ts";

const parse = (value: string | null) => {
  try { return value ? new URL(value) : undefined; } catch { return undefined; }
};
const bare = (host: string) => host.replace(/^www\./, "");

// The role sits under the entry's own careers address. A bare shared host names no employer: it counts
// only when it is a subdomain of that employer's website.
function underCareers(role: URL, employer: Employer) {
  const careers = parse(employer.careersUrl), site = parse(employer.website);
  if (!careers || careers.hostname !== role.hostname) return false;
  const path = careers.pathname.replace(/\/+$/, "");
  if (path) return role.pathname.startsWith(path + "/");
  return !!site && careers.hostname.endsWith("." + bare(site.hostname));
}

export function curated(job: JobFacts, roleUrl: string, employers: Employer[]): JobFacts {
  const role = parse(roleUrl);
  const found = employers.filter(employer => job.company
    ? fold(employer.name) === fold(job.company)
    : !!role && underCareers(role, employer));
  if (found.length !== 1) return job;
  const [employer] = found;
  const companyUrl = job.companyUrl ?? (website.safeParse(employer.website).data || undefined);
  return { ...job, company: job.company ?? employer.name, ...(companyUrl && { companyUrl }) };
}
