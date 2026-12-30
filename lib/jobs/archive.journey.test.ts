import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { decideArchive } from "./archive.ts";
import { prepareConversion, type ClosureReading, type ConversionRow } from "./archiveConversion.ts";

// Approved archive plan: exercise the migration, conversion, rollback, archive write and
// saved removal on a disposable database. Expected ids are pinned, not copied from the planner.

const IT_ID = "mecka-20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_ID = "mecka-49a29226-4dc9-488e-8b50-ff8136f634d2";
const IT_URL = "https://jobs.ashbyhq.com/mecka.ai/20c9c82d-6e5b-48bd-9883-4c14338bddbf";
const ELECTRONICS_URL = "https://jobs.ashbyhq.com/mecka.ai/49a29226-4dc9-488e-8b50-ff8136f634d2";
const TAKEDOWN = "2026-12-30 05:09:05.541";
const CONVERTED = "2026-12-30 06:00:00.000";
const ROLLED_BACK = "2026-12-30 07:00:00.000";
const REJECTION = "Mecka AI's application link says \"Job not found\".";

function row(id: string, position: string, url: string, createdAt: string): ConversionRow {
  return {
    id, company: "Mecka AI", position, createdAt, updatedAt: TAKEDOWN, contactUrl: url,
    status: "REJECTED", reviewedBy: null, rejectionReason: REJECTION,
  };
}

function closed(url: string): ClosureReading {
  return { url, body: "Job not found", redirected: false, error: false };
}

function closedPair(url: string) {
  return [closed(url), closed(url + "?ref=waterloo.app")];
}

test("a disposable database archives only a confirmed match and keeps linked rows", async () => {
  const db = new PGlite();
  await db.exec(`
    CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
    CREATE TABLE public."Job" (
      id text primary key,
      company text not null,
      position text not null,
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
    CREATE TABLE public."Application" (
      id text primary key,
      "userId" text not null,
      "jobId" text not null
    );
  `);
  await db.exec(readFileSync(new URL("../../prisma/migrations/manual_job_archive.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../prisma/migrations/manual_job_archive_check.sql", import.meta.url), "utf8"));

  await db.query(`INSERT INTO public."Job" (id, company, position, "contactUrl", status, "reviewedBy", "rejectionReason", "createdAt", "updatedAt") VALUES
    ($1, 'Mecka AI', 'IT Manager', $2, 'REJECTED', NULL, $3, '2026-12-01 02:02:55.417', $4),
    ($5, 'Mecka AI', 'Electronics Engineer', $6, 'REJECTED', NULL, $3, '2026-10-07 16:49:14.370', $4),
    ('live-role', 'Mecka AI', 'Mechanical Engineer', 'https://jobs.ashbyhq.com/mecka.ai/mechanical', 'APPROVED', NULL, NULL, '2026-10-01 00:00:00.000', $4)`,
    [IT_ID, IT_URL, REJECTION, TAKEDOWN, ELECTRONICS_ID, ELECTRONICS_URL]);
  await db.query(`INSERT INTO public."Job" (id, company, position, "contactUrl", status, "reviewedBy", "rejectionReason", "createdAt", "updatedAt")
    VALUES ('decoy-it', 'Mecka AI', 'IT Manager', $1, 'REJECTED', NULL, $2, '2026-12-01 02:02:55.417', '2026-12-30 04:00:00.000')`, [IT_URL, REJECTION]);
  await db.query(`INSERT INTO public."Bookmark" (id, "userId", "jobId", "createdAt") VALUES
    ('save-1', 'ada', $1, '2026-12-01 00:00:00.000'),
    ('save-2', 'bao', $2, '2026-10-01 00:00:00.000')`, [IT_ID, ELECTRONICS_ID]);
  await db.query(`INSERT INTO public."Application" (id, "userId", "jobId") VALUES ('app-1', 'ada', $1)`, [IT_ID]);

  const refused = decideArchive({
    preview: false, signedIn: true, isAdmin: false, status: "APPROVED", position: "Mechanical Engineer",
    revision: "2026-12-30T05:09:05.541Z", currentRevision: "2026-12-30T05:09:05.541Z",
    evidence: "Ashby showed Job not found on the application page.", confirmation: "Mechanical Engineer",
  });
  assert.equal(refused.ok, false);

  const plan = prepareConversion({
    rows: [
      row(IT_ID, "IT Manager", IT_URL, "2026-12-01 02:02:55.417"),
      row(ELECTRONICS_ID, "Electronics Engineer", ELECTRONICS_URL, "2026-10-07 16:49:14.370"),
    ],
    readings: [...closedPair(IT_URL), ...closedPair(ELECTRONICS_URL)],
    convertedAt: CONVERTED,
    rolledBackAt: ROLLED_BACK,
  });
  assert.deepEqual(plan.statements.map(item => item.id), [IT_ID, ELECTRONICS_ID]);
  for (const statement of plan.statements) await db.exec(statement.sql);
  const decoyWrite = await db.query(plan.statements[0].sql.replaceAll(IT_ID, "decoy-it"));
  assert.equal(decoyWrite.affectedRows, 0);

  const archived = await db.query<{ id: string; status: string; updatedAt: Date }>(
    `SELECT id, status::text AS status, "updatedAt" FROM public."Job" WHERE status = 'ARCHIVED' ORDER BY id`);
  assert.deepEqual(archived.rows.map(item => item.id), [ELECTRONICS_ID, IT_ID].sort());
  const live = await db.query<{ id: string }>(`SELECT id FROM public."Job" WHERE status = 'APPROVED'`);
  assert.deepEqual(live.rows.map(item => item.id), ["live-role"]);
  const applications = await db.query<{ id: string }>(`SELECT id FROM public."Application"`);
  assert.deepEqual(applications.rows.map(item => item.id), ["app-1"]);

  const savedFor = (userId: string) => db.query<{ id: string }>(`
    SELECT j.id FROM public."Bookmark" AS b
    JOIN public."Job" AS j ON j.id = b."jobId"
    WHERE b."userId" = $1 AND j.status = 'ARCHIVED' AND b."createdAt" < j."archivedAt"
    ORDER BY j.id`, [userId]);
  assert.deepEqual((await savedFor("ada")).rows.map(item => item.id), [IT_ID]);
  assert.deepEqual((await savedFor("bao")).rows.map(item => item.id), [ELECTRONICS_ID]);
  await db.query(`DELETE FROM public."Bookmark" WHERE "userId" = 'ada' AND "jobId" = $1`, [IT_ID]);
  assert.deepEqual((await savedFor("ada")).rows.map(item => item.id), []);
  assert.deepEqual((await savedFor("bao")).rows.map(item => item.id), [ELECTRONICS_ID]);

  const stale = await db.query(`UPDATE public."Job" SET status = 'REJECTED' WHERE id = $1 AND "updatedAt" = timestamp '2026-12-30 08:00:00.000'`, [IT_ID]);
  assert.equal(stale.affectedRows, 0);
  await db.exec(plan.statements.find(item => item.id === IT_ID)!.rollback);
  const restored = await db.query<{ status: string; updatedAt: string }>(
    `SELECT status::text AS status, to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt" FROM public."Job" WHERE id = $1`, [IT_ID]);
  assert.equal(restored.rows[0].status, "REJECTED");
  assert.equal(restored.rows[0].updatedAt, ROLLED_BACK);
  assert.deepEqual((await savedFor("bao")).rows.map(item => item.id), [ELECTRONICS_ID]);
  await db.query(`DELETE FROM public."Bookmark" WHERE "userId" = 'bao' AND "jobId" = $1`, [ELECTRONICS_ID]);
  assert.deepEqual((await savedFor("bao")).rows.map(item => item.id), []);
  assert.deepEqual((await db.query<{ id: string }>(`SELECT id FROM public."Application"`)).rows.map(item => item.id), ["app-1"]);
  await db.close();
});
