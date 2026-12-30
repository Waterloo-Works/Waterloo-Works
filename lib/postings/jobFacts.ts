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
  | "invalid-link" | "unavailable-here" | "not-one-job" | "closed" | "denied"
  | "mismatch" | "unreadable" | "too-large" | "timeout";
export type Imported =
  | { ok: true; job: JobFacts; source: { url: string; fetched: string; fields: Partial<Record<keyof JobFacts, Method>> } }
  | { ok: false; reason: Reason };

export class ImportError extends Error {
  readonly reason: Reason;
  constructor(reason: Reason) { super(reason); this.reason = reason; }
}

const unsafeText = /[<>]|https?:\/\/|www\.|javascript:|data:text|\S@\S+\.\S|\b(?:ignore (?:all |any )?(?:previous|prior|above) instructions)\b/i;
// Phone numbers, and addresses spelled to dodge the plain form.
const contact = /(?:\+?\d[\s().-]{0,3}){10,15}|[\w.+-]{1,64}(?:@| ?[[({] ?at ?[\])}] ?)[\w-]{1,64}(?:\.[\w-]{1,64}){0,8}?(?:\.| ?[[({] ?dot ?[\])}] ?| dot )[a-z]{2,}(?:\.[a-z]{2,8}){0,3}|[\w.+-]{1,64} at [\w-]{1,64} dot [a-z]{2,}/gi;
export const withoutContact = (text: string) => text.replace(contact, "");

export function plain(value: unknown, max = 200) {
  if (typeof value !== "string" || value.length > max * 4) return;
  const text = value.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (text && text.length <= max && !unsafeText.test(text) && withoutContact(text) === text) return text;
}

export const sameWords = (a: string, b: string) => fold(a) === fold(b);
export const fold = (s: string) => s.normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();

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

// A figure with its period on either side: "$5K - $10K / monthly", "USD 5,000 per month", "Monthly salary: $5,000".
const statedPay = /(?:\b(hourly|daily|weekly|biweekly|monthly|annual|yearly) (?:base )?(?:salary|pay|rate|wage|stipend|compensation)(?: range)?(?: of| is|:)?\s*)?(?:\b(?:USD|CAD|CA|US|C)\s?)?(?:[$€£]\s?)?(?<!\d)([\d.,]{1,12})\s?(k?)(?:\s?(?:-|–|—|to)\s?(?:(?:USD|CAD|CA|US|C)\s?)?[$€£]?\s?([\d.,]{1,12})\s?(k?))?(?:\s?(?:USD|CAD))?(?:\s?(?:(?:\/|per |a |an |each )\s?(hour(?:ly)?|hr|day|week(?:ly)?|wk|month(?:ly)?|mo|year(?:ly)?|yr|annum)|(hourly|daily|weekly|biweekly|monthly|annually|yearly))\b)?/gi;
// A benefit's own period says nothing about pay, even when its amount matches.
const benefit = "(?:phone|internet|mobile|cell|wi-?fi|equipment|home office|wellness|fitness|gym|health|commuter|transit|parking|meal|lunch|food|learning|education|development|travel|housing|relocation) (?:allowance|stipend|reimbursement|budget|credit|benefit)";
// A label excuses a rate only from the rate's own row: these match spaces, never the line break between rows.
// A rate match can itself end on the next row (a line break, or a period word found there), so no label after it counts.
const benefitBefore = new RegExp(benefit + " ?(?:of|is|:|-|–|—)? ?(?:up to ?)?$", "i");
const benefitAfter = new RegExp("^ ?(?:for (?:a |your )?)?" + benefit, "i");

// Job data can call a monthly figure yearly while the page itself says monthly; neither is then safe to suggest.
// `shown` holds one row per line.
export function periodContradicted(cash: Cash, shown: string) {
  const amounts = [cash.min, cash.max].filter(Boolean).map(Number);
  const agrees = cash.period === "HOUR" ? /^(?:hour|hourly|hr)$/i : /^(?:year|yearly|yr|annum|annual|annually)$/i;
  for (const match of shown.matchAll(statedPay)) {
    const [whole, lead, first, firstK, second, secondK, unit, adverb] = match;
    const period = unit ?? adverb ?? lead;
    if (!period || agrees.test(period) || !/[$€£]|USD|CAD/i.test(whole)) continue;
    const same = [[first, firstK], [second, secondK]].some(([figure, k]) =>
      figure && amounts.includes(Number(figure.replaceAll(",", "")) * (k ? 1000 : 1)));
    if (same && !benefitBefore.test(shown.slice(Math.max(0, match.index - 60), match.index)) &&
        (whole.includes("\n") || !benefitAfter.test(shown.slice(match.index + whole.length, match.index + whole.length + 60)))) return true;
  }
  return false;
}
