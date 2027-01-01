// Fictional listings: the public page, API, Markdown and paste form must agree on what is private.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, loaded } from "../loadTsx.ts";
import { assertGrowsWithLength } from "./fixtures/cost.ts";
import { readJobText } from "./jobText.ts";
import { cleanTitle, savedDescription } from "./parse.ts";
import { renderIndex, renderJob } from "./render.ts";

const job = {
  id: "tools", position: "Engineer @ Acme", company: "Prior Authorization Partners", location: "Waterloo",
  employmentType: "INTERNSHIP", tags: [], attachments: [], createdAt: new Date(), updatedAt: new Date(),
  notes: "Build tools.", reviewedBy: "reviewer", contactUrl: null,
};

test("the public page, lists, JSON and Markdown strip the same marked values without escaping the plain title", async () => {
  const title = "R&D [Tools] @ Acme";
  const rows = ["password is maple", "API key: tiger", "ada@example.test", "PIN 4471, password: orange"]
    .map((suffix, i) => ({ ...job, id: `job-${i}`, position: `${title} ${suffix}` }));
  const hidden = { ...job, id: "private", position: "Password: tiger" };
  loaded["@/utils/prisma"] = { prisma: {
    job: { findMany: async () => [...rows, hidden], findFirst: async () => rows[0] }, company: { findMany: async () => [] },
  } };
  loaded["@/lib/postings/snapshot.generated.json"] = {};
  loaded["@/lib/directory/server"] = {};
  const { publicPosting, publicJobs, searchDirectory, jobListing } = load<typeof import("../publicListings.ts")>("@/lib/publicListings");
  const { GET } = load("@/app/api/v1/jobs/route");
  const page = await publicPosting(rows[0].id);
  assert.ok(page);
  const api = await (await GET({ nextUrl: new URL("https://example.org/api/jobs") })).json();
  for (const list of [await publicJobs(), await searchDirectory(), [page.job, ...page.related], api.results]) {
    assert.deepEqual(list.map((row: typeof job) => row.position), rows.map(() => title));
  }
  assert.equal((await jobListing(rows[0].id))?.position, title);
  assert.equal(await publicPosting(hidden.id), null);
  for (const row of rows) assert.ok(renderJob(row, { body: "" }).startsWith("# R&D \\[Tools\\] @ Acme — " + job.company));
});

test("the index, job and suggested fields keep names that read like credentials", () => {
  const position = "UX Writer, Password Manager", location = "Authorization Plaza";
  for (const company of ["Prior Authorization Partners", "1 Password"]) {
    const row = { ...job, position, company, location };
    const label = `${position} — ${company}`;
    assert.ok(renderIndex([row], null).includes(`[${label}]`));
    assert.ok(renderJob(row, { body: "" }).startsWith(`# ${label}\n`));
    assert.deepEqual(readJobText(`Title: ${position}\nCompany: ${company}\nLocation: ${location}`), { title: position, company, location });
  }
});

test("only address-shaped at signs remove words", () => {
  for (const line of [job.position, "Software Engineer @ Green Dot Corporation", "Use decorators like @Input and @Output daily."]) {
    assert.equal(cleanTitle(line), line);
    assert.equal(savedDescription(line), line);
    assert.equal(readJobText(line).description, line);
  }
  for (const address of ["ada+jobs@example.test", "ada @ example.test", "ada @ example [dot] test", "josé@example.test", "ada@example.test,joe@example.test"]) {
    const line = `Engineer @ Acme ${address}`;
    assert.equal(cleanTitle(line), job.position);
    assert.equal(savedDescription(line), job.position);
    assert.equal(readJobText(`Title: ${line}`).title, undefined);
  }
});

test("marked values can follow longer, numbered or plural labels on the same or next line", () => {
  for (const label of ["Password for the portal:", "Passwords:", "API keys=", "password2:", "PIN:", "PIN for the portal:", "Token:", "Password is:", "Password is"]) {
    for (const gap of [" ", "\n\n"]) {
      const line = `Build tools.\n${label}${gap}maple Lead tiger\nShip weekly.`;
      for (const text of [savedDescription(line), readJobText(line).description]) {
        assert.doesNotMatch(text!, /maple|Lead|tiger/, line);
        assert.match(text!, /Build tools\.[\s\S]*Ship weekly\./, line);
      }
    }
  }
  assert.doesNotMatch(savedDescription("<p>Password for the portal&#58;</p><p>maple</p>"), /maple/);
});

test("a cut includes an earlier code and later words, but a finished sentence can follow", () => {
  for (const value of ["maple is the password", "Portal: maple-tiger. Password is required.", "Welcome2024 opens the portal, password required"]) {
    assert.doesNotMatch(cleanTitle(value), /maple|tiger|Welcome2024/, value);
  }
  for (const part of ["PIN 4471, password: tiger", "Password: blue7x Horse staple battery", "Password: maple Lead tiger"]) {
    for (const text of [cleanTitle(part), savedDescription(part), readJobText(part).description ?? ""]) {
      assert.doesNotMatch(text, /4471|tiger|Horse|staple|battery|Lead/, part);
    }
  }
  assert.equal(savedDescription("Password: maple. Test firmware."), "Test firmware.");
  assert.equal(savedDescription("Password is maple. Test firmware."), "Test firmware.");
  const work = "Work authorization and/or citizenship is required";
  assert.equal(savedDescription(work), work);
  assert.equal(cleanTitle(work), work);
});

test("a slash is part of the phone, and a nearby pay word is not enough to publish one", () => {
  for (const [line, rest] of [
    ["Phone 030/12345678", "Phone"], ["Call 0171/2345678901 after class", "Call after class"],
    ["For salary questions reach me at 70123-84567", "For salary questions reach me at"],
    ["Ask Sam about the base salary on 70123-84567", "Ask Sam about the base salary on"],
    ["For salary questions reach me at 70100-84500", "For salary questions reach me at"],
    ["We pay weekly and answer on 43210-98765", "We pay weekly and answer on"],
    ["43210-98765 an hour away", "an hour away"],
  ]) {
    assert.equal(cleanTitle(line), rest, line);
    assert.equal(savedDescription(line), rest, line);
    assert.equal(readJobText(line).description, rest, line);
  }
  for (const pay of ["The base salary range for this role in Toronto is 70123-84567", "Base pay for new graduates 43210-98765",
    "Salary: 6500 - 8250 (2027)", "Stipend: 3500 - 4750 (12 months)"]) assert.equal(savedDescription(pay), pay);
});

test("repeated opening curly quotes cost only the length of the description", () => {
  for (const piece of ["password “a ", "api key: ‘a "]) {
    assertGrowsWithLength(n => savedDescription(piece.repeat(n / piece.length)), 25_000, piece);
  }
});
