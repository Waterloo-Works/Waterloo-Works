import "server-only";
import { createHash } from "node:crypto";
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

// Charge one unit atomically, including when several Workers handle concurrent requests.
export async function charge(tx: Prisma.TransactionClient, scope: string, max: number, seconds: number) {
  const key = hash(scope);
  const rows = await tx.$queryRaw<{ count: number }[]>`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${key}, 1, now() + ${seconds}::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      count = CASE WHEN b.expires <= now() THEN 1 ELSE b.count + 1 END,
      expires = CASE WHEN b.expires <= now() THEN excluded.expires ELSE b.expires END
    WHERE b.expires <= now() OR b.count < ${max} RETURNING count`;
  if (!rows.length) throw new Error("RATE_LIMIT");
}
