-- Additive archive columns. Changes no existing rows.
-- Apply this file and let it commit before manual_job_archive_check.sql.
-- PostgreSQL cannot use a new enum value until the statement that adds it has committed,
-- so the status check lives in the second file.
-- Existing rows stay pending, approved or rejected. Do not write ARCHIVED until both sites
-- run the reader that understands it, and only with separate consent.

ALTER TYPE "JobStatus" ADD VALUE 'ARCHIVED';

ALTER TABLE public."Job"
  ADD COLUMN "archivedAt" timestamp(3),
  ADD COLUMN "archiveReason" text;

CREATE INDEX "Job_archivedAt_idx" ON public."Job" ("archivedAt");
