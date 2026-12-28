import { test } from "node:test";
import assert from "node:assert/strict";
import { isWaterlooEmail } from "./waterloo.ts";

// Intent: the sign-in email check tags a Waterloo address and does not decide who may sign in.
// Source: check the address directly (ends in @uwaterloo.ca, case-insensitive, subdomains included).

test("tags uwaterloo.ca and its subdomains, whatever the case or spacing", () => {
  for (const address of [
    "j4smith@uwaterloo.ca", "first.last@uwaterloo.ca", "alex.lee@alumni.uwaterloo.ca",
    "prof@cs.uwaterloo.ca", "old@edu.uwaterloo.ca", " J4Smith@UWaterloo.CA ",
  ]) assert.equal(isWaterlooEmail(address), true, address);
});

test("leaves other and lookalike addresses untagged", () => {
  for (const address of [
    "jordan@example.org", "j4smith@gmail.com", "a@wlu.ca", "a@fakeuwaterloo.ca",
    "a@uwaterloo.ca.example.org", "a@uwaterloo.ca.", "a@.uwaterloo.ca", "uwaterloo.ca@gmail.com",
    "a@uwaterloo.ca@example.org", "@uwaterloo.ca", "", null, undefined,
  ]) assert.equal(isWaterlooEmail(address), false, String(address));
});
