import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { load, loaded } from "../loadTsx.ts";
import { authCookieName } from "../../utils/supabase/env.ts";
import { visitorAuth } from "../../utils/supabase/visitorAuth.ts";
import { authMessages } from "./mail.ts";

const site = "https://waterloo.app";
const auth = "https://auth.waterloo.app";
const current = "student@example.test";
const email = "invited+student@example.test";
const { NextRequest } = load<typeof import("next/server")>("next/server");
const calls: string[] = [];
let failSave = false;
loaded["@/lib/config"] = { PUBLIC_APP_URL: site };
loaded["@/utils/supabase/visitorAuth"] = { visitorAuth };
loaded["@/utils/supabase/env"] = {
  ...load("@/utils/supabase/env"), readSupabasePublicEnv: () => ({ url: auth, anonKey: "fixture" }),
};
loaded["@/lib/auth/account"] = {
  async saveAccount(user: { email: string }) {
    calls.push("save " + user.email);
    if (failSave) throw new Error("unavailable");
  },
};
const { POST } = load<typeof import("@/app/auth/confirm/accept/route")>("@/app/auth/confirm/accept/route");

test("a legacy Google start stops at login before authorization", () => {
  const { GET } = load<typeof import("@/app/api/auth/google/start/route")>("@/app/api/auth/google/start/route");
  assert.equal(GET().headers.get("location"), site + "/login");
});

const session = (address: string) => ({
  access_token: "fixture-access", refresh_token: "fixture-refresh", token_type: "bearer",
  expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: address, email: address, app_metadata: {}, user_metadata: {} },
});

function setup(t: TestContext) {
  calls.length = 0;
  failSave = false;
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const path = new URL(input).pathname;
    calls.push(path);
    if (path === "/auth/v1/user") return Response.json(session(current).user);
    if (path === "/auth/v1/logout") return Response.json({});
    if (path === "/auth/v1/verify" && JSON.parse(String(init.body)).token_hash === "invite-hash") {
      return Response.json(session(email));
    }
    return Response.json({ message: "Expired" }, { status: 403 });
  });
}

const signedIn = authCookieName(auth) + "=base64-" + Buffer.from(JSON.stringify(session(current))).toString("base64url");

function submit(changes: Record<string, string> = {}, origin: string | null = site, cookie = signedIn) {
  const headers = new Headers({ cookie });
  if (origin) headers.set("origin", origin);
  const body = new URLSearchParams({ type: "invite", token_hash: "invite-hash", current, email, next: "/profile", ...changes });
  return POST(new NextRequest(site + "/auth/confirm/accept", { method: "POST", headers, body }));
}

test("invitation keeps the intended address and one-time value out of GET", () => {
  const [mail] = authMessages({ user: { email }, email_data: { email_action_type: "invite", token_hash: "invite-hash" } });
  const url = new URL(mail.text.split("\n")[0].split(" ").at(-1)!);
  assert.equal(url.origin + url.pathname + url.search, site + "/auth/confirm?type=invite");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.hash.slice(1))), { email, token_hash: "invite-hash" });
});

test("only a same-origin form for the current account can spend the link", async t => {
  setup(t);
  for (const origin of ["https://other.example", null, "null"]) assert.equal((await submit({}, origin)).status, 403);
  assert.deepEqual(calls, []);
  const invalid: Record<string, string>[] = [{ current: "" }, { current: "old@example.test" }, { email: "" }, { type: "unknown" }];
  for (const changes of invalid) {
    const reply = await submit(changes);
    assert.equal(reply.headers.has("set-cookie"), false);
    assert.match(reply.headers.get("location")!, /\/auth\/error/);
  }
  assert.deepEqual(calls, ["/auth/v1/user", "/auth/v1/user"]);
});

test("a hidden session is not a signed-out form, including when the session is split into chunks", async t => {
  setup(t);
  for (const suffix of ["=", ".0=; " + authCookieName(auth) + ".1="]) {
    const reply = await submit({ current: "" }, site, authCookieName(auth) + suffix);
    const location = new URL(reply.headers.get("location")!);
    assert.equal(location.pathname, "/auth/error");
    assert.equal(location.hash, "#retry");
    assert.equal(reply.headers.has("set-cookie"), false);
  }
  assert.deepEqual(calls, []);
  const signedOut = await submit({ current: "" }, site, authCookieName(auth) + "-code-verifier=verifier");
  assert.equal(signedOut.headers.get("location"), site + "/profile");
  assert.deepEqual(calls, ["/auth/v1/verify", "save " + email]);
});

test("an address mismatch, a dead link and a failed save leave the prior cookies alone", async t => {
  setup(t);
  const mismatch = await submit({ email: current });
  assert.equal(mismatch.headers.has("set-cookie"), false);
  assert.deepEqual(calls, ["/auth/v1/user", "/auth/v1/verify", "/auth/v1/logout"]);
  assert.equal((await submit({ token_hash: "expired" })).headers.has("set-cookie"), false);
  failSave = true;
  const failed = await submit();
  assert.equal(failed.headers.has("set-cookie"), false);
  assert.equal(new URL(failed.headers.get("location")!).searchParams.get("error"), "Account setup failed");
  assert.deepEqual(calls.slice(-2), ["save " + email, "/auth/v1/logout"]);
});

test("a verified switch returns the new account cookie only after saving and redirects locally", async t => {
  setup(t);
  for (const [next, expected] of [["/profile", "/profile"], ["//other.example", "/explore"]]) {
    const reply = await submit({ next });
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.get("location"), site + expected);
    const sessionCookie = reply.headers.getSetCookie().find(line => line.startsWith(authCookieName(auth) + "=base64-"));
    assert.ok(sessionCookie);
    const value = sessionCookie.split(";", 1)[0].split("=base64-")[1];
    assert.equal(JSON.parse(Buffer.from(value, "base64url").toString()).user.email, email);
    assert.equal(calls.at(-1), "save " + email);
  }
});
