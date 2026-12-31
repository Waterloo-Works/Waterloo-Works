import { withoutBrowserAuth } from "./authUrl.ts";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createBrowserClient, createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signOutWithFallback } from "../../lib/auth/sign-out.ts";
import { authCookieName, authCookieOptions } from "./env.ts";
import { keepRefusedSession } from "./refresh.ts";
import { visitorAuth } from "./visitorAuth.ts";

// Source: one visitor must not use up the limits Supabase Auth keeps per address for everyone, and a refused refresh
// must not sign a person out. The replies are Supabase Auth 2.200.0's own.
const url = "https://auth.waterloo.app";
const refused = () => Response.json({ code: "over_request_rate_limit", message: "Request rate limit reached" }, { status: 429, headers: { "x-supabase-api-version": "2024-01-01" } });
const dead = () => Response.json({ code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" }, { status: 400, headers: { "x-supabase-api-version": "2024-01-01" } });
const session = (refresh_token: string, expires_in = 3600) => ({
  access_token: "eyJhbGciOiJIUzI1NiJ9.e30.c2lnbmF0dXJl", token_type: "bearer", expires_in,
  expires_at: Math.floor(Date.now() / 1000) + expires_in, refresh_token,
  user: {
    id: "399584d1-bd1c-401e-889e-3f3da60e0480", aud: "authenticated", role: "authenticated", email: "capture@example.org",
    app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { email_verified: true },
    created_at: "2026-12-29T18:54:29.82555-08:00", updated_at: "2026-12-29T18:54:48.126826-08:00", is_anonymous: false,
  },
});

type Call = { path: string; headers: Headers };

function supabase(t: TestContext, answers: Record<string, () => Response | Promise<Response>> = {}, key?: string) {
  const before = process.env.SUPABASE_SECRET_KEY;
  t.after(() => { if (before === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = before; });
  if (key === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = key;
  const calls: Call[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const at = new URL(input instanceof Request ? input.url : input);
    const grant = at.searchParams.get("grant_type");
    const path = at.pathname + (grant ? " " + grant : "");
    calls.push({ path, headers: new Headers(init?.headers) });
    return answers[path]?.() ?? Response.json({});
  });
  return calls;
}

function cookieJar(saved?: object) {
  const jar = new Map<string, string>();
  if (saved) jar.set(authCookieName(url), "base64-" + Buffer.from(JSON.stringify(saved)).toString("base64url"));
  return {
    jar,
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list: { name: string; value: string }[]) => list.forEach(({ name, value }) => { if (value) jar.set(name, value); else jar.delete(name); }),
    set: (name: string, value: string) => { if (value) jar.set(name, value); else jar.delete(name); },
  };
}

function serverClient(ip: string | null, cookies: Parameters<ReturnType<typeof visitorAuth>["cookies"]>[0]) {
  const visitor = visitorAuth(ip);
  return createServerClient(url, "public-key", { global: { fetch: visitor.fetch }, cookieOptions: authCookieOptions(url), cookies: visitor.cookies(cookies) });
}

function browserClient(cookies: ReturnType<typeof cookieJar>, afterReply?: (reply: Response) => Promise<void>) {
  const events: string[] = [], tryRefresh = keepRefusedSession(authCookieName(url), cookies.getAll);
  const client = createBrowserClient(url, "public-key", {
    isSingleton: false, cookieOptions: authCookieOptions(url), cookies,
    global: { fetch: async (input, init) => { const reply = await tryRefresh(input, init); await afterReply?.(reply); return reply; } },
  });
  client.auth.onAuthStateChange(event => { events.push(event); });
  return { client, events };
}

const names = (call: Call) => ["apikey", "authorization", "sb-forwarded-for"].map(name => call.headers.get(name));
const refresh = "/auth/v1/token refresh_token", exchange = "/auth/v1/token pkce", verify = "/auth/v1/verify";

test("refreshes, Google exchanges and emailed links count under the visitor's address", async t => {
  const calls = supabase(t, { [refresh]: () => Response.json(session("next-refresh")) }, "sb_secret_example");
  await serverClient("2001:db8:85a3:12:abcd::1", cookieJar(session("dzjn5qh3chni", -60))).auth.getSession();
  const jar = cookieJar();
  jar.set(authCookieName(url) + "-code-verifier", "base64-" + Buffer.from('"verifier"').toString("base64url"));
  await serverClient("203.0.113.9", jar).auth.exchangeCodeForSession("2f6b0f0e-code");
  for (const type of ["recovery", "invite", "email_change"] as const) {
    await serverClient("203.0.113.9", cookieJar()).auth.verifyOtp({ type, token_hash: "d20a00cebe2f4c5e9a1b7d3f60e8b2a4c9f1d7e3b5a0c6f8e2d4b1a3" });
  }
  const secret = ["sb_secret_example", "Bearer sb_secret_example"];
  assert.deepEqual(calls.map(c => [c.path, ...names(c)]), [
    [refresh, ...secret, "2001:db8:85a3:12::"],
    [exchange, ...secret, "203.0.113.9"],
    [verify, ...secret, "203.0.113.9"], [verify, ...secret, "203.0.113.9"], [verify, ...secret, "203.0.113.9"],
  ]);
});

// The secret key skips Supabase's captcha on code requests and the access rules on stored data.
test("no other call carries the secret key", async t => {
  const calls = supabase(t, {}, "sb_secret_example");
  const client = serverClient("203.0.113.9", cookieJar(session("dzjn5qh3chni")));
  await client.auth.getUser();
  await client.auth.signInWithOtp({ email: "capture@example.org" });
  await client.auth.signInWithPassword({ email: "capture@example.org", password: "not-a-password" });
  await client.from("Job").select();
  await client.auth.signOut();
  assert.deepEqual(calls.map(c => c.path), ["/auth/v1/user", "/auth/v1/otp", "/auth/v1/token password", "/rest/v1/Job", "/auth/v1/logout"]);
  for (const call of calls) {
    assert.equal(call.headers.get("apikey"), "public-key", call.path);
    assert.doesNotMatch(names(call).join(), /sb_secret_example|203\.0\.113\.9/, call.path);
  }
});

test("without the secret key or a known address, calls go out as they always did", async t => {
  const answers = { [refresh]: () => Response.json(session("next-refresh")) };
  const plain = [refresh, "public-key", "Bearer public-key", null];
  const keyless = supabase(t, answers);
  await serverClient("203.0.113.9", cookieJar(session("dzjn5qh3chni", -60))).auth.getSession();
  assert.deepEqual(keyless.map(c => [c.path, ...names(c)]), [plain]);
  t.mock.restoreAll();
  const nameless = supabase(t, answers, "sb_secret_example");
  await serverClient(null, cookieJar(session("dzjn5qh3chni", -60))).auth.getSession();
  assert.deepEqual(nameless.map(c => [c.path, ...names(c)]), [plain]);
});

test("a refused refresh keeps the saved session, and the next request refreshes it", async t => {
  const answers = { [refresh]: refused };
  supabase(t, answers);
  const cookies = cookieJar(session("dzjn5qh3chni", -60)), saved = [...cookies.jar];
  await serverClient("203.0.113.9", cookies).auth.getUser();
  assert.deepEqual([...cookies.jar], saved);
  answers[refresh] = () => Response.json(session("next-refresh"));
  const { data } = await serverClient("203.0.113.9", cookies).auth.getSession();
  assert.equal(data.session?.refresh_token, "next-refresh");
});

test("a session Supabase no longer knows is still removed", async t => {
  supabase(t, { [refresh]: dead });
  const cookies = cookieJar(session("madeuptoken0", -60));
  await serverClient("203.0.113.9", cookies).auth.getUser();
  assert.equal(cookies.jar.size, 0);
});

test("a person can still sign out while refreshes are refused", async t => {
  supabase(t, { [refresh]: refused });
  t.mock.method(console, "error", () => {});
  const cookies = cookieJar(session("dzjn5qh3chni", -60));
  await signOutWithFallback(serverClient("203.0.113.9", cookies), cookies, authCookieName(url), "local");
  assert.equal(cookies.jar.size, 0);

  const other = cookieJar(session("dzjn5qh3chni", -60)), client = serverClient("203.0.113.9", other);
  await client.auth.getUser();
  assert.equal(other.jar.size, 1);
  await signOutWithFallback(client, other, authCookieName(url), "local");
  assert.equal(other.jar.size, 0);
});

// A supabase-js that stops removing the session on a 429 would make a new sign-in the next write after a refusal.
test("a new session is saved after a refused refresh", async t => {
  supabase(t, { [refresh]: refused });
  const cookies = cookieJar(), visitor = visitorAuth("203.0.113.9");
  await visitor.fetch(`${url}/auth/v1/token?grant_type=refresh_token`, { method: "POST" });
  visitor.cookies(cookies).setAll([{ name: authCookieName(url), value: "base64-new-session", options: {} }]);
  assert.equal(cookies.jar.get(authCookieName(url)), "base64-new-session");
});

// The middleware runs first, then the layout, the page and a server action, each with its own client on the same cookies.
test("a refused refresh goes out once for a whole request, which can still sign the person out", async t => {
  const calls = supabase(t, { [refresh]: refused }), request = cookieJar(session("dzjn5qh3chni", -60));
  const verifier = authCookieName(url) + "-code-verifier", sent: string[] = [];
  request.jar.set(verifier, "base64-InZlcmlmaWVyIg");
  const cookies = { getAll: request.getAll, setAll: (list: { name: string; value: string }[]) => { sent.push(...list.map(c => `${c.name}=${c.value}`)); } };
  await serverClient("203.0.113.9", { ...cookies, hide: list => list.forEach(name => request.jar.set(name, "")) }).auth.getClaims();
  for (let i = 0; i < 2; i++) assert.equal((await serverClient("203.0.113.9", cookies).auth.getUser()).data.user, null);
  assert.deepEqual(calls.map(c => c.path), [refresh]);
  assert.equal(sent.join(), "");
  assert.equal(request.jar.get(verifier), "base64-InZlcmlmaWVyIg");
  await signOutWithFallback(serverClient("203.0.113.9", cookies), { getAll: request.getAll, set: (name, value) => sent.push(`${name}=${value}`) }, authCookieName(url), "local");
  assert.ok(sent.includes(authCookieName(url) + "="));
});

test("the browser tries a refused refresh again instead of signing the person out", async t => {
  const replies = [refused, () => Response.json(session("next-refresh"))];
  supabase(t, { [refresh]: () => replies.shift()!() });
  const { client, events } = browserClient(cookieJar(session("dzjn5qh3chni", -60)));
  const { data } = await client.auth.getSession();
  assert.equal(data.session?.refresh_token, "next-refresh");
  assert.ok(!events.includes("SIGNED_OUT"));
});

// Source: a logout must hold even when Supabase refuses the logout's own refresh, and so must a new sign-in. The tab
// began its refresh before either, and the token it holds is still good.
for (const [moment, tries] of [["before the retry", 1], ["while the retry is answered", 2]] as const) {
  type Change = (request: ReturnType<typeof cookieJar>, tab: SupabaseClient) => Promise<unknown>;
  const tabRefreshing = (t: TestContext, change: Change, atNextWait?: () => Promise<unknown>) => {
    const cookies = cookieJar(session("dzjn5qh3chni", -60));
    // The middleware's refresh was refused as well, so the request that makes the change finds its cookies emptied.
    const request = { ...cookies, getAll: () => cookies.getAll().map(({ name }) => ({ name, value: "" })) };
    const replies = [refused, async () => {
      if (moment === "while the retry is answered") await change(request, tab.client);
      return Response.json(session("next-refresh"));
    }];
    // Google's own token makes this session long enough to be saved in several cookies.
    const otherAccount = () => Response.json({ ...session("other-account"), provider_token: "ya29.".padEnd(2400, "a") });
    const calls = supabase(t, { [refresh]: () => (replies.shift() ?? dead)(), [verify]: otherAccount, [exchange]: otherAccount });
    let waits = 0;
    const tab = browserClient(cookies, async reply => {
      if (reply.status !== 503) return;
      waits++;
      if (waits === 1 && moment === "before the retry") await change(request, tab.client);
      if (waits === 2) await atNextWait?.();
    });
    return { cookies, calls, ...tab };
  };

  test(`a session signed out ${moment} does not come back, and a Google sign-in begun since can finish`, async t => {
    // Looked at here and checked at the end, because supabase-js would take an error thrown here for a network failure.
    const looks: [string, string][][] = [], look = () => looks.push([...cookies.jar]);
    const { cookies, calls, client } = tabRefreshing(t, async (request, tab) => {
      await signOutWithFallback(serverClient("203.0.113.9", request), request, authCookieName(url), "local");
      look();
      await tab.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "https://waterloo.app/auth/callback" } });
      look();
    }, async () => {
      look();
      await serverClient("203.0.113.9", cookies).auth.exchangeCodeForSession("2f6b0f0e-code");
    });
    assert.equal((await client.auth.getSession()).data.session?.refresh_token, "other-account");
    const [loggedOut, begun, waited] = looks;
    assert.deepEqual(loggedOut, []);
    assert.deepEqual(begun.map(([name]) => name), [authCookieName(url) + "-code-verifier"]);
    assert.deepEqual(waited, begun);
    assert.equal(calls.filter(c => c.path === refresh).length, tries);
  });

  test(`an account signed in ${moment} stays signed in`, async t => {
    const { cookies, calls, client, events } = tabRefreshing(t, request => serverClient("203.0.113.9", request).auth.verifyOtp({ type: "invite", token_hash: "d20a00cebe2f4c5e9a1b7d3f60e8b2a4c9f1d7e3b5a0c6f8e2d4b1a3" }));
    assert.equal((await client.auth.getSession()).data.session?.refresh_token, "other-account");
    assert.equal(calls.filter(c => c.path === refresh).length, tries);
    assert.ok(cookies.jar.has(authCookieName(url) + ".1"));
    assert.equal((await serverClient("203.0.113.9", cookies).auth.getSession()).data.session?.refresh_token, "other-account");
    assert.ok(!events.includes("SIGNED_OUT"));
  });
}

test("browser URLs keep the page, message, search and anchors but never session credentials or implicit errors", () => {
  const base = "https://waterloo.app/auth/auth-code-error?error=no_code&next=%2Fjobs%20list";
  for (const suffix of ["&error_description=cancel", "&access_token=x&access_token=y", "#error_description=cancel", "#access_token=x&refresh_token=y", "&%61ccess_token=x#code=x"]) {
    assert.equal(withoutBrowserAuth(base + suffix), base);
  }
  assert.equal(withoutBrowserAuth(base + "&access_token=a#chapter-2"), base + "#chapter-2");
  assert.equal(withoutBrowserAuth(base + "#keep=a%20b&error_description=x&keep=c"), base + "#keep=a%20b&keep=c");
});
