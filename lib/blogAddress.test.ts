// Intent: an unknown blog address answers Not Found. A failed lookup is asked again
// once, then answers 503, so an outage never passes for a page or for a missing post.
import assert from "node:assert/strict";
import { test } from "node:test";
import { blogAnswer } from "./blogAddress.ts";
import { load, loaded } from "./loadTsx.ts";

// Answers as app/api/blog/[slug]/route.ts does for one public post.
const site = async (url: URL) =>
  new Response(null, { status: url.href === "https://waterloo.app/api/blog/first-co-op" ? 204 : 404 });
const visit = (path: string, method = "GET") => new Request("https://waterloo.app" + path, { method });

test("an address with no public post is unknown, and a post's own address is not", async () => {
  for (const path of ["/blog/nope", "/blog/nope/", "/blog/nope?ref=x"]) assert.equal(await blogAnswer(visit(path), site), "missing", path);
  for (const path of ["/blog/first-co-op", "/blog/first-co-op/"]) assert.equal(await blogAnswer(visit(path), site), null, path);
  assert.equal(await blogAnswer(visit("/blog/nope", "HEAD"), site), "missing");
});

test("other addresses are never looked up", async () => {
  const asked: string[] = [];
  const watch = (url: URL) => { asked.push(url.href); return site(url); };
  for (const path of ["/blog", "/blog/", "/jobs/nope", "/api/blog/nope"]) assert.equal(await blogAnswer(visit(path), watch), null, path);
  assert.deepEqual(asked, []);
});

// An error answer, a call that fails, and one that throws before it returns a promise, as the middleware's can.
const failures: (() => Promise<Response>)[] = [
  async () => new Response(null, { status: 500 }),
  async () => { throw new TypeError("fetch failed"); },
  () => { throw new TypeError("no binding"); },
];

test("one failed lookup is asked again, and the second answer decides", async () => {
  for (const fail of failures) {
    for (const [path, expected] of [["/blog/first-co-op", null], ["/blog/nope", "missing"]] as const) {
      let asked = 0;
      assert.equal(await blogAnswer(visit(path), (url) => (asked++ ? site(url) : fail())), expected, path);
      assert.equal(asked, 2);
    }
  }
});

test("a lookup that fails twice answers 503, which no cache may keep", async () => {
  for (const fail of failures) {
    let asked = 0;
    const answer = await blogAnswer(visit("/blog/first-co-op"), () => { asked++; return fail(); });
    assert.ok(answer instanceof Response);
    assert.equal(answer.status, 503);
    assert.equal(answer.headers.get("Cache-Control"), "no-store");
    assert.equal(asked, 2);
  }
});

test("the middleware sees every blog address, even one that ends like an image, but no image file", () => {
  const { unstable_doesMiddlewareMatch: matches } = load("next/experimental/testing/server");
  // The matcher uses neither file, and the loader cannot follow their own relative imports.
  for (const file of ["@/lib/drafts/guide", "@/utils/supabase/middleware"]) loaded[file] = {};
  const { config } = load("@/middleware");
  for (const url of ["/blog/nope", "/blog/nope/", "/blog/nope.png", "/blog/nope.webp?ref=x"]) assert.equal(matches({ config, url }), true, url);
  for (const url of ["/logo.png", "/blog/covers/first.png"]) assert.equal(matches({ config, url }), false, url);
});
