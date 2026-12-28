import { test } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { authCookieName, authCookieOptions } from "../../utils/supabase/env.ts";
import { signOutWithFallback } from "./sign-out.ts";

// Intent: after a failed account save, the visitor ends up signed out even when Supabase's
// logout call fails, which auth-js answers by keeping the stored session.

type Cookie = { name: string; value: string; options: { maxAge?: number; path?: string } };

function cookieJar() {
  const cookies = new Map<string, Cookie>();
  return {
    cookies,
    getAll: () => [...cookies.values()].map(({ name, value }) => ({ name, value })),
    set: (name: string, value: string, options: Cookie["options"]) => { cookies.set(name, { name, value, options }); },
  };
}

// Shapes of Supabase Auth's /verify answer and of its 500 answer.
const user = {
  id: "2a756be0-458b-47f4-b472-da14ef1b6c02", aud: "authenticated", role: "authenticated",
  email: "new-person@example.test", email_confirmed_at: "2026-12-24T00:24:35Z",
  app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {},
  created_at: "2026-12-24T00:24:35Z", updated_at: "2026-12-24T00:24:35Z",
};
const unexpectedFailure = { code: 500, error_code: "unexpected_failure", msg: "Unexpected failure, please check server logs for more information" };

function supabaseAuth(logout: (url: URL) => Response): typeof fetch {
  return async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === "/auth/v1/verify") {
      const session = {
        access_token: "eyJhbGciOiJIUzI1NiJ9.e30.c2lnbmF0dXJl", token_type: "bearer", expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "q6yqkcsqtbbx", user,
      };
      return Response.json(session);
    }
    if (url.pathname === "/auth/v1/logout") return logout(url);
    throw new Error(`unexpected Supabase Auth call ${url.pathname}`);
  };
}

async function signedInClient(url: string, logout: (url: URL) => Response) {
  const jar = cookieJar();
  const newRequest = () => createServerClient(url, "anon-key", {
    cookieOptions: authCookieOptions(url),
    cookies: { getAll: jar.getAll, setAll: list => list.forEach(c => jar.set(c.name, c.value, c.options)) },
    global: { fetch: supabaseAuth(logout) },
  });
  const client = newRequest();
  const { error } = await client.auth.verifyOtp({ type: "invite", token_hash: "d20a00cebe2f4c5e9a1b7d3f60e8b2a4c9f1d7e3b5a0c6f8e2d4b1a3" });
  assert.equal(error, null);
  const session = [...jar.cookies.values()].filter(c => c.value);
  assert.ok(session.length > 0, "verifyOtp wrote no session cookie");
  return { client, jar, session, newRequest };
}

for (const url of ["https://auth.waterloo.app", "https://ticqpegxanrszrgpgend.supabase.co"]) {
  for (const [failure, logout] of [
    ["HTTP 500", () => Response.json(unexpectedFailure, { status: 500 })],
    ["a network error", () => { throw new TypeError("fetch failed"); }],
  ] as const) {
    test(`logout failing with ${failure} still expires the session cookies (${url})`, async () => {
      const { client, jar, session } = await signedInClient(url, logout);
      await signOutWithFallback(client, jar, authCookieName(url), "local");
      for (const { name, options } of session) {
        assert.deepEqual(jar.cookies.get(name), { name, value: "", options: { path: options.path, maxAge: 0 } });
      }
    });
  }
}

// Menu logout runs on a later request than sign-in, with the session only in the incoming cookies.
for (const scope of ["local", "global"] as const) {
  test(`${scope} logout attempts revocation and clears an existing session on failure`, async () => {
    const url = "https://auth.waterloo.app";
    const scopes: (string | null)[] = [];
    const { jar, session, newRequest } = await signedInClient(url, request => {
      scopes.push(request.searchParams.get("scope"));
      return Response.json(unexpectedFailure, { status: 500 });
    });
    await signOutWithFallback(newRequest(), jar, authCookieName(url), scope);
    assert.deepEqual(scopes, [scope]);
    for (const { name } of session) assert.equal(jar.cookies.get(name)?.options.maxAge, 0);
  });
}
