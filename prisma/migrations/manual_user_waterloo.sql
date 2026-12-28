-- Additive, applied once to an existing Waterloo database, before or after the code that declares
-- the column deploys: the app never reads or writes it.
-- Postgres derives the value from email, so existing accounts get it when this runs and it follows
-- any later change of email. Any uwaterloo.ca address counts, subdomains included (alumni., edu.,
-- department ones), because graduates and staff keep those addresses. This is wider on purpose than
-- the directory's campus proof in manual_directory_agents.sql, which accepts only uwaterloo.ca and
-- edu.uwaterloo.ca.
-- Adding a stored generated column rewrites the User table under a brief exclusive lock.
BEGIN;
ALTER TABLE public."User" ADD COLUMN "isWaterloo" boolean NOT NULL
  GENERATED ALWAYS AS (lower(email) ~ '^[^@[:space:]]+@([a-z0-9-]+[.])*uwaterloo[.]ca$') STORED;
COMMIT;
