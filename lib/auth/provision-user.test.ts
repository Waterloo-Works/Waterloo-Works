import { test } from "node:test";
import assert from "node:assert/strict";
import { afterLogin, provisionOAuthUser } from "./provision-user.ts";

const user = { id: "test", email: "test@example.test" };
const base = "https://waterloo.app";

test("first login without source goes straight to Explore", async () => {
  const rows: unknown[] = [];
  await provisionOAuthUser(user, async data => { rows.push(data); });
  assert.deepEqual(rows, [{ ...user, fullName: undefined, source: undefined }]);
  assert.equal(afterLogin(base, null).pathname, "/explore");
});

test("preserve display name and source, ignore metadata privilege fields", async () => {
  const meta = { name: "Test", source: "friend", isAdmin: true };
  await provisionOAuthUser({ ...user, user_metadata: meta }, async data => {
    assert.deepEqual(data, { ...user, fullName: "Test", source: "friend" });
  });
});

test("an incomplete identity cannot create a placeholder account", async () => {
  await assert.rejects(provisionOAuthUser({ id: "test" }, async () => {}), /identity/);
});

test("transaction failure reaches callback", async () => {
  await assert.rejects(provisionOAuthUser(user, async () => { throw new Error("denied"); }), /denied/);
});

test("preserve on-site destination and query", () => {
  assert.equal(afterLogin(base, "/job-search?selected=abc").href, base + "/job-search?selected=abc");
});

test("external redirects fail closed", () => {
  for (const value of ["//example.org", "https://example.org", "/\\example.org", "/\t/example.org"]) {
    assert.equal(afterLogin(base, value).href, base + "/explore");
  }
});
