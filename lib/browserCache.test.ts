import assert from "node:assert/strict";
import test from "node:test";
import { cacheResetLifetime, cacheVersion } from "./browserCache.ts";

const now = Date.UTC(2026, 11, 22);
function documentRequest(path: string, headers = {}, method = "GET") {
  return new Request("https://example.org" + path, {
    method, headers: { accept: "text/html,application/xhtml+xml", "sec-fetch-dest": "document", ...headers },
  });
}

test("refresh returning visitors once on a full page load, including old redirect links", () => {
  for (const path of ["/", "/?__wl=20261203&", "/labs", "/job-search?selected=abc", "/companies/orion-sleep"]) {
    const req = documentRequest(path);
    assert.equal(cacheResetLifetime(req, undefined, now), 31 * 86400);
    assert.equal(cacheResetLifetime(req, cacheVersion, now), 0);
    assert.equal(cacheResetLifetime(req, undefined, Date.UTC(2027, 0, 22)), 0);
  }
});

test("leave forms, authentication, API clients, asset requests and prefetches alone", () => {
  for (const path of ["/api/v1/jobs", "/auth/callback", "/_next/static/a.js", "/share/job/a", "/?_rsc=x", "/ph/static/a"]) {
    assert.equal(cacheResetLifetime(documentRequest(path), undefined, now), 0);
  }
  for (const extra of [
    { "sec-fetch-dest": "empty" }, { "sec-fetch-dest": "iframe" }, { accept: "text/markdown" },
    { rsc: "1" }, { "next-router-prefetch": "1" }, { "sec-purpose": "prefetch;prerender" }, { purpose: "prefetch" },
  ]) assert.equal(cacheResetLifetime(documentRequest("/", extra), undefined, now), 0);
  for (const method of ["HEAD", "POST"]) {
    assert.equal(cacheResetLifetime(documentRequest("/", {}, method), undefined, now), 0);
  }
});
