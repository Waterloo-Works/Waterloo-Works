import "server-only";
import { createHash } from "node:crypto";
import { verificationEmailsPerDay } from "@/lib/auth/codeBudget";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { listedMembers, publicFields } from "./policy";
import type { Prisma } from "@prisma/client";

export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function viewer() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const profile = await prisma.userProfile.findUnique({ where: { userId: user.id }, select: { userId: true } });
  return profile?.userId ?? null;
}

export async function searchPeople(q: string, offset = 0, limit = 20) {
  const search = { contains: q.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" as const };
  return prisma.directoryMember.findMany({
    where: { ...listedMembers, ...(q ? { OR: [{ name: search }, { headline: search }, { organization: search }] } : {}) },
    select: publicFields, take: limit, skip: offset, orderBy: [{ name: "asc" }, { userId: "asc" }],
  });
}

export function chargeVerificationEmail(tx: Prisma.TransactionClient) {
  return charge(tx, "site:verification", verificationEmailsPerDay, 86400);
}

// Use the same database clock as the charges. A Date parameter interpreted in the
// connection's time zone can delete live limits, including the current send's own charge.
export async function clearExpiredMailLimits(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`DELETE FROM public."MailLimit" WHERE expires < now()`;
}

// Charge one unit atomically, including when several Workers handle concurrent requests.
export async function charge(tx: Prisma.TransactionClient, scope: string, max: number, seconds: number) {
  const key = hash(scope);
  const rows = await tx.$queryRaw<{ expires: string }[]>`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${key}, 1, now() + ${seconds}::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      count = CASE WHEN b.count = 0 OR b.expires <= now() THEN 1 ELSE b.count + 1 END,
      expires = CASE WHEN b.count = 0 OR b.expires <= now() THEN excluded.expires ELSE b.expires END
    WHERE b.expires <= now() OR b.count < ${max} RETURNING expires::text`;
  if (!rows.length) throw new Error("RATE_LIMIT");
  return { key, expires: rows[0].expires };
}
