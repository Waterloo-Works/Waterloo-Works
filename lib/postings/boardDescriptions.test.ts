import assert from "node:assert/strict";
import { test } from "node:test";
import { readDescriptions } from "./documents.ts";
import { scrape, type SourceRow } from "./sources.ts";

const posting = "12345678-1234-1234-1234-123456789abc";
const title = "Hardware Intern";
const day = 86_400_000;
const start = Date.parse("2026-01-01");
const job = {
  company: "Kestrel", position: title, notes: null, reviewedBy: "reviewer",
  contactUrl: `https://jobs.ashbyhq.com/kestrel/${posting}`,
};
const snapshot = (source: string) => ({
  company: job.company, title, source, body: "Assemble prototypes.", fetched: new Date(start).toISOString(),
});
const down = (rows: SourceRow[]) => scrape(rows, async () => new Response(null, { status: 503 }));
const removed = (rows: SourceRow[]) => scrape(rows, async () => Response.json({ jobs: [] }));

for (const [site, board, contactUrl] of [
  ["Ashby", "kestrel", job.contactUrl],
  ["Whop", "whop", `https://whop.com/careers/${posting}`],
]) {
  const listed = (rows: SourceRow[]) => scrape(rows, async () => Response.json({ jobs: [{
    id: posting, title, isListed: true, jobUrl: `https://jobs.ashbyhq.com/${board}/${posting}`,
    descriptionHtml: "<p>Test river gauges.</p>",
  }] }));

  test(`${site}: after a company edit a failed read uses the build copy until the retry`, async () => {
    const row = { ...job, id: `${board}-snapshot`, contactUrl, company: "Kestrel Instruments" };
    const seed = { [row.id]: snapshot(contactUrl) };
    const now = start + 2 * day;
    const [held] = await readDescriptions([row], seed, down, now);
    assert.deepEqual(held, { body: "Assemble prototypes.", source: contactUrl, fetched: "2026-01-01T00:00:00.000Z" });
    assert.equal((await readDescriptions([row], seed, listed, now + 299_999))[0].body, "Assemble prototypes.");
    assert.equal((await readDescriptions([row], seed, listed, now + 300_000))[0].body, "Test river gauges.");
  });

  test(`${site}: a company edit keeps the latest board answer, including a removal`, async () => {
    const row = { ...job, id: `${board}-local`, contactUrl };
    const renamed = { ...row, company: "Kestrel Instruments" };
    const seed = { [row.id]: snapshot(contactUrl) };
    const now = start + 2 * day;
    assert.equal((await readDescriptions([row], seed, listed, now))[0].body, "Test river gauges.");
    assert.equal((await readDescriptions([renamed], seed, down, now + 1))[0].body, "Test river gauges.");
    assert.equal((await readDescriptions([renamed], seed, removed, now + 300_001))[0].body, "");
    assert.equal((await readDescriptions([row], seed, down, now + 2 * day))[0].body, "");
  });
}

test("changing the name back cannot revive a fresh build copy after a successful delisting", async () => {
  const row = { ...job, id: "removed" };
  const seed = { [row.id]: snapshot(row.contactUrl) };
  const renamed = { ...row, company: "Kestrel Instruments" };
  assert.equal((await readDescriptions([renamed], seed, removed, start))[0].body, "");
  assert.equal((await readDescriptions([row], seed, down, start + 1))[0].body, "");
});

test("an outage cannot carry board text to a different posting or change the Y Combinator company match", async () => {
  const row = { ...job, id: "original" };
  const url = "https://www.ycombinator.com/companies/kestrel/jobs/123-intern";
  const seed = { original: snapshot(job.contactUrl), yc: snapshot(url) };
  const now = start + 2 * day;
  const yc = { ...row, id: "yc", contactUrl: url };
  const held = await readDescriptions([row, yc], seed, down, now);
  assert.deepEqual(held.map(doc => doc.body), ["Assemble prototypes.", "Assemble prototypes."]);
  for (const change of [
    { id: "other" }, { position: "Designer" }, { contactUrl: `https://jobs.ashbyhq.com/other/${posting}` },
    { contactUrl: job.contactUrl.replace("9abc", "9def") }, { id: "yc", contactUrl: url },
  ]) {
    const renamed = { ...row, ...change, company: "Other" };
    assert.equal((await readDescriptions([renamed], seed, down, now + 1))[0].body, "");
  }
  for (const notes of ["Written by the poster.", ""]) {
    const renamed = { ...row, company: "Other", notes };
    assert.equal((await readDescriptions([renamed], seed, down, now + 1))[0].body, notes);
  }
});

test("a delayed search cannot undo a newer board answer across a company edit", async () => {
  const listed = (rows: SourceRow[]) => scrape(rows, async () => Response.json({ jobs: [{
    id: posting, title, isListed: true, jobUrl: job.contactUrl, descriptionHtml: "<p>Fit sensors.</p>",
  }] }));
  for (const [id, first, second, expected] of [
    ["dropped", listed, removed, ""],
    ["relisted", removed, listed, "Fit sensors."],
    ["unreachable", listed, down, "Fit sensors."],
  ] as const) {
    const row = { ...job, id };
    const renamed = { ...row, company: "Kestrel Instruments" };
    const batch = Promise.withResolvers<void>();
    const search = readDescriptions([row], {}, async rows => {
      const result = await first(rows);
      await batch.promise;
      return result;
    }, start);
    await readDescriptions([renamed], {}, second, start);
    batch.resolve();
    await search;
    assert.equal((await readDescriptions([renamed], {}, down, start + day))[0].body, expected, id);
  }
});

test("a queued board's answer supersedes a detail read made before its request started", async () => {
  const item = { id: posting, title, isListed: true, jobUrl: job.contactUrl, descriptionHtml: "<p>Fit sensors.</p>" };
  for (const listed of [false, true]) {
    const row = { ...job, id: `queued-${listed}` };
    const renamed = { ...row, company: "Kestrel Instruments" };
    const others = Array.from({ length: 4 }, (_, i) => ({
      ...row, id: `${row.id}-${i}`, contactUrl: `https://jobs.ashbyhq.com/board${i}/${posting}`,
    }));
    const release = Promise.withResolvers<void>();
    const calls: string[] = [];
    const search = readDescriptions([...others, row], {}, rows => scrape(rows, async url => {
      const board = String(url).split("/").at(-1)!;
      calls.push(board);
      if (board !== "kestrel") await release.promise;
      return Response.json({ jobs: listed && board === "kestrel" ? [item] : [] });
    }), start);
    assert.deepEqual(calls, ["board0", "board1", "board2", "board3"]);
    const detail = await readDescriptions([renamed], {}, rows => scrape(rows, async () =>
      Response.json({ jobs: listed ? [] : [item] })), start + 1);
    assert.equal(detail[0].body, listed ? "" : "Fit sensors.");
    release.resolve();
    const result = await search;
    assert.deepEqual(calls, ["board0", "board1", "board2", "board3", "kestrel"]);
    const expected = listed ? "Fit sensors." : "";
    const [offline] = await readDescriptions([renamed], {}, down, start + day + 1);
    assert.deepEqual([result.at(-1)?.body, offline.body], [expected, expected]);
  }
});
