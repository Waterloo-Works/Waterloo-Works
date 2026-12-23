import test from "node:test";
import assert from "node:assert/strict";
import { eligible, mailbox, publicCard, publicFields } from "./policy.ts";
import { canonicalApplyUrl, listing, jobQuery, pageOf } from "../listings.ts";
import { authMessages } from "../auth/mail.ts";
import { Webhook } from "standardwebhooks";

const campus = "student@uwaterloo.ca";
const other = "person@example.org";

test("requires both proofs, including the Waterloo domain boundary", () => {
  assert.equal(eligible(null), false);
  assert.equal(eligible({ campus, other: null }), false);
  assert.equal(eligible({ campus: null, other }), false);
  assert.equal(eligible({ campus, other }), true);
  assert.equal(eligible({ campus: "person@edu.uwaterloo.ca", other }), true);
  for (const wrong of [campus, "s@cs.uwaterloo.ca", "a@edu.uwaterloo.ca"]) {
    assert.equal(eligible({ campus, other: wrong }), false);
  }
  for (const wrong of ["a@fakeuwaterloo.ca", "a@uwaterloo.ca.org", "a@uwaterloo.ca.", "a@my.uwaterloo.ca"]) {
    assert.equal(eligible({ campus: wrong, other }), false);
  }
});
test("normalizes mailboxes and forbids excessive verification fields", () => {
  assert.equal(mailbox.parse({ slot: "campus", address: " STUDENT@UWATERLOO.CA " }).address, campus);
  assert.equal(mailbox.safeParse({ slot: "other", address: other, verified: true }).success, false);
});
test("public directory selection excludes private fields", () => {
  assert.deepEqual(Object.keys(publicFields).sort(), ["headline", "linkedin", "name", "organization"]);
  const card = { name: "Member", headline: "", organization: "", linkedin: "" };
  assert.equal(publicCard.safeParse(card).success, true);
  for (const item of [{ userId: "fake" }, { campus }, { name: other }, { linkedin: "javascript:void(0)" }]) {
    assert.equal(publicCard.safeParse({ ...card, ...item }).success, false);
  }
});
const job = { company: "Example", position: "Engineer", location: "Remote", employmentType: "FULL_TIME", applyUrl: "https://example.com/jobs/42" };
test("submission never accepts ownership, approval or unsafe URLs", () => {
  assert.equal(listing.safeParse(job).success, true);
  for (const fields of [{ status: "APPROVED" }, { postedBy: "x" }, { location: "" }, { tags: Array(12).fill("x") },
    { applyUrl: "javascript:alert(0)" }, { applyUrl: "http://example.com" }, { applyUrl: "https://user@example.com" }]) {
    assert.equal(listing.safeParse({ ...job, ...fields }).success, false);
  }
});
test("strip marketing parameters but preserve real job IDs", () => {
  assert.equal(canonicalApplyUrl("https://jobs.example.org/?id=7&ref=waterloo.app"), "https://jobs.example.org/?id=7");
  assert.equal(canonicalApplyUrl("https://jobs.example.org/?id=7&utm_medium=agent&gclid=test"), "https://jobs.example.org/?id=7");
});
test("search bounds, pagination and filters", () => {
  assert.equal(jobQuery.safeParse({ status: "PENDING" }).success, false);
  assert.equal(jobQuery.safeParse({ limit: "51" }).success, false);
  assert.equal(jobQuery.safeParse({ offset: "-1" }).success, false);
  assert.deepEqual(pageOf([1, 2, 3], 2, 4), { results: [1, 2], nextOffset: 6 });
  assert.equal(pageOf([1], 2, 0).nextOffset, null);
});
test("login email stays on Waterloo and ignores supplied links", () => {
  const data = { user: { email: other }, email_data: { email_action_type: "magiclink", token: "12345678", redirect_to: "https://bad.test" } };
  const [msg] = authMessages(data);
  assert.equal(msg.to, other);
  assert.match(msg.text, /12345678/);
  assert.doesNotMatch(msg.text, /bad.test/);
  assert.throws(() => authMessages({ ...data, email_data: { email_action_type: "magiclink" } }));
});
test("secure email change sends each confirmation to its intended recipient", () => {
  const [old, change] = authMessages({ user: { email: other, new_email: campus }, email_data: {
    email_action_type: "email_change", token_hash: "new-hash", token_hash_new: "old-hash",
  }});
  assert.equal(old.to, other);
  assert.match(old.text, /old-hash/);
  assert.equal(change.to, campus);
  assert.match(change.text, /new-hash/);
});
test("hook requires authenticated message and timestamp", () => {
  const hook = new Webhook(Buffer.alloc(32, 1).toString("base64"));
  const time = new Date();
  const headers = { "webhook-id": "test", "webhook-timestamp": String(Math.floor(+time / 1000)), "webhook-signature": hook.sign("test", time, "{}") };
  assert.deepEqual(hook.verify("{}", headers), {});
  assert.throws(() => hook.verify('{"changed":true}', headers));
});
