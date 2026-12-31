import assert from "node:assert/strict";
import { test } from "node:test";
import type { Get } from "../postings/publicFetch.ts";
import { checkClosure, type ClosureTarget } from "./closureCheck.ts";
import {
  ashby, electronics, itManager, jobsDatabase, listedJob, mechanical, openPage, shell,
} from "./closureFixtures.ts";
import { archiveReviewed, dismissReviewed, listingVersion, refuseReview } from "./closureReview.ts";
import { runClosureCheck, runLimits } from "./closureRun.ts";
import { activeClosures } from "./closureStore.ts";

const at = (value: string) => () => Date.parse(value);
const day = (date: string, get: Get, limits = runLimits) => ({ date, get, limits, clock: at(date + "T10:17:00.000Z") });
const fresh = (get: Get) => (target: ClosureTarget) => checkClosure(target, { get });

async function mecka() {
  const database = await jobsDatabase();
  await database.addJob("it", itManager, "APPROVED", "IT Manager");
  await database.addJob("electronics", electronics, "APPROVED", "Electronics Engineer");
  await database.addJob("mechanical", mechanical, "APPROVED", "Mechanical Engineer");
  return database;
}

test("a daily run flags the two closed Mecka AI roles and changes no job", async () => {
  const { query, jobs, addJob } = await mecka();
  await addJob("pending", itManager, "PENDING");
  await addJob("rejected", itManager, "REJECTED");
  await addJob("elsewhere", "https://jobs.lever.co/mecka/20c9c82d-6e5b-48bd-9883-4c14338bddbf");
  await addJob("no-link", null);
  const before = await jobs();
  assert.deepEqual(await runClosureCheck({ query, ...day("2026-12-30", ashby().get) }),
    { ran: true, counts: { open: 1, closed: 2, uncertain: 0 } });
  assert.deepEqual(await activeClosures(query), [
    { jobId: "electronics", sourceUrl: electronics, revision: "2026-12-29T17:00:00.123Z", reason: "Page and board entry gone",
      checkedAt: "2026-12-30T10:17:00.000Z", position: "Electronics Engineer", company: "Mecka AI" },
    { jobId: "it", sourceUrl: itManager, revision: "2026-12-29T17:00:00.123Z", reason: "Page and board entry gone",
      checkedAt: "2026-12-30T10:17:00.000Z", position: "IT Manager", company: "Mecka AI" },
  ]);
  assert.deepEqual(await jobs(), before);
});

test("a later run repeats no flag, keeps one through an outage and clears it when the job opens", async () => {
  const { query, flags } = await mecka();
  await runClosureCheck({ query, ...day("2026-12-30", ashby().get) });
  await runClosureCheck({ query, ...day("2026-12-31", ashby().get) });
  assert.deepEqual((await flags()).map(flag => [flag.jobId, flag.checkedAt.toISOString().slice(0, 10)]),
    [["electronics", "2026-12-31"], ["it", "2026-12-31"]]);

  const outage: Get = async () => { throw new TypeError("fetch failed"); };
  const seen = await flags();
  assert.deepEqual(await runClosureCheck({ query, ...day("2027-01-01", outage) }),
    { ran: true, counts: { open: 0, closed: 0, uncertain: 3 } });
  assert.deepEqual(await flags(), seen);

  const recovered = ashby({ [itManager + "/application"]: () => openPage(itManager) });
  await runClosureCheck({ query, ...day("2027-01-02", recovered.get) });
  assert.deepEqual((await activeClosures(query)).map(flag => flag.jobId), ["electronics"]);
});

test("a dismissed listing stays quiet until it changes", async () => {
  const { query, db, jobs } = await mecka();
  await runClosureCheck({ query, ...day("2026-12-30", ashby().get) });
  const flag = (await activeClosures(query)).find(row => row.jobId === "it")!;
  const before = await jobs();
  assert.deepEqual(await dismissReviewed(query, flag), { success: true });
  assert.deepEqual(await jobs(), before);
  await runClosureCheck({ query, ...day("2026-12-31", ashby().get) });
  assert.deepEqual((await activeClosures(query)).map(row => row.jobId), ["electronics"]);

  await db.query(`UPDATE public."Job" SET "updatedAt" = '2027-01-01 00:00:00.000' WHERE id = 'it'`);
  await runClosureCheck({ query, ...day("2027-01-01", ashby().get) });
  assert.deepEqual((await activeClosures(query)).map(row => row.jobId).sort(), ["electronics", "it"]);
});

test("an edit or a new link retires the flag and refuses the old buttons", async () => {
  for (const change of [`"updatedAt" = "updatedAt" + interval '1 millisecond'`, `"contactUrl" = '${mechanical}'`]) {
    const { query, db, jobs } = await mecka();
    const { get, requests } = ashby();
    await runClosureCheck({ query, ...day("2026-12-30", get) });
    const flag = (await activeClosures(query)).find(row => row.jobId === "it")!;
    await db.query(`UPDATE public."Job" SET ${change} WHERE id = 'it'`);
    const before = await jobs(), sent = requests.length;
    assert.deepEqual((await activeClosures(query)).map(row => row.jobId), ["electronics"]);
    const refused = { success: false, error: "This listing changed. Reload it." };
    assert.deepEqual(await archiveReviewed(query, flag, fresh(get)), refused);
    assert.deepEqual(await dismissReviewed(query, flag), refused);
    assert.equal(requests.length, sent);
    assert.deepEqual(await jobs(), before);
  }
});

test("an edit while its page is being read leaves no flag and stops the archive", async () => {
  const { query, db, jobs } = await mecka();
  const edit = async () => {
    await db.query(`UPDATE public."Job" SET "updatedAt" = "updatedAt" + interval '1 second' WHERE id = 'it'`);
    return shell();
  };
  await runClosureCheck({ query, ...day("2026-12-30", ashby({ [itManager]: edit }).get) });
  assert.deepEqual((await activeClosures(query)).map(row => row.jobId), ["electronics"]);

  await runClosureCheck({ query, ...day("2026-12-31", ashby().get) });
  const flag = (await activeClosures(query)).find(row => row.jobId === "it")!;
  assert.deepEqual(await archiveReviewed(query, flag, fresh(ashby({ [itManager]: edit }).get)),
    { success: false, error: "This listing changed. Reload it." });
  assert.equal((await jobs()).find(job => job.id === "it")?.status, "APPROVED");
});

test("Archive reads the link again and archives only a job that is still closed", async () => {
  const { query, jobs, flags } = await mecka();
  await runClosureCheck({ query, ...day("2026-12-30", ashby().get) });
  const [electronicsFlag, itFlag] = await activeClosures(query);
  const before = await jobs();

  const blocked = ashby({ [itManager + "/application"]: () => shell({}, { status: 503 }) });
  assert.deepEqual(await archiveReviewed(query, itFlag, fresh(blocked.get)),
    { success: false, error: "Ashby didn't confirm this job is closed. Try again later." });
  assert.equal((await activeClosures(query)).length, 2);

  const recovered = ashby({ [itManager + "/application"]: () => openPage(itManager) });
  assert.deepEqual(await archiveReviewed(query, itFlag, fresh(recovered.get)),
    { success: false, error: "This job is open again, so it stays up.", reopened: true });
  assert.deepEqual((await flags()).map(flag => flag.jobId), ["electronics"]);
  assert.deepEqual(await jobs(), before);

  const now = new Date("2026-12-30T21:00:00.456Z");
  assert.deepEqual(await archiveReviewed(query, electronicsFlag, fresh(ashby().get), () => now), { success: true });
  const archived = (await jobs()).find(job => job.id === "electronics")!;
  assert.deepEqual([archived.status, archived.archiveReason, archived.reviewedBy, archived.rejectionReason],
    ["ARCHIVED", "Ashby's page for this job was gone and the employer's board no longer listed it.", null, null]);
  assert.equal((archived.archivedAt as Date).getTime(), (archived.updatedAt as Date).getTime());
  assert.deepEqual(await activeClosures(query), []);
  assert.equal((await archiveReviewed(query, electronicsFlag, fresh(ashby().get))).success, false);
});

test("the two roles archived on December 30 are skipped, whatever their links do", async () => {
  for (const link of [shell, () => openPage(itManager)]) {
    const { query, db, jobs, flags } = await mecka();
    await db.query(`UPDATE public."Job" SET status = 'ARCHIVED', "archivedAt" = '2026-12-31 00:42:00', "reviewedBy" = NULL,
      "archiveReason" = 'Ashby showed "Job not found" on the application page.' WHERE id IN ('it', 'electronics')`);
    const before = await jobs();
    const { get, requests } = ashby({ [itManager + "/application"]: link });
    assert.deepEqual(await runClosureCheck({ query, ...day("2026-12-31", get) }),
      { ran: true, counts: { open: 1, closed: 0, uncertain: 0 } });
    assert.deepEqual(requests.map(request => request.url), [mechanical + "/application"]);
    assert.deepEqual([await flags(), await jobs()], [[], before]);
  }
});

test("the lease lets one run in at a time and one finish each day", async () => {
  const { query, db } = await mecka();
  const { get, requests } = ashby();
  const runs = await Promise.all([1, 2, 3].map(() => runClosureCheck({ query, ...day("2026-12-30", get) })));
  assert.deepEqual(runs.map(run => run.ran).sort(), [false, false, true]);
  const sent = requests.length;
  assert.deepEqual(await runClosureCheck({ query, ...day("2026-12-30", get) }), { ran: false });
  const late = { ...day("2026-12-29", get), clock: at("2026-12-30T10:18:00.000Z") };
  assert.deepEqual(await runClosureCheck({ query, ...late }), { ran: false }, "yesterday's event, delivered late");
  assert.equal(requests.length, sent);

  await db.query(`UPDATE public."JobClosureRun" SET "finishedAt" = NULL, "leaseUntil" = '2026-12-31 10:20:00', "runDate" = '2026-12-31'`);
  assert.equal((await runClosureCheck({ query, ...day("2026-12-31", get) })).ran, false, "another run holds it");
  assert.equal((await runClosureCheck({ query, ...day("2026-12-31", get), clock: at("2026-12-31T10:20:00.000Z") })).ran, true, "that run died");
});

test("a failed write ends the run and leaves its date open", async () => {
  const { query } = await mecka();
  const broken: typeof query = (text, values) =>
    text.includes("INSERT INTO public.\"JobClosure\" ") ? Promise.reject(new Error("connection lost")) : query(text, values);
  await assert.rejects(runClosureCheck({ ...day("2026-12-30", ashby().get), query: broken }), /connection lost/);
  const later = { ...day("2026-12-30", ashby().get), clock: at("2026-12-30T10:33:00.000Z") };
  assert.equal((await runClosureCheck({ query, ...later })).ran, true);
});

test("a run past its limits carries on from there the next day", async () => {
  const { query, addJob } = await jobsDatabase();
  const id = (n: number) => listedJob.slice(0, -1) + n;
  for (let n = 1; n <= 5; n++) await addJob("job-" + n, id(n));
  const checked = async (date: string, limits: typeof runLimits, clock?: () => number) => {
    const { get, requests } = ashby(Object.fromEntries([1, 2, 3, 4, 5].map(n => [id(n) + "/application", () => openPage(id(n))])));
    await runClosureCheck({ query, ...day(date, get, limits), ...(clock && { clock }) });
    return requests.map(request => Number(request.url.at(-13)));
  };
  const two = { ...runLimits, jobs: 2 };
  assert.deepEqual(await checked("2026-12-30", two), [1, 2]);
  assert.deepEqual(await checked("2026-12-31", two), [3, 4]);
  assert.deepEqual(await checked("2027-01-01", two), [5, 1]);
  let now = Date.parse("2027-01-02T10:17:00.000Z");
  assert.deepEqual(await checked("2027-01-02", { ...runLimits, atOnce: 1 }, () => now += 3 * 60_000), [2, 3]);
});

test("review is refused on preview, signed out and to members, and for a malformed version", () => {
  assert.match(JSON.stringify(refuseReview({ preview: true, signedIn: true, isAdmin: true })), /disabled on preview/);
  assert.match(JSON.stringify(refuseReview({ preview: false, signedIn: false, isAdmin: true })), /Only admins/);
  assert.match(JSON.stringify(refuseReview({ preview: false, signedIn: true, isAdmin: false })), /Only admins/);
  assert.equal(refuseReview({ preview: false, signedIn: true, isAdmin: true }), undefined);
  const revision = "2026-12-29T17:00:00.123Z";
  assert.deepEqual(listingVersion("it", revision, itManager), { jobId: "it", revision, sourceUrl: itManager });
  for (const [jobId, when, url] of [["", revision, itManager], ["it", "2026-13-40T00:00:00.000Z", itManager],
    ["it", "now", itManager], ["it", revision, ""], [{}, revision, itManager], ["it", revision, "x".repeat(2001)]])
    assert.equal(listingVersion(jobId, when, url), undefined);
});
