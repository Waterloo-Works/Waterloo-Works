import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { allocationOf, prefixCodes, publicCodes, returningCodes } from "@/lib/auth/codeBudget";
import { codeBuckets } from "@/lib/auth/codeRequest";
import { charge, hash } from "@/lib/directory/server";

export const receiptCookie = "__Host-code-receipt";
export const receiptSeconds = 30 * 86400;

function receiptKey(address: string, receipt: string) {
  return hash("code-receipt:" + address.toLowerCase() + " " + receipt);
}

// A receipt proves only that this browser confirmed this address. Looking up the account
// instead would disclose who has signed in and let anyone spend the reserve in their name.
export async function issueReceipt(db: Prisma.TransactionClient, address: string) {
  const receipt = randomBytes(32).toString("hex");
  await db.$executeRaw`
    INSERT INTO public."MailLimit" (bucket, count, expires)
    VALUES (${receiptKey(address, receipt)}, 1, now() + ${receiptSeconds}::integer * interval '1 second')`;
  return receipt;
}

async function hasReceipt(tx: Prisma.TransactionClient, address: string, receipt?: string) {
  if (!receipt || !/^[0-9a-f]{64}$/.test(receipt)) return false;
  const rows = await tx.$queryRaw<{ count: number }[]>`
    SELECT count FROM public."MailLimit"
    WHERE bucket = ${receiptKey(address, receipt)} AND expires > now()`;
  return rows.length > 0;
}

// For these buckets expires is the time all slots will be available again. Each successful
// charge pushes it out one refill interval. The conflict check runs under the row lock,
// so even simultaneous requests on different Workers cannot spend the same slot.
async function takeSlot(tx: Prisma.TransactionClient, scope: string, { burst, refillSeconds }: typeof publicCodes) {
  const changed = await tx.$executeRaw`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${hash(scope)}, 1, now() + ${refillSeconds}::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      expires = greatest(now(), b.expires) + ${refillSeconds}::integer * interval '1 second'
    WHERE b.expires <= now() + ${(burst - 1) * refillSeconds}::integer * interval '1 second'`;
  return changed === 1;
}

// Supabase counts email before invoking the mail hook. Commit the admission and the hook's
// pass together before calling Auth, and never refund a send whose outcome is uncertain.
export async function chargeCodeRequest(tx: Prisma.TransactionClient, requester: string, address: string, receipt?: string) {
  const to = address.toLowerCase();
  for (const [scope, max] of codeBuckets(requester, address)) await charge(tx, scope, max, 3600);
  const allocation = allocationOf(requester);
  if (allocation && !(await takeSlot(tx, "code-prefix:" + allocation, prefixCodes))) throw new Error("RATE_LIMIT");
  if (!(await takeSlot(tx, "code:public", publicCodes))) {
    if (!(await hasReceipt(tx, to, receipt)) || !(await takeSlot(tx, "code:returning", returningCodes))) {
      throw new Error("RATE_LIMIT");
    }
  }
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
