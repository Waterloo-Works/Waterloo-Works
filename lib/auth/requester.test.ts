import { test } from "node:test";
import assert from "node:assert/strict";
import { isIP } from "node:net";
import { requesterAddress, requesterOf } from "./requester.ts";

test("an IPv4 address is its own requester", () => {
  assert.equal(requesterOf("203.0.113.9"), "203.0.113.9");
  assert.notEqual(requesterOf("203.0.113.9"), requesterOf("203.0.113.10"));
});

test("addresses in one IPv6 /64 are one requester", () => {
  const home = requesterOf("2001:db8:85a3:12:abcd::1");
  assert.equal(home, "2001:db8:85a3:12::/64");
  assert.equal(requesterOf("2001:DB8:85A3:0012:ffff:1:2:3"), home);
  assert.equal(requesterOf("2001:db8:85a3:12::"), home);
  assert.notEqual(requesterOf("2001:db8:85a3:13::1"), home);
});

test("a shortened IPv6 address fills its missing groups with zeros", () => {
  assert.equal(requesterOf("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(requesterOf("::1"), "0:0:0:0::/64");
});

test("an IPv4 address written as IPv6 counts as the IPv4 address", () => {
  assert.equal(requesterOf("::ffff:198.51.100.4"), "198.51.100.4");
  assert.notEqual(requesterOf("::ffff:198.51.100.4"), requesterOf("::ffff:198.51.100.5"));
});

test("a request without a connecting address shares one requester", () => {
  assert.equal(requesterOf(null), "unknown");
  assert.equal(requesterOf(""), "unknown");
});

// Supabase Auth ignores a forwarded address it cannot parse and counts the request under the address everyone shares.
test("a requester is forwarded to Supabase Auth as a plain IP address", () => {
  const forwarded = (ip: string) => requesterAddress(requesterOf(ip)) ?? "";
  assert.equal(forwarded("203.0.113.9"), "203.0.113.9");
  assert.equal(forwarded("::ffff:198.51.100.4"), "198.51.100.4");
  assert.equal(forwarded("2001:db8:85a3:12:abcd::1"), "2001:db8:85a3:12::");
  for (const ip of ["2001:db8:85a3:12:abcd::1", "2001:db8::1", "::1", "2001:db8:85a3:12:ffff:1:2:3"]) assert.equal(isIP(forwarded(ip)), 6, ip);
  assert.equal(requesterAddress(requesterOf(null)), undefined);
});
