import { test } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { signInCall } from "./signInCall.ts";

// Source: with the sign-in check left off, one visitor's code requests must not use up a limit everyone shares, and
// switching Supabase's captcha on later must not be skipped unseen. Supabase Auth reads both from the request's headers,
// so these tests read them off the request its client sends. The anon key is the one Supabase publishes for local use.
const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const publishableKey = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const secretKey = "sb_secret_example";

async function codeRequest(...call: Parameters<typeof signInCall>) {
  const { key, headers } = signInCall(...call);
  let sent = new Headers();
  const client = createServerClient("https://auth.waterloo.app", key, {
    cookies: { getAll: () => [], setAll() {} },
    global: { headers, fetch: async (_url, init) => { sent = new Headers(init?.headers); return Response.json({}); } },
  });
  await client.auth.signInWithOtp({ email: "person@example.org" });
  return { apikey: sent.get("apikey"), caller: sent.get("authorization"), visitor: sent.get("sb-forwarded-for") };
}

test("a code request names its visitor and leaves the caller public, so Supabase's captcha still applies", async () => {
  assert.deepEqual(await codeRequest(anonKey, secretKey, "203.0.113.9", "public"),
    { apikey: secretKey, caller: "Bearer " + anonKey, visitor: "203.0.113.9" });
});

test("a code request the app has checked is made as the secret key, since its token is spent", async () => {
  assert.deepEqual(await codeRequest(anonKey, secretKey, "203.0.113.9", "secret"),
    { apikey: secretKey, caller: "Bearer " + secretKey, visitor: "203.0.113.9" });
});

test("a publishable key is not sent beside the secret key, which would make the caller an admin", async () => {
  assert.deepEqual(await codeRequest(publishableKey, secretKey, "203.0.113.9", "public"),
    { apikey: publishableKey, caller: "Bearer " + publishableKey, visitor: null });
});

test("without the secret key a code request goes out with the public key alone", async () => {
  assert.deepEqual(await codeRequest(anonKey, undefined, "203.0.113.9", "public"),
    { apikey: anonKey, caller: "Bearer " + anonKey, visitor: null });
});
