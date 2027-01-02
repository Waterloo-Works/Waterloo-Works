// Server processes share what they see of a job's application page through the job row. A second copy of the reader and
// of the pages and actions that use it stands for another process: its own memory, the same database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test, type TestContext } from "node:test";
import { load, loaded } from "../loadTsx.ts";
import { siteDatabase } from "../siteDatabase.ts";
import { jobSubmission } from "./attachments.ts";
import type { Snapshot } from "./sources.ts";

const day = 86_400_000;
const intern = {
  company: "Revyl", companyUrl: "https://www.revyl.com", position: "GTM Intern", location: "San Francisco, CA, US",
  contact: "Apply on Y Combinator", employmentType: "FULL_TIME",
  contactUrl: "https://www.ycombinator.com/companies/revyl/jobs/d5wDFIK-gtm-intern",
} as const;
const internPage = readFileSync(new URL("fixtures/yc-intern-page.html", import.meta.url), "utf8");
const internText = "We're looking for an gtm intern who is technically strong, learns fast, and wants to help grow the business. " +
  "This isn't a \"shadow someone for 12 weeks\" internship. You'll ship projects, talk to customers and maintain a high level " +
  "of autonomy in the process.";
// A build copy older than a day, so that a first read asks the page instead of showing it.
const built = {
  source: intern.contactUrl, title: intern.position, company: intern.company, body: internText, fetched: "2026-08-15T09:00:00.000Z",
};

let db: Awaited<ReturnType<typeof siteDatabase>>;
let actions: typeof import("../../app/actions/jobs.ts");
let publicPosting: typeof import("../publicListings.ts").publicPosting;
let signedIn: string;
const seed: Snapshot = {};

before(async () => {
  db = await siteDatabase();
  await db.prisma.user.createMany({ data: [
    { id: "poster", email: "hiring@example.org" },
    { id: "reviewer", email: "review@example.org", isAdmin: true },
  ] });
  const getUser = async () => ({ data: { user: { id: signedIn, email: "hiring@example.org" } }, error: null });
  Object.assign(loaded, {
    "@/utils/prisma": { prisma: db.prisma },
    "@/utils/supabase/server": { createClient: async () => ({ auth: { getUser } }) },
    "next/cache": { revalidatePath() {} },
    "server-only": {},
    "@/lib/postings/snapshot.generated.json": seed,
  });
  actions = load<typeof actions>("@/app/actions/jobs");
  ({ publicPosting } = load<typeof import("../publicListings.ts")>("@/lib/publicListings"));
});
after(() => db.close());

const submit = () => db.prisma.job.create({ data: { ...intern, postedBy: "poster" } });
const stored = (id: string) => db.prisma.job.findUniqueOrThrow({ where: { id } });
/** What a student reads on the job page: its title and its description. */
const read = async (page: typeof publicPosting, id: string) => {
  const listing = await page(id);
  return [listing?.job.position, listing?.job.notes ?? null];
};
async function approve(id: string) {
  signedIn = "reviewer";
  assert.ok((await actions.approveJob(id, (await stored(id)).updatedAt.toISOString())).success);
}
/** Change a job through the real update action. The form is filled from the current row unless a revision is given. */
async function edit(id: string, changes: object, act = actions, revision?: Date) {
  signedIn = "poster";
  const current = await stored(id);
  const form = jobSubmission({ ...intern, ...changes, cash: "keep", equity: null, notes: "" }, [],
    { id, revision: (revision ?? current.updatedAt).toISOString(), attachments: [] });
  return act.updateJob(id, form);
}

/** Another server process: a second copy of the reader and of the pages and actions that use it. `stubs` reach only it. */
function otherProcess(stubs: Record<string, object> = {}) {
  const names = ["@/lib/postings/documents", "@/lib/postings/sourceGone", "@/lib/publicListings", "@/app/actions/jobs"];
  const kept = names.map(name => loaded[name]);
  for (const name of names) delete loaded[name];
  Object.assign(loaded, stubs);
  const other = {
    actions: load<typeof actions>("@/app/actions/jobs"),
    page: load<typeof import("../publicListings.ts")>("@/lib/publicListings").publicPosting,
  };
  for (const name of Object.keys(stubs)) delete loaded[name];
  names.forEach((name, i) => { loaded[name] = kept[i]; });
  return other;
}

type Answer = () => Response | Promise<Response>;
/** A stand-in for the one application page every job here links to. It keeps each request it was asked for. */
function board(t: TestContext) {
  const asked: string[] = [];
  let answer: Answer = () => new Response(null, { status: 503 });
  t.mock.method(globalThis, "fetch", async (url: string) => { asked.push(url); return answer(); });
  return { asked, answers(next: Answer) { answer = next; } };
}
const down: Answer = () => new Response(null, { status: 503 });
const gone = (status: number): Answer => () => new Response(null, { status });
const up = (): Answer => () => new Response(internPage, { headers: { "content-type": "text/html; charset=utf-8" } });

test("a page one process found gone is gone for every process, also through a later outage, and leaves the revision alone", async t => {
  const site = board(t);
  const other = otherProcess();
  for (const status of [404, 410]) {
    const { id } = await submit();
    seed[id] = { ...built };
    await approve(id);
    // Through an outage a process that never asked shows the build copy, and nothing is recorded.
    assert.deepEqual(await read(other.page, id), [intern.position, internText]);
    assert.equal((await stored(id)).sourceGoneAt, null);
    // Another process then finds the page gone.
    const revision = (await stored(id)).updatedAt;
    site.answers(gone(status));
    assert.deepEqual(await read(publicPosting, id), [intern.position, null]);
    const recorded = await stored(id);
    // The first process shows no old text through a later outage, without asking for the page.
    site.answers(down);
    const before = site.asked.length;
    assert.deepEqual(await read(other.page, id), [intern.position, null]);
    assert.equal(site.asked.length, before);
    assert.ok(recorded.sourceGoneAt, "the job row records the answer");
    assert.equal(+recorded.updatedAt, +revision, "recording the answer leaves the revision alone");
    assert.equal(recorded.status, "APPROVED");
    // A form opened before the answer was recorded still saves. A save that keeps the page keeps the record.
    assert.equal((await edit(id, { location: "Toronto, ON, CA (remote)" }, actions, revision)).status, 200);
    assert.equal(+(await stored(id)).sourceGoneAt!, +recorded.sourceGoneAt!);
  }
});

test("a title, company or link edit in another process saves no old text", async t => {
  const site = board(t);
  const other = otherProcess();
  for (const [status, change] of [
    [404, { position: "GTM Intern, London" }], [410, { company: "Revyl AI" }],
    [410, { contactUrl: "https://www.ycombinator.com/companies/revyl/jobs/growth-intern" }],
  ] as const) {
    const { id } = await submit();
    seed[id] = { ...built };
    await approve(id);
    // One process finds the page gone.
    site.answers(gone(status));
    assert.deepEqual(await read(publicPosting, id), [intern.position, null]);
    const recorded = await stored(id);
    // Another process changes the job while its own read of the page fails.
    site.answers(down);
    assert.equal((await edit(id, change, other.actions)).status, 200);
    const saved = await stored(id);
    assert.equal(saved.notes, null, "the edit saves no old text");
    assert.ok(recorded.sourceGoneAt, "the job row records the answer");
    assert.equal(saved.sourceGoneAt, null, "a saved title, company or link change clears the record");
    // The approved page shows the change without the old text, in either process.
    await approve(id);
    const shown = ["position" in change ? change.position : intern.position, null];
    assert.deepEqual(await read(other.page, id), shown);
    assert.deepEqual(await read(publicPosting, id), shown);
  }
});

test("a retry in another process of an edit whose upload failed saves no old text", async t => {
  const site = board(t);
  let fail = true;
  const first = otherProcess({ "@/lib/postings/jobStorage": {
    uploadAttachments: async () => { if (!fail) return []; fail = false; throw Error("Upload failed"); },
    cleanUpAttachments: async () => {},
  } });
  const { id } = await submit();
  seed[id] = { ...built };
  await approve(id);
  // The edit's own read finds the page gone. Then its upload fails.
  site.answers(gone(404));
  assert.equal((await edit(id, { position: "GTM Intern, London" }, first.actions)).status, 502);
  const held = await stored(id);
  assert.equal(held.notes, null);
  // The retry lands in another process while the page is down.
  site.answers(down);
  assert.equal((await edit(id, { position: "GTM Intern, London" })).status, 200);
  const saved = await stored(id);
  assert.equal(saved.notes, null, "the retry saves no old text");
  assert.ok(held.sourceGoneAt, "the job row records what the edit read");
  assert.equal(saved.sourceGoneAt, null);
});

/** Runs a step as preview, which shares the production jobs and, like every other job write there, writes none. */
async function onPreview(step: () => Promise<void>) {
  const previous = process.env.NEXT_PUBLIC_IS_PREVIEW;
  process.env.NEXT_PUBLIC_IS_PREVIEW = "1";
  try { await step(); } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_IS_PREVIEW; else process.env.NEXT_PUBLIC_IS_PREVIEW = previous;
  }
}

test("an answer that lands after a title, company or link edit hides no new page", async t => {
  const site = board(t);
  const other = otherProcess();
  for (const change of [
    { position: "GTM Intern, London" }, { company: "Revyl AI" },
    { contactUrl: "https://www.ycombinator.com/companies/revyl/jobs/growth-intern" },
  ] as const) {
    const { id } = await submit();
    seed[id] = { ...built };
    await approve(id);
    // A read in one process holds the old row and waits on a page that will answer Not Found.
    const release = Promise.withResolvers<void>();
    site.answers(() => release.promise.then(() => gone(404)()));
    const before = site.asked.length;
    const waiting = read(publicPosting, id);
    for (let i = 0; site.asked.length === before && i < 400; i++) await new Promise(resolve => setTimeout(resolve, 5));
    // Meanwhile a poster in another process saves the change while the page only answers Not Found.
    site.answers(gone(404));
    assert.equal((await edit(id, change, other.actions)).status, 200);
    release.resolve();
    assert.deepEqual(await waiting, [intern.position, null]);
    assert.equal((await stored(id)).sourceGoneAt, null, `the late answer does not reach a job whose ${Object.keys(change)} changed`);
    // Once approved, the next public read asks for the new page instead of hiding it.
    await approve(id);
    site.answers(down);
    const asked = site.asked.length;
    assert.deepEqual(await read(other.page, id), ["position" in change ? change.position : intern.position, null]);
    assert.equal(site.asked.length, asked + 1);
  }
});

test("preview shows the stored answer but stores none", async t => {
  const site = board(t);
  const other = otherProcess();
  const preview = otherProcess();
  const { id } = await submit();
  seed[id] = { ...built };
  await approve(id);
  // Preview shares the production jobs, and its page views write nothing to them.
  await onPreview(async () => {
    site.answers(gone(404));
    assert.deepEqual(await read(publicPosting, id), [intern.position, null]);
    assert.equal((await stored(id)).sourceGoneAt, null, "preview stores nothing");
  });
  // Production reads the same page and stores the answer.
  site.answers(gone(410));
  assert.deepEqual(await read(other.page, id), [intern.position, null]);
  assert.ok((await stored(id)).sourceGoneAt, "production stores the answer");
  // A preview process that never asked shows the job without the text, without asking.
  await onPreview(async () => {
    site.answers(down);
    const asked = site.asked.length;
    assert.deepEqual(await read(preview.page, id), [intern.position, null]);
    assert.equal(site.asked.length, asked);
  });
});

test("a page that answers again returns for every process, and an older good read does not clear a removal found since", async t => {
  const site = board(t);
  const other = otherProcess();
  const third = otherProcess();
  const { id } = await submit();
  await approve(id);
  const clock = { now: Date.now() };
  t.mock.method(Date, "now", () => clock.now);
  site.answers(gone(404));
  assert.deepEqual(await read(publicPosting, id), [intern.position, null]);
  assert.deepEqual(await read(other.page, id), [intern.position, null]);
  const recorded = (await stored(id)).sourceGoneAt!;
  // Two days later the first process is still waiting on the page when a third finds it gone again.
  clock.now += 2 * day;
  const release = Promise.withResolvers<void>();
  site.answers(() => release.promise.then(() => up()()));
  const before = site.asked.length;
  const waiting = read(publicPosting, id);
  for (let i = 0; site.asked.length === before && i < 400; i++) await new Promise(resolve => setTimeout(resolve, 5));
  site.answers(gone(410));
  assert.deepEqual(await read(third.page, id), [intern.position, null]);
  const newer = (await stored(id)).sourceGoneAt!;
  assert.ok(newer > recorded);
  release.resolve();
  assert.deepEqual(await waiting, [intern.position, internText]);
  assert.equal(+(await stored(id)).sourceGoneAt!, +newer, "an older good read does not clear a removal found since");
  // The next day the page answers again to whichever process asks first. Every other follows, and no record is left.
  clock.now += day;
  site.answers(up());
  assert.deepEqual(await read(third.page, id), [intern.position, internText]);
  assert.equal((await stored(id)).sourceGoneAt, null);
  // A process that had borrowed the answer asks too. One that read the page keeps it through an outage.
  site.answers(down);
  assert.deepEqual(await read(other.page, id), [intern.position, null]);
  assert.deepEqual(await read(publicPosting, id), [intern.position, internText]);
});
