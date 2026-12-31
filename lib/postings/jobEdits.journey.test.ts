// Editing a job must not clear a board description, and a lost reply must not
// send the poster away from a draft or tell a reviewer that a saved decision failed.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";
import { siteDatabase } from "../siteDatabase.ts";
import { unconfirmed } from "../jobs/unconfirmed.ts";
import { jobSubmission } from "./attachments.ts";
import { readDescriptions } from "./documents.ts";
import board from "./fixtures/ashby.json" with { type: "json" };
import { scrape } from "./sources.ts";

const role = board.jobs[0];
const details = {
  company: "Ramp", companyUrl: "https://ramp.com", position: role.title, location: role.location,
  employmentType: "FULL_TIME", contact: "Apply at Ramp", contactUrl: role.jobUrl,
} as const;
let db: Awaited<ReturnType<typeof siteDatabase>>;
let actions: typeof import("../../app/actions/jobs.ts");
let signedIn: string;
let loseReply = false;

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
    "@/lib/publicListings": {},
  });
  actions = load<typeof actions>("@/app/actions/jobs");
});
after(() => db.close());

const submit = () => db.prisma.job.create({ data: {
  ...details, postedBy: "poster", createdAt: new Date(role.publishedAt), updatedAt: new Date(role.publishedAt),
} });
const stored = (id: string) => db.prisma.job.findUniqueOrThrow({ where: { id } });
type Version = { id: string; updatedAt: Date };

async function approve({ id, updatedAt }: Version) {
  signedIn = "reviewer";
  return actions.approveJob(id, updatedAt.toISOString());
}

async function edit({ id, updatedAt }: Version, notes: string) {
  signedIn = "poster";
  const form = jobSubmission({ ...details, location: "London, UK (hybrid)", cash: "keep", equity: null, notes }, [],
    { id, revision: updatedAt.toISOString(), attachments: [] });
  return actions.updateJob(id, form);
}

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
