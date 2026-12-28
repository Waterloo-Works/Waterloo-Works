-- Additive, applied once to an existing Waterloo database, before or after this code deploys: the
-- app never reads or writes the column.
-- Postgres derives the value from email, so existing accounts get it when this runs and it follows
-- any later change of email. Any uwaterloo.ca address counts, subdomains included (alumni., edu.,
-- department ones), because graduates and staff keep those addresses. This is wider on purpose than
-- the directory's campus proof in manual_directory_agents.sql, which accepts only uwaterloo.ca and
-- edu.uwaterloo.ca.
-- Adding a stored generated column rewrites the User table under an exclusive lock, and while it
-- waits for that lock every later read and write of User (sign-ins and page loads included) queues
-- behind it. The timeouts bound both waits; if either fires, nothing has changed, so run it again.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
ALTER TABLE public."User" ADD COLUMN "isWaterloo" boolean NOT NULL
  GENERATED ALWAYS AS (lower(email) ~ '^[^@[:space:]]+@([a-z0-9-]+[.])*uwaterloo[.]ca$') STORED;
COMMIT;
