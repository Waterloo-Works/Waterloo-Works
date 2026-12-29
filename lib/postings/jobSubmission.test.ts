import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adoptedSaved, filesOffered, jobSubmission, maxAttachments, openedSaved, visibleAttachments } from "./attachments.ts";
import { readJobSubmission } from "./jobSubmission.ts";

// Job form requirement: attach files instead of supplying a recording link.
const fields = {
  company: "Maple Studio", companyUrl: "https://studio.example", position: "Product Designer",
  contact: "Design team", contactUrl: "mailto:design@studio.example", location: "Waterloo, ON",
  employmentType: "FULL_TIME", salaryMin: "", salaryMax: "", notes: "Design tools for students.",
};
const logo = new File([readFileSync("public/gooselogo.png")], "Logo.png", { type: "image/png" });
const banner = new File([readFileSync("public/banner.png")], "Studio banner.png", { type: "image/png" });
const saved = {
  id: "product-designer", revision: "2026-10-14T17:00:00.000Z",
  attachments: [
    { id: "036ed48a-6892-4cb5-90f9-d8b2c7d54cbb", name: "Design brief.pdf" },
    { id: "b81e7059-2208-4c54-afe4-976d918440c0", name: "Office map.png" },
  ],
};
const previous = { updatedAt: new Date(saved.revision), attachments: saved.attachments };

async function multipart(body: FormData) {
  return new Request("http://localhost/api/jobs/submit", { method: "POST", body }).formData();
}

test("posting with multiple attachments preserves each filename and its bytes", async () => {
  const form = await multipart(jobSubmission(fields, [logo, banner]));
  const job = await readJobSubmission(form, null, true);
  assert.ok("files" in job);
  assert.deepEqual(job.files.map(file => file.name), [logo.name, banner.name]);
  assert.deepEqual(await job.files[0].arrayBuffer(), await logo.arrayBuffer());
  assert.deepEqual(await job.files[1].arrayBuffer(), await banner.arrayBuffer());
});

test("a job can still be submitted without attachments", async () => {
  const job = await readJobSubmission(await multipart(jobSubmission(fields, [])), null, true);
  assert.ok("files" in job);
  assert.deepEqual(job.files, []);
});

test("an edit keeps one saved file, removes the other and uploads only the new file", async () => {
  const [keep, remove] = saved.attachments;
  const form = await multipart(jobSubmission(fields, [{ ...keep }, logo], saved));
  assert.equal(form.get("jobId"), saved.id);
  const edit = await readJobSubmission(form, previous, true);
  assert.ok("files" in edit);
  assert.deepEqual(edit.remove, [remove.id]);
  assert.deepEqual(edit.files.map(file => file.name), [logo.name]);
});

function expectRejection(result: Awaited<ReturnType<typeof readJobSubmission>>, status: number) {
  assert.ok("error" in result);
  assert.equal(result.status, status);
}

test("an attachment edit cannot remove another job's file", async () => {
  const form = jobSubmission(fields, saved.attachments, saved);
  form.append("remove", "093172aa-35e2-4778-83a9-6d9803fa3dad");
  expectRejection(await readJobSubmission(form, previous, true), 400);
});

test("stale file removals cannot overwrite a newer job edit", async () => {
  const form = jobSubmission(fields, [], { ...saved, revision: "2026-10-13T09:00:00.000Z" });
  expectRejection(await readJobSubmission(form, previous, true), 409);
});

test("saved attachments count toward the limit", async () => {
  const additions = Array<File>(maxAttachments - saved.attachments.length + 1).fill(logo);
  const overLimit = jobSubmission(fields, [...saved.attachments, ...additions], saved);
  expectRejection(await readJobSubmission(overLimit, previous, true), 400);
});

test("a renamed image cannot pass as a PDF attachment", async () => {
  const renamed = new File([logo], "Brief.pdf", { type: "application/pdf" });
  expectRejection(await readJobSubmission(jobSubmission(fields, [renamed]), null, true), 400);
});

// Storage key requirement: the job form hides files until SUPABASE_SECRET_KEY is set on the running Worker.
test("files are offered only when the storage key is set", () => {
  assert.equal(filesOffered(undefined), false);
  assert.equal(filesOffered(""), false);
  assert.equal(filesOffered("   "), false);
  assert.equal(filesOffered("service-key"), true);
});

test("without the storage key, a save with file fields saves the job without files", async () => {
  const job = await readJobSubmission(await multipart(jobSubmission(fields, [logo, banner])), null, false);
  assert.ok("files" in job);
  assert.deepEqual(job.files, []);
  assert.deepEqual(job.remove, []);
});

test("without the storage key, an edit keeps the saved files and removes nothing", async () => {
  const [keep] = saved.attachments;
  const form = await multipart(jobSubmission(fields, [{ ...keep }], saved));
  const edit = await readJobSubmission(form, previous, false);
  assert.ok("files" in edit);
  assert.deepEqual(edit.files, []);
  assert.deepEqual(edit.remove, []);
});

test("saved files are hidden from pages while the storage key is unset", () => {
  assert.deepEqual(visibleAttachments(saved.attachments, undefined), []);
  assert.deepEqual(visibleAttachments(saved.attachments, "service-key"), saved.attachments);
});

test("an edit loaded without the storage key removes nothing once the key is set", async () => {
  const loaded = { ...saved, attachments: visibleAttachments(saved.attachments, undefined) };
  const form = await multipart(jobSubmission(fields, [], loaded));
  const edit = await readJobSubmission(form, previous, true);
  assert.ok("files" in edit);
  assert.deepEqual(edit.remove, []);
});

test("a form opened without the storage key sends no removals for files it never showed", async () => {
  const opened = openedSaved(saved, false);
  const form = await multipart(jobSubmission(fields, [], opened));
  assert.deepEqual(form.getAll("remove"), []);
  assert.equal(form.get("revision"), saved.revision);
});

test("activating attachments on an open edit adopts the saved files of the same revision", () => {
  const opened = openedSaved({ ...saved, attachments: [] }, false);
  assert.deepEqual(adoptedSaved(opened, saved, 0, true), saved);
  assert.equal(adoptedSaved(opened, { ...saved, revision: "2026-10-15T09:00:00.000Z" }, 0, true), null);
  assert.equal(adoptedSaved(openedSaved(saved, true), saved, 0, false), null);
  assert.equal(adoptedSaved(opened, saved, 1, true), null);
});

test("a later refresh after activation cannot restore files the poster removed", async () => {
  const opened = openedSaved({ ...saved, attachments: [] }, false);
  // The form adopts once: after that its hidden flag is cleared, as JobForm does.
  let hiddenAtOpen = true;
  const adopted = adoptedSaved(opened, saved, 0, hiddenAtOpen);
  assert.ok(adopted);
  hiddenAtOpen = false;
  // A later refresh delivers a distinct object with the same revision and the form now shows no files.
  const laterRefresh = { ...saved, attachments: saved.attachments.map(file => ({ ...file })) };
  assert.equal(adoptedSaved(adopted, laterRefresh, 0, hiddenAtOpen), null);
  const form = await multipart(jobSubmission(fields, [], adopted));
  assert.deepEqual(form.getAll("remove"), saved.attachments.map(file => file.id));
});
