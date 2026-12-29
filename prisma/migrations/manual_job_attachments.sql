BEGIN;
CREATE TABLE public."JobAttachment" (
  id uuid PRIMARY KEY,
  "jobId" text NOT NULL REFERENCES public."Job"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name text NOT NULL
);
CREATE INDEX "JobAttachment_jobId_idx" ON public."JobAttachment" ("jobId");
ALTER TABLE public."JobAttachment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."JobAttachment" FROM PUBLIC, anon, authenticated, waterloo_worker;
GRANT SELECT, INSERT, DELETE ON public."JobAttachment" TO waterloo_worker;
CREATE POLICY worker_only ON public."JobAttachment" FOR ALL TO waterloo_worker
  USING (true) WITH CHECK (true);

-- Only the server can write objects. A poster must not replace a reviewed file in place.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('job-attachments', 'job-attachments', false, 5242880, ARRAY[
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg', 'image/png'
]);
CREATE POLICY job_attachments_server_only ON storage.objects AS RESTRICTIVE
  FOR ALL TO anon, authenticated
  USING (bucket_id <> 'job-attachments') WITH CHECK (bucket_id <> 'job-attachments');
COMMIT;
