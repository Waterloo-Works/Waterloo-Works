// Intent: an unknown job, company or resource address answers Not Found, using the blog address check.
// A failed lookup is asked again once, then answers 503, so an outage never passes for a page or a missing address.
import assert from "node:assert/strict";
import { test } from "node:test";
import { listingAnswer } from "./blogAddress.ts";
import { load } from "./loadTsx.ts";

const open = new Set(["/jobs/designer", "/companies/north", "/companies/north/jobs/designer", "/resources/guide", "/resources/tag/maps"]);
const site = async (url: URL) => new Response(null, { status: open.has(url.searchParams.get("path") ?? "") ? 204 : 404 });
const visit = (path: string, method = "GET") => new Request("https://waterloo.app" + path, { method });

test("an address with no public page is unknown, and a page's own address is not", async () => {
  for (const path of ["/jobs/nope", "/jobs/nope/", "/companies/nope", "/companies/north/jobs/nope", "/resources/nope?ref=x", "/resources/category/nope", "/resources/tag/nope"]) {
    assert.equal(await listingAnswer(visit(path), site), "missing", path);
  }
  for (const path of open) assert.equal(await listingAnswer(visit(path), site), null, path);
  assert.equal(await listingAnswer(visit("/resources/nope", "HEAD"), site), "missing");
});

test("other addresses are never looked up", async () => {
  const asked: string[] = [];
  const watch = (url: URL) => { asked.push(url.href); return site(url); };
  for (const path of ["/jobs", "/companies", "/resources", "/companies/north/jobs", "/blog/nope", "/api/public-page"]) {
    assert.equal(await listingAnswer(visit(path), watch), null, path);
  }
  assert.deepEqual(asked, []);
});

test("the lookup is asked for the address, without its query", async () => {
  let asked = "";
  await listingAnswer(visit("/jobs/designer?ref=x"), (url) => { asked = url.pathname + url.search; return site(url); });
  assert.equal(asked, "/api/public-page?path=%2Fjobs%2Fdesigner");
});

const failures: (() => Promise<Response>)[] = [
  async () => new Response(null, { status: 500 }),
  async () => { throw new TypeError("fetch failed"); },
  () => { throw new TypeError("no binding"); },
];

test("one failed lookup is asked again, and the second answer decides", async () => {
  for (const fail of failures) {
    for (const [path, expected] of [["/jobs/designer", null], ["/companies/nope", "missing"]] as const) {
      let asked = 0;
      assert.equal(await listingAnswer(visit(path), (url) => (asked++ ? site(url) : fail())), expected, path);
      assert.equal(asked, 2);
    }
  }
});

test("a lookup that fails twice answers 503, which no cache may keep", async () => {
  for (const fail of failures) {
    let asked = 0;
    const answer = await listingAnswer(visit("/resources/guide"), () => { asked++; return fail(); });
    assert.ok(answer instanceof Response);
    assert.equal(answer.status, 503);
    assert.equal(answer.headers.get("Cache-Control"), "no-store");
    assert.equal(answer.headers.get("Retry-After"), "60");
    assert.match(await answer.text(), /We couldn’t load this page/);
    assert.equal(asked, 2);
  }
});

test("the middleware sees every job, company and resource address, even one that ends like an image", () => {
  const { unstable_doesMiddlewareMatch: matches } = load("next/experimental/testing/server");
  const { config } = load("@/middleware");
  for (const url of ["/jobs/nope.png", "/companies/nope.webp", "/companies/north/jobs/nope.jpg", "/resources/nope.gif", "/resources/tag/nope.gif"]) {
    assert.equal(matches({ config, url }), true, url);
  }
  for (const url of ["/logo.png", "/companies/north/jobs/covers/nope.png"]) assert.equal(matches({ config, url }), false, url);
});
