-- A company may have no current jobs. Public pages read via the Worker only.
BEGIN;
CREATE TABLE public."Company" (
  slug text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  website text NOT NULL,
  "careersUrl" text,
  summary text NOT NULL
);
ALTER TABLE public."Company" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."Company" FROM anon, authenticated, PUBLIC, waterloo_worker;
GRANT SELECT ON public."Company" TO waterloo_worker;
CREATE POLICY waterloo_worker_company_read ON public."Company"
  FOR SELECT TO waterloo_worker USING (true);
COMMIT;
