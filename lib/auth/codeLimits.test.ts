import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import type { Prisma } from "@prisma/client";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const world = {
  error: null as { status: number; code?: string } | null,
  requests: 0,
  save: true,
  prisma: {
    $transaction: <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) => db.transaction(async tx => {
      const query = (parts: TemplateStringsArray, ...values: unknown[]) =>
        tx.query(parts.reduce((sql, part, i) => sql + "$" + i + part), values);
      const adapter = { $queryRaw: async (...args: Parameters<typeof query>) => (await query(...args)).rows, $executeRaw: query };
      return run(adapter as unknown as Prisma.TransactionClient);
    }),
  },
};
Object.assign(globalThis, { codeWorld: world });

const standIns: Record<string, string> = {
  "server-only": "",
  "next/headers": `export const headers = () => new Headers({ "cf-connecting-ip": "203.0.113.9" });`,
  "@/utils/prisma": `export const prisma = globalThis.codeWorld.prisma;`,
  "@/utils/supabase/server": `export const createClient = () => {};`,
  "@/lib/auth/account": `export const saveOrSignOut = () => globalThis.codeWorld.save;`,
  "@/lib/auth/signInClient": `export const createSignInClient = () => ({ auth: {
    signInWithOtp: () => { globalThis.codeWorld.requests++; return { error: globalThis.codeWorld.error }; },
    verifyOtp: () => ({ data: { user: {}, session: {} }, error: globalThis.codeWorld.error }),
  }});`,
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in standIns) return { url: "data:text/javascript," + encodeURIComponent(standIns[specifier]), shortCircuit: true };
    if (specifier.startsWith("@/")) return { url: new URL("../../" + specifier.slice(2) + ".ts", import.meta.url).href, shortCircuit: true };
    if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
      const file = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(file)) return { url: file.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { requestLoginCode, verifyLoginCode } = await import("../../app/actions/email-login.ts");
const { hash } = await import("../directory/server.ts");
const { chargeCodeRequest, refundCodeRequest, redeemPass } = await import("./codeLimits.ts");
const requester = "203.0.113.9";
const address = "person@example.org";
const ask = () => requestLoginCode(address, undefined);
const count = async (key: string) => (await db.query<{ count: number }>(
  `SELECT count FROM "MailLimit" WHERE bucket = $1`, [hash(key)],
)).rows[0]?.count ?? 0;
const pair = `code-pair:${requester} ${address}`;

test.before(async () => {
  await db.exec(`CREATE TABLE "MailLimit" (bucket text PRIMARY KEY, count integer NOT NULL, expires timestamptz NOT NULL)`);
});
test.beforeEach(async () => {
  await db.exec(`TRUNCATE "MailLimit"`);
  world.error = null;
  world.requests = 0;
});
test.after(() => db.close());

test("one send and two early refusals leave two sends but no extra mail passes", async () => {
  assert.equal(await ask(), "sent");
  await world.prisma.$transaction(tx => redeemPass(tx, address));
  world.error = { status: 429, code: "over_email_send_rate_limit" };
  assert.equal(await ask(), "limited");
  assert.equal(await ask(), "limited");
  assert.equal(await count("code-ip:" + requester), 3);
  assert.equal(await count(pair), 1);
  assert.equal(await count("code-to:" + address), 1);
  assert.equal(await count("pass:" + address), 0);
  world.error = null;
  assert.equal(await ask(), "sent");
  assert.equal(await ask(), "sent");
  assert.equal(await ask(), "limited");
  assert.equal(world.requests, 5);
});

test("an explicit refusal before any mail leaves no personal charge or usable pass", async () => {
  for (const code of ["over_email_send_rate_limit", "over_request_rate_limit", "captcha_failed"]) {
    world.error = { status: code === "captcha_failed" ? 400 : 429, code };
    await ask();
    for (const key of [pair, "code-to:" + address, "pass:" + address]) assert.equal(await count(key), 0);
  }
  assert.equal(await count("code-ip:" + requester), 3);
});

test("a generic limit and an uncertain send both retain their reservations", async () => {
  world.error = { status: 429 };
  assert.equal(await ask(), "limited");
  world.error = { status: 500 };
  assert.equal(await ask(), "failed");
  assert.equal(await count(pair), 2);
  assert.equal(await count("code-to:" + address), 2);
});

test("a delayed refusal from the reserve cannot change the next hour", async () => {
  const receipt = await world.prisma.$transaction(tx => chargeCodeRequest(tx, requester, address, "checked"));
  await db.exec(`UPDATE "MailLimit" SET expires = now() - interval '1 second'`);
  assert.equal(await ask(), "sent");
  await world.prisma.$transaction(tx => refundCodeRequest(tx, { ...receipt, passExpires: "2000-01-01 00:00:00+00" }));
  for (const key of [pair, "code-to:" + address, "pass:" + address]) assert.equal(await count(key), 1);
});

test("a verified code followed by a failed account save is not a wrong code", async () => {
  const check = () => verifyLoginCode(address, "12345678");
  world.save = false;
  assert.equal(await check(), "setup-failed");
  world.error = { status: 403, code: "otp_expired" };
  assert.equal(await check(), "wrong");
  world.error = { status: 500 };
  assert.equal(await check(), "failed");
});
