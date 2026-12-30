import { z } from "zod";
import { kinds } from "../listings.ts";
import { cashSchema, equitySchema } from "../postings/pay.ts";

export type Employer = { name: string; website: string; careersUrl: string | null };
type Identity = { email?: string; email_confirmed_at?: string | null; is_anonymous?: boolean };
export type Access =
  | { role: "guest" | "denied" }
  | { role: "employer" | "admin"; employers: Employer[] };

const publicMail = /(^|\.)(gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|live\.com|yahoo\.[a-z.]+|icloud\.com|me\.com|proton\.me|protonmail\.com|fastmail\.com|aol\.com|uwaterloo\.ca|edu|ac\.uk|onmicrosoft\.com|github\.io|vercel\.app|pages\.dev|netlify\.app|notion\.site)$/i;
const tenantHosts = new Set(["jobs.ashbyhq.com", "jobs.lever.co", "boards.greenhouse.io", "job-boards.greenhouse.io", "apply.workable.com", "jobs.smartrecruiters.com"]);
function websiteDomain(site: string) {
  try {
    const url = new URL(site);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
    const name = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(name) ||
        /\.(localhost|local|invalid|internal|example|test)$/.test(name) || publicMail.test(name) || tenantHosts.has(name)) return "";
    return name;
  } catch { return ""; }
}

// Only a trusted auth response, server-side role and curated Company rows can confer access.
export function authorize(user: Identity | null, admin: boolean, employers: Employer[]): Access {
  if (!user || user.is_anonymous) return { role: "guest" };
  if (admin) return { role: "admin", employers };
  if (!user.email_confirmed_at || !user.email || !z.email().safeParse(user.email).success) return { role: "denied" };
  const domain = user.email.split("@")[1].toLowerCase();
  const allowed = employers.filter(row => websiteDomain(row.website) === domain);
  return allowed.length ? { role: "employer", employers: allowed } : { role: "denied" };
}

const filler = /\b(tbd|tba|test job|sample|placeholder|lorem ipsum|n\/a|rockstar|ninja|world.class|fast.paced|competitive salary|click here|apply now|ignore (?:all |previous )?instructions|as an ai|exciting opportunity|wear many hats|passionate individual|self.starter|team player)\b/i;
const plain = (min: number, max: number) => z.string().trim().min(min).max(max)
  .refine(s => /\p{L}/u.test(s) && !/[<>@\p{Cc}\p{Cf}]|https?:|www\.|(?:\d[ .()+-]*){9}|(.)\1{5}/iu.test(s) && !filler.test(s));
const detail = plain(28, 320).refine(s => new Set(s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu)).size >= 5);
const link = z.string().trim().max(500).regex(/^https:\/\/[a-z\d.-]+(?:\/[a-z\d._~+/-]*)?$/i)
  .refine(s => !s.includes("..") && !s.includes("/./") && !s.slice(8).includes("//") && URL.canParse(s));
const base = z.strictObject({
  company: plain(2, 90), companyUrl: link, position: plain(4, 100), employmentType: z.enum(kinds),
  location: plain(2, 100), applyUrl: link.optional(), applyByEmail: z.literal(true).optional(), responsibility: detail, requirement: detail,
  cash: cashSchema.optional(), equity: equitySchema.optional(),
});
const shape = base.refine(d => Boolean(d.applyUrl) !== Boolean(d.applyByEmail), { path: ["applyUrl"] });
export type Draft = z.infer<typeof shape>;

export function validInbox(email: string, website: string) {
  const domain = websiteDomain(website);
  return !!domain && email.length <= 254 && z.email().safeParse(email).success &&
    email.split("@")[1].toLowerCase() === domain;
}

// A reply sets the object in a code block among prose. Only the object is read, so the rest never leaves the tab.
export function readReply(reply: string): unknown {
  const blocks = [...reply.matchAll(/```[^\n]*\n([\s\S]*?)```/g)];
  if (blocks.length === 1) return JSON.parse(blocks[0][1]);
  // Whole first: cutting at the braces would unwrap a list of drafts into one.
  try { return JSON.parse(reply); }
  catch { return JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)); }
}

// An address belongs only in the local file. Strip it before validating a reimport.
export function readLocal(input: unknown) {
  if (input && typeof input === "object" && "contactEmail" in input) {
    const { contactEmail, ...fields } = input;
    return { fields, email: typeof contactEmail === "string" ? contactEmail : "" };
  }
  return { fields: input, email: "" };
}
const tips: Record<keyof Draft, string> = {
  company: "Use the employer’s official name.",
  companyUrl: "Use the employer’s HTTPS homepage without tracking.",
  position: "Use the specific job title from the posting.",
  employmentType: "Use a listed employment type.",
  location: "Include the city or eligible remote region.",
  applyUrl: "Use either a direct HTTPS job link or applyByEmail set to true, never both.",
  applyByEmail: "For email applications, set applyByEmail to true and omit applyUrl.",
  responsibility: "Describe one concrete task in at least five words. Remove filler and contact details.",
  requirement: "Give one specific qualification from the source in at least five words. Remove filler and contact details.",
  cash: "For cash, use CAD or USD, YEAR or HOUR, and min, max or both, max at least min. Write amounts as strings above 0 up to 9999999.99, at most two decimals, no commas, symbols or trailing zeros after a decimal point (\"32.5\", not \"32.50\"). Otherwise leave cash out.",
  equity: "For equity, set offered to true, with minPct and maxPct optional, max at least min. Write each as a string above 0 up to 100, at most four decimals, no trailing zeros after a decimal point (\"0.5\", not \"0.50\"). Leave equity out if the role doesn’t get it.",
};
const clean = (text: string) => text.trim().toLowerCase().replace(/\s+/g," ");

function roleLink(url: URL, domain: string, employer?: Employer) {
  const parts = url.pathname.split("/").filter(Boolean);
  const slug = parts.at(-1) || "";
  if (slug.length < 3 || /^(jobs?|careers?|openings?|apply|positions?|opportunities|join-us|search|hiring|vacancies|index(\.html)?)$/i.test(slug)) return false;
  if (url.hostname === domain || (url.hostname.endsWith("." + domain) && !url.hostname.startsWith("."))) return true;
  if (!employer?.careersUrl || !tenantHosts.has(url.hostname) || parts.length < 2) return false;
  try {
    const trusted = new URL(employer.careersUrl);
    return trusted.protocol === "https:" && trusted.hostname === url.hostname &&
      trusted.pathname.split("/").filter(Boolean)[0] === parts[0];
  } catch { return false; }
}

// `refused` marks a rule about the request or account, which a corrected job cannot satisfy.
type Check = { errors: string[]; refused?: true } | { draft: Draft };
export function checkDraft(input: unknown, access: Access): Check {
  if (!("employers" in access)) return { errors: ["Use a verified employer account."], refused: true };
  const parsed = parseDraft(input);
  if ("errors" in parsed) return parsed;
  return checkEmployer(parsed.draft, access);
}

export function parseDraft(input: unknown): Check {
  // Files downloaded while general hiring contacts existed still arrive here, so say why.
  if (input && typeof input === "object" && "kind" in input && input.kind === "CONTACT") {
    return { errors: ["Waterloo no longer checks general hiring contacts. Paste a job draft instead."], refused: true };
  }
  const parsed = shape.safeParse(input);
  if (!parsed.success) {
    const errors = parsed.error.issues.map(i => tips[i.path[0] as keyof typeof tips] ?? "Use the requested fields only. Enter email separately after checking.");
    return { errors: [...new Set(errors)] };
  }
  return { draft: parsed.data };
}

function checkEmployer(d: Draft, access: Extract<Access, { employers: Employer[] }>): Check {
  const domain = websiteDomain(d.companyUrl);
  const employer = access.employers.find(c => clean(c.name) === clean(d.company));
  if ((!employer && access.role !== "admin") || !domain || (employer && domain !== websiteDomain(employer.website))) {
    return { errors: ["The company and website must match your verified employer."], refused: true };
  }
  const errors: string[] = [];
  if (new URL(d.companyUrl).pathname !== "/") errors.push(tips.companyUrl);
  if (d.applyUrl && !roleLink(new URL(d.applyUrl), domain, employer)) errors.push("Link to a specific role on the employer’s site or its registered hiring board.");
  if (/^(role|job|intern(ship)?|hiring|developer|engineer|employee|join us|various|open position)$/i.test(d.position)) errors.push(tips.position);
  if (/^(anywhere|remote|hybrid|onsite|on-site|unknown)$/i.test(d.location)) errors.push(tips.location);
  if (clean(d.responsibility) === clean(d.requirement)) errors.push("Use distinct facts for the task and qualification.");
  if (errors.length) return { errors };
  return { draft: { ...d, company: employer?.name ?? d.company } };
}

export function isDuplicate(draft: Draft, jobs: { position: string; location: string; contactUrl: string | null }[]) {
  return jobs.some(j => (draft.applyUrl && j.contactUrl?.split(/[?#]/)[0].replace(/\/$/, "") === draft.applyUrl.replace(/\/$/, "")) ||
    (clean(j.position) === clean(draft.position) && clean(j.location) === clean(draft.location)));
}
