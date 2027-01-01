// Listing review and discovery audit: reviewers see every tag, public searches use the board's
// place rules, and a company's openings and links agree even when posters type its name differently.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";
import { siteDatabase } from "../siteDatabase.ts";
import { account, ashby, ashbyApi, ashbyUrl, engineer, job, json, pageDown } from "./fixtures/web.ts";

let database: Awaited<ReturnType<typeof siteDatabase>>;
const tags = ["Robotics", "C++", "Python", "Machine learning", "Sensor fusion", "ROS 2", "Remote", "C++"];

before(async () => {
  database = await siteDatabase();
  const { prisma } = database;
  Object.assign(loaded, {
    "@/utils/prisma": { prisma },
    "@/utils/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: "reviewer" } } }) },
    }) },
    "@/app/(shell)/admin/ApprovalButtons": { __esModule: true, default: () => null },
    "@/components/JobAttachmentLinks": { JobAttachmentLinks: () => null },
    "@/components/admin/ClosedJobList": { ClosedJobList: () => null },
    "@/components/PageViewTracker": { PageViewTracker: () => null },
    "@/lib/postings/snapshot.generated.json": {},
    "server-only": {},
  });
  await prisma.user.createMany({ data: [
    { id: "reviewer", email: "reviewer@example.org", isAdmin: true },
    { id: "poster", email: "hiring@example.org" },
  ] });
  await prisma.company.create({ data: {
    slug: "mecka-ai", name: "Mecka AI", website: "https://mecka.ai", summary: "Data for robotics teams.",
  } });
  const role = (id: string, company: string, position: string, location: string, tags: string[] = []) => ({
    id, company, position, location, tags, status: "APPROVED" as const, postedBy: "poster", contact: "Apply now",
  });
  await prisma.job.createMany({ data: [
    role("controls", "mecka ai", "Controls Engineer", "SF, CA"),
    role("hardware", "Mecka AI", "Hardware Engineer", "Toronto", ["Remote"]),
    role("vision", " MECKA AI ", "Computer Vision Engineer", "NYC"),
    role("design", "Orion Sleep", "Product Designer", "New York, NY"),
    role("sales", "Mecka AI Research", "Sales Associate", "San Francisco, CA"),
    role("systems", "Orion Sleep", "Systems Engineer", "WFH"),
    role("mobile", "Orion Sleep", "Mobile Engineer", "Anywhere"),
    { ...role("robotics", "Mecka AI", "Robotics Engineer", "Waterloo", tags), status: "PENDING" },
    { ...role("ops", "Mecka AI", "Operations", "Waterloo"), status: "PENDING",
      cashMin: "45", cashMax: "60", cashCurrency: "CAD", cashPeriod: "HOUR" },
    { ...role("firmware", "Northfield Robotics", "Firmware Intern", "Waterloo"), status: "PENDING", postedBy: "reviewer",
      notes: "## About the role\nBuild low-power sensors.\nUse <your favourite language>.\n- Write firmware\n- Check the ![diagram](/wiring.png)" +
        "\n## Requirements\n- Maintain @types/node\n- Support @scope/tools packages" },
    { ...role("finance", "Mecka AI", "Finance Lead", "Remote"), status: "REJECTED" },
  ] });
});

after(() => database.close());

test("the pending card shows the submitted tags in order, including repeated tags", async () => {
  const { default: admin } = load<typeof import("../../app/(shell)/admin/page.tsx")>("@/app/(shell)/admin/page");
  const html = renderToStaticMarkup(await admin());
  const words = html.split(/<[^>]+>/);
  assert.deepEqual(words.filter(word => tags.includes(word)), tags);
  assert.equal(html.match(/aria-label="Tags"/g)?.length, 1);
});

test("the pending card gives the company, place, type and pay, and names only the contact", async () => {
  const { default: admin } = load<typeof import("../../app/(shell)/admin/page.tsx")>("@/app/(shell)/admin/page");
  const words = renderToStaticMarkup(await admin()).split(/<[^>]+>/).filter(word => word.trim());
  const card = words.slice(words.indexOf("Operations"));
  assert.deepEqual(card.slice(0, card.findIndex(word => word.startsWith("Submitted"))),
    ["Operations", "Mecka AI", "Waterloo", "Full-Time", "CAD 45–60/hour", "Contact Name", "Apply now"]);
});

for (const [page, heading] of [["admin", "h4"], ["my-jobs", "h3"]]) {
  test(`${page} shows the listing's heading, paragraphs and bullets without loading submitted images`, async () => {
    const { default: render } = load<{ default: () => Promise<ReactElement> }>(`@/app/(shell)/${page}/page`);
    const html = renderToStaticMarkup(await render());
    assert.match(html, new RegExp(`<${heading}[^>]*>About the role</${heading}>`));
    assert.match(html, /<p>Build low-power sensors\.<\/p>\s*<p>Use &lt;your favourite language&gt;\.<\/p>/);
    assert.match(html, /<ul>\s*<li>Write firmware<\/li>\s*<li>Check the diagram<\/li>\s*<\/ul>/);
    assert.match(html, /<ul>\s*<li>Maintain @types\/node<\/li>\s*<li>Support @scope\/tools packages<\/li>\s*<\/ul>/);
    assert.doesNotMatch(html, /wiring\.png|## About the role|- Write firmware/);
  });
}

test("public place filters find tagged remote roles, other remote wording and both city spellings", async () => {
  const { searchPostings } = load<typeof import("./catalog.ts")>("@/lib/postings/catalog");
  const find = async (location: string) => (await searchPostings({ location, limit: 10, offset: 0 })).map(j => j.id).sort();
  assert.deepEqual(await find("Remote"), ["hardware", "mobile", "systems"]);
  for (const place of ["San Francisco", "SF"]) assert.deepEqual(await find(place), ["controls", "sales"]);
  for (const place of ["New York", "NYC"]) assert.deepEqual(await find(place), ["design", "vision"]);
});

test("the company count sums approved name variants without including a longer name", async () => {
  const { default: companies } = load<typeof import("../../app/(shell)/companies/page.tsx")>("@/app/(shell)/companies/page");
  assert.match(renderToStaticMarkup(await companies()), /3 openings/);
});

test("company links and related jobs resolve the same openings without accepting an unrelated slug", async () => {
  const { companyListing, publicPosting } = load<typeof import("../publicListings.ts")>("@/lib/publicListings");
  const profile = await companyListing("mecka-ai");
  assert.deepEqual(profile?.jobs.map(j => j.id).sort(), ["controls", "hardware", "vision"]);
  const listing = await publicPosting("controls", "mecka-ai");
  assert.equal(listing?.team?.name, "Mecka AI");
  assert.deepEqual(listing?.related.map(j => j.id).sort(), ["hardware", "vision"]);
  assert.equal(await publicPosting("design", "mecka-ai"), null);
});

test("Ashby imports all stated locations and never infers Remote from the hybrid flag", async () => {
  const location = async (id: string) => (await job(ashbyUrl(id), {
    [ashbyApi]: json(ashby), [ashbyUrl(id)]: pageDown,
  })).job.location;
  assert.equal(await location(engineer), "New York, NY (HQ); Remote (Canada); Remote (US); Miami, FL");
  assert.equal(await location(account), "San Francisco, CA");
});

test("Ashby keeps the first place when later places would empty the field, and does not repeat a place", async () => {
  const board = structuredClone(ashby);
  const row = board.jobs.find((item: { id: string }) => item.id === engineer);
  row.location = "London";
  row.secondaryLocations = [{ location: "London" }, { location: "Berlin" }];
  const read = () => job(ashbyUrl(engineer), { [ashbyApi]: json(board), [ashbyUrl(engineer)]: pageDown });
  assert.equal((await read()).job.location, "London; Berlin");
  const cities = Array.from({ length: 40 }, (_, i) => `Springfield ${String(i).padStart(2, "0")}, MA`);
  row.secondaryLocations = cities.map(location => ({ location }));
  const joined = (await read()).job.location ?? "";
  assert.equal(joined.startsWith("London"), true);
  assert.ok(joined.length <= 300, `${joined.length} characters`);
  assert.equal(joined.includes(cities.at(-1)!), false);
});
