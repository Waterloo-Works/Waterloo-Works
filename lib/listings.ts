import { z } from "zod";

export const kinds = ["FULL_TIME", "PART_TIME", "INTERNSHIP", "CONTRACT", "OTHER"] as const;
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^<>\p{Cc}]*$/u);
const web = z.string().trim().max(1200).url().refine(raw => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) &&
      !/\.(local|internal|localhost)$/.test(u.hostname);
  } catch { return false; }
}, "Use a public HTTPS URL");
export const listing = z.object({
  company: text(90), position: text(140), location: text(130),
  employmentType: z.enum(kinds), applyUrl: web, companyUrl: web.optional(),
  tags: z.array(text(35)).max(8).optional(),
}).strict();

export const paging = z.object({
  q: z.string().trim().max(80).default(""),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export const jobQuery = paging.extend({
  collection: z.literal("core").optional(),
  company: text(90).optional(), location: text(100).optional(), type: z.enum(kinds).optional(),
}).strict();

export const apiJobIdPrefix = "submission-";

export function apiJobContact(company: string) {
  const contact = `Apply at ${company}`;
  // The editor allows 300 characters for both fields. Keep the whole name editable on the next save.
  return contact.length <= 300 ? contact : company;
}

export function canonicalApplyUrl(raw: string) {
  const url = new URL(raw);
  for (const key of Array.from(url.searchParams.keys())) {
    if (/^(utm_.+|gclid|fbclid)$/i.test(key)) url.searchParams.delete(key);
  }
  if (url.searchParams.get("ref") === "waterloo.app") url.searchParams.delete("ref");
  return url.href;
}

export function pageOf<T>(rows: T[], limit: number, offset: number) {
  return { results: rows.slice(0, limit), nextOffset: rows.length > limit && offset + limit <= 10000 ? offset + limit : null };
}
