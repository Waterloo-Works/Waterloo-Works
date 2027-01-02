import assert from "node:assert/strict";
import { before, test } from "node:test";
import { scrape, type SourceRow } from "./sources.ts";
import type { Share } from "./documents.ts";

// Three copies of the reader stand for three server processes. Each keeps its own memory; they share only the job row.
type Reader = typeof import("./documents.ts");
let one: Reader, other: Reader, third: Reader;
before(async () => {
  one = await import("./documents.ts");
  // A query string gives Node a second copy of the module: the same code, with its own memory.
  other = await import("./documents.ts?other" as string);
  third = await import("./documents.ts?third" as string);
});

const day = 86_400_000;
const start = Date.parse("2026-01-01");
const page = "https://www.ycombinator.com/companies/example/jobs/hardware-intern";
const job = { company: "Example", position: "Hardware Intern", contactUrl: page, notes: null, reviewedBy: null };
const html = '<script type="application/ld+json">' + JSON.stringify({ "@graph": [{ "@type": "JobPosting", url: page,
  title: job.position, hiringOrganization: { name: job.company }, description: "<p>Design PCBs.</p>" }] }) + "</script>";
const copy = { source: page, title: job.position, company: job.company, body: "Design PCBs.", fetched: new Date(start).toISOString() };

type Answer = () => Promise<Response> | Response;
/** A stand-in board that answers every request alike and keeps the pages it was asked for. */
function board(answer: Answer) {
  const asked: string[] = [];
  const load = (rows: SourceRow[]) => scrape(rows, async url => { asked.push(String(url)); return answer(); });
  return { load, asked };
}
const up = () => board(() => new Response(html, { headers: { "content-type": "text/html" } }));
const gone = (status: number) => board(() => new Response(null, { status }));
const down = () => board(() => new Response(null, { status: 503 }));
const challenged = () => board(() => new Response("Unavailable", { status: 404, headers: { "content-type": "text/html", "cf-mitigated": "challenge" } }));

let made = 0;
/** One job and its row's time, as the database keeps it. A process reads the row before it reads the page. */
function stored() {
  // Each test gets its own job, because a process remembers each one it has read.
  const id = "job-" + ++made;
  const times = new Map<string, Date | null>();
  // The build copy is older than a day, so a first read asks the page instead of showing it.
  const seed = { [id]: { ...copy, fetched: new Date(start - 2 * day).toISOString() } };
  const row = () => ({ ...job, id, sourceGoneAt: times.get(id) ?? null });
  const share: Share = async ({ gone, back, at }) => {
    for (const row of gone) times.set(row.id, new Date(at));
    // Like the statement, a clear lands only on the time this process read.
    for (const row of back) if (+times.get(row.id)! === +row.sourceGoneAt!) times.set(row.id, null);
  };
  return { id, row, seed, share, times };
}

for (const status of [404, 410]) {
  test(`a ${status} one process saw is gone for every process, also through a later outage`, async () => {
    const { id, row, seed, share, times } = stored();
    // Another process read the page while it was up, so it holds a copy of its own.
    assert.equal((await other.readDescriptions([row()], seed, up().load, start))[0].body, "Design PCBs.");
    assert.equal((await one.readDescriptions([row()], seed, gone(status).load, start + 1, share))[0].body, "");
    assert.ok(times.get(id), "the job row records the answer");
    // Neither shows the old text through a later outage, and neither asks for the page again that day.
    const later = down();
    assert.equal((await other.readDescriptions([row()], seed, later.load, start + 3_600_000))[0].body, "");
    assert.equal((await third.readDescriptions([row()], seed, later.load, start + 3_600_001))[0].body, "");
    assert.deepEqual(later.asked, []);
    // A day later each asks once. An outage then still shows nothing.
    assert.equal((await other.readDescriptions([row()], seed, later.load, start + day + 2))[0].body, "");
    assert.equal((await third.readDescriptions([row()], seed, later.load, start + day + 3))[0].body, "");
    assert.deepEqual(later.asked, [page, page]);
  });

  test(`a page that answers again after a ${status} is shown again by every process`, async () => {
    const { id, row, seed, share, times } = stored();
    await one.readDescriptions([row()], seed, gone(status).load, start, share);
    assert.ok(times.get(id));
    assert.equal((await other.readDescriptions([row()], seed, down().load, start + 1_000))[0].body, "");
    // More than a day on, the first process asks again and finds the page. The job row forgets the answer.
    const back = up();
    assert.equal((await one.readDescriptions([row()], seed, back.load, start + day + 1, share))[0].body, "Design PCBs.");
    assert.equal(times.get(id), null);
    // With the answer gone from the job, the second process asks too, and keeps the page through an outage.
    assert.equal((await other.readDescriptions([row()], seed, back.load, start + day + 2))[0].body, "Design PCBs.");
    assert.deepEqual(back.asked, [page, page]);
    assert.equal((await other.readDescriptions([row()], seed, down().load, start + day + 3))[0].body, "Design PCBs.");
  });

  test(`a title or company edit in a process that never saw the ${status} saves no old text through an outage`, async () => {
    const seen = stored();
    await one.readDescriptions([seen.row()], seen.seed, gone(status).load, start, seen.share);
    const renamed = status === 404 ? { ...job, position: "Firmware Intern" } : { ...job, company: "Example Labs" };
    assert.deepEqual(await other.descriptionBeforeRename(seen.row(), renamed, seen.seed, down().load, seen.share), { notes: null });
    assert.deepEqual(await third.descriptionBeforeRename(seen.row(), renamed, seen.seed, down().load), { notes: null });
    // With nothing on the job, the same edit through an outage copies the build copy, as it always did.
    const unseen = stored();
    assert.deepEqual(await third.descriptionBeforeRename(unseen.row(), renamed, unseen.seed, down().load), { notes: "Design PCBs." });
  });

  test(`an edit's own ${status} reaches a retry that lands in another process`, async () => {
    const { row, seed, share, times } = stored();
    const renamed = status === 404 ? { ...job, position: "Firmware Intern" } : { ...job, company: "Example Labs" };
    // An upload can fail after the edit's read. The retry lands in another process while the page is down.
    assert.deepEqual(await one.descriptionBeforeRename(row(), renamed, seed, gone(status).load, share), { notes: null });
    assert.equal(times.size, 1, "the job row records what the edit read");
    assert.deepEqual(await other.descriptionBeforeRename(row(), renamed, seed, down().load, share), { notes: null });
  });
}

test("a process follows a newer answer without asking", async () => {
  const { row, seed, share, times } = stored();
  await one.readDescriptions([row()], seed, gone(404).load, start, share);
  assert.equal((await other.readDescriptions([row()], seed, down().load, start + 1_000))[0].body, "");
  // A day on, a third process finds the page gone again. The second follows the newer time without asking.
  await third.readDescriptions([row()], seed, gone(410).load, start + day + 2, share);
  const later = down();
  assert.equal((await other.readDescriptions([row()], seed, later.load, start + day + 3))[0].body, "");
  assert.deepEqual(later.asked, []);
  assert.equal(+times.get(row().id)!, start + day + 2);
});

test("an outage or a challenge renews no old removal", async () => {
  const { row, seed, share, times } = stored();
  // The removal is more than a day old, so the next answer that counts would ask for the page again and store a new time.
  times.set(row().id, new Date(start - 2 * day));
  for (const [answer, at] of [[down(), start], [challenged(), start + 600_000]] as const) {
    assert.equal((await one.readDescriptions([row()], seed, answer.load, at, share))[0].body, "");
    assert.equal(+times.get(row().id)!, start - 2 * day, "a failed read stores nothing");
  }
});

test("a page that answers without its posting in any other way is one process's own answer", async () => {
  // A page that loads but no longer carries the posting, and a board that leaves the job out.
  const odd = stored();
  const blank = board(() => new Response("<html><body>Not here</body></html>", { headers: { "content-type": "text/html" } }));
  assert.equal((await one.readDescriptions([odd.row()], odd.seed, blank.load, start, odd.share))[0].body, "");
  const listing = stored();
  const onBoard = { ...listing.row(), contactUrl: "https://jobs.ashbyhq.com/example/6f1d2c3e-8a9b-4c5d-9e0f-1a2b3c4d5e6f" };
  const leftOut = board(() => new Response('{"jobs":[]}', { headers: { "content-type": "application/json" } }));
  assert.equal((await one.readDescriptions([onBoard], listing.seed, leftOut.load, start, listing.share))[0].body, "");
  assert.deepEqual([odd.times.size, listing.times.size], [0, 0], "only Not Found and Gone are stored for every process");
  // The job rows learned nothing, so another process asks both pages itself and keeps its last copy through an outage.
  const later = down();
  assert.equal((await other.readDescriptions([odd.row()], odd.seed, later.load, start + 1, odd.share))[0].body, "Design PCBs.");
  assert.equal((await other.readDescriptions([onBoard], listing.seed, later.load, start + 1, listing.share))[0].body, "");
  assert.deepEqual(later.asked, [page, "https://api.ashbyhq.com/posting-api/job-board/example"]);
});
