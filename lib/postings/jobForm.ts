import { z } from "zod";
import { usableApplicationLink } from "./applicationLink.ts";
import { exampleLeft } from "./examplePosting.ts";
import { groupAmount, ordered, readAmount, readPercent, type Cash, type Equity } from "./pay.ts";

const link = z.string().trim().max(2048).transform(value => value || null);
export const website = link.refine(value => !value || z.url({ protocol: /^https?$/ }).safeParse(value).success);
export const applyLink = link.refine(value => !value || usableApplicationLink(value));

export type JobValues = Partial<Record<
  "company" | "companyUrl" | "position" | "location" | "employmentType" | "contact" | "contactUrl" |
  "currency" | "period" | "salaryMin" | "salaryMax" | "minPct" | "maxPct" | "notes", string>>;
export type JobErrors = Partial<Record<keyof JobValues, string>>;

const required = { company: "company", position: "position", location: "location", contact: "hiring contact" } as const;
const badAmount = "Use a positive amount up to 9,999,999.99, with up to two decimals.";
const badPercent = "Use over 0% to 100%, with up to four decimals.";

export function checkJobForm(values: JobValues, { create, equity }: { create: boolean; equity: boolean }) {
  const errors: JobErrors = {};
  const typed = (key: keyof JobValues) => values[key]?.trim() ?? "";

  for (const [key, label] of Object.entries(required) as [keyof typeof required, string][]) {
    if (!typed(key)) errors[key] = `Enter the ${label}.`;
  }
  // A fill that finds no type leaves the select on its blank choice.
  if (values.employmentType === "") errors.employmentType = "Choose the employment type.";
  if (!website.safeParse(typed("companyUrl")).success) errors.companyUrl = "Enter a complete web address.";
  if (!applyLink.safeParse(typed("contactUrl")).success) errors.contactUrl = "Enter a complete web address.";

  function bound(key: keyof JobValues, read: (text: string) => string | null, problem: string) {
    if (!typed(key)) return undefined;
    const value = read(typed(key));
    if (!value) errors[key] = problem;
    return value ?? undefined;
  }
  const min = bound("salaryMin", readAmount, badAmount);
  const max = bound("salaryMax", readAmount, badAmount);
  if (!ordered(min, max)) errors.salaryMax = `Use at least ${groupAmount(min!)}.`;
  const minPct = equity ? bound("minPct", readPercent, badPercent) : undefined;
  const maxPct = equity ? bound("maxPct", readPercent, badPercent) : undefined;
  if (!ordered(minPct, maxPct)) errors.maxPct = `Use at least ${minPct}%.`;

  if (create) {
    for (const key of exampleLeft(values)) {
      errors[key] = key in required ? "Replace the example." : "Replace or remove the example.";
    }
  }

  const cash: Cash | null = min || max ? {
    ...(min && { min }), ...(max && { max }),
    currency: typed("currency") === "USD" ? "USD" : "CAD",
    period: typed("period") === "HOUR" ? "HOUR" : "YEAR",
  } : null;
  const offered: Equity | null = equity
    ? { offered: true, ...(minPct && { minPct }), ...(maxPct && { maxPct }) } : null;
  return { errors, cash, equity: offered };
}

// An untouched pay section keeps what is saved, including old text this form cannot read.
export function keepsPay(values: JobValues, saved: JobValues, cleared: boolean) {
  const same = (key: keyof JobValues) => (values[key] ?? "") === (saved[key] ?? "");
  const blank = !values.salaryMin && !values.salaryMax;
  return !cleared && same("salaryMin") && same("salaryMax") && (blank || (same("currency") && same("period")));
}
