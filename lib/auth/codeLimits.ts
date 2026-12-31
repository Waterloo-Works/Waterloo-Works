import "server-only";
import type { Prisma } from "@prisma/client";
import { allocationOf, checkedCodes, prefixCodes, publicCodes, publicSlotAllowed } from "@/lib/auth/codeBudget";
import { codeBuckets } from "@/lib/auth/codeRequest";
import { charge, hash } from "@/lib/directory/server";

export class ReserveRequired extends Error {}

// For these buckets expires is the time all slots will be available again. Each successful
// charge pushes it out one refill interval. The conflict check runs under the row lock,
// so even simultaneous requests on different Workers cannot spend the same slot.
async function takeSlot(tx: Prisma.TransactionClient, scope: string, { burst, refillSeconds }: typeof publicCodes) {
  const rows = await tx.$queryRaw<{ seconds: number }[]>`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${hash(scope)}, 1, now() + ${refillSeconds}::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      expires = greatest(now(), b.expires) + ${refillSeconds}::integer * interval '1 second'
    WHERE b.expires <= now() + ${(burst - 1) * refillSeconds}::integer * interval '1 second'
    RETURNING extract(epoch FROM (expires - now()))::float8 AS seconds`;
  return rows[0]?.seconds;
}

// Supabase counts email before invoking the mail hook. Commit the admission and the hook's
// pass together before calling Auth, and never refund a send whose outcome is uncertain.
export async function chargeCodeRequest(tx: Prisma.TransactionClient, requester: string, address: string, pool: "public" | "checked") {
  const to = address.toLowerCase();
  const [network, pair, destination] = codeBuckets(requester, address);
  await charge(tx, ...network, 3600);
  const personal = [await charge(tx, ...pair, 3600), await charge(tx, ...destination, 3600)];
  const allocation = allocationOf(requester);
  // Track the prefix even when not enforcing it. Once full it stays capped, so a busy
  // campus never builds up an unbounded debt while the site has room.
  const prefixAvailable = !allocation || (await takeSlot(tx, "code-prefix:" + allocation, prefixCodes)) !== undefined;
  if (pool === "checked") {
    if ((await takeSlot(tx, "code:checked", checkedCodes)) === undefined) throw new Error("RATE_LIMIT");
  } else {
    const debt = await takeSlot(tx, "code:public", publicCodes);
    if (!publicSlotAllowed(debt, prefixAvailable)) throw new ReserveRequired();
  }
  // The deployed hook sees only the address. Until it spends this pass or we withdraw it,
  // a second admission could use the first request's pass and make its refund ambiguous.
  const pass = hash("pass:" + to);
  const [grant] = await tx.$queryRaw<{ expires: string }[]>`
    INSERT INTO public."MailLimit" AS b (bucket, count, expires)
    VALUES (${pass}, 1, clock_timestamp() + interval '2 minutes')
    ON CONFLICT (bucket) DO UPDATE SET count = 1,
      expires = greatest(excluded.expires, b.expires + interval '1 microsecond')
    WHERE b.count = 0 OR b.expires <= now() RETURNING expires::text`;
  if (!grant) throw new Error("RATE_LIMIT");
  return { personal, pass, passExpires: grant.expires };
}

export async function refundCodeRequest(tx: Prisma.TransactionClient, receipt: Awaited<ReturnType<typeof chargeCodeRequest>>) {
  // Lock pair, destination and pass in admission order, including when another Worker is still
  // running the older writer. The pass expiry identifies its generation even within the same hour.
  const [pair, destination] = receipt.personal;
  await tx.$queryRaw`
    SELECT bucket FROM public."MailLimit" WHERE bucket IN (${pair.key}, ${destination.key})
    ORDER BY bucket = ${pair.key} DESC FOR UPDATE`;
  const retired = await tx.$queryRaw<{ bucket: string }[]>`
    UPDATE public."MailLimit" SET count = 0
    WHERE bucket = ${receipt.pass} AND expires = ${receipt.passExpires}::timestamptz AND count = 1 RETURNING bucket`;
  if (!retired.length) return;
  // Match the full database timestamp so a delayed refusal cannot subtract from a new hour.
  // Network and site limits count attempts, not sends.
  for (const { key, expires } of receipt.personal) {
    await tx.$executeRaw`
      UPDATE public."MailLimit" SET count = count - 1,
        expires = CASE WHEN count = 1 THEN now() ELSE expires END
      WHERE bucket = ${key} AND expires = ${expires}::timestamptz AND count > 0`;
  }
}

export async function redeemPass(tx: Prisma.TransactionClient, address: string) {
  const rows = await tx.$queryRaw<{ count: number }[]>`
    UPDATE public."MailLimit" SET count = count - 1
    WHERE bucket = ${hash("pass:" + address.toLowerCase())} AND expires > now() AND count > 0
    RETURNING count`;
  return rows.length > 0;
}
