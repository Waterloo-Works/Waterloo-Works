import assert from "node:assert/strict";
import { test } from "node:test";
import { load, loaded } from "../loadTsx.ts";

// The sign-in form keeps the digits only for a failed check, not a wrong code. Use the installed Auth client:
// a 408 with an empty body and one with JSON arrive as different errors.
const site = "https://waterloo.app";
const writes: string[] = [];
loaded["@/lib/config"] = { PUBLIC_APP_URL: site };
loaded["server-only"] = {};
loaded["@/utils/prisma"] = {};
loaded["next/headers"] = {
  headers: () => new Headers(),
  cookies: () => ({ getAll: () => [], set: (name: string) => writes.push(name) }),
};
loaded["@/utils/supabase/env"] = {
  ...load<typeof import("../../utils/supabase/env.ts")>("@/utils/supabase/env"),
  readSupabasePublicEnv: () => ({ url: "https://auth.example.test", anonKey: "public-key" }),
};
const { verifyLoginCode } = load<typeof import("../../app/actions/email-login.ts")>("@/app/actions/email-login");
const check = () => verifyLoginCode("student@example.test", "48213977");

test("the sign-in page can retry a 408 with or without a response body", async t => {
  const reply = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 408 }));
  assert.equal(await check(), "failed");
  reply.mock.mockImplementation(async () => Response.json({ message: "Request Timeout" }, { status: 408 }));
  assert.equal(await check(), "failed");
});

test("a silent code check cancels the verification request without writing a session", async t => {
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    assert.equal(ms, 10_000);
    return deadline.signal;
  });
  t.mock.method(console, "error", () => {});
  const started = Promise.withResolvers<AbortSignal | null | undefined>();
  t.mock.method(globalThis, "fetch", (_url: unknown, init?: RequestInit) => {
    const signal = init?.signal;
    started.resolve(signal);
    return new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));
  });
  const result = check();
  const signal = await started.promise;
  assert.equal(signal, deadline.signal);
  deadline.abort();
  assert.equal(await result, "failed");
  assert.deepEqual(writes, []);
});

// The cancellable check must keep the origin restriction the server action enforced.
test("only a same-origin JSON request can submit a sign-in code", async t => {
  const { POST } = load<typeof import("../../app/auth/verify-code/route.ts")>("@/app/auth/verify-code/route");
  const auth = t.mock.method(globalThis, "fetch", async () => Response.json({
    code: "otp_expired", message: "Token has expired or is invalid",
  }, { status: 403 }));
  const body = JSON.stringify({ email: "student@example.test", code: "48213977" });
  const submit = (origin?: string, content = body, type = "application/json") => POST(new Request(site + "/auth/verify-code", {
    method: "POST", headers: { "Content-Type": type, ...(origin && { origin }) }, body: content,
  }));
  for (const origin of [undefined, "null", "https://other.example"]) assert.equal((await submit(origin)).status, 403);
  assert.equal((await submit(site, body, "text/plain")).status, 415);
  assert.equal((await submit(site, "{}")).status, 400);
  assert.equal((await submit(site, body.padEnd(5000))).status, 400);
  assert.equal(auth.mock.callCount(), 0);
  const refusal = await submit(site);
  assert.equal(auth.mock.callCount(), 1);
  assert.equal(refusal.status, 204);
  assert.equal(refusal.headers.get("X-Sign-In-Result"), "wrong");
});
