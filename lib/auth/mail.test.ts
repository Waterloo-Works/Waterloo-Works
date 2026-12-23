import { test } from "node:test";
import assert from "node:assert/strict";
import { authMessages } from "./mail.ts";

// Sign-in is email only, so a recovery link signs the person in and never offers a password reset.
test("recovery email is a sign-in link, not a password reset", () => {
  const [msg] = authMessages({
    user: { email: "person@example.org" },
    email_data: { email_action_type: "recovery", token_hash: "pkce_3f1c9a", token: "48213977" },
  });
  assert.equal(msg.to, "person@example.org");
  assert.equal(msg.subject, "Your Waterloo.app sign-in link");
  assert.match(msg.text, /^Sign in at https:\/\/waterloo\.app\/auth\/confirm\?token_hash=pkce_3f1c9a&type=recovery\n/);
  assert.doesNotMatch(msg.subject + msg.text, /password/i);
});
