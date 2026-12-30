import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { conversionEntry, preparedStatements } from "../../scripts/archive-closed-mecka.ts";
import {
  CLOSURE_EVIDENCE, EXCLUDED_TITLE, MECKA_COMPANY, MECKA_TARGETS, ORIGINAL_REJECTION, TAKEDOWN_TIMESTAMP,
  adminArchiveRows, applicationUrls, archiveWrite, canCreateBookmark, closureIsDirect, conversionWriteAllowed,
  decideArchive, formatArchiveDate, isPublicListing, planConversion, posterListing, privateArchiveSummary,
  RECENT_DECISION_STATUSES, savedListShape, showArchivedLink, type ConversionRow, type ClosureReading,
} from "./archive.ts";

// Approved archive plan: a separate archived status, private saved summaries, and a guarded
// conversion of the two closed Mecka AI listings only.

const revision = "2026-12-29T17:00:00.000Z";
const evidence = "Ashby showed Job not found on the application page.";
const admin = {
  preview: false, signedIn: true, isAdmin: true, status: "APPROVED",
  revision, currentRevision: revision, evidence, confirmed: true,
};

function row(target: typeof MECKA_TARGETS[number], patch: Partial<ConversionRow> = {}): ConversionRow {
  return {
    id: target.id, company: MECKA_COMPANY, position: target.title,
    createdAt: target.createdAt, updatedAt: TAKEDOWN_TIMESTAMP,
    contactUrl: applicationUrls(target.ashbyId)[0], status: "REJECTED",
    reviewedBy: null, rejectionReason: ORIGINAL_REJECTION, ...patch,
  };
}

function closed(target: typeof MECKA_TARGETS[number], patch: Partial<ClosureReading> = {}): ClosureReading {
  return { url: applicationUrls(target.ashbyId)[0], body: "Job not found", redirected: false, error: false, ...patch };
}

test("an admin can archive only a published listing, and a stale or preview request writes nothing", () => {
  assert.deepEqual(decideArchive(admin), { ok: true });
  assert.equal(decideArchive({ ...admin, preview: true }).ok, false);
  assert.equal(decideArchive({ ...admin, signedIn: false }).ok, false);
  assert.equal(decideArchive({ ...admin, isAdmin: false }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "PENDING" }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "REJECTED" }).ok, false);
  assert.equal(decideArchive({ ...admin, status: "ARCHIVED" }).ok, false);
  assert.equal(decideArchive({ ...admin, currentRevision: "2026-12-29T18:00:00.000Z" }).ok, false);
  assert.equal(decideArchive({ ...admin, confirmed: false }).ok, false);
  assert.equal(decideArchive({ ...admin, evidence: "closed" }).ok, false);
  const write = archiveWrite(evidence, new Date("2026-12-30T05:09:05.541Z"));
  assert.deepEqual(Object.keys(write).sort(), ["archiveReason", "archivedAt", "rejectionReason", "reviewedBy", "status"]);
  assert.equal(write.status, "ARCHIVED");
  assert.equal(write.rejectionReason, null);
  assert.equal(write.reviewedBy, null);
});

test("recent decisions stay approved or rejected, and the archive link appears only when populated", () => {
  assert.deepEqual([...RECENT_DECISION_STATUSES], ["APPROVED", "REJECTED"]);
  assert.equal(RECENT_DECISION_STATUSES.includes("ARCHIVED" as "APPROVED"), false);
  assert.equal(showArchivedLink(0), false);
  assert.equal(showArchivedLink(2), true);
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
  for (const status of ["PENDING", "REJECTED", "ARCHIVED"]) assert.equal(isPublicListing(status), false);
  assert.equal(isPublicListing("APPROVED"), true);
  const summary = privateArchiveSummary({
    bookmarkUserId: "ada", bookmarkedAt: new Date("2026-12-01T00:00:00.000Z"),
    archivedAt: new Date("2026-12-30T05:09:05.541Z"), status: "ARCHIVED",
    job: { id: MECKA_TARGETS[0].id, position: "IT Manager", company: "Mecka AI", location: "Canada, USA", companyImageUrl: "/company-icons/mecka.png" },
  }, "ada");
  assert.equal(summary?.label, "Archived Dec 29, 2026");
  assert.equal(formatArchiveDate(new Date("2026-12-30T05:09:05.541Z")), "Dec 29, 2026");
  assert.equal("contact" in (summary ?? {}), false);
  assert.equal("contactUrl" in (summary ?? {}), false);
  assert.equal("archiveReason" in (summary ?? {}), false);
});

test("only the viewer's bookmark from before the archive is shown, and a new save is refused", () => {
  const archivedAt = new Date("2026-12-30T05:09:05.541Z");
  const job = { id: "job", position: "IT Manager", company: "Mecka AI", location: "Canada, USA", companyImageUrl: null };
  const before = privateArchiveSummary({
    bookmarkUserId: "ada", bookmarkedAt: new Date("2026-12-20T00:00:00.000Z"), archivedAt, status: "ARCHIVED", job,
  }, "ada");
  assert.equal(before?.id, "job");
  assert.equal(privateArchiveSummary({
    bookmarkUserId: "ada", bookmarkedAt: archivedAt, archivedAt, status: "ARCHIVED", job,
  }, "ada"), null);
  assert.equal(privateArchiveSummary({
    bookmarkUserId: "ada", bookmarkedAt: new Date("2026-12-20T00:00:00.000Z"), archivedAt, status: "ARCHIVED", job,
  }, "bao"), null);
  assert.equal(privateArchiveSummary({
    bookmarkUserId: "ada", bookmarkedAt: new Date("2026-12-20T00:00:00.000Z"), archivedAt, status: "REJECTED", job,
  }, "ada"), null);
  assert.equal(canCreateBookmark("ARCHIVED"), false);
  assert.equal(canCreateBookmark("APPROVED"), true);
  assert.equal(canCreateBookmark(null), true);
});

test("the poster sees Archived without a reviewer or application link, and a rejection stays a rejection", () => {
  const archived = posterListing({
    status: "ARCHIVED", reviewerName: "Eden", rejectionReason: ORIGINAL_REJECTION, contactUrl: "https://jobs.ashbyhq.com/mecka.ai/job",
  });
  assert.equal(archived.label, "Archived");
  assert.equal(archived.reviewer, null);
  assert.equal(archived.rejectionReason, null);
  assert.equal(archived.contactUrl, null);
  assert.equal(archived.apply, false);
  const rejected = posterListing({
    status: "REJECTED", reviewerName: "Eden", rejectionReason: "Duplicate", contactUrl: "https://example.com/apply",
  });
  assert.equal(rejected.label, "Rejected");
  assert.equal(rejected.reviewer, "Eden");
  assert.equal(rejected.rejectionReason, "Duplicate");
});

test("zero archived jobs add no filler, and a mixed saved list keeps both sections", () => {
  assert.deepEqual(savedListShape(0, 0), { showApproved: false, showArchived: false, showEmpty: true, showArchiveFiller: false });
  assert.deepEqual(savedListShape(0, 2), { showApproved: false, showArchived: true, showEmpty: false, showArchiveFiller: false });
  assert.deepEqual(savedListShape(3, 2).showApproved, true);
  assert.equal(savedListShape(3, 2).showArchiveFiller, false);
});

test("conversion selects only the two exact Mecka rows after direct closure evidence", () => {
  const [it, electronics] = MECKA_TARGETS;
  const mechanical: ConversionRow = {
    id: "mecka-mechanical-engineer", company: MECKA_COMPANY, position: EXCLUDED_TITLE,
    createdAt: "2026-10-01 00:00:00.000", updatedAt: TAKEDOWN_TIMESTAMP,
    contactUrl: "https://jobs.ashbyhq.com/mecka.ai/mechanical", status: "APPROVED",
    reviewedBy: null, rejectionReason: null,
  };
  const planned = planConversion([
    row(it),
    row(electronics, { updatedAt: "2026-12-30 06:00:00.000" }),
    mechanical,
  ], [closed(it), closed(electronics)]);
  assert.deepEqual(planned.convert.map(item => item.title), ["IT Manager"]);
  assert.equal(planned.convert.some(item => item.id === mechanical.id), false);
  assert.equal(planned.convert[0].sql.includes(electronics.id), false);
  assert.equal(planned.convert[0].sql.includes(TAKEDOWN_TIMESTAMP), true);
  assert.equal(planned.convert[0].sql.includes(CLOSURE_EVIDENCE.replaceAll("'", "''")), true);
  assert.equal(planned.convert[0].rollback.includes("status = 'REJECTED'"), true);
  assert.equal(planned.convert[0].rollback.includes(it.id), true);
  assert.equal(planned.skipped.find(item => item.id === electronics.id)?.reason, "version");
  assert.equal(planned.skipped.find(item => item.id === mechanical.id)?.reason, "excluded");

  const missingClosure = planConversion([row(it)], [closed(it, { body: "This job is unlisted", redirected: false })]);
  assert.equal(missingClosure.convert.length, 0);
  assert.equal(missingClosure.skipped.find(item => item.id === it.id)?.reason, "closure");
  assert.equal(closureIsDirect(closed(it, { redirected: true }), it.ashbyId), false);
  assert.equal(closureIsDirect(closed(it, { error: true, body: "Job not found" }), it.ashbyId), false);
  assert.equal(closureIsDirect(closed(it, { url: "https://example.com/other" }), it.ashbyId), false);
});

test("the migration adds columns only, and the conversion entry refuses a write without consent", () => {
  const migration = readFileSync(new URL("../../prisma/migrations/manual_job_archive.sql", import.meta.url), "utf8");
  const check = readFileSync(new URL("../../prisma/migrations/manual_job_archive_check.sql", import.meta.url), "utf8");
  for (const sql of [migration, check]) {
    assert.equal(/\b(UPDATE|DELETE|DROP)\b/i.test(sql), false);
  }
  assert.match(migration, /ADD VALUE 'ARCHIVED'/);
  assert.match(migration, /ADD COLUMN "archivedAt"/);
  assert.equal(conversionWriteAllowed({ readersReady: false, liveWrite: true }), false);
  assert.equal(conversionWriteAllowed({ readersReady: true, liveWrite: false }), false);
  assert.equal(conversionWriteAllowed({ readersReady: true, liveWrite: true }), true);
  assert.deepEqual(conversionEntry({}), { wrote: false, reason: "consent" });
  assert.deepEqual(conversionEntry({
    ARCHIVE_READERS_READY: "1", ARCHIVE_LIVE_CONSENT: "1", ARCHIVE_DATABASE_URL: "postgres://isolated/unused",
  }), { wrote: false, reason: "not run from this entry" });
  const prepared = preparedStatements();
  assert.deepEqual(prepared.map(item => item.title), ["IT Manager", "Electronics Engineer"]);
  assert.equal(prepared.some(item => item.sql.includes("Mechanical Engineer")), false);
  assert.equal(prepared.every(item => item.rollback.includes(item.id)), true);
});
