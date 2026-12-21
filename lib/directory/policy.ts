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

const label = (max: number) => z.string().trim().max(max).regex(/^[^@<>\p{Cc}]*$/u);
export const publicCard = z.object({
  name: label(70).min(1),
  headline: label(100),
  organization: label(70),
  linkedin: z.string().trim().max(160).regex(/^(?:https:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+\/?)?$/),
}).strict();

export function eligible(row: { campus: string | null; other: string | null } | null) {
  return !!row && mailbox.safeParse({ slot: "campus", address: row.campus }).success &&
    mailbox.safeParse({ slot: "other", address: row.other }).success;
}

export const publicFields = { name: true, headline: true, organization: true, linkedin: true } as const;
export const listedMembers = { listed: true, campus: { not: null }, other: { not: null } } as const;
