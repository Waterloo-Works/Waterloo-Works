// Intent: an unknown blog address answers Not Found. A failed lookup must not hide a real post.
import assert from "node:assert/strict";
import { test } from "node:test";
import { unknownBlogPost } from "./blogAddress.ts";
import { load, loaded } from "./loadTsx.ts";

// Answers as app/api/blog/[slug]/route.ts does for one public post.
const site = async (url: URL) =>
  new Response(null, { status: url.href === "https://waterloo.app/api/blog/first-co-op" ? 204 : 404 });
const visit = (path: string, method = "GET") => new Request("https://waterloo.app" + path, { method });

test("an address with no public post is unknown, and a post's own address is not", async () => {
  for (const path of ["/blog/nope", "/blog/nope/", "/blog/nope?ref=x"]) assert.equal(await unknownBlogPost(visit(path), site), true, path);
  for (const path of ["/blog/first-co-op", "/blog/first-co-op/"]) assert.equal(await unknownBlogPost(visit(path), site), false, path);
  assert.equal(await unknownBlogPost(visit("/blog/nope", "HEAD"), site), true);
});

test("other addresses are never looked up", async () => {
  const asked: string[] = [];
  const watch = (url: URL) => { asked.push(url.href); return site(url); };
  for (const path of ["/blog", "/blog/", "/jobs/nope", "/api/blog/nope"]) assert.equal(await unknownBlogPost(visit(path), watch), false, path);
  assert.deepEqual(asked, []);
});

test("a lookup that fails leaves the answer to the page", async () => {
  assert.equal(await unknownBlogPost(visit("/blog/first-co-op"), async () => new Response(null, { status: 500 })), false);
  assert.equal(await unknownBlogPost(visit("/blog/first-co-op"), async () => { throw new TypeError("fetch failed"); }), false);
});

test("the middleware sees every blog address, even one that ends like an image, but no image file", () => {
  const { unstable_doesMiddlewareMatch: matches } = load("next/experimental/testing/server");
  // The matcher uses neither file, and the loader cannot follow their own relative imports.
  for (const file of ["@/lib/drafts/guide", "@/utils/supabase/middleware"]) loaded[file] = {};
  const { config } = load("@/middleware");
  for (const url of ["/blog/nope", "/blog/nope/", "/blog/nope.png", "/blog/nope.webp?ref=x"]) assert.equal(matches({ config, url }), true, url);
  for (const url of ["/logo.png", "/blog/covers/first.png"]) assert.equal(matches({ config, url }), false, url);
});
