import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { load, loaded } from "../loadTsx.ts";

// The sign-in form keeps the digits only for a failed check, not a wrong code. Use the installed Auth client:
// a 408 with an empty body and one with JSON arrive as different errors.
const writes: string[] = [];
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

test("a silent code check stops waiting and a late reply cannot set a sign-in cookie", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const started = Promise.withResolvers<AbortSignal | null | undefined>();
  const late = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", (_url: unknown, init?: RequestInit) => {
    started.resolve(init?.signal);
    return late.promise;
  });
  const result = check();
  const signal = await started.promise;
  t.mock.timers.tick(10_000);
  assert.ok(signal?.aborted);
  assert.equal(await result, "failed");
  late.resolve(Response.json({
    access_token: "eyJhbGciOiJIUzI1NiJ9.e30.c2lnbmF0dXJl", token_type: "bearer", expires_in: 3600,
    refresh_token: "q6yqkcsqtbbx", user: { id: "2a756be0-458b-47f4-b472-da14ef1b6c02", email: "student@example.test" },
  }));
  await setImmediate();
  assert.deepEqual(writes, []);
});
