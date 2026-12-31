import { pendingCodeStep, rememberCodeStep } from "./codeStep.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { authAction, authMessages } from "./mail.ts";
import { chargeOutcome, codeBuckets, refusalMessage, requestAfterCheck, sharedAllowanceCovers, signInPassCovers } from "./codeRequest.ts";

test("a delayed check starts the countdown at the send", async () => {
  const started = 1_700_000_000_000;
  const delay = 30_000;
  let now = started;
  let forwarded = "";
  const outcome = await requestAfterCheck(
    async () => {
      now += delay;
      return "token-from-check";
    },
    () => now,
    async captcha => {
      forwarded = captcha;
      return "sent";
    },
  );
  assert.equal(forwarded, "token-from-check");
  assert.equal(outcome.sentAt, started + delay);
  assert.equal(outcome.expiresAt, started + delay + 10 * 60 * 1000);
});

test("a refused send has no countdown", async () => {
  const limited = await requestAfterCheck(async () => "token-from-check", () => 5_000, async () => "limited");
  const failed = await requestAfterCheck(async () => "token-from-check", () => 5_000, async () => "failed");
  assert.equal(limited.expiresAt, undefined);
  assert.equal(failed.expiresAt, undefined);
});

test("a limit and a charge fault are different errors", () => {
  assert.equal(chargeOutcome(new Error("RATE_LIMIT")), "limited");
  assert.equal(chargeOutcome(new Error("connect ECONNREFUSED")), "failed");
  assert.equal(refusalMessage("limited"), "Too many codes. Try again later.");
  assert.equal(refusalMessage("failed"), "Couldn't send a code. Try again.");
});

// A sign-in code needs a live page pass for its destination address. Only invitations, which need admin
// credentials, stay on the allowance directory verification shares, so strangers cannot drain it.
test("only signup and magic link may spend a sign-in pass, and only an invite the shared allowance", () => {
  const person = "person@example.org";
  const next = "next@example.org";
  const cases: { data: Record<string, string>; covers: boolean; shared: boolean }[] = [
    { data: { email_action_type: "signup", token: "48213977" }, covers: true, shared: false },
    { data: { email_action_type: "magiclink", token: "48213977" }, covers: true, shared: false },
    { data: { email_action_type: "recovery", token_hash: "pkce_3f1c9a" }, covers: false, shared: false },
    { data: { email_action_type: "invite", token_hash: "pkce_3f1c9a" }, covers: false, shared: true },
    { data: { email_action_type: "reauthentication", token: "48213977" }, covers: false, shared: false },
    { data: { email_action_type: "email_change", token_hash: "new-hash", token_hash_new: "old-hash" }, covers: false, shared: false },
    { data: { email_action_type: "email_changed_notification" }, covers: false, shared: false },
  ];
  for (const item of cases) {
    const input = { user: { email: person, new_email: next }, email_data: item.data };
    const [message] = authMessages(input);
    assert.equal(message.to, person);
    assert.equal(signInPassCovers(authAction(input)), item.covers, item.data.email_action_type);
    assert.equal(sharedAllowanceCovers(authAction(input)), item.shared, item.data.email_action_type);
  }
});

// The caps the charge uses. Whether a fourth code is refused is a live check.
test("code buckets are the network, the pair and the address", () => {
  const [network, pair, address] = codeBuckets("203.0.113.9", "Person@example.org");
  assert.deepEqual(network, ["code-ip:203.0.113.9", 20]);
  assert.deepEqual(pair, ["code-pair:203.0.113.9 person@example.org", 3]);
  assert.deepEqual(address, ["code-to:person@example.org", 10]);
});

test("the tab keeps only the address and deadlines, never digits or an expired step", () => {
  let stored: string | null = null;
  Object.assign(globalThis, { sessionStorage: {
    setItem(_key: string, value: string) { stored = value; },
    getItem() { return stored; },
    removeItem() { stored = null; },
  } });
  const step = { email: "person@example.test", expiresAt: 610000, resendAt: 70000 };
  const withDigits = { ...step, code: "12345678" };
  try {
    assert.ok(rememberCodeStep(withDigits));
    assert.deepEqual(JSON.parse(stored!), step);
    assert.deepEqual(pendingCodeStep(609999), step);
    assert.equal(pendingCodeStep(610000), null);
    assert.equal(stored, null);
    stored = "malformed";
    assert.equal(pendingCodeStep(10000), null);
    assert.equal(stored, null);
    rememberCodeStep(step);
    rememberCodeStep(null);
    assert.equal(pendingCodeStep(10000), null);
  } finally {
    Reflect.deleteProperty(globalThis, "sessionStorage");
  }
  assert.equal(rememberCodeStep(step), false);
  assert.equal(pendingCodeStep(10000), null);
});
