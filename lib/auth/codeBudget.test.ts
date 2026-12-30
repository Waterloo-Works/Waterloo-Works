import { test } from "node:test";
import assert from "node:assert/strict";
import { allocationOf, prefixCodes, publicCodes, returningCodes, verificationEmailsPerDay } from "./codeBudget.ts";
import { requesterOf } from "./requester.ts";

// A single IPv6 allocation can contain 65,536 networks counted separately by the sign-in page.
test("rotating /64s in one /48 cannot claim the whole public burst", () => {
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

// The two provider limits are independent. Include a full burst at the start of a window,
// even if every slot refills before the next provider reset.
test("ordinary and reserved codes together leave room under both provider limits", () => {
  const hour = 3600;
  const site = [publicCodes, returningCodes];
  const maxRequests = (seconds: number) => site.reduce((n, { burst, refillSeconds }) =>
    n + burst + Math.floor(seconds / refillSeconds), 0);
  for (const budget of site) {
    assert.ok(budget.burst > 0 && budget.refillSeconds > 0);
  }
  assert.ok(maxRequests(hour) < 2000, "Supabase Auth emails per hour");
  // A Cloudflare day may overlap two verification budget windows.
  assert.ok(maxRequests(24 * hour) + 2 * verificationEmailsPerDay < 2000, "Cloudflare sends per day");
});
