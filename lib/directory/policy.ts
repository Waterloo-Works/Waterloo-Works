import { z } from "zod";

export const mailbox = z.object({
  slot: z.enum(["campus", "other"]),
  address: z.string().trim().max(254).toLowerCase().email(),
}).strict().refine(({ slot, address }) => {
  const domain = address.split("@")[1];
  if (!domain) return false;
  return slot === "campus"
    ? domain === "uwaterloo.ca" || domain === "edu.uwaterloo.ca"
    : domain !== "uwaterloo.ca" && !domain.endsWith(".uwaterloo.ca");
});

const emailLike = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/;
const fieldLabel = { name: "name", headline: "role", organization: "organization", linkedin: "LinkedIn link" } as const;

function cardText(max: number) {
  return z.string().trim().max(max).superRefine((value, ctx) => {
    if (/[<>\p{Cc}]/u.test(value)) ctx.addIssue({ code: "custom", message: "characters" });
    else if (emailLike.test(value)) ctx.addIssue({ code: "custom", message: "email" });
  });
}

function linkedInHost(hostname: string) {
  const host = hostname.toLowerCase();
  if (host === "linkedin.com" || host === "www.linkedin.com") return host;
  if (/^[a-z]{2}\.linkedin\.com$/.test(host)) return host;
  return null;
}

function linkedInSlug(segment: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return false;
  }
  return decoded.length > 0 && decoded !== "." && decoded !== ".." &&
    /^[\p{L}\p{M}\p{N}._~-]+$/u.test(decoded);
}

// Share links keep a query string. Store the profile path only, including a regional host or an accented slug.
export function linkedInProfile(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > 500) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  const host = linkedInHost(url.hostname);
  const slug = url.pathname.match(/^\/in\/([^/]+)\/?$/);
  if (!host || !slug || !linkedInSlug(slug[1])) return null;
  const stored = `https://${host}/in/${slug[1]}`;
  return stored.length <= 160 ? stored : null;
}

export const publicCard = z.object({
  name: cardText(70).min(1),
  headline: cardText(100),
  organization: cardText(70),
  linkedin: z.string().trim().max(500).transform((value, ctx) => {
    const cleaned = linkedInProfile(value);
    if (cleaned === null) {
      ctx.addIssue({ code: "custom", message: "link" });
      return z.NEVER;
    }
    return cleaned;
  }),
}).strict();

export function cardRefusal(error: { issues: { path: PropertyKey[]; message: string; code?: string }[] }) {
  const issue = error.issues[0];
  const field = fieldLabel[issue?.path[0] as keyof typeof fieldLabel] ?? "card";
  if (issue?.message === "email") return `The ${field} contains an email address.`;
  if (issue?.message === "link") return "Use a LinkedIn profile link, or leave it blank.";
  if (issue?.message === "characters") return `The ${field} contains a character that cannot be shown.`;
  if (issue?.code === "too_big") return `The ${field} is too long.`;
  return `Check the ${field} and try again.`;
}

export function eligible(row: { campus: string | null; other: string | null } | null) {
  return !!row && mailbox.safeParse({ slot: "campus", address: row.campus }).success &&
    mailbox.safeParse({ slot: "other", address: row.other }).success;
}

export const publicFields = { name: true, headline: true, organization: true, linkedin: true } as const;
export const listedMembers = { listed: true, campus: { not: null }, other: { not: null } } as const;
