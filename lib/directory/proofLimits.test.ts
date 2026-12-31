import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";


const digest = (value: string) => createHash("sha256").update(value).digest("hex");

type Bucket = { count: number; expires: number };
const world = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  now: 1_700_000_000,
  buckets: new Map<string, Bucket>(),
  sent: 0,
  calls: [] as { key: string; max: number; seconds: number }[][],
};
Object.assign(globalThis, { proofWorld: world });

const standIns: Record<string, string> = {
  "server-only": "",
  "next/cache": "export const revalidatePath = () => {};",
  "@opennextjs/cloudflare": `export const getCloudflareContext = () => ({ env: { VERIFICATION_EMAIL: { send: async () => { globalThis.proofWorld.sent += 1; } } } });`,
  "@/utils/supabase/server": `export const createClient = async () => ({ auth: { getUser: async () =>
    ({ data: { user: { id: globalThis.proofWorld.userId, email_confirmed_at: "2026-12-24T00:24:35Z" } } }) } });`,
  "@/utils/prisma": `const tx = {
      $queryRaw: (_strings, key, seconds, max) => {
        const world = globalThis.proofWorld;
        world.calls.at(-1).push({ key, max, seconds });
        const row = world.buckets.get(key);
        if (!row || row.expires <= world.now) {
          world.buckets.set(key, { count: 1, expires: world.now + seconds });
          return [{ count: 1 }];
        }
        if (row.count >= max) return [];
        row.count += 1;
        return [{ count: row.count }];
      },
      $executeRaw: async () => 0,
      emailProof: { deleteMany: async () => ({ count: 0 }), upsert: async () => ({}) },
    };
    export const prisma = { ...tx, $transaction: run => run(tx),
      userProfile: { findUnique: async () => ({ userId: globalThis.proofWorld.userId }) } };`,
};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in standIns)
      return { url: "data:text/javascript," + encodeURIComponent(standIns[specifier]), shortCircuit: true };
    const path = specifier.startsWith("@/") ? new URL("../../" + specifier.slice(2), import.meta.url)
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:") ? new URL(specifier, context.parentURL) : null;
    const source = path && new URL(path.href + ".ts");
    return source && existsSync(source) ? { url: source.href, shortCircuit: true } : next(specifier, context);
  },
});

const { sendProof } = await import("../../app/actions/directory.ts");
const { directoryAddressPerHour, directoryPairPerHour, directoryProofCharges } = await import("./proofLimits.ts");
const { verificationEmailsPerAccountPerDay, verificationEmailsPerDay } = await import("../auth/codeBudget.ts");

function count(scope: string) {
  return world.buckets.get(digest(scope))?.count ?? 0;
}

async function request(address: string) {
  world.calls.push([]);
  const result = await sendProof("campus", address);
  return { result, charged: world.calls.at(-1) ?? [] };
}

test("one account stops at its own day before the shared bucket, and another account still gets a code", async () => {
  assert.equal(verificationEmailsPerAccountPerDay, 8);
  const first = world.userId;
  for (let n = 1; n <= verificationEmailsPerAccountPerDay; n += 1) {
    world.now += 3601;
    const { result } = await request(`day${n}@uwaterloo.ca`);
    assert.equal(result.ok, true, `code ${n}`);
  }
  assert.equal(count("site:verification"), verificationEmailsPerAccountPerDay);
  world.now += 3601;
  const blocked = await request("day9@uwaterloo.ca");
  assert.equal(blocked.result.ok, false);
  assert.equal(count("site:verification"), verificationEmailsPerAccountPerDay);
  assert.equal(blocked.charged.some(call => call.key === digest("site:verification")), false);
  assert.equal(world.sent, verificationEmailsPerAccountPerDay);

  world.userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const second = await request("newcomer@uwaterloo.ca");
  assert.equal(second.result.ok, true);
  assert.equal(count("site:verification"), verificationEmailsPerAccountPerDay + 1);
  world.userId = first;
});

test("a stranger cannot use up a chosen address, and the owner still gets a code", async () => {
  const owner = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const stranger = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const address = "chosen@uwaterloo.ca";
  world.userId = stranger;
  world.now += 7200;
  const first = await request(address);
  world.now += 61;
  const second = await request(address);
  world.now += 61;
  const third = await request(address);
  assert.equal(first.result.ok, true);
  assert.equal(second.result.ok, true);
  assert.equal(third.result.ok, false);
  assert.equal(count("address:" + address), directoryPairPerHour);
  assert.equal(third.charged.some(call => call.key === digest("address:" + address)), false);
  assert.ok(directoryAddressPerHour > 4);
  assert.ok(directoryAddressPerHour > directoryPairPerHour);

  world.userId = owner;
  const own = await request(address);
  assert.equal(own.result.ok, true);
  assert.ok(count("address:" + address) < directoryAddressPerHour);
});

test("the charge list counts the pair before the address and the account day before the site", () => {
  const charges = directoryProofCharges("user-1", "campus", "Person@Uwaterloo.ca");
  const scopes = charges.map(([scope]) => scope);
  assert.ok(scopes.indexOf("pair:user-1 person@uwaterloo.ca") < scopes.indexOf("address:person@uwaterloo.ca"));
  assert.ok(scopes.indexOf("user-day:user-1") < scopes.indexOf("site:verification"));
  assert.equal(charges.find(([scope]) => scope.startsWith("user-day:"))?.[1], verificationEmailsPerAccountPerDay);
  assert.equal(charges.at(-1)?.[1], verificationEmailsPerDay);
  assert.equal(charges.find(([scope]) => scope.startsWith("pair:"))?.[1], directoryPairPerHour);
  assert.equal(charges.find(([scope]) => scope.startsWith("address:"))?.[1], directoryAddressPerHour);
});
