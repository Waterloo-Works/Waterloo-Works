import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { conversionFromStdin, isConversionCli } from "../../scripts/archive-closed-mecka.ts";
import { filterDirectory } from "../search/directory.ts";
import { filterByRole, type Role } from "../search/rolePresets.ts";
import { type TagCluster } from "../search/tagClusters.ts";
import {
  adminArchiveRows, archiveWrite, bookmarkRemoval, canCreateBookmark, decideArchive,
  formatArchiveDate, hideArchiveReason, omitArchived, posterListing, privateArchiveSummary, publicJobFilter,
  RECENT_DECISION_STATUSES, savedListShape, showArchivedLink,
} from "./archive.ts";
import { closureIsDirect, conversionVersions, planConversion, type ClosureReading, type ConversionRow } from "./archiveConversion.ts";
import { savedTab } from "../search/directory.ts";

// Approved archive plan: admin-only archive, private saved summaries, and a guarded conversion
// of the two closed Mecka AI listings. Expected ids are pinned here, not read from the planner.

const IT_ID = "mecka-20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_ID = "mecka-49a29226-4dc9-488e-8b50-ff8136f634d2";
const IT_URL = "https://jobs.ashbyhq.com/mecka.ai/20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_URL = "https://jobs.ashbyhq.com/mecka.ai/49a29226-4dc9-488e-8b50-ff8136f634d2";
const TAKEDOWN = "2026-12-30 05:09:05.541";
const CONVERTED = "2026-12-30 06:00:00.000";
const ROLLED_BACK = "2026-12-30 07:00:00.000";
const REJECTION = "Mecka AI's application link says \"Job not found\".";
const revision = "2026-12-29T17:00:00.000Z";
const evidence = "Ashby showed Job not found on the application page.";
const versions = { convertedAt: CONVERTED, rolledBackAt: ROLLED_BACK };
const admin = {
  preview: false, signedIn: true, isAdmin: true, status: "APPROVED", position: "IT Manager",
  revision, currentRevision: revision, evidence, confirmation: "IT Manager",
};

function row(id: string, position: string, url: string, createdAt: string, patch: Partial<ConversionRow> = {}): ConversionRow {
  return {
    id, company: "Mecka AI", position, createdAt, updatedAt: TAKEDOWN, contactUrl: url,
    status: "REJECTED", reviewedBy: null, rejectionReason: REJECTION, ...patch,
  };
}

function closed(url: string, patch: Partial<ClosureReading> = {}): ClosureReading {
  return { url, body: "Job not found", redirected: false, error: false, ...patch };
}

function closedSet(url: string, patch: Partial<ClosureReading> = {}) {
  return [closed(url, patch), closed(url + "?ref=waterloo.app", patch), closed(url + "/application", patch)];
}

const search = {
  q: "", loc: new Set<string>(), type: new Set<string>(), tags: new Set<TagCluster>(), focus: new Set<Role>(),
};

test("an admin can archive only a published listing, and a stale or unconfirmed request writes nothing", () => {
  assert.deepEqual(decideArchive(admin), { ok: true });
  assert.equal(decideArchive({ ...admin, preview: true }).ok, false);
  assert.equal(decideArchive({ ...admin, signedIn: false }).ok, false);
  assert.equal(decideArchive({ ...admin, isAdmin: false }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "PENDING" }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "REJECTED" }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "ARCHIVED" }).ok, false);
  assert.equal(decideArchive({ ...admin, currentRevision: "2026-12-29T18:00:00.000Z" }).ok, false);
  assert.equal(decideArchive({ ...admin, confirmation: true }).ok, false);
  assert.equal(decideArchive({ ...admin, confirmation: "Electronics Engineer" }).ok, false);
  assert.equal(decideArchive({ ...admin, evidence: "   short   " }).ok, false);
  assert.equal(decideArchive({ ...admin, evidence: "x".repeat(2001) }).ok, false);
  const write = archiveWrite(evidence, new Date("2026-12-30T05:09:05.541Z"));
  assert.equal(write.status, "ARCHIVED");
  assert.equal(write.rejectionReason, null);
  assert.equal(write.reviewedBy, null);
  assert.equal("archiveReason" in hideArchiveReason({ archiveReason: write.archiveReason, position: "IT Manager" }), false);
});

test("recent decisions stay approved or rejected, and the archive link appears only when populated", () => {
  assert.deepEqual([...RECENT_DECISION_STATUSES], ["APPROVED", "REJECTED"]);
  assert.equal(showArchivedLink(0), false);
  assert.equal(showArchivedLink(1), true);
  const older = new Date("2026-12-28T12:00:00.000Z");
  const newer = new Date("2026-12-30T05:09:05.541Z");
  const rows = adminArchiveRows([
    { id: "b", position: "Electronics Engineer", company: "Mecka AI", status: "ARCHIVED", archivedAt: older, archiveReason: evidence },
    { id: "pending", position: "Draft", company: "Mecka AI", status: "PENDING", archivedAt: newer, archiveReason: evidence },
    { id: "rejected", position: "No", company: "Mecka AI", status: "REJECTED", archivedAt: newer, archiveReason: null },
    { id: "a", position: "IT Manager", company: "Mecka AI", status: "ARCHIVED", archivedAt: newer, archiveReason: evidence },
    { id: "blank", position: "Blank", company: "Mecka AI", status: "ARCHIVED", archivedAt: newer, archiveReason: "   " },
  ]);
  assert.deepEqual(rows.map(item => item.id), ["a", "b"]);
});

test("public results stay approved, and an archive summary has no contact or application link", () => {
  assert.equal(publicJobFilter.status, "APPROVED");
  const summary = privateArchiveSummary({
    bookmarkedAt: new Date("2026-12-01T00:00:00.000Z"),
    companyImageUrl: "/company-icons/mecka.png",
    job: {
      id: IT_ID, position: "IT Manager", company: "Mecka AI", location: "Canada, USA",
      employmentType: "FULL_TIME", tags: ["operations"], archivedAt: new Date("2026-12-30T05:09:05.541Z"),
      contactUrl: IT_URL, archiveReason: evidence, companyUrl: "https://mecka.ai", rejectionReason: REJECTION,
    },
  });
  assert.equal(summary?.label, "Archived Dec 29, 2026");
  assert.equal(formatArchiveDate(new Date("2026-12-30T05:09:05.541Z")), "Dec 29, 2026");
  assert.deepEqual(summary && Object.keys(summary).sort(), [
    "archivedAt", "company", "companyImageUrl", "employmentType", "id", "label", "location", "position", "tags",
  ]);
  assert.deepEqual(omitArchived([{ id: IT_ID }, { id: "open" }], [{ id: IT_ID }]).map(item => item.id), ["open"]);
  assert.equal(savedTab(["search", "saved"]), false);
  assert.equal(savedTab(["saved", "search"]), true);
});

test("only the viewer's bookmark from before the archive is shown, and a new save needs an approved job", () => {
  const archivedAt = new Date("2026-12-30T05:09:05.541Z");
  const job = {
    id: "job", position: "IT Manager", company: "Mecka AI", location: "Canada, USA",
    employmentType: "FULL_TIME", tags: ["operations"], archivedAt,
  };
  const before = privateArchiveSummary({
    bookmarkedAt: new Date("2026-12-20T00:00:00.000Z"), job, companyImageUrl: null,
  });
  assert.equal(before?.id, "job");
  assert.equal(privateArchiveSummary({
    bookmarkedAt: archivedAt, job, companyImageUrl: null,
  }), null);
  assert.equal(canCreateBookmark("APPROVED"), true);
  for (const status of ["ARCHIVED", "PENDING", "REJECTED", null]) assert.equal(canCreateBookmark(status), false);
  assert.deepEqual(bookmarkRemoval("ada", "job"), { userId: "ada", jobId: "job" });
  assert.equal(bookmarkRemoval("ada", undefined), null);
  assert.equal(bookmarkRemoval("ada", ""), null);
  assert.equal(bookmarkRemoval("ada", 4), null);
});

test("the poster sees Archived without a reviewer or contact, and a rejection stays a rejection", () => {
  const archived = posterListing({
    status: "ARCHIVED", reviewerName: "Eden", rejectionReason: REJECTION, contactUrl: IT_URL,
  });
  assert.equal(archived.label, "Archived");
  assert.equal(archived.reviewer, null);
  assert.equal(archived.rejectionReason, null);
  assert.equal(archived.contactUrl, null);
  assert.equal(archived.showContact, false);
  const rejected = posterListing({
    status: "REJECTED", reviewerName: "Eden", rejectionReason: "Duplicate", contactUrl: "https://example.com/apply",
  });
  assert.equal(rejected.label, "Rejected");
  assert.equal(rejected.showContact, true);
  assert.equal(rejected.rejectionReason, "Duplicate");
});

test("zero archived jobs add no filler, and a mixed saved list keeps both sections", () => {
  assert.deepEqual(savedListShape(0, 0), { showApproved: false, showArchived: false, showEmpty: true });
  assert.deepEqual(savedListShape(0, 2), { showApproved: false, showArchived: true, showEmpty: false });
  assert.equal(savedListShape(3, 2).showApproved, true);
  assert.equal(savedListShape(3, 0).showArchived, false);
});

test("saved search uses the directory filters, including type and tags", () => {
  const rows = [
    {
      id: IT_ID, position: "IT Manager", company: "Mecka AI", location: "Canada, USA",
      employmentType: "FULL_TIME", tags: ["operations"], companyImageUrl: null,
      archivedAt: "2026-12-30T05:09:05.541Z", label: "Archived Dec 29, 2026",
    },
    {
      id: ELECTRONICS_ID, position: "Electronics Engineer", company: "Mecka AI", location: "Toronto, New York",
      employmentType: "PART_TIME", tags: ["hardware"], companyImageUrl: null,
      archivedAt: "2026-12-30T05:09:05.541Z", label: "Archived Dec 29, 2026",
    },
  ];
  assert.deepEqual(filterDirectory(rows, { ...search, q: "electronics" }).map(item => item.id), [ELECTRONICS_ID]);
  assert.equal(filterDirectory(rows, { ...search, q: "electronics" })[0].label, "Archived Dec 29, 2026");
  assert.deepEqual(filterDirectory(rows, { ...search, type: new Set(["FULL_TIME"]) }).map(item => item.id), [IT_ID]);
  assert.deepEqual(filterDirectory(rows, { ...search, tags: new Set<TagCluster>(["hardware"]) }).map(item => item.id), [ELECTRONICS_ID]);
  assert.deepEqual(filterByRole(rows, new Set(["engineering"])).results.map(item => item.id), [ELECTRONICS_ID]);
});

test("conversion selects only the two exact Mecka rows after every reading shows the closure page", () => {
  const it = row(IT_ID, "IT Manager", IT_URL, "2026-12-01 02:02:55.417");
  const electronics = row(ELECTRONICS_ID, "Electronics Engineer", ELECTRONICS_URL, "2026-10-07 16:49:14.370", { updatedAt: "2026-12-30 06:00:00.000" });
  const mechanical = row("mecka-mechanical-engineer", "Mechanical Engineer", "https://jobs.ashbyhq.com/mecka.ai/mechanical", "2026-10-01 00:00:00.000", {
    status: "APPROVED", rejectionReason: null, contactUrl: "https://jobs.ashbyhq.com/mecka.ai/mechanical",
  });
  const planned = planConversion([it, electronics, mechanical], [...closedSet(IT_URL), ...closedSet(ELECTRONICS_URL)], versions);
  assert.deepEqual(planned.convert.map(item => item.id), [IT_ID]);
  assert.equal(planned.convert[0].sql.includes(CONVERTED), true);
  assert.equal(planned.convert[0].sql.includes(TAKEDOWN), true);
  assert.equal(planned.convert[0].rollback.includes(CONVERTED), true);
  assert.equal(planned.convert[0].rollback.includes(ROLLED_BACK), true);
  assert.equal(planned.convert.some(item => item.id === mechanical.id), false);
  assert.equal(planned.skipped.find(item => item.id === ELECTRONICS_ID)?.reason, "version");
  assert.equal(planned.skipped.find(item => item.id === mechanical.id)?.reason, "excluded");

  const form = closedSet(IT_URL).map((reading, index) => index === 2 ? closed(reading.url, { body: "<form>Apply now</form>" }) : reading);
  assert.equal(planConversion([it], form, versions).convert.length, 0);
  assert.equal(closureIsDirect(closedSet(IT_URL, { body: "See also Job not found" }), "20c9c82d-6e5b-48bd-9883-4c14338bddbf"), false);
  assert.equal(closureIsDirect([closed(IT_URL), closed(IT_URL + "?ref=waterloo.app")], "20c9c82d-6e5b-48bd-9883-4c14338bddbf"), false);
  assert.equal(closureIsDirect([{ url: IT_URL, body: "Job not found" }], "20c9c82d-6e5b-48bd-9883-4c14338bddbf"), false);
  const incomplete = closedSet(IT_URL).map((reading, index) => index === 0 ? { url: reading.url, body: reading.body } : reading);
  assert.equal(closureIsDirect(incomplete, "20c9c82d-6e5b-48bd-9883-4c14338bddbf"), false);
  assert.equal(closureIsDirect([closed(IT_URL + "/application", { body: "<form>Apply now</form>" })], "20c9c82d-6e5b-48bd-9883-4c14338bddbf"), false);
  assert.equal(planConversion([it], closedSet(IT_URL), { convertedAt: TAKEDOWN, rolledBackAt: ROLLED_BACK }).convert.length, 0);
  assert.equal(planConversion([it], closedSet(IT_URL), { convertedAt: ROLLED_BACK, rolledBackAt: CONVERTED }).convert.length, 0);
  assert.equal(conversionVersions({ convertedAt: CONVERTED, rolledBackAt: "2026-12-32 00:00:00.000" }), false);
  assert.equal(conversionVersions({ convertedAt: CONVERTED, rolledBackAt: "2026-12-30 24:00:00.000" }), false);
  assert.equal(conversionVersions({ convertedAt: CONVERTED, rolledBackAt: "2026-12-30 06:00:59.999" }), true);
  assert.equal(conversionVersions({ convertedAt: CONVERTED, rolledBackAt: "2026-12-30 06:00:60.000" }), false);
});

test("the migration adds columns only, and preparation prints only a verified match", () => {
  const migration = readFileSync(new URL("../../prisma/migrations/manual_job_archive.sql", import.meta.url), "utf8");
  const check = readFileSync(new URL("../../prisma/migrations/manual_job_archive_check.sql", import.meta.url), "utf8");
  for (const sql of [migration, check]) assert.equal(/\b(UPDATE|DELETE|DROP)\b/i.test(sql), false);
  assert.match(migration, /ADD VALUE 'ARCHIVED'/);
  assert.match(migration, /ADD COLUMN "archivedAt"/);
  const input = {
    rows: [row(IT_ID, "IT Manager", IT_URL, "2026-12-01 02:02:55.417")],
    readings: closedSet(IT_URL),
    convertedAt: CONVERTED,
    rolledBackAt: ROLLED_BACK,
  };
  const ready = conversionFromStdin(JSON.stringify(input));
  assert.equal(ready.error, undefined);
  assert.deepEqual(ready.statements.map(item => item.id), [IT_ID]);
  assert.equal(ready.statements.some(item => item.sql.includes("Mechanical Engineer")), false);
  assert.deepEqual(conversionFromStdin("{"), { statements: [], skipped: [], error: "input" });
  const missed = conversionFromStdin(JSON.stringify({ ...input, readings: closedSet(IT_URL, { body: "This job is unlisted" }) }));
  assert.equal(missed.statements.length, 0);
  assert.equal(conversionFromStdin(JSON.stringify({ ...input, readings: [{ url: IT_URL, body: "Job not found" }] })).error, "input");
  const script = fileURLToPath(new URL("../../scripts/archive-closed-mecka.ts", import.meta.url));
  assert.equal(isConversionCli("file:///tmp/My%20Folder/archive-closed-mecka.ts", "/tmp/My Folder/archive-closed-mecka.ts"), true);
  const child = spawnSync(process.execPath, ["--experimental-strip-types", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script], {
    input: JSON.stringify(input), encoding: "utf8",
  });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout).statements.map((item: { id: string }) => item.id), [IT_ID]);
  assert.equal(missed.skipped.find(item => item.id === IT_ID)?.reason, "closure");
});
