// Fictional listings: the public page, API, Markdown and paste form must agree on what is private.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, loaded } from "../loadTsx.ts";
import { assertGrowsWithLength } from "./fixtures/cost.ts";
import { readJobText } from "./jobText.ts";
import { cleanTitle, savedDescription, submissionDescription } from "./parse.ts";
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
  const ordinary = ["Software Engineer: Authorization Platform", "API Key Platform Engineer (Req 10234)",
    "Password Manager: Senior Engineer", "Software Engineer @ Cal.com", "Intern @ Scale.ai"];
  const more = ordinary.map((position, i) => ({ ...job, position, id: `role-${i}` }));
  const hidden = { ...job, id: "private", position: "Password: tiger" };
  loaded["@/utils/prisma"] = { prisma: {
    job: { findMany: async () => [...rows, hidden, ...more], findFirst: async () => rows[0] }, company: { findMany: async () => [] },
  } };
  loaded["@/lib/postings/snapshot.generated.json"] = {};
  loaded["@/lib/directory/server"] = {};
  const { publicPosting, publicJobs, searchDirectory, jobListing } = load<typeof import("../publicListings.ts")>("@/lib/publicListings");
  const { GET } = load("@/app/api/v1/jobs/route");
  const page = await publicPosting(rows[0].id);
  assert.ok(page);
  const api = await (await GET({ nextUrl: new URL("https://example.org/api/jobs") })).json();
  const expected = [...rows.map(() => title), ordinary[0], ordinary[1], "Password Manager", ordinary[3], ordinary[4]];
  for (const list of [await publicJobs(), await searchDirectory(), api.results]) {
    assert.deepEqual(list.map((row: typeof job) => row.position), expected);
    assert.deepEqual(list.map((row: typeof job) => row.id), [...rows, ...more].map(row => row.id));
  }
  assert.deepEqual([page.job, ...page.related].map(row => row.position), expected.slice(0, 6));
  for (const row of more) {
    const posted = await publicPosting(row.id);
    assert.ok(posted?.job.position, row.position);
    assert.ok(renderJob(row, { body: "" }).startsWith(`# ${posted.job.position} — `), row.position);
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
  for (const line of [job.position, "Software Engineer @ Green Dot Corporation", "Intern @ Scale.ai", "Software Engineer @ Cal.com", "Use decorators like @Input and @Output daily."]) {
    assert.equal(cleanTitle(line), line);
    assert.equal(savedDescription(line), line);
    assert.equal(readJobText(line).description, line);
  }
  for (const address of ["ada+jobs@example.test", "ada @ example.test", "ada @ example [dot] test", "josé@example.test", "ada@example.test,joe@example.test",
    "ada[@]example.com", "ada (@) example.com", "ada@example[.]com", "ada@example .com",
    "ada@@example.com", "ada @ @example.com", "ada@ @example.com", "ada @@example.com", "ada@(at)example.com", "ada [@] @ example.com"]) {
    const line = `Engineer @ Acme ${address}`;
    assert.equal(cleanTitle(line), job.position);
    assert.equal(savedDescription(line), job.position);
    assert.equal(readJobText(`Title: ${line}`).title, undefined);
    assert.equal(readJobText(line).description, job.position);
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
  for (const prose of [
    "Build webhooks, API keys and usage dashboards.", "Help customers rotate access tokens safely.",
    "Help customers rotate API keys safely. Our team is based in Toronto.",
    "You will join our platform team (Toronto). Help customers rotate API keys safely.",
  ]) {
    for (const line of [prose, `<p>${prose}</p>`]) {
      assert.equal(savedDescription(line), prose);
      assert.equal(readJobText(line).description, prose);
    }
  }
  for (const line of ["Passwords: maple", "API keys are maple and tiger"]) {
    assert.equal(savedDescription(line), "");
    assert.equal(readJobText(line).description, undefined);
  }
  assert.doesNotMatch(savedDescription("<p>Password for the portal&#58;</p><p>maple</p>"), /maple/);
  // The poster and reviewer still see what was submitted.
  const submitted = ["Password for the portal:", "maple Lead tiger", "Ship weekly."];
  assert.equal(savedDescription(submitted.join("\n")), "Ship weekly.");
  assert.equal(submissionDescription(submitted.join("\n")), submitted.join("\n\n"));
});

test("a cut includes an earlier code and later words, but a finished sentence can follow", () => {
  for (const value of ["maple is the password", "A password is required. It is maple.", "Portal: maple-tiger. Password is required.", "Welcome2024 opens the portal, password required"]) {
    assert.doesNotMatch(cleanTitle(value), /maple|tiger|Welcome2024/, value);
  }
  for (const part of ["PIN 4471, password: tiger", "Password: blue7x Horse staple battery", "Password: maple Lead tiger"]) {
    for (const text of [cleanTitle(part), savedDescription(part), readJobText(part).description ?? ""]) {
      assert.doesNotMatch(text, /4471|tiger|Horse|staple|battery|Lead/, part);
    }
  }
  for (const label of ["API token", "API tokens", "API_KEY_PROD", "Session token"]) {
    assert.equal(cleanTitle(`${job.position} ${label} Bearer support`), job.position);
  }
  assert.equal(cleanTitle("API token Bearer authentication"), "API token Bearer authentication");
  for (const line of ["Password: Mr. Tiger.", "Password: blue7x. Horse."]) {
    assert.equal(cleanTitle(line), "");
    assert.equal(savedDescription(line), "");
    assert.equal(readJobText(line).description, undefined);
  }
  assert.equal(savedDescription("Password: maple. Test firmware."), "Test firmware.");
  assert.equal(savedDescription("Password is maple. Test firmware."), "Test firmware.");
  const work = "Work authorization and/or citizenship is required";
  assert.equal(savedDescription(work), work);
  assert.equal(cleanTitle(work), work);
});

test("a slash is part of the phone, and a nearby pay word is not enough to publish one", () => {
  for (const [line, rest] of [
    ["Phone 519/555-0106", "Phone"], ["Phone (519) / 555-0106", "Phone"], ["Phone 030/123/4567", "Phone"],
    ["Phone 030/12345678", "Phone"], ["Call 0171/2345678901 after class", "Call after class"],
    ["Call +49 30/12345678 after class", "Call after class"],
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

test("suffixes on credential names do not expose their assigned values", () => {
  for (const line of ["API_KEY_PROD=maple99x", "PASSWORD_STAGING=maple", "ACCESS_TOKEN_SECRET=maple", "client_secret_dev: maple"]) {
    assert.doesNotMatch(cleanTitle(line), /maple/);
    assert.doesNotMatch(savedDescription(line), /maple/);
    assert.doesNotMatch(JSON.stringify(readJobText(`Title: ${line}`)), /maple/);
  }
});

test("slash dates, course numbers, pay, counts and ordinary uses of pin and token stay intact", () => {
  for (const line of [
    "Term: 01/05/2026 - 31/08/2026", "Work term: 05/2026 - 08/2026", "Apply by 01/15/2027 11:59 PM", "CS 135/136/145/246",
    "Call centre agent, 42000-52000 CAD", "Contact centre lead: $45000-55000",
    "Text analytics salary: 80000-95000", "Questions about pay? The range is 80000-95000",
    "Salary range (CAD): 80000-95000", "Compensation (annual): 80000-95000", "Salary between 80000-95000",
    "Pay range in Ontario: 80000-95000", "We offer 60000-75000 per annum", "We serve 10000-50000 users",
    "Cost per token is our key metric.", "Connect pin 5 to ground.",
  ]) {
    assert.equal(cleanTitle(line), line);
    assert.equal(savedDescription(line), line);
    assert.equal(readJobText(line).description, line);
  }
  assert.doesNotMatch(savedDescription("PIN is 4471"), /4471/);
});

test("an eligibility heading keeps its requirement and closed values keep following sentences", () => {
  for (const [label, text] of [
    ["Work authorization:\n", "Must be legally eligible to work in Canada"],
    ["As an engineer on the Authorization team you will:\n", "- Build tools"],
    ["Password: blue7x. ", "Test firmware. Ship weekly."],
    ["Password: “blue7x” ", "Test firmware. Ship weekly."],
    ["Password: blue7x. ", "Test firmware. ".repeat(18) + "Ship weekly."],
  ]) {
    if (label.startsWith("Password")) assert.equal(cleanTitle(label + text), text);
    for (const body of [savedDescription(label + text), readJobText(label + text).description]) {
      if (label.startsWith("Password")) assert.equal(body, text);
      else assert.ok(body?.endsWith(text), label);
    }
  }
});

test("archiving compares the confirmation with the displayed title", async () => {
  const stored = { ...job, status: "APPROVED", position: "Software  Engineer" };
  let writes = 0;
  loaded["@/utils/prisma"] = { prisma: {
    user: { findUnique: async () => ({ isAdmin: true }) },
    job: { findUnique: async () => stored, update: async () => { writes++; } },
  } };
  loaded["@/utils/supabase/server"] = { createClient: async () => ({ auth: {
    getUser: async () => ({ data: { user: { id: "reviewer" } } }),
  } }) };
  loaded["next/cache"] = { revalidatePath() {} };
  const { archiveJob } = load<typeof import("../../app/actions/archive.ts")>("@/app/actions/archive");
  const archive = (confirmation: string) => archiveJob(job.id, job.updatedAt.toISOString(), "Applications are closed.", confirmation);
  assert.equal((await archive("Developer")).success, false);
  assert.equal((await archive("Software Engineer")).success, true);
  stored.position = "Password: tiger";
  assert.equal((await archive("")).success, false);
  assert.equal(writes, 1);
});
