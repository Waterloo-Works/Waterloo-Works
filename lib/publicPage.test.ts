// Intent: unknown job, company and resource addresses are missing, while a closed job that still has a page is not.
// A database outage rejects the check instead of answering missing.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { publicPageStatus } from "./publicPage.ts";
import { siteDatabase } from "./siteDatabase.ts";

let database: Awaited<ReturnType<typeof siteDatabase>>;

before(async () => {
  database = await siteDatabase();
  const { prisma } = database;
  await prisma.user.create({ data: { id: "poster", email: "poster@example.com" } });
  await prisma.company.createMany({ data: [
    { slug: "north", name: "North", website: "https://north.example", summary: "Campus recruiting." },
    { slug: "south", name: "South", website: "https://south.example", summary: "No open roles." },
  ] });
  await prisma.job.createMany({ data: [
    { id: "designer", company: "North", position: "Product Designer", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED", contactUrl: "https://example.org/designer" },
    { id: "closed", company: "North", position: "Systems Engineer", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED", contactUrl: "https://example.org/closed" },
    { id: "typed-differently", company: " NORTH ", position: "Data Analyst", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED" },
    { id: "same-title", company: "South", position: "Product Designer", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED" },
    { id: "archived", company: "North", position: "Research Intern", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "ARCHIVED", archivedAt: new Date("2026-12-29T08:00:00Z") },
    { id: "pending", company: "North", position: "Writer", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "PENDING" },
    { id: "twin-a", company: "North", position: "Twin Role", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED" },
    { id: "twin-b", company: "North", position: "Twin Role", contact: "Recruiting", location: "Toronto", postedBy: "poster", status: "APPROVED" },
  ] });
  const closed = await prisma.job.findUniqueOrThrow({ where: { id: "closed" }, select: { updatedAt: true, contactUrl: true } });
  await prisma.jobClosure.create({ data: {
    jobId: "closed", listingUpdatedAt: closed.updatedAt, sourceUrl: closed.contactUrl!, reason: "Applications closed", checkedAt: new Date("2026-12-30T08:00:00Z"),
  } });
  await prisma.resource.createMany({ data: [
    { slug: "guide", name: "Career guide", url: "https://example.org", description: "Co-op interviews", category: "Career", published: true },
    { slug: "draft", name: "Draft guide", url: "https://example.org", description: "Not ready", category: "Career", published: false },
  ] });
});
after(() => database.close());

const status = (path: string) => publicPageStatus(path, database.prisma);

test("a public job keeps its direct, company and older title addresses", async () => {
  assert.equal(await status("/jobs/designer"), 204);
  assert.equal(await status("/jobs/designer/"), 204);
  assert.equal(await status("/companies/north/jobs/designer"), 204);
  assert.equal(await status("/jobs/product-designer-north-toronto"), 204);
  assert.equal(await status("/companies/north/jobs/typed-differently"), 204);
});

test("a closed job that still has a page is not missing, and an archived job is", async () => {
  assert.equal(await status("/jobs/closed"), 204);
  assert.equal(await status("/companies/north/jobs/closed"), 204);
  assert.equal(await status("/jobs/archived"), 404);
  assert.equal(await status("/companies/north/jobs/archived"), 404);
});

test("unknown, pending and mismatched addresses are missing", async () => {
  for (const path of ["/jobs/nope", "/jobs/pending", "/companies/nope", "/companies/south/jobs/designer", "/resources/nope", "/resources/draft", "/jobs/%2e%2e", "/companies/%00", "/jobs/%"]) {
    assert.equal(await status(path), 404, path);
  }
  assert.equal(await status("/jobs/%64esigner"), 204);
});

test("a company page stays when it has no open job, and an ambiguous older title does not", async () => {
  assert.equal(await status("/companies/south"), 204);
  assert.equal(await status("/jobs/twin-a"), 204);
  assert.equal(await status("/jobs/twin-role-north-toronto"), 404);
  assert.equal(await status("/resources/guide"), 204);
});

test("a database outage is not a missing page", async () => {
  const stopped = new PrismaClient({ adapter: new PrismaPg({ connectionString: "postgresql://site@127.0.0.1:1/stopped" }) });
  for (const path of ["/jobs/designer", "/companies/north/jobs/designer", "/companies/north", "/resources/guide"]) {
    await assert.rejects(() => publicPageStatus(path, stopped), /ECONNREFUSED|reach database/, path);
  }
  await stopped.$disconnect();
});
