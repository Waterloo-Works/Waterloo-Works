// Intent: each person gets one notification per new job, and none when an edited job is approved again. The
// real actions run on a real Postgres.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { siteDatabase } from "../testing/siteDatabase.ts";
import { siteModules } from "../testing/siteModules.ts";

let prisma: PrismaClient;
let close: () => Promise<void>;
let actions: typeof import("../../app/actions/jobs.ts");
let archiveJob: typeof import("../../app/actions/archive.ts").archiveJob;
let signedIn = "";

before(async () => {
  ({ prisma, close } = await siteDatabase());
  const getUser = async () => ({ data: { user: { id: signedIn, is_anonymous: false } }, error: null });
  const load = siteModules({
    "@/utils/prisma": { prisma },
    "@/utils/supabase/server": { createClient: async () => ({ auth: { getUser } }) },
    "next/cache": { revalidatePath() {} },
    "server-only": {},
    // Lists public jobs from a file each build generates. Approving and editing never call it.
    "@/lib/publicListings": {},
  });
  actions = load("@/app/actions/jobs") as typeof actions;
  ({ archiveJob } = load("@/app/actions/archive") as { archiveJob: typeof archiveJob });
});
after(() => close());

beforeEach(async () => {
  await prisma.job.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.createMany({ data: ["ada", "bao", "cy", "poster", "admin"].map(id => (
    { id, email: `${id}@uwaterloo.ca`, isAdmin: id === "admin" })) });
});

const alerts = (userId: string, regions: string[], active = true) =>
  prisma.jobAlert.createMany({ data: regions.map(region => ({ userId, region, active })) });

const details = {
  company: "Avidbots", companyUrl: "https://avidbots.com", position: "Firmware Developer Co-op", contact: "Apply Now",
  contactUrl: "https://avidbots.com/careers", location: "Kitchener, ON", employmentType: "INTERNSHIP",
  notes: "Write motor control firmware.",
} as const;

async function submit() {
  return (await prisma.job.create({ data: { ...details, postedBy: "poster" } })).id;
}

async function revision(id: string) {
  return (await prisma.job.findUniqueOrThrow({ where: { id } })).updatedAt.toISOString();
}

async function approve(id: string) {
  signedIn = "admin";
  assert.deepEqual(await actions.approveJob(id, await revision(id)), { success: true });
}

async function edit(id: string) {
  signedIn = "poster";
  const form = new FormData();
  form.set("revision", await revision(id));
  form.set("fields", JSON.stringify({ ...details, position: "Firmware Developer", cash: "keep", equity: null }));
  assert.deepEqual(await actions.updateJob(id, form), { status: 200, success: true });
}

async function notified() {
  const rows = await prisma.notification.findMany({ where: { type: "job_alert" }, orderBy: { userId: "asc" } });
  return rows.map(row => [row.userId, (row.payload as { jobId: string }).jobId]);
}

test("a new job reaches each person with alerts on once", async () => {
  await alerts("ada", ["ALL", "Toronto"]);
  await alerts("bao", ["ALL"]);
  await alerts("cy", ["ALL"], false);
  await alerts("poster", ["ALL"]);
  const first = await submit();
  await approve(first);
  assert.deepEqual(await notified(), [["ada", first], ["bao", first]]);

  const second = await submit();
  await approve(second);
  assert.equal((await notified()).filter(([, job]) => job === second).length, 2);
});

test("approving an edited job again reaches nobody, not even someone new to alerts", async () => {
  await alerts("ada", ["ALL"]);
  const id = await submit();
  await approve(id);
  await alerts("bao", ["ALL"]);
  await edit(id);
  await approve(id);
  assert.deepEqual(await notified(), [["ada", id]]);
});

test("an edited job stays old when its first approval reached nobody and an edit was rejected", async () => {
  const id = await submit();
  await approve(id);
  await alerts("ada", ["ALL"]);
  await edit(id);
  signedIn = "admin";
  assert.deepEqual(await actions.rejectJob(id, "Add the pay.", await revision(id)), { success: true });
  await edit(id);
  await approve(id);
  assert.deepEqual(await notified(), []);
});

test("an archived job stays old when its first approval reached nobody", async () => {
  const id = await submit();
  await approve(id);
  const evidence = "Ashby showed Job not found on the application page.";
  assert.deepEqual(await archiveJob(id, await revision(id), evidence, details.position), { success: true });
  await alerts("ada", ["ALL"]);
  await edit(id);
  await approve(id);
  assert.deepEqual(await notified(), []);
});

test("a job edited or rejected before its first approval is still new", async () => {
  await alerts("ada", ["ALL"]);
  const id = await submit();
  await edit(id);
  signedIn = "admin";
  assert.deepEqual(await actions.rejectJob(id, "Add the pay.", await revision(id)), { success: true });
  await edit(id);
  await approve(id);
  assert.deepEqual(await notified(), [["ada", id]]);
});
