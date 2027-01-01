import { normalizePosting, withoutAddresses, withoutCredentials } from "./postingText.ts";
import { hidePhones, hideTitlePhones } from "./publicPhones.ts";

// Suggestions for the posting form. A field is present only when the source states it unambiguously.
export type Cash = { min?: string; max?: string; currency: "CAD" | "USD"; period: "HOUR" | "YEAR" };
export type Equity = { offered: true; minPct?: string; maxPct?: string };
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP" | "OTHER";
export type JobFacts = {
  title: string; company?: string; companyUrl?: string; location?: string;
  employmentType?: EmploymentType; applyUrl?: string; description?: string;
  cash?: Cash; equity?: Equity;
};
export type Method = "lever-api" | "greenhouse-api" | "ashby-api" | "structured-data" | "page-text";
export type Reason =
  | "invalid-link" | "unavailable-here" | "not-one-job" | "closed" | "unlisted" | "denied"
  | "mismatch" | "unreadable" | "too-large" | "timeout" | "limited" | "failed";
export type Imported =
  | { ok: true; job: JobFacts; source: { url: string; fetched: string; fields: Partial<Record<keyof JobFacts, Method>> } }
  | { ok: false; reason: Reason };

export class ImportError extends Error {
  readonly reason: Reason;
  constructor(reason: Reason) { super(reason); this.reason = reason; }
}

const unsafeText = /[<>]|https?:\/\/|www\.|javascript:|data:text|\S@\S+\.\S|\b(?:ignore (?:all |any )?(?:previous|prior|above) instructions)\b/i;
// Includes addresses spelled to dodge the plain form.
const email = /[\w.+-]{1,64}(?:@| ?[[({] ?at ?[\])}] ?)[\w-]{1,64}(?:\.[\w-]{1,64}){0,8}?(?:\.| ?[[({] ?dot ?[\])}] ?| dot )[a-z]{2,}(?:\.[a-z]{2,8}){0,3}|[\w.+-]{1,64} at [\w-]{1,64} dot [a-z]{2,}/gi;
export const withoutContact = (text: string, phones = hidePhones) => phones(text).replace(email, "");

// "Open until the position is filled" is the usual way to say a role is open, so a condition before the notice voids it.
const closedNotice = new RegExp([
  "(?<!\\b(?:until|once|when|after|if|before|unless) (?:the |this )?)(?:" + [
    "this (?:job|position|role|posting|listing|opportunity) (?:is|has been)(?: now)? (?:closed|filled(?! with| by))",
    "(?:position|job|role) (?:has been|is now) (?:filled|closed)",
    "applications? (?:(?:are|is) )?(?:now )?closed\\b",
  ].join("|") + ")",
  "no longer accepting applications",
  "\\bstatus ?: ?closed\\b",
  "(?:this|the) (?:job|position|role|posting|listing|opportunity) (?:has expired|is no longer (?:available|open|active))",
].join("|"));
// Every source is held to this: a page, a provider's description and pasted text. Emphasis marks are dropped first.
export const saysClosed = (text: string) => closedNotice.test(fold(text.replace(/[*_]/g, "")));

export function plain(value: unknown, max = 200) {
  if (typeof value !== "string" || value.length > max * 4) return;
  const text = normalizePosting(value).replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (text && text.length <= max && !unsafeText.test(text) &&
      withoutAddresses(text) === text && withoutContact(text, hideTitlePhones) === text && withoutCredentials(text) === text) return text;
}

export const sameWords = (a: string, b: string) => fold(a) === fold(b);
export const fold = (s: string) => normalizePosting(s).toLowerCase().replace(/\s+/gu, " ").trim();

export function employment(value: unknown): EmploymentType | undefined {
  const found = new Set<EmploymentType>();
  for (const item of [value].flat()) {
    if (typeof item !== "string") continue;
    const text = item.toLowerCase().replace(/[_-]/g, " ");
    if (/\b(?:intern|internship|co ?op)\b/.test(text)) found.add("INTERNSHIP");
    if (/\bpart ?time\b/.test(text)) found.add("PART_TIME");
    if (/\b(?:contract|contractor|temporary)\b/.test(text)) found.add("CONTRACT");
    if (/\bfull ?time\b|\bfulltime\b/.test(text)) found.add("FULL_TIME");
  }
  if (found.size === 1) return [...found][0];
}

// Never rounds: a figure the form cannot hold exactly is not a suggestion.
function decimal(value: unknown, max: number, places: number) {
  const n = typeof value === "number" ? value
    : typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
  if (!(n > 0 && n <= max)) return;
  const text = String(n);
  if (/e/.test(text) || (text.split(".")[1]?.length ?? 0) > places) return;
  return text;
}

function bounds(min: unknown, max: unknown, limit: number, places: number) {
  const given = (v: unknown) => v !== undefined && v !== null && v !== "";
  const low = decimal(min, limit, places), high = decimal(max, limit, places);
  // A stated but unusable bound makes the whole pair ambiguous.
  if ((given(min) && !low) || (given(max) && !high) || (!low && !high)) return;
  if (low && high && Number(low) > Number(high)) return;
  return { ...(low && { low }), ...(high && { high }) };
}

export function cashFrom(min: unknown, max: unknown, currency: unknown, period: "HOUR" | "YEAR" | undefined): Cash | undefined {
  const pair = bounds(min, max, 9_999_999.99, 2);
  if (!pair || !period || (currency !== "CAD" && currency !== "USD")) return;
  return { ...(pair.low && { min: pair.low }), ...(pair.high && { max: pair.high }), currency, period };
}

export function equityFrom(min: unknown, max: unknown): Equity | undefined {
  if ((min === null || min === undefined) && (max === null || max === undefined)) return { offered: true };
  const pair = bounds(min, max, 100, 4);
  if (pair) return { offered: true, ...(pair.low && { minPct: pair.low }), ...(pair.high && { maxPct: pair.high }) };
}

// On-target and total figures include more than base pay. A note scoped to sales roles only counts for them.
export function notBasePay(title: string, text: string) {
  const sales = /\b(?:sales|account (?:executive|manager)|business development|revenue)\b/i.test(title);
  const relevant = sales ? text : text.split(/(?<=[.!?])\s+/).filter(s => !/\bfor sales (?:roles|positions)\b/i.test(s)).join(" ");
  return /\bOTE\b|on[- ]target|total (?:target )?(?:cash |annual )?compensation|total rewards? range|includ\w{1,8} (?:commission|bonus)/i.test(relevant);
}

// Job data can call a monthly figure yearly while the page says monthly. Which words are about pay, or which row they
// belong to, is guesswork, so any other period close to a sign of pay leaves pay out, benefits included. One with no
// such sign near it is ordinary prose, as in "an offer within a week".
// Prose says "daily" and "every day" beside pay too, so a day counts only as per, each, a slash, a rate, or "a day" soon after a figure.
const statedPeriod = /\b(?:hourly|weekly|bi-?weekly|fortnightly|monthly|quarterly|annually|annual|yearly)\b|(?:\/ ?|\b(?:per|a|an|each|every) )(?:hour|hr|week|wk|fortnight|month|mo|quarter|year|yr|annum)\b|(?:\/ ?|\b(?:per|each) )day\b| a day\b(?<=\d[^.!?]{0,12} a day)|\bday rate\b/;
// A bare figure of four digits may be an amount. A recent year is not, and 401k is a benefit's name.
const signOfPay = /\p{Sc}|\d,\d{3}|\b(?!20\d\d\b)\d{4,}|\b(?!401k)\d+(?:\.\d+)?k\b|\b(?:cad|usd|dollars?|hourly|pay|pays|paid|payable|payment|payroll|salar(?:y|ies|ied)|wages?|comp|compensat(?:ed|ion)|remuneration|earn(?:s|ed|ing|ings)?|incomes?|gross|rates?|amounts?|fees?|retainers?|commissions?|bonus(?:es)?|stipends?|allowances?|budgets?|credits?|reimburse(?:d|ment|ments)?)\b/iu;
const periodOrPay = new RegExp(`(?<period>${statedPeriod.source})|${signOfPay.source}`, "giu");
const near = 80; // characters

export function periodContradicted(cash: Cash, shown: string) {
  const agrees = cash.period === "HOUR" ? /(?:hour|hourly|hr)$/i : /(?:year|yearly|yr|annum|annual|annually)$/i;
  // Some boards call every currency US dollars, or write thousands without their zeros. Any other period then leaves pay out.
  const doubtful = /(?!\$)\p{Sc}/u.test(shown) || (cash.period === "YEAR" && Number(cash.max ?? cash.min) < 1_000);
  let payEnd = -Infinity, periodEnd = -Infinity;
  for (const { 0: found, index, groups } of shown.matchAll(periodOrPay)) {
    const end = index + found.length;
    if (!groups?.period) {
      if (index - periodEnd <= near) return true;
      payEnd = end;
    } else if (!agrees.test(found)) {
      const afterFigure = /\d[\s+–—-]{0,3}$/.test(shown.slice(Math.max(0, index - 4), index));
      if (doubtful || afterFigure || index - payEnd <= near || signOfPay.test(found)) return true;
      periodEnd = end;
    }
  }
  return false;
}
