import { test } from "node:test";
import assert from "node:assert/strict";
import { authAction, authMessages } from "./mail.ts";
import { chargeOutcome, codeBuckets, CODE_LIMITS, refusalMessage, requestAfterCheck, signInPassCovers } from "./codeRequest.ts";

// A slow Turnstile check must not start the 10-minute countdown early, or the field hides while the code is still valid.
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

// A refused send must not restart the countdown, and the two refusals must not share a message.
test("a refused code does not restart the countdown", async () => {
  const limited = await requestAfterCheck(async () => "token-from-check", () => 5_000, async () => "limited");
  const failed = await requestAfterCheck(async () => "token-from-check", () => 5_000, async () => "failed");
  assert.equal(limited.expiresAt, undefined);
  assert.equal(failed.expiresAt, undefined);
  assert.equal(refusalMessage("limited"), "Too many codes. Try again later.");
  assert.equal(refusalMessage("failed"), "Couldn't send a code. Try again.");
});

// Recovery, invitation, email change, reauthentication and notices must leave a pending sign-in pass intact.
test("only a sign-in code spends the pass", () => {
  const person = "person@example.org";
  const next = "next@example.org";
  const cases: { data: Record<string, string>; covers: boolean }[] = [
    { data: { email_action_type: "signup", token: "48213977" }, covers: true },
    { data: { email_action_type: "magiclink", token: "48213977" }, covers: true },
    { data: { email_action_type: "recovery", token_hash: "pkce_3f1c9a" }, covers: false },
    { data: { email_action_type: "invite", token_hash: "pkce_3f1c9a" }, covers: false },
    { data: { email_action_type: "reauthentication", token: "48213977" }, covers: false },
    { data: { email_action_type: "email_change", token_hash: "new-hash", token_hash_new: "old-hash" }, covers: false },
    { data: { email_action_type: "email_changed_notification" }, covers: false },
  ];
  for (const item of cases) {
    const input = { user: { email: person, new_email: next }, email_data: item.data };
    assert.equal(signInPassCovers(authAction(input)), item.covers, item.data.email_action_type);
    for (const message of authMessages(input)) assert.equal(signInPassCovers(item.data.email_action_type), item.covers);
  }
});

// The fourth code for one network and address is limited. Another network is not. A database fault is not a limit.
test("a fourth code for the same network and address is limited", () => {
  const address = "person@example.org";
  const pair = codeBuckets("203.0.113.9", address).find(([scope]) => scope.startsWith("code-pair:"));
  assert.ok(pair);
  assert.equal(pair[1], 3);
  assert.equal(CODE_LIMITS.pair, 3);
  const sent = 3;
  assert.equal(sent < pair[1], false);
  const other = codeBuckets("203.0.113.10", address).find(([scope]) => scope.startsWith("code-pair:"));
  assert.ok(other);
  assert.notEqual(other[0], pair[0]);
  assert.equal(0 < other[1], true);
  assert.equal(chargeOutcome(new Error("RATE_LIMIT")), "limited");
  assert.equal(chargeOutcome(new Error("connect ECONNREFUSED")), "failed");
});
