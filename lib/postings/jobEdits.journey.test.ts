// Editing a job, its title or company included, must not clear a board description, and a lost reply must not
// send the poster away from a draft or tell a reviewer that a saved decision failed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";
import { siteDatabase } from "../siteDatabase.ts";
import { unconfirmed } from "../jobs/unconfirmed.ts";
import { jobSubmission } from "./attachments.ts";
import { readDescriptions } from "./documents.ts";
import board from "./fixtures/ashby.json" with { type: "json" };
import { scrape, type Snapshot } from "./sources.ts";

const role = board.jobs[0];
const details = {
  company: "Ramp", companyUrl: "https://ramp.com", position: role.title, location: role.location,
  employmentType: "FULL_TIME", contact: "Apply at Ramp", contactUrl: role.jobUrl,
} as const;
let db: Awaited<ReturnType<typeof siteDatabase>>;
let actions: typeof import("../../app/actions/jobs.ts");
let publicPosting: typeof import("../publicListings.ts").publicPosting;
let signedIn: string;
let loseReply = false;
const seed: Snapshot = {};

before(async () => {
  db = await siteDatabase();
  await db.prisma.user.createMany({ data: [
    { id: "poster", email: "hiring@example.org" },
    { id: "reviewer", email: "review@example.org", isAdmin: true },
  ] });
  const prisma = db.prisma.$extends({ query: { job: {
    async update({ args, query }) {
      const saved = await query(args);
      if (loseReply) throw Object.assign(new Error("Connection closed"), { code: "P1017" });
      return saved;
    },
  } } });
  const getUser = async () => ({ data: { user: { id: signedIn, email: "hiring@example.org" } }, error: null });
  Object.assign(loaded, {
    "@/utils/prisma": { prisma },
    "@/utils/supabase/server": { createClient: async () => ({ auth: { getUser } }) },
    "next/cache": { revalidatePath() {} },
    "server-only": {},
    "@/lib/postings/snapshot.generated.json": seed,
  });
  actions = load<typeof actions>("@/app/actions/jobs");
  ({ publicPosting } = load<typeof import("../publicListings.ts")>("@/lib/publicListings"));
});
after(() => db.close());

const submit = (job: object = {}) => db.prisma.job.create({ data: {
  ...details, ...job, postedBy: "poster", createdAt: new Date(role.publishedAt), updatedAt: new Date(role.publishedAt),
} });
const stored = (id: string) => db.prisma.job.findUniqueOrThrow({ where: { id } });
type Version = { id: string; updatedAt: Date };

async function approve({ id, updatedAt }: Version) {
  signedIn = "reviewer";
  return actions.approveJob(id, updatedAt.toISOString());
}

async function edit({ id, updatedAt }: Version, notes: string, changes: object = { location: "London, UK (hybrid)" }) {
  signedIn = "poster";
  const form = jobSubmission({ ...details, ...changes, cash: "keep", equity: null, notes }, [],
    { id, revision: updatedAt.toISOString(), attachments: [] });
  return actions.updateJob(id, form);
}

test("an API job's default hiring contact follows company edits and stays editable at the length limit", async () => {
  let job = await submit({ id: "submission-" + "a".repeat(64) });
  const longest = "R".repeat(300);
  for (const [company, expected] of [
    ["Ramp Business", "Apply at Ramp Business"], [longest, longest], ["Ramp Labs", "Apply at Ramp Labs"],
  ]) {
    assert.equal((await edit(job, "", { company, contact: job.contact })).status, 200);
    job = await stored(job.id);
    assert.equal(job.contact, expected);
    assert.equal(job.contactUrl, details.contactUrl);
    assert.equal(job.status, "PENDING");
  }
});

test("a company edit keeps contacts written before or during the edit, including lookalikes", async () => {
  const written = "Apply at Ramp through the London team";
  const api = await submit({ id: "submission-" + "b".repeat(64) });
  assert.equal((await edit(api, "", { company: "Ramp UK", contact: written })).status, 200);
  const saved = await stored(api.id);
  assert.equal(saved.contact, written);
  assert.equal((await edit(saved, "", { company: "Ramp Europe", contact: saved.contact })).status, 200);
  const europe = await stored(api.id);
  assert.equal(europe.contact, written);
  assert.equal((await edit(europe, "", { company: "Ramp Group", contact: "Apply at Ramp Europe" })).status, 200);
  assert.equal((await stored(api.id)).contact, "Apply at Ramp Europe");

  const manual = await submit();
  assert.equal((await edit(manual, "", { company: "Ramp Business" })).status, 200);
  assert.equal((await stored(manual.id)).contact, "Apply at Ramp");
});

test("a board description survives a blank edit and approval, but not an intentional replacement or clear", async () => {
  const job = await submit();
  assert.ok((await approve(job)).success);
  const { docs } = await scrape([job], async () => Response.json(board));
  const expected = docs[job.id].body;
  assert.match(expected, /^Ramp is building/);
  const replacement = "Lead paid search campaigns in London.";
  for (const [input, body] of [["", expected], [" \n", expected], [replacement, replacement], ["", ""]]) {
    assert.equal((await edit(await stored(job.id), input)).status, 200);
    assert.ok((await approve(await stored(job.id))).success);
    const [description] = await readDescriptions([await stored(job.id)], docs);
    assert.equal(description.body, body);
  }
});

const title = "Paid Search Manager, London";
function boardAnswers(t: TestContext, answer: () => Response) {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "https://api.ashbyhq.com/posting-api/job-board/ramp");
    return answer();
  });
}
async function studentReads(id: string) {
  assert.ok((await approve(await stored(id))).success);
  const listing = await publicPosting(id);
  return [listing?.job.position, listing?.job.notes ?? null];
}

test("a new title keeps the description students read, before or after the first approval", async t => {
  const descriptionHtml = role.descriptionHtml + "<p>Channels: search | social [UK]</p>";
  boardAnswers(t, () => Response.json({ jobs: [{ ...role, descriptionHtml }] }));
  for (const approvedFirst of [true, false]) {
    const job = await submit();
    const { docs } = await scrape([job]);
    if (approvedFirst) assert.deepEqual(await studentReads(job.id), [role.title, docs[job.id].body]);
    assert.equal((await edit(await stored(job.id), "", { position: title })).status, 200);
    assert.deepEqual(await studentReads(job.id), [title, docs[job.id].body]);
  }
});

test("a new title is refused while the board text cannot be read, unless a recent copy or a written one replaces it", async t => {
  let up = false;
  boardAnswers(t, () => up ? Response.json(board) : new Response(null, { status: 503 }));
  const job = await submit();
  const refused = await edit(job, "", { position: title });
  assert.equal(refused.status, 502);
  assert.match(refused.error ?? "", /description.*Try again/);
  assert.deepEqual(await stored(job.id), job);
  const written = "Lead paid search campaigns in London.";
  assert.equal((await edit(job, written, { position: title })).status, 200);
  assert.deepEqual(await studentReads(job.id), [title, written]);

  const read = await submit();
  up = true;
  const [, body] = await studentReads(read.id);
  up = false;
  assert.equal((await edit(await stored(read.id), "", { position: title })).status, 200);
  assert.deepEqual(await studentReads(read.id), [title, body]);
});

test("a new title never brings text from another link or a removed posting, or undoes a written or cleared description", async t => {
  let jobs = board.jobs;
  boardAnswers(t, () => Response.json({ jobs }));
  const save = async (notes: string | null, typed: string, changes: object = {}) => {
    const { id } = await submit();
    const job = await db.prisma.job.update({ where: { id }, data: { notes } });
    assert.equal((await edit(job, typed, { position: title, ...changes })).status, 200);
    return (await stored(id)).notes;
  };
  assert.equal(await save(null, "", { contactUrl: "https://ramp.com/careers" }), null);
  assert.equal(await save("Our own words.", "Our own words."), "Our own words.");
  assert.equal(await save("", ""), "");
  jobs = [];
  assert.equal(await save(null, ""), null);
});

test("a new title does not bring back a removed posting's text once its board stops answering", async t => {
  let up = true;
  boardAnswers(t, () => up ? Response.json({ jobs: [] }) : new Response(null, { status: 503 }));
  const job = await submit();
  const { docs } = await scrape([job], async () => Response.json(board));
  seed[job.id] = { ...docs[job.id], fetched: role.publishedAt };
  assert.deepEqual(await studentReads(job.id), [role.title, null]);
  up = false;
  assert.equal((await edit(await stored(job.id), "", { position: title })).status, 200);
  assert.equal((await stored(job.id)).notes, null);
  assert.deepEqual(await studentReads(job.id), [title, null]);
});

test("a title edit keeps bracketed words from a board as text, not markup", async t => {
  const descriptionHtml = "<h2>About</h2><p>Use &lt;your favourite language&gt; at work.</p>" +
    "<ul><li>Build a &lt;button&gt; component</li><li>Test it</li></ul>";
  boardAnswers(t, () => Response.json({ jobs: [{ ...role, descriptionHtml }] }));
  const job = await submit();
  const [, original] = await studentReads(job.id);
  assert.equal((await edit(await stored(job.id), "", { position: title })).status, 200);
  assert.equal((await stored(job.id)).notes,
    "## About\n\nUse <your favourite language> at work.\n\n- Build a <button> component\n- Test it");
  assert.deepEqual(await studentReads(job.id), [title, original]);
});

test("a new title is refused when a copy of the board text would lose words, and students keep the old page", async t => {
  let descriptionHtml = "";
  boardAnswers(t, () => Response.json({ jobs: [{ ...role, descriptionHtml }] }));
  for (const text of ["&lt;button&gt; UI development &lt;/button&gt;", "Style every &lt;button type=submit&gt; and test it &gt; twice."]) {
    descriptionHtml = `<p>${text}</p>`;
    const { id } = await submit();
    const page = await studentReads(id);
    assert.match(page[1] ?? "", /button/);
    const job = await stored(id);
    const refused = await edit(job, "", { position: title });
    assert.equal(refused.status, 422);
    assert.match(refused.error ?? "", /description.*Write one/);
    assert.deepEqual(await stored(id), job);
    assert.equal((await publicPosting(id))?.job.notes, page[1]);
  }

  descriptionHtml = "<ul><li>Design<ul><li>Sensors</li></ul></li></ul>";
  const { id } = await submit();
  assert.equal((await edit(await stored(id), "", { position: title })).status, 200);
  assert.deepEqual(await studentReads(id), [title, "- Design\n- Sensors"]);
});

const intern = {
  company: "Revyl", companyUrl: "https://www.revyl.com", position: "GTM Intern", location: "San Francisco, CA, US",
  contactUrl: "https://www.ycombinator.com/companies/revyl/jobs/d5wDFIK-gtm-intern",
};
const renamed = { ...intern, company: "Revyl AI" };
const internPage = readFileSync(new URL("fixtures/yc-intern-page.html", import.meta.url), "utf8");
const internText = "We're looking for an gtm intern who is technically strong, learns fast, and wants to help grow the business. " +
  "This isn't a \"shadow someone for 12 weeks\" internship. You'll ship projects, talk to customers and maintain a high level " +
  "of autonomy in the process.";

test("a new company name keeps a Y Combinator job's description, before or after the first approval", async t => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, intern.contactUrl);
    return new Response(internPage, { headers: { "content-type": "text/html; charset=utf-8" } });
  });
  for (const approvedFirst of [true, false]) {
    const job = await submit(intern);
    if (approvedFirst) assert.deepEqual(await studentReads(job.id), [intern.position, internText]);
    assert.equal((await edit(await stored(job.id), "", renamed)).status, 200);
    assert.deepEqual(await studentReads(job.id), [intern.position, internText]);
    assert.equal((await stored(job.id)).company, renamed.company);
  }
});

test("a new company name is refused while the Y Combinator page cannot be read", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const job = await submit(intern);
  assert.equal((await edit(job, "", renamed)).status, 502);
  assert.deepEqual(await stored(job.id), job);
});

test("a new company name never brings back text the Y Combinator page no longer has", async t => {
  const job = await submit(intern);
  seed[job.id] = { source: intern.contactUrl, title: intern.position, company: intern.company, body: internText, fetched: "2026-08-15T09:00:00.000Z" };
  let up = true;
  t.mock.method(globalThis, "fetch", async () => up
    ? new Response(internPage.replaceAll("GTM Intern", "Growth Intern"), { headers: { "content-type": "text/html; charset=utf-8" } })
    : new Response(null, { status: 503 }));
  assert.deepEqual(await studentReads(job.id), [intern.position, null]);
  up = false;
  assert.equal((await edit(await stored(job.id), "", renamed)).status, 200);
  assert.equal((await stored(job.id)).notes, null);
  assert.deepEqual(await studentReads(job.id), [intern.position, null]);
});

test("a new company name is refused when a copy of the Y Combinator text would lose words, and students keep the old page", async t => {
  const tagged = internPage.replaceAll("technically strong", "fluent in &lt;button&gt; and &lt;/button&gt;");
  t.mock.method(globalThis, "fetch", async () => new Response(tagged, { headers: { "content-type": "text/html; charset=utf-8" } }));
  const { id } = await submit(intern);
  const page = await studentReads(id);
  assert.match(page[1] ?? "", /fluent in .*button/);
  const job = await stored(id);
  for (const [changes, field] of [[renamed, "company name"], [{ ...intern, position: "Growth Intern" }, "title"]] as const) {
    const refused = await edit(job, "", changes);
    assert.equal(refused.status, 422);
    assert.equal(refused.error, `Could not copy the whole description from the application link. Write one to change the ${field}.`);
    assert.deepEqual(await stored(id), job);
    assert.equal((await publicPosting(id))?.job.notes, page[1]);
  }
  assert.equal((await edit(job, "Lead our launch week.", renamed)).status, 200);
  assert.deepEqual(await studentReads(id), [intern.position, "Lead our launch week."]);
});

test("a new company name leaves a board job following its board, and never brings text to another link", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw Error("Nothing should be read"); });
  for (const [job, changes] of [[{}, { company: "Ramp Business" }], [intern, { ...renamed, contactUrl: "https://www.revyl.com/careers" }]]) {
    const { id, updatedAt } = await submit(job);
    assert.equal((await edit({ id, updatedAt }, "", changes)).status, 200);
    assert.equal((await stored(id)).notes, null);
  }
});

test("a new posting can leave the description blank", async () => {
  signedIn = "poster";
  const position = "Campus ambassador";
  const created = await actions.postJob(jobSubmission({ ...details, position, cash: null, equity: null, notes: "" }, []));
  assert.equal(created.status, 200);
  const row = await db.prisma.job.findFirstOrThrow({ where: { position } });
  assert.equal(row.notes, "");
});

test("an admin decision during an edit warns the poster to copy text before reloading", async () => {
  const job = await submit();
  assert.ok((await approve(job)).success);
  const refused = await edit(job, "Add a weekly campaign review.");
  assert.equal(refused.status, 409);
  assert.match(refused.error ?? "", /copy.*reload/i);
  assert.equal((await stored(job.id)).status, "APPROVED");
});

test("a lost save reply names My submissions", async t => {
  const job = await submit();
  loseReply = true;
  t.after(() => { loseReply = false; });
  const message = "Lead paid search campaigns in London.";
  const result = await edit(job, message);
  assert.equal((await stored(job.id)).notes, message);
  assert.match(result.error ?? "", /confirm.*My submissions/i);
});

test("My submissions opens separately from the posting form", async () => {
  // The package marks its CommonJS entry as ESM, so the JSX loader needs the import entry.
  loaded["lucide-react"] = await import("lucide-react");
  loaded["next/navigation"] = { useRouter: () => ({}) };
  const { default: JobForm, formNotice } = load<typeof import("../../components/JobForm.tsx")>("@/components/JobForm");
  const html = renderToStaticMarkup(createElement(JobForm, { mode: "create", attachmentsOffered: true }));
  const link = html.match(/<a [^>]*href="\/my-jobs"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
  assert.match(link, /target="_blank"/);
  assert.match(link, />My submissions</);
  assert.match(link, /min-h-11/);
  const alert = renderToStaticMarkup(formNotice(unconfirmed.save));
  assert.match(alert, /target="_blank"/);
  assert.match(alert, />My submissions</);
  assert.match(alert, /Check /);
  assert.doesNotMatch(alert, /min-h-11/);
});

for (const status of ["APPROVED", "REJECTED", "ARCHIVED"] as const) {
  test(`a lost reply after the job becomes ${status} asks the reviewer to check`, async t => {
    const job = await submit();
    if (status === "ARCHIVED") assert.ok((await approve(job)).success);
    const { updatedAt } = await stored(job.id);
    const revision = updatedAt.toISOString();
    const { archiveJob } = load<typeof import("../../app/actions/archive.ts")>("@/app/actions/archive");
    signedIn = "reviewer";
    loseReply = true;
    t.after(() => { loseReply = false; });
    t.mock.method(console, "error", () => {});
    const result = status === "ARCHIVED" ? await archiveJob(job.id, revision, "Applications have closed.", job.position)
      : status === "APPROVED" ? await approve(job) : await actions.rejectJob(job.id, "Add the work term.", revision);
    assert.equal((await stored(job.id)).status, status);
    assert.match(result.error ?? "", /confirm.*reload/i);
    assert.match(result.error ?? "", status === "APPROVED" ? /approval\. Reload to check/ : /Copy your text, then reload to check/);
  });
}
