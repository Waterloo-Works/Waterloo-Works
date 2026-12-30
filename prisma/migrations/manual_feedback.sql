-- Additive, applied once to an existing Waterloo database before code that sends feedback is deployed.
-- The Worker can add notes but never read them back; review them as the database owner.
-- The length limit matches feedbackMessage in lib/feedback/intake.ts.
-- userId is the sender's Supabase user id, as in "User".id; null when signed out or sent through MCP.
BEGIN;
CREATE TABLE public."Feedback" (
  id text PRIMARY KEY,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  source text NOT NULL CHECK (source IN ('web','mcp')),
  "userId" text,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now()
);
ALTER TABLE public."Feedback" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."Feedback" FROM PUBLIC, anon, authenticated, waterloo_worker;
GRANT INSERT ON public."Feedback" TO waterloo_worker;
CREATE POLICY worker_insert ON public."Feedback" FOR INSERT TO waterloo_worker WITH CHECK (true);
COMMIT;
