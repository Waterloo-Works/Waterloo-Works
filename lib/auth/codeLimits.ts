import "server-only";
import type { Prisma } from "@prisma/client";
import { charge, hash } from "@/lib/directory/server";

// The sign-in page limits codes per requester before asking Supabase for one. The mail hook cannot:
// Supabase reports its own caller's address, which for the sign-in page is the Worker, shared by everyone.
// A pass lets the hook send that code without drawing on the budget for mail nobody asked for through the page.
export async function chargeCodeRequest(tx: Prisma.TransactionClient, requester: string, address: string) {
  const to = address.toLowerCase();
  await charge(tx, "code-ip:" + requester, 20, 3600);
  await charge(tx, "code-pair:" + requester + " " + to, 3, 3600);
  await charge(tx, "code-to:" + to, 10, 3600);
  await tx.$executeRaw`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${hash("pass:" + to)}, 1, now() + interval '2 minutes')
    ON CONFLICT (bucket) DO UPDATE SET
      count = CASE WHEN b.expires <= now() THEN 1 ELSE b.count + 1 END,
      expires = excluded.expires`;
}

export async function redeemPass(tx: Prisma.TransactionClient, address: string) {
  const rows = await tx.$queryRaw<{ count: number }[]>`
    UPDATE public."MailLimit" SET count = count - 1
    WHERE bucket = ${hash("pass:" + address.toLowerCase())} AND expires > now() AND count > 0
    RETURNING count`;
  return rows.length > 0;
}
