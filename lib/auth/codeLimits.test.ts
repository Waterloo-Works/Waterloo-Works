import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import type { Prisma } from "@prisma/client";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";

const db = new PGlite();
const world = {
  error: null as { status?: number; code?: string } | null,
  configured: true,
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
  "@/utils/supabase/env": `export const readSupabasePublicEnv = () => globalThis.codeWorld.configured ? {} : null;`,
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
  world.configured = true;
});
test.after(() => db.close());

test("one send and two early refusals leave two sends but no extra mail passes", async () => {
  assert.equal(await ask(), "sent");
  assert.equal(await redeem(), true);
  world.error = { status: 429, code: "over_email_send_rate_limit" };
  assert.equal(await ask(), "limited");
  assert.equal(await ask(), "limited");
  assert.equal(await count("code-ip:" + requester), 3);
  assert.equal(await count(pair), 1);
  assert.equal(await count("code-to:" + address), 1);
  assert.equal(await count("pass:" + address), 0);
  world.error = null;
  assert.equal(await ask(), "sent");
  assert.equal(await redeem(), true);
  assert.equal(await ask(), "sent");
  assert.equal(await redeem(), true);
  assert.equal(await ask(), "limited");
  assert.equal(world.requests, 5);
});

test("an explicit refusal before any mail leaves no personal charge or usable pass", async () => {
  const refusals = ["over_email_send_rate_limit", "over_request_rate_limit", "captcha_failed", "email_provider_disabled",
    "signup_disabled", "otp_disabled", "email_address_invalid", "email_address_not_authorized", "user_banned",
    "validation_failed", "provider_disabled"];
  for (const code of refusals) {
    world.error = { status: code.startsWith("over_") ? 429 : 400, code };
    await ask();
    for (const key of [pair, "code-to:" + address, "pass:" + address]) assert.equal(await count(key), 0);
  }
  assert.equal(await count("code-ip:" + requester), refusals.length);
});

test("missing configuration refuses before admission", async () => {
  world.configured = false;
  assert.equal(await ask(), "failed");
  assert.equal(world.requests, 0);
  assert.equal((await db.query(`SELECT * FROM "MailLimit"`)).rows.length, 0);
});

const admit = () => world.prisma.$transaction(tx => chargeCodeRequest(tx, requester, address, "public"));
const redeem = () => world.prisma.$transaction(tx => redeemPass(tx, address));

test("a spent pass cannot refund a send or withdraw a later pass", async () => {
  const receipt = await admit();
  assert.equal(await redeem(), true);
  await admit();
  await world.prisma.$transaction(tx => refundCodeRequest(tx, receipt));
  assert.equal(await count(pair), 2);
  assert.equal(await count("code-to:" + address), 2);
  assert.equal(await redeem(), true);
  assert.equal(await redeem(), false);
});

test("an outstanding address pass blocks a second request until refusal, then a retry can send once", async () => {
  const receipt = await admit();
  await assert.rejects(world.prisma.$transaction(tx => chargeCodeRequest(tx, "203.0.113.10", address, "checked")), /RATE_LIMIT/);
  assert.equal(await ask(), "limited");
  assert.equal(world.requests, 0);
  assert.equal(await count("code-ip:" + requester), 1);
  assert.equal(await count("pass:" + address), 1);
  await world.prisma.$transaction(tx => refundCodeRequest(tx, receipt));
  assert.equal(await ask(), "sent");
  await world.prisma.$transaction(tx => refundCodeRequest(tx, receipt));
  assert.equal(await count(pair), 1);
  assert.equal(await count("code-to:" + address), 1);
  assert.equal(await redeem(), true);
  assert.equal(await redeem(), false);
});

test("a zero count starts a full hour even when the refund timestamp is later than the admission's clock", async () => {
  const receipt = await admit();
  await world.prisma.$transaction(tx => refundCodeRequest(tx, receipt));
  await db.exec(`UPDATE "MailLimit" SET expires = now() + interval '1 minute' WHERE count = 0`);
  await admit();
  const fresh = await db.query(`SELECT count FROM "MailLimit" WHERE bucket IN ($1, $2) AND expires > now() + interval '59 minutes'`,
    [hash(pair), hash("code-to:" + address)]);
  assert.deepEqual(fresh.rows, [{ count: 1 }, { count: 1 }]);
});

test("a generic limit and an uncertain send both retain their reservations", async () => {
  world.error = { status: 429 };
  assert.equal(await ask(), "limited");
  assert.equal(await count(pair), 1);
  assert.equal(await count("pass:" + address), 1);
  await db.query(`UPDATE "MailLimit" SET expires = now() WHERE bucket = $1`, [hash("pass:" + address)]);
  world.error = { status: 500 };
  assert.equal(await ask(), "failed");
  assert.equal(await count("pass:" + address), 1);
  assert.equal(await count(pair), 2);
  assert.equal(await count("code-to:" + address), 2);
});

test("a delayed refusal from the reserve cannot change the next hour", async () => {
  const receipt = await world.prisma.$transaction(tx => chargeCodeRequest(tx, requester, address, "checked"));
  // Age the receipt with its rows. Moving only the rows can let two PGlite calls in one
  // clock tick give the replacement the exact expiry still on the old receipt.
  const past = "2000-01-01T00:00:00Z";
  await db.query(`UPDATE "MailLimit" SET expires = $1`, [past]);
  receipt.passExpires = past;
  for (const bucket of receipt.personal) bucket.expires = past;
  assert.equal(await ask(), "sent");
  await world.prisma.$transaction(tx => refundCodeRequest(tx, receipt));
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

// The errors come from the real client, because it reports a web page in place of data without any status.
test("a code check that fails is not a wrong code, even when the answer is a web page", async t => {
  t.mock.method(console, "error", () => {});
  const check = async (answer: () => Response) => {
    const { auth } = createClient("https://auth.example", "key", {
      auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async () => answer() },
    });
    world.error = (await auth.verifyOtp({ email: address, token: "12345678", type: "email" })).error;
    return verifyLoginCode(address, "12345678");
  };
  for (const status of [200, 403, 500, 503, 522]) {
    assert.equal(await check(() => new Response("<!doctype html><title>Down</title>", { status })), "failed", `page with ${status}`);
  }
  for (const status of [429, 500]) {
    assert.equal(await check(() => Response.json({ message: "Try later" }, { status })), "failed", `data with ${status}`);
  }
  assert.equal(await check(() => { throw new TypeError("fetch failed"); }), "failed");
  assert.equal(await check(() => Response.json({ error_code: "otp_expired", msg: "Token has expired or is invalid" }, { status: 403 })), "wrong");
});
