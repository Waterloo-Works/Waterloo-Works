import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

// Intent: when the directory verification email cannot be sent, the Worker log names the failed
// step and Cloudflare's identifier, with no address, code or message text.

type Sent = { to: string; text: string };
const world = {
  env: {} as { VERIFICATION_EMAIL?: { send: (mail: Sent) => Promise<unknown> } },
  charge: async (): Promise<{ count: number }[]> => [{ count: 1 }],
};
Object.assign(globalThis, { directoryWorld: world });

// Only what needs a Worker, a database or a signed-in browser stands in; the action and its limits run as written.
const standIns: Record<string, string> = {
  "server-only": "",
  "next/cache": "export const revalidatePath = () => {};",
  "@opennextjs/cloudflare": "export const getCloudflareContext = () => ({ env: globalThis.directoryWorld.env });",
  "@/utils/supabase/server": `export const createClient = async () => ({ auth: { getUser: async () =>
    ({ data: { user: { id: "2a756be0-458b-47f4-b472-da14ef1b6c02", email_confirmed_at: "2026-12-24T00:24:35Z" } } }) } });`,
  "@/utils/prisma": `const tx = {
      $queryRaw: () => globalThis.directoryWorld.charge(), $executeRaw: async () => 0,
      emailProof: { deleteMany: async () => ({ count: 0 }), upsert: async () => ({}) },
    };
    export const prisma = { ...tx, $transaction: run => run(tx),
      userProfile: { findUnique: async () => ({ userId: "2a756be0-458b-47f4-b472-da14ef1b6c02" }) } };`,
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

async function request(t: import("node:test").TestContext) {
  const log = t.mock.method(console, "error", () => {});
  const result = await sendProof("campus", "j2doe@uwaterloo.ca");
  return { result, logged: log.mock.calls.map(call => call.arguments) };
}

test.beforeEach(() => {
  world.env = { VERIFICATION_EMAIL: { send: async () => ({}) } };
  world.charge = async () => [{ count: 1 }];
});

test("a rejected directory email logs the send step and Cloudflare identifier without the mail", async t => {
  world.env.VERIFICATION_EMAIL = { send: async mail => {
    throw Object.assign(new Error(`Recipient not allowed: ${mail.to} ${mail.text}`), {
      code: "E_RECIPIENT_PLAN_RESTRICTED", cause: mail,
    });
  } };
  const { result, logged } = await request(t);
  assert.deepEqual(logged, [[{ event: "directory_mail_failed", step: "send", cloudflareCode: "E_RECIPIENT_PLAN_RESTRICTED" }]]);
  assert.deepEqual(result, { ok: false, message: "Delivery failed. Check your address and try again in a minute." });
});

test("a missing mail binding logs configuration but only asks the member to retry", async t => {
  world.env = {};
  const { result, logged } = await request(t);
  assert.deepEqual(logged, [[{ event: "directory_mail_failed", step: "configuration", cloudflareCode: null }]]);
  assert.deepEqual(result, { ok: false, message: "Could not request a code. Please try again." });
});

test("a database failure before the send logs the limits step without its message", async t => {
  world.charge = async () => {
    throw Object.assign(new Error("Can't reach database server while charging j2doe@uwaterloo.ca"), { code: "P1001" });
  };
  const { result, logged } = await request(t);
  assert.deepEqual(logged, [[{ event: "directory_mail_failed", step: "limits", cloudflareCode: null }]]);
  assert.deepEqual(result, { ok: false, message: "Could not request a code. Please try again." });
});

test("delivery and rate limits log nothing, and a limited member is asked to wait", async t => {
  const delivered = await request(t);
  assert.equal(delivered.result.ok, true);
  assert.deepEqual(delivered.logged, []);
  world.charge = async () => [];
  const limited = await request(t);
  assert.equal(limited.result.message, "Please wait before requesting another code.");
  assert.deepEqual(limited.logged, []);
});
