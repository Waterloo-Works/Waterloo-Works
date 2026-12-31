-- Run only after manual_job_archive.sql has committed.
-- Existing rows have both archive columns null and a status other than ARCHIVED, so this passes.
-- It changes no existing rows.

ALTER TABLE public."Job" ADD CONSTRAINT "Job_archive_check" CHECK (
  (
    status = 'ARCHIVED'
    AND "archivedAt" IS NOT NULL
    AND "archiveReason" IS NOT NULL
    AND length(btrim("archiveReason")) > 0
  )
  OR (
    status <> 'ARCHIVED'
    AND "archivedAt" IS NULL
    AND "archiveReason" IS NULL
  )
);
