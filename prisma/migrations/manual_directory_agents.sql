-- Additive, applied once to an existing Waterloo database. Keep private under RLS.
BEGIN;
CREATE TABLE public."DirectoryMember" (
  "userId" text PRIMARY KEY REFERENCES public."UserProfile"("userId") ON DELETE CASCADE,
  campus text UNIQUE,
  other text UNIQUE,
  name text NOT NULL DEFAULT '',
  headline text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT '',
  linkedin text NOT NULL DEFAULT '',
  listed boolean NOT NULL DEFAULT false,
  CHECK (campus IS NULL OR (campus = lower(campus) AND campus ~ '^[^@[:space:]]+@(edu[.])?uwaterloo[.]ca$')),
  CHECK (other IS NULL OR (other = lower(other) AND other ~ '^[^@[:space:]]+@[^@[:space:]]+[.][a-z]+$'
    AND other !~ '(@|[.])uwaterloo[.]ca$')),
  CHECK (NOT listed OR (campus IS NOT NULL AND other IS NOT NULL AND campus <> other AND length(trim(name)) > 0))
);
CREATE TABLE public."EmailProof" (
  "userId" text NOT NULL REFERENCES public."UserProfile"("userId") ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('campus','other')),
  address text NOT NULL,
  digest text NOT NULL,
  expires timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("userId",slot)
);
CREATE TABLE public."MailLimit" (
  bucket text PRIMARY KEY,
  count integer NOT NULL,
  expires timestamptz NOT NULL
);
CREATE TABLE public."ListingToken" (
  "userId" text PRIMARY KEY REFERENCES public."UserProfile"("userId") ON DELETE CASCADE,
  digest text NOT NULL UNIQUE,
  expires timestamptz NOT NULL
);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['DirectoryMember','EmailProof','MailLimit','ListingToken'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, waterloo_worker', t);
    EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO waterloo_worker', t);
    EXECUTE format('CREATE POLICY worker_only ON public.%I FOR ALL TO waterloo_worker USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
COMMIT;
