import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { archiveUpdate, bookmarkRemoval, decideArchive, priorArchiveSelect, privateArchiveSummary, publicJobFilter } from "./archive.ts";
import { prepareConversion, type ClosureReading, type ConversionRow } from "./archiveConversion.ts";

// Approved archive plan: run the migration, the archive write, public filter, conversion and
// per-row rollback on a disposable database. Expected ids are pinned, not copied from the planner.

const IT_ID = "mecka-20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_ID = "mecka-49a29226-4dc9-488e-8b50-ff8136f634d2";
const IT_URL = "https://jobs.ashbyhq.com/mecka.ai/20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_URL = "https://jobs.ashbyhq.com/mecka.ai/49a29226-4dc9-488e-8b50-ff8136f634d2";
const TAKEDOWN = "2026-12-30 05:09:05.541";
const CONVERTED = "2026-12-30 06:00:00.000";
const ROLLED_BACK = "2026-12-30 07:00:00.000";
const REJECTION = "Mecka AI's application link says \"Job not found\".";
const PUBLISHED = "published-role";
const REVISION = "2026-12-29T17:00:00.000Z";

function row(id: string, position: string, url: string, createdAt: string): ConversionRow {
  return {
    id, company: "Mecka AI", position, createdAt, updatedAt: TAKEDOWN, contactUrl: url,
    status: "REJECTED", reviewedBy: null, rejectionReason: REJECTION,
  };
}

function closed(url: string): ClosureReading {
  return { url, body: "Job not found", redirected: false, error: false };
}

function closedSet(url: string) {
  return [closed(url), closed(url + "?ref=waterloo.app"), closed(url + "/application")];
}

test("a disposable database archives a confirmed listing and rolls back only the matching row", async () => {
  const db = new PGlite();
  await db.exec(`
    CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
    CREATE TABLE public."Job" (
      id text primary key,
      company text not null,
      position text not null,
      location text not null default '',
      "employmentType" text not null default 'FULL_TIME',
      tags text[] not null default '{}',
      "companyUrl" text,
      "contactUrl" text,
      status "JobStatus" not null,
      "reviewedBy" text,
      "rejectionReason" text,
      "createdAt" timestamp(3) not null,
      "updatedAt" timestamp(3) not null
    );
    CREATE TABLE public."Bookmark" (
      id text primary key,
      "userId" text not null,
      "jobId" text not null,
      "createdAt" timestamp(3) not null
    );
  `);
  await db.exec(readFileSync(new URL("../../prisma/migrations/manual_job_archive.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../prisma/migrations/manual_job_archive_check.sql", import.meta.url), "utf8"));

  await db.query(`INSERT INTO public."Job" (id, company, position, location, "employmentType", tags, "companyUrl", "contactUrl", status, "reviewedBy", "rejectionReason", "createdAt", "updatedAt") VALUES
    ($1, 'Mecka AI', 'IT Manager', 'Canada, USA', 'FULL_TIME', ARRAY['operations'], 'https://mecka.ai', $2, 'REJECTED', NULL, $3, '2026-12-01 02:02:55.417', $4),
    ($5, 'Mecka AI', 'Electronics Engineer', 'Toronto, New York', 'PART_TIME', ARRAY['hardware'], 'https://mecka.ai', $6, 'REJECTED', NULL, $3, '2026-10-07 16:49:14.370', $4),
    ('live-role', 'Mecka AI', 'Mechanical Engineer', 'Toronto', 'FULL_TIME', ARRAY['hardware'], 'https://mecka.ai', 'https://jobs.ashbyhq.com/mecka.ai/mechanical', 'APPROVED', NULL, NULL, '2026-10-01 00:00:00.000', $4),
    ($7, 'Mecka AI', 'Published role', 'Toronto', 'FULL_TIME', ARRAY['engineering'], 'https://mecka.ai', 'https://jobs.ashbyhq.com/mecka.ai/published', 'APPROVED', NULL, NULL, '2026-11-01 00:00:00.000', $8)`,
    [IT_ID, IT_URL, REJECTION, TAKEDOWN, ELECTRONICS_ID, ELECTRONICS_URL, PUBLISHED, REVISION]);
  await db.query(`INSERT INTO public."Job" (id, company, position, "contactUrl", status, "reviewedBy", "rejectionReason", "createdAt", "updatedAt")
    VALUES ('decoy-it', 'Mecka AI', 'IT Manager', $1, 'REJECTED', NULL, $2, '2026-12-01 02:02:55.417', '2026-12-30 04:00:00.000')`, [IT_URL, REJECTION]);
  await db.query(`INSERT INTO public."Bookmark" (id, "userId", "jobId", "createdAt") VALUES
    ('save-1', 'ada', $1, '2026-12-01 00:00:00.000'),
    ('save-ada-2', 'ada', $2, '2026-10-01 00:00:00.000'),
    ('save-2', 'bao', $2, '2026-10-01 00:00:00.000')`, [IT_ID, ELECTRONICS_ID]);

  const request = {
    preview: false, signedIn: true, isAdmin: false, status: "APPROVED", position: "Published role",
    revision: REVISION, currentRevision: REVISION,
    evidence: "Ashby showed Job not found on the application page.", confirmation: "Published role",
  };
  assert.equal(decideArchive(request).ok, false);
  assert.equal(decideArchive({ ...request, isAdmin: true }).ok, true);
  const evidence = "Ashby showed Job not found on the application page.";
  const at = new Date("2026-12-30T05:09:05.541Z");
  const apply = (update: ReturnType<typeof archiveUpdate>) => db.query(`
    UPDATE public."Job"
    SET status = $1::"JobStatus", "archivedAt" = $2, "archiveReason" = $3, "rejectionReason" = $4, "reviewedBy" = $5
    WHERE id = $6 AND status = $7::"JobStatus" AND "updatedAt" = $8`,
    [update.data.status, update.data.archivedAt, update.data.archiveReason, update.data.rejectionReason, update.data.reviewedBy,
      update.where.id, update.where.status, update.where.updatedAt]);
  const missed = await apply(archiveUpdate(PUBLISHED, "2026-12-30T08:00:00.000Z", evidence, at));
  assert.equal(missed.affectedRows, 0);
  const written = await apply(archiveUpdate(PUBLISHED, REVISION, evidence, at));
  assert.equal(written.affectedRows, 1);

  const plan = prepareConversion({
    rows: [
      row(IT_ID, "IT Manager", IT_URL, "2026-12-01 02:02:55.417"),
      row(ELECTRONICS_ID, "Electronics Engineer", ELECTRONICS_URL, "2026-10-07 16:49:14.370"),
    ],
    readings: [...closedSet(IT_URL), ...closedSet(ELECTRONICS_URL)],
    convertedAt: CONVERTED,
    rolledBackAt: ROLLED_BACK,
  });
  assert.deepEqual(plan.statements.map(item => item.id), [IT_ID, ELECTRONICS_ID]);
  for (const statement of plan.statements) await db.exec(statement.sql);
  await db.query(`INSERT INTO public."Bookmark" (id, "userId", "jobId", "createdAt") VALUES
    ('save-late', 'late', $1, '2026-12-30 08:00:00.000'),
    ('save-same', 'same', $1, $2)`, [IT_ID, TAKEDOWN]);
  const early = await db.query<Record<string, unknown>>(priorArchiveSelect, ["ada"]);
  assert.deepEqual(early.rows.map(row => row.id).sort(), [ELECTRONICS_ID, IT_ID].sort());
  assert.equal(Object.hasOwn(early.rows[0], "contactUrl"), false);
  assert.equal(Object.hasOwn(early.rows[0], "archiveReason"), false);
  assert.equal(Object.hasOwn(early.rows[0], "rejectionReason"), false);
  const late = await db.query<{ id: string }>(priorArchiveSelect, ["late"]);
  assert.deepEqual(late.rows, []);
  const sameInstant = await db.query<{ id: string }>(priorArchiveSelect, ["same"]);
  assert.deepEqual(sameInstant.rows, []);
  const unrelated = await db.query<{ id: string }>(priorArchiveSelect, ["nobody"]);
  assert.deepEqual(unrelated.rows, []);
  const decoyWrite = await db.query(plan.statements[0].sql.replaceAll(IT_ID, "decoy-it"));
  assert.equal(decoyWrite.affectedRows, 0);

  const visible = await db.query<{ id: string }>(`SELECT id FROM public."Job" WHERE status = $1 ORDER BY id`, [publicJobFilter.status]);
  assert.deepEqual(visible.rows.map(item => item.id), ["live-role"]);

  const stored = await db.query<{
    id: string; position: string; company: string; location: string; employmentType: string; tags: string[];
    companyUrl: string; contactUrl: string; archiveReason: string; archivedAt: Date; rejectionReason: string | null;
  }>(`SELECT id, position, company, location, "employmentType", tags, "companyUrl", "contactUrl", "archiveReason", "archivedAt", "rejectionReason"
    FROM public."Job" WHERE id = $1`, [IT_ID]);
  const summary = privateArchiveSummary({
    bookmarkedAt: new Date("2026-12-01T00:00:00.000Z"),
    job: stored.rows[0],
    companyImageUrl: null,
  });
  assert.equal(summary?.id, IT_ID);
  assert.deepEqual(summary && Object.keys(summary).sort(), [
    "archivedAt", "company", "companyImageUrl", "employmentType", "id", "label", "location", "position", "tags",
  ]);

  await db.query(`UPDATE public."Job" SET "updatedAt" = timestamp '2026-12-30 08:00:00.000' WHERE id = $1`, [IT_ID]);
  const blocked = await db.query(plan.statements.find(item => item.id === IT_ID)!.rollback);
  assert.equal(blocked.affectedRows, 0);
  const still = await db.query<{ status: string }>(`SELECT status::text AS status FROM public."Job" WHERE id = $1`, [IT_ID]);
  assert.equal(still.rows[0].status, "ARCHIVED");
  await db.query(plan.statements.find(item => item.id === ELECTRONICS_ID)!.rollback);
  const restored = await db.query<{ status: string; updatedAt: string }>(
    `SELECT status::text AS status, to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt" FROM public."Job" WHERE id = $1`,
    [ELECTRONICS_ID]);
  assert.equal(restored.rows[0].status, "REJECTED");
  assert.equal(restored.rows[0].updatedAt, ROLLED_BACK);

  const removal = bookmarkRemoval("ada", IT_ID);
  assert.deepEqual(removal, { userId: "ada", jobId: IT_ID });
  assert.equal(bookmarkRemoval("ada", undefined), null);
  await db.query(`DELETE FROM public."Bookmark" WHERE "userId" = $1 AND "jobId" = $2`, [removal!.userId, removal!.jobId]);
  const left = await db.query<{ id: string }>(`SELECT id FROM public."Bookmark" ORDER BY id`);
  assert.deepEqual(left.rows.map(item => item.id), ["save-2", "save-ada-2", "save-late", "save-same"]);
  await db.close();
});
