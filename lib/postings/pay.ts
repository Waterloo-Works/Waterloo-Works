import { z } from "zod";

// The one definition of structured pay, shared by the browser, the server and job drafts.
export const currencies = ["CAD", "USD"] as const;
export const periods = ["YEAR", "HOUR"] as const;

// Canonical decimals have no grouping, sign or trailing fraction zero, so equal amounts are equal strings.
const amount = z.string().regex(/^(0|[1-9]\d{0,6})(\.\d?[1-9])?$/).refine(value => Number(value) > 0);
const percent = z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{0,3}[1-9])?$/)
  .refine(value => Number(value) > 0 && Number(value) <= 100);

export const ordered = (min?: string | null, max?: string | null) => !min || !max || Number(min) <= Number(max);

export const cashSchema = z.strictObject({
  min: amount.optional(), max: amount.optional(), currency: z.enum(currencies), period: z.enum(periods),
}).refine(cash => (cash.min || cash.max) && ordered(cash.min, cash.max));
export const equitySchema = z.strictObject({
  offered: z.literal(true), minPct: percent.optional(), maxPct: percent.optional(),
}).refine(equity => ordered(equity.minPct, equity.maxPct));

export type Cash = z.infer<typeof cashSchema>;
export type Equity = z.infer<typeof equitySchema>;

function canonical(whole: string, fraction: string) {
  const digits = fraction.replace(/0+$/, "");
  return (whole.replace(/^0+/, "") || "0") + (digits && "." + digits);
}

// Typed text only. Stored and submitted values are already canonical.
export function readAmount(text: string) {
  const match = /^(?:\$\s?)?(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d+))?\s?(k)?$/i.exec(text.trim());
  if (!match || !(match[1] || match[2])) return null;
  let whole = match[1].replaceAll(",", ""), fraction = match[2] ?? "";
  if (match[3]) {
    whole += fraction.slice(0, 3).padEnd(3, "0");
    fraction = fraction.slice(3);
  }
  const parsed = amount.safeParse(canonical(whole, fraction));
  return parsed.success ? parsed.data : null;
}

export function readPercent(text: string) {
  const match = /^(\d*)(?:\.(\d+))?\s?%?$/.exec(text.trim());
  if (!match || !(match[1] || match[2])) return null;
  const parsed = percent.safeParse(canonical(match[1], match[2] ?? ""));
  return parsed.success ? parsed.data : null;
}

export function groupAmount(value: string) {
  const [whole, fraction] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (fraction ? "." + fraction.padEnd(2, "0") : "");
}

function bounds(min: string | undefined, max: string | undefined, show: (value: string) => string) {
  if (min && max) return { lead: "", range: min === max ? show(min) : show(min) + "–" + show(max) };
  return min ? { lead: "From ", range: show(min) } : { lead: "Up to ", range: show(max!) };
}

function formatCash(cash: Cash) {
  const { lead, range } = bounds(cash.min, cash.max, groupAmount);
  return `${lead}${cash.currency} ${range}/${cash.period.toLowerCase()}`;
}

function formatEquity(equity: Equity) {
  if (!equity.minPct && !equity.maxPct) return "Equity offered";
  const { lead, range } = bounds(equity.minPct, equity.maxPct, value => value);
  return `${lead}${range}% equity`;
}

type Legacy = { salaryMin?: string | null; salaryMax?: string | null };
export type Pay = Legacy & { cash?: Cash | null; equity?: Equity | null };

// Jobs saved before structured pay only have free text, shown as written.
export function legacyPay({ salaryMin, salaryMax }: Legacy) {
  if (salaryMin && salaryMax) return `${salaryMin} – ${salaryMax}`;
  if (salaryMin) return `${salaryMin}+`;
  return salaryMax ? `Up to ${salaryMax}` : null;
}

export function payText(job: Pay) {
  const base = job.cash ? formatCash(job.cash) : legacyPay(job);
  if (!job.equity) return base;
  const equity = formatEquity(job.equity);
  return base ? `${base} + ${equity === "Equity offered" ? "equity offered" : equity}` : equity;
}

// Disclosure rules differ by place, so these go to a reviewer and block nothing.
export function payReview(job: Pay) {
  const [min, max] = job.cash ? [job.cash.min, job.cash.max] : [job.salaryMin, job.salaryMax];
  if (min && max) return null;
  const problem = min || max ? "Only one end of the pay range" : "No base pay listed";
  return problem + ". Check local pay disclosure rules.";
}

type Decimal = string | { toFixed(): string } | null;
export type PayColumns = {
  cashMin: Decimal; cashMax: Decimal; cashCurrency: string | null; cashPeriod: string | null;
  equityOffered: boolean; equityMinPct: Decimal; equityMaxPct: Decimal;
};
export const paySelect = {
  salaryMin: true, salaryMax: true, cashMin: true, cashMax: true, cashCurrency: true, cashPeriod: true,
  equityOffered: true, equityMinPct: true, equityMaxPct: true,
} as const;

const plain = (value: Decimal) => value === null ? undefined : typeof value === "string" ? value : value.toFixed();

// Prisma decimals cannot cross into client components, so every reader gets strings.
export function publicPay<T extends PayColumns>(row: T) {
  const { cashMin, cashMax, cashCurrency, cashPeriod, equityOffered, equityMinPct, equityMaxPct, ...rest } = row;
  const cash: Cash | null = cashCurrency && cashPeriod ? {
    min: plain(cashMin), max: plain(cashMax),
    currency: cashCurrency as Cash["currency"], period: cashPeriod as Cash["period"],
  } : null;
  const equity: Equity | null = equityOffered
    ? { offered: true, minPct: plain(equityMinPct), maxPct: plain(equityMaxPct) } : null;
  return { ...rest, cash, equity };
}

// Replacing pay also rewrites the text older readers use. Each string keeps its unit.
export function cashColumns(cash: Cash | null) {
  const label = (value?: string) =>
    cash && value ? `${cash.currency} ${groupAmount(value)}/${cash.period.toLowerCase()}` : null;
  return {
    cashMin: cash?.min ?? null, cashMax: cash?.max ?? null,
    cashCurrency: cash?.currency ?? null, cashPeriod: cash?.period ?? null,
    salaryMin: label(cash?.min), salaryMax: label(cash?.max),
  };
}

export function equityColumns(equity: Equity | null) {
  return {
    equityOffered: !!equity, equityMinPct: equity?.minPct ?? null, equityMaxPct: equity?.maxPct ?? null,
  };
}
