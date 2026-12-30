// Job text a person pasted, read in their browser. Only labeled lines become fields; the text is data,
// never instructions, and nothing here is sent anywhere.
import type { Suggestion } from "./formFill.ts";
import {
  cashFrom, employment, equityFrom, notBasePay, plain, withoutContact, type Cash, type Equity,
} from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { descriptionMarkdown, unescapeText } from "./parse.ts";
import { readAmount, readPercent } from "./pay.ts";

const labels = {
  title: "(?:job )?title|position|role",
  company: "company|employer|organization",
  location: "location",
  employmentType: "(?:employment|job) type|type",
  companyUrl: "(?:company )?website",
  applyUrl: "apply(?: at| link)?|application link",
} as const;
const payLine = /^(?:base )?(?:salary|pay|compensation|wage|hourly rate)(?: range)?\s*[:=]\s*(.+)$/i;
const equityLine = /^equity(?: range)?\s*[:=]\s*(.+)$/i;

const labeled = (line: string, label: string) =>
  new RegExp(`^(?:${label})\\s*:\\s*(.+)$`, "i").exec(line)?.[1].trim();

// One distinct answer, or none: two different ones are a choice this cannot make.
function only<T>(found: (T | undefined)[]) {
  const distinct = new Set(found.map(value => JSON.stringify(value ?? null)));
  if (distinct.size === 1) return found[0];
}

// The two ends of "A - B", "from A", "up to B" or a single figure, as typed.
function ends(text: string): [string | undefined, string | undefined] | undefined {
  const open = /^(from|starting at|minimum|up to|maximum)\s+(.+)$/i.exec(text);
  if (open) return /^(?:up to|maximum)$/i.test(open[1]) ? [undefined, open[2]] : [open[2], undefined];
  const parts = text.split(/\s*(?:-|–|—|\bto\b)\s*/);
  if (parts.length === 1) return [parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1]];
}

// A currency and a period must both be written out: a bare "$" names neither.
export function readPay(text: string): Cash | undefined {
  const currencies = new Set<string>(), periods = new Set<"HOUR" | "YEAR">();
  const figures = text
    .replace(/\b(CAD|USD)\b|\b(CA|C|US)\$/gi, (_, code?: string, prefix?: string) => {
      currencies.add(code?.toUpperCase() ?? (prefix!.toUpperCase() === "US" ? "USD" : "CAD"));
      return "";
    })
    .replace(/(?:\b(?:per|a|an)\s+|\/\s?)(year|yr|annum|hour|hr)\b|\b(annually|annual|yearly|hourly)\b/gi,
      (_, unit?: string, word?: string) => {
        periods.add(/^h/i.test(unit ?? word!) ? "HOUR" : "YEAR");
        return "";
      })
    .replace(/\bbase\b|[().]\s*$/gi, "").replace(/\s+/g, " ").trim().replace(/[,;]$/, "");
  const pair = currencies.size === 1 && periods.size === 1 ? ends(figures) : undefined;
  if (!pair) return;
  const [min, max] = pair.map(end => end === undefined ? undefined : readAmount(end.trim()) ?? null);
  if (min === null || max === null) return;
  return cashFrom(min, max, [...currencies][0], [...periods][0]);
}

export function readEquity(text: string): Equity | undefined {
  const value = text.trim().replace(/\.$/, "");
  if (/^(?:yes|offered|included|stock options|options|rsus)$/i.test(value)) return { offered: true };
  // A percentage sign somewhere keeps share and option counts out.
  const pair = value.includes("%") ? ends(value) : undefined;
  if (!pair) return;
  const [min, max] = pair.map(end => end === undefined ? undefined : readPercent(end.trim()) ?? null);
  if (min === null || max === null) return;
  return equityFrom(min, max);
}

export function readJobText(text: string): Suggestion {
  const lines = text.slice(0, 100_000).split(/\r?\n/).map(line =>
    line.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/^[\s*•#-]+/, "").replace(/\*\*/g, "").trim());
  const used = new Set<number>();
  function field<T>(label: string, read: (value: string) => T | undefined) {
    const found = lines.flatMap((line, at) => {
      const value = labeled(line, label);
      const got = value ? read(value) : undefined;
      if (got !== undefined) used.add(at);
      return got === undefined ? [] : [got];
    });
    return only(found);
  }
  const link = (value: string) => checkLink(value)?.href;
  const job: Suggestion = {
    title: field(labels.title, value => plain(value)),
    company: field(labels.company, value => plain(value, 120)),
    location: field(labels.location, value => plain(value)),
    employmentType: field(labels.employmentType, employment),
    companyUrl: field(labels.companyUrl, link),
    applyUrl: field(labels.applyUrl, link),
  };
  // A contact is never suggested, and its emptied label would only litter the description.
  lines.forEach((line, at) => { if (labeled(line, "(?:hiring )?contact")) used.add(at); });
  const stated = (pattern: RegExp) => lines.flatMap(line => pattern.exec(line)?.[1] ?? []);
  const pay = stated(payLine), shares = stated(equityLine);
  if (pay.length && !notBasePay(job.title ?? "", text)) job.cash = only(pay.map(readPay));
  if (shares.length) job.equity = only(shares.map(readEquity));
  // Lines that became fields are not repeated; pay and equity stay as the employer worded them.
  const kept = text.slice(0, 100_000).split(/\r?\n/).filter((_, at) => !used.has(at)).join("\n");
  job.description = withoutContact(unescapeText(descriptionMarkdown(kept))).trim() || undefined;
  return Object.fromEntries(Object.entries(job).filter(([, value]) => value !== undefined));
}
