import { test } from "node:test";
import assert from "node:assert/strict";
import { allocationOf, checkedCodes, prefixCodes, publicCodes, publicSlotAllowed, verificationEmailsPerAccountPerDay, verificationEmailsPerDay } from "./codeBudget.ts";
import { requesterOf } from "./requester.ts";
import { appCheckSecret } from "./turnstile.ts";

// A single IPv6 allocation can contain 65,536 networks counted separately by the sign-in page.
test("different /64s in one /48 share a smaller, slower allowance than the site", () => {
  const allocation = (ip: string | null) => allocationOf(requesterOf(ip));
  const first = allocation("2001:db8:7::1");
  assert.equal(first, "2001:db8:7::/48");
  assert.equal(allocation("2001:DB8:0007:ffff::2"), first);
  assert.notEqual(allocation("2001:db8:8::1"), first);
  assert.equal(allocation("::ffff:192.0.2.23"), undefined);
  assert.equal(allocation(null), undefined);
  assert.ok(prefixCodes.burst < publicCodes.burst);
  assert.ok(prefixCodes.refillSeconds > publicCodes.refillSeconds);
});

// The page documents at most 320 requests an hour and 1,700 a day (codeBudget.ts, AGENTS.md). Supabase Auth's
// hourly email limit is at its maximum, so Cloudflare's daily send limit is the provider bound.
// Include a full burst at the start of a window, even if every slot refills before the next reset.
test("ordinary and reserved codes together stay within the page's caps and Cloudflare's daily limit", () => {
  const hour = 3600;
  const site = [publicCodes, checkedCodes];
  const maxRequests = (seconds: number) => site.reduce((n, { burst, refillSeconds }) =>
    n + burst + Math.floor(seconds / refillSeconds), 0);
  for (const budget of site) {
    assert.ok(budget.burst > 0 && budget.refillSeconds > 0);
  }
  assert.ok(maxRequests(hour) <= 320, "page requests per hour");
  assert.ok(maxRequests(24 * hour) <= 1700, "page requests per 24 hours");
  // A Cloudflare day may overlap two verification budget windows.
  assert.ok(maxRequests(24 * hour) + 2 * verificationEmailsPerDay < 2000, "Cloudflare sends per day");
  assert.ok(verificationEmailsPerAccountPerDay < verificationEmailsPerDay);
});

// The campus Wi-Fi allocation shares a /48. Its own cap applies only below half capacity.
test("the last slot in the first half is available even to a full prefix", () => {
  const half = publicCodes.burst / 2 * publicCodes.refillSeconds;
  assert.equal(publicSlotAllowed(half, false), true);
  assert.equal(publicSlotAllowed(half + 1, false), false);
  assert.equal(publicSlotAllowed(half + 1, true), true);
  assert.equal(publicSlotAllowed(undefined, true), false);
});

// The flood-only key must not turn a hidden check into a requirement for ordinary sign-in.
test("only the reserve uses the reserve key, and only with a server key for Auth", () => {
  const reserve = { SUPABASE_SECRET_KEY: "sb_secret_example", TURNSTILE_RESERVE_SECRET_KEY: "widget-secret" };
  assert.equal(appCheckSecret(reserve), undefined);
  assert.equal(appCheckSecret(reserve, "reserve"), "widget-secret");
  assert.equal(appCheckSecret({ ...reserve, SUPABASE_SECRET_KEY: undefined }, "reserve"), undefined);
  assert.equal(appCheckSecret({ ...reserve, TURNSTILE_RESERVE_SECRET_KEY: " " }, "reserve"), undefined);
});
