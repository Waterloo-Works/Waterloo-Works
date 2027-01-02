// Intent: the sitemap lists every public job, company and post at its canonical address, and nothing pending, archived or
// unpublished. Only jobs, posts and resources carry a time, because only they record one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { siteDatabase } from "./siteDatabase.ts";

// Set before the sitemap loads, because it reads the site's address then and a build machine may name another.
process.env.NEXT_PUBLIC_APP_URL = "https://waterloo.app";
const { sitemapEntries } = await import("./sitemap.ts");

let database: Awaited<ReturnType<typeof siteDatabase>>;
let entries: Awaited<ReturnType<typeof sitemapEntries>>;

const job = (id: string, company: string, status: "APPROVED" | "PENDING" | "REJECTED" | "ARCHIVED", updatedAt: string) => ({
  id, company, status, updatedAt: new Date(updatedAt), position: "Mechanical Engineer", contact: "Mecka AI",
  location: "Toronto", postedBy: "poster",
});
const post = (slug: string, published: boolean) => ({
  slug, published, title: "Your first co-op", content: "Start early.", updatedAt: new Date("2026-11-20T15:00:00Z"),
});

before(async () => {
  database = await siteDatabase();
  const { prisma } = database;
  await prisma.user.create({ data: { id: "poster", email: "poster@example.com" } });
  await prisma.company.createMany({ data: [
    { slug: "mecka-ai", name: "Mecka AI", website: "https://mecka.ai", summary: "Robotics data." },
    { slug: "orion-sleep", name: "Orion Sleep", website: "https://orionsleep.com", summary: "Sleep." },
  ] });
  await prisma.job.createMany({ data: [
    job("mecka-older", "Mecka AI", "APPROVED", "2026-12-01T09:00:00Z"),
    job("mecka-variant", " mecka ai ", "APPROVED", "2026-11-30T09:00:00Z"),
    job("mecka-newer", "Mecka AI", "APPROVED", "2026-12-03T09:00:00Z"),
    job("mecka-pending", "Mecka AI", "PENDING", "2026-12-20T09:00:00Z"),
    job("mecka-rejected", "Mecka AI", "REJECTED", "2026-12-20T09:00:00Z"),
    job("mecka-archived", "Mecka AI", "ARCHIVED", "2026-12-20T09:00:00Z"),
    job("no-profile", "Whop", "APPROVED", "2026-12-02T09:00:00Z"),
  ] });
  await prisma.blog.createMany({ data: [post("first-co-op", true), post("unfinished", false)] });
  await prisma.resource.createMany({ data: [
    { slug: "waterlooworks-guide", name: "Guide", url: "https://uwaterloo.ca", description: "Guide", category: "Career", published: true, updatedAt: new Date("2026-10-05T12:00:00Z") },
    { slug: "unchecked", name: "Unchecked", url: "https://example.com", description: "Unchecked", category: "Career", published: false },
  ] });
  entries = await sitemapEntries(prisma);
});
after(() => database.close());

const listed = (path: RegExp) => entries.filter(entry => path.test(entry.url))
  .map(entry => [entry.url, entry.lastModified && new Date(entry.lastModified).toISOString()]);

test("only public jobs are listed, at their canonical address, with their own update time", () => {
  assert.deepEqual(listed(/\/jobs\//), [
    ["https://waterloo.app/companies/mecka-ai/jobs/mecka-newer", "2026-12-03T09:00:00.000Z"],
    ["https://waterloo.app/jobs/no-profile", "2026-12-02T09:00:00.000Z"],
    ["https://waterloo.app/companies/mecka-ai/jobs/mecka-older", "2026-12-01T09:00:00.000Z"],
    ["https://waterloo.app/companies/mecka-ai/jobs/mecka-variant", "2026-11-30T09:00:00.000Z"],
  ]);
});

test("every company is listed, with no update time, whether or not it has open jobs", () => {
  assert.deepEqual(listed(/\/companies\/[^/]+$/), [
    ["https://waterloo.app/companies/mecka-ai", undefined],
    ["https://waterloo.app/companies/orion-sleep", undefined],
  ]);
});

test("only published posts and resources are listed", () => {
  assert.deepEqual(listed(/\/(blog|resources)\//), [
    ["https://waterloo.app/blog/first-co-op", "2026-11-20T15:00:00.000Z"],
    ["https://waterloo.app/resources/category/waterloo", undefined],
    ["https://waterloo.app/resources/waterlooworks-guide", "2026-10-05T12:00:00.000Z"],
  ]);
});

test("fixed pages claim no update time", () => {
  const fixed = listed(/^https:\/\/waterloo\.app(\/[^/]+)?$/);
  assert.ok(fixed.some(([url]) => url === "https://waterloo.app/jobs"));
  assert.deepEqual(fixed.filter(([, date]) => date), []);
});
