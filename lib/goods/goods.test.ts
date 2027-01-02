// Intent: the sitemap and every list show only published goods, a tag gets its page at three of them, and preview alone
// also shows the first batch before it is published. A place no sponsor has bought draws nothing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { after, before, beforeEach, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";
import { siteDatabase } from "../siteDatabase.ts";
import firstBatch from "./firstBatch.json" with { type: "json" };

// Set before the sitemap loads, because it reads the site's address then and a build machine may name another.
process.env.NEXT_PUBLIC_APP_URL = "https://waterloo.app";
const { sitemapEntries } = await import("../sitemap.ts");
const { publicPageStatus } = await import("../publicPage.ts");

let database: Awaited<ReturnType<typeof siteDatabase>>;
before(async () => {
  database = await siteDatabase();
  loaded["@/utils/prisma"] = { prisma: database.prisma };
  // Node cannot load the icons.
  loaded["lucide-react"] = { ArrowUpRight: () => null };
});
after(() => database.close());
beforeEach(async () => {
  delete process.env.NEXT_PUBLIC_IS_PREVIEW;
  await database.prisma.resource.deleteMany();
});

const good = (slug: string, tags: string[], published = true, category = "tools", rank: number | null = null) => ({
  slug, tags, published, category, rank, name: `The ${slug}`, url: "https://example.org/", description: `What ${slug} does.`,
});
const add = (...goods: ReturnType<typeof good>[]) => database.prisma.resource.createMany({ data: goods });
const addFirstBatch = () =>
  database.prisma.$executeRawUnsafe(execFileSync(process.execPath, ["scripts/printFirstBatch.ts"], { encoding: "utf8" }));

const addresses = async () => (await sitemapEntries(database.prisma)).map(({ url }) => new URL(url).pathname)
  .filter(path => path.startsWith("/resources/"));
const page = async (file: string, params?: object) =>
  renderToStaticMarkup(await load(`@/app/(shell)/resources/${file}page`).default({ params: Promise.resolve(params) }));
const index = () => page("");
const category = (name: string) => page("category/[name]/", { name });
const tag = (name: string) => page("tag/[name]/", { name });
const goodPage = (slug: string) => page("[slug]/", { slug });
const goodsIn = (html: string) => [...html.matchAll(/href="\/resources\/([^"/]+)"/g)].map(([, slug]) => slug);
const data = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);

test("the sitemap and every list hold only published goods, the judge's order first", async () => {
  await add(good("maps", ["a", "x"], true, "tools", 2), good("atlas", ["a"]), good("compass", ["a"], true, "tools", 1),
    good("draft", ["a", "x"], false), good("unseen", ["x"], false, "courses"), good("submit", ["a"]));
  assert.deepEqual((await addresses()).sort(), [
    "/resources/atlas", "/resources/category/tools", "/resources/category/waterloo", "/resources/compass", "/resources/maps", "/resources/tag/a",
  ]);
  for (const html of [await index(), await category("tools"), await tag("a")]) {
    assert.deepEqual(goodsIn(html), ["compass", "maps", "atlas"]);
    assert.deepEqual(data(html).itemListElement.map((item: { url: string }) => item.url),
      ["compass", "maps", "atlas"].map(slug => "https://waterloo.app/resources/" + slug));
  }
  for (const path of ["draft", "submit", "category", "category/courses", "category/nope", "tag/x", "tag/a/more"]) {
    assert.equal(await publicPageStatus("/resources/" + path, database.prisma), 404, path);
  }
});

test("a tag gets its page, its link and its sitemap line at three goods", async () => {
  await add(good("one", ["maps"]), good("two", ["maps"]), good("hidden", ["maps"], false));
  assert.equal(await publicPageStatus("/resources/tag/maps", database.prisma), 404);
  assert.doesNotMatch(await goodPage("one"), /\/resources\/tag\//);
  assert.ok(!(await addresses()).includes("/resources/tag/maps"));

  await add(good("three", ["maps"]));
  assert.equal(await publicPageStatus("/resources/tag/maps", database.prisma), 204);
  assert.match(await goodPage("one"), /<a [^>]*href="\/resources\/tag\/maps"[^>]*>maps<\/a>/);
  assert.ok((await addresses()).includes("/resources/tag/maps"));
});

test("only preview shows the first batch before it is published", async () => {
  await addFirstBatch();
  await addFirstBatch();
  await add(good("stranger", ["maps"], false));
  assert.equal(await database.prisma.resource.count({ where: { published: false } }), firstBatch.length + 1);
  assert.deepEqual(goodsIn(await index()), []);
  assert.deepEqual(await addresses(), ["/resources/category/waterloo"]);

  process.env.NEXT_PUBLIC_IS_PREVIEW = "1";
  assert.deepEqual(goodsIn(await index()).sort(), firstBatch.map(({ slug }) => slug).sort());
  assert.equal(await publicPageStatus("/resources/stranger", database.prisma), 404);
});

test("the university's links stay when the goods cannot be read", async () => {
  const site = loaded["@/utils/prisma"] as { prisma: object };
  const away = () => Promise.reject(new Error("The database is away"));
  const unconnected = () => { throw new Error("The site has no database connection"); };
  try {
    for (const findMany of [away, unconnected]) {
      site.prisma = { resource: { findMany } };
      const html = await index();
      for (const { url } of load("@/app/(shell)/resources/university-links.json")) assert.ok(html.includes(`href="${url}"`), url);
      assert.match(html, /role="alert"/);
    }
  } finally {
    site.prisma = database.prisma;
  }
  assert.doesNotMatch(await index(), /role="alert"/);
});

test("a name cannot end the structured data early", async () => {
  await add({ ...good("tricky", []), name: "</script><b>Free</b>" });
  const [trail, item] = data(await goodPage("tricky"))["@graph"];
  assert.equal(item.name, "</script><b>Free</b>");
  assert.deepEqual(trail.itemListElement.map(({ item }: { item: string }) => item),
    ["resources", "resources/category/tools", "resources/tricky"].map(path => "https://waterloo.app/" + path));
});

test("a place no sponsor has bought draws nothing, and a sold one is marked", async () => {
  await add(...["a", "b", "c", "d", "e", "f", "g"].map(slug => good(slug, [])));
  const places = async () => [await index(), await category("tools"), await goodPage("a")];
  const empty = await places();
  for (const html of empty) assert.doesNotMatch(html, /Sponsored|<li><\/li>|<aside/);

  const { sponsors } = load("@/lib/goods/sponsors");
  const sold = { name: "Acme", description: "Makes anvils.", url: "https://acme.example/" };
  sponsors.push({ placement: "index", ...sold }, { placement: "good", ...sold });
  try {
    for (const html of await places()) {
      assert.equal(html.match(/rel="sponsored nofollow noopener"/g)?.length, 1);
    }
    const list = await category("tools");
    const [sixth, place, seventh] = ['href="/resources/f"', "Acme", 'href="/resources/g"'].map(part => list.indexOf(part));
    assert.ok(0 < sixth && sixth < place && place < seventh);
  } finally {
    sponsors.length = 0;
  }
});
