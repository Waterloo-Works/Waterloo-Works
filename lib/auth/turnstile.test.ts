import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { appCheckSecret, tokenPasses } from "./turnstile.ts";

// Source: a stranger's sign-in code requests must not use up a limit everyone shares, so an app holding both
// secrets refuses a request without a solved check itself. The replies are siteverify's own, read with Cloudflare's
// test secrets.
const accepted = '{"challenge_ts":"2026-12-29T18:22:21.241Z","error-codes":[],"hostname":"example.com","metadata":{"result_with_testing_key":true},"success":true}';
const refused = '{"error-codes":["invalid-input-response"],"success":false,"messages":[],"metadata":{"result_with_testing_key":true}}';
const spent = '{"error-codes":["timeout-or-duplicate"],"success":false,"messages":[],"metadata":{"result_with_testing_key":true}}';
const wrongSecret = '{"error-codes":["invalid-input-secret"],"success":false,"messages":[]}';

function siteverify(t: TestContext, answer: () => Promise<Response>) {
  const log = t.mock.method(console, "error", () => {});
  const call = t.mock.method(globalThis, "fetch", answer);
  return { call, log };
}

test("only a token Cloudflare accepts passes", async t => {
  const { call } = siteverify(t, async () => new Response(accepted));
  assert.equal(await tokenPasses("widget-secret", "token-from-page"), true);
  const [url, init] = call.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(String(init.body), "secret=widget-secret&response=token-from-page");

  for (const reply of [refused, spent]) {
    call.mock.mockImplementation(async () => new Response(reply));
    assert.equal(await tokenPasses("widget-secret", "token-from-page"), false);
  }
});

test("a request without a token is refused without asking Cloudflare", async t => {
  const { call } = siteverify(t, async () => new Response(accepted));
  assert.equal(await tokenPasses("widget-secret", undefined), false);
  assert.equal(await tokenPasses("widget-secret", ""), false);
  assert.equal(call.mock.callCount(), 0);
});

test("no clear answer from Cloudflare refuses the token", async t => {
  const { call } = siteverify(t, async () => { throw new TypeError("fetch failed"); });
  assert.equal(await tokenPasses("widget-secret", "token-from-page"), false);
  call.mock.mockImplementation(async () => new Response("<html>502 Bad Gateway</html>", { status: 502 }));
  assert.equal(await tokenPasses("widget-secret", "token-from-page"), false);
});

test("a wrong widget secret is logged, since it refuses everyone", async t => {
  const { log } = siteverify(t, async () => new Response(wrongSecret, { status: 400 }));
  assert.equal(await tokenPasses("old-widget-secret", "token-from-page"), false);
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(String(log.mock.calls[0].arguments), /old-widget-secret/);
});

// With both keys the app checks the token and then calls as the secret key, so Supabase Auth skips its own check
// (signInCall.ts). A check without the Supabase key would spend the token before a call as the public key, which
// would refuse everyone once Supabase's captcha is on.
test("the app checks tokens only when it also holds the Supabase secret key", () => {
  const both = { SUPABASE_SECRET_KEY: "sb_secret_example", TURNSTILE_SECRET_KEY: "widget-secret" };
  assert.equal(appCheckSecret(both), "widget-secret");
  assert.equal(appCheckSecret({ ...both, SUPABASE_SECRET_KEY: undefined }), undefined);
  assert.equal(appCheckSecret({ ...both, SUPABASE_SECRET_KEY: " " }), undefined);
  assert.equal(appCheckSecret({ ...both, TURNSTILE_SECRET_KEY: undefined }), undefined);
  assert.equal(appCheckSecret({}), undefined);
});
