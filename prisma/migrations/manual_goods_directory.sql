-- Additive, applied once to an existing Waterloo database before code that reads goods is deployed.
-- Adds six empty columns to "Resource" and one empty table. It changes no existing row and no access to an existing table.
-- "Resource": rank is the good's place in its category and verdict is the judge's whole answer. linkOk and checkedAt are
-- the last link check. ringSince is when a student site joined the ring of sites.
-- "DigestSignup": one row per address that asked for the weekly mail. It keeps a hash of the confirm token, never the
-- token. The Worker cannot delete a row or change its address.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public."Resource"
  ADD COLUMN rank integer,
  ADD COLUMN verdict jsonb,
  ADD COLUMN "judgedAt" timestamptz(6),
  ADD COLUMN "linkOk" boolean,
  ADD COLUMN "checkedAt" timestamptz(6),
  ADD COLUMN "ringSince" timestamptz(6);
CREATE TABLE public."DigestSignup" (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254 AND position('@' IN email) > 1),
  "tokenHash" text NOT NULL UNIQUE,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "confirmedAt" timestamptz(6),
  "unsubscribedAt" timestamptz(6)
);
ALTER TABLE public."DigestSignup" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."DigestSignup" FROM PUBLIC, anon, authenticated, waterloo_worker;
GRANT SELECT, INSERT, UPDATE ("tokenHash", "confirmedAt", "unsubscribedAt") ON public."DigestSignup" TO waterloo_worker;
CREATE POLICY worker_only ON public."DigestSignup" FOR ALL TO waterloo_worker USING (true) WITH CHECK (true);
COMMIT;
