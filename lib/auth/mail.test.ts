import { test } from "node:test";
import assert from "node:assert/strict";
import { authMessages } from "./mail.ts";
import { mailFailureLog } from "./mailFailure.ts";

// Recovery uses the same confirmation step as an invitation, not a password reset.
test("recovery email is a sign-in link, not a password reset", () => {
  const [msg] = authMessages({
    user: { email: "person@example.org" },
    email_data: { email_action_type: "recovery", token_hash: "pkce_3f1c9a", token: "48213977" },
  });
  assert.equal(msg.to, "person@example.org");
  assert.equal(msg.subject, "Your Waterloo.app sign-in link");
  assert.match(msg.text, /^Sign in at https:\/\/waterloo\.app\/auth\/confirm\?type=recovery#email=person%40example.org&token_hash=pkce_3f1c9a\n/);
  assert.doesNotMatch(msg.subject + msg.text, /password/i);
});

// The Worker needs the step and provider identifier, never the recipient, code or message.
test("a failed send logs the Cloudflare identifier without any of the rejected mail", () => {
  const [mail] = authMessages({
    user: { email: "person@example.org" },
    email_data: { email_action_type: "magiclink", token: "48213977" },
  });
  const error = Object.assign(new Error(`Recipient not allowed: ${mail.to}`), {
    code: "E_RECIPIENT_PLAN_RESTRICTED", cause: mail,
  });
  assert.deepEqual(mailFailureLog("send", error), {
    event: "auth_mail_failed", step: "send", cloudflareCode: "E_RECIPIENT_PLAN_RESTRICTED",
  });
});

test("a new Cloudflare send code remains visible before it appears in the documentation", () => {
  const error = { code: "E_RECIPIENT_DOMAIN_RESTRICTED" };
  assert.equal(mailFailureLog("send", error).cloudflareCode, "E_RECIPIENT_DOMAIN_RESTRICTED");
});

test("missing or malformed send codes never pass through as log data", () => {
  const errors = [
    new TypeError("Invalid message"),
    { code: "person@example.org" },
    { code: "48213977" },
    { code: "E_CODE_48213977" },
    { code: "E_RECIPIENT_NOT_ALLOWED: person@example.org" },
    { code: { message: "Your Waterloo.app code is 48213977" } },
  ];
  for (const error of errors) {
    assert.deepEqual(mailFailureLog("send", error), {
      event: "auth_mail_failed", step: "send", cloudflareCode: null,
    });
  }
});

test("a failure before send cannot be attributed to Cloudflare", () => {
  const error = { code: "E_RATE_LIMIT_EXCEEDED", message: "person@example.org" };
  assert.deepEqual(mailFailureLog("limits", error), {
    event: "auth_mail_failed", step: "limits", cloudflareCode: null,
  });
});
