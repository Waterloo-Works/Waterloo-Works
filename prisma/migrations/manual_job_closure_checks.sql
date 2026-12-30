-- Additive. Creates two empty tables and changes no existing table or row.
-- Apply once, before ASHBY_CLOSURE_CHECK_ENABLED is set to "1". The code that reads them works without them.
-- "JobClosure" holds one row per listing version whose Ashby application was found closed. An edit changes
-- "Job"."updatedAt", so an old row stops applying by itself.
-- "JobClosureRun" holds one row: the lease, the last run's date and what it found.
BEGIN;
CREATE TABLE public."JobClosure" (
  "jobId" text NOT NULL REFERENCES public."Job"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "listingUpdatedAt" timestamp(3) NOT NULL,
  "sourceUrl" text NOT NULL CHECK (length("sourceUrl") <= 2000),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 200),
  "checkedAt" timestamp(3) NOT NULL,
  "dismissedAt" timestamp(3),
  PRIMARY KEY ("jobId", "listingUpdatedAt", "sourceUrl")
);
CREATE TABLE public."JobClosureRun" (
  id text PRIMARY KEY CHECK (id = 'ashby'),
  "runDate" date NOT NULL,
  token text NOT NULL,
  "leaseUntil" timestamp(3) NOT NULL,
  "finishedAt" timestamp(3),
  cursor text NOT NULL DEFAULT '',
  open integer NOT NULL DEFAULT 0,
  closed integer NOT NULL DEFAULT 0,
  uncertain integer NOT NULL DEFAULT 0
);
ALTER TABLE public."JobClosure" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."JobClosureRun" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."JobClosure", public."JobClosureRun" FROM PUBLIC, anon, authenticated, waterloo_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."JobClosure" TO waterloo_worker;
GRANT SELECT, INSERT, UPDATE ON public."JobClosureRun" TO waterloo_worker;
CREATE POLICY worker_only ON public."JobClosure" FOR ALL TO waterloo_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_only ON public."JobClosureRun" FOR ALL TO waterloo_worker USING (true) WITH CHECK (true);
COMMIT;
