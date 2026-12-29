"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { useState } from "react";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { kinds } from "@/lib/listings";
import { jobSubmission, type JobAttachment, type SavedJob } from "@/lib/postings/attachments";
import { JobAttachments } from "./JobAttachments";

type JobFormProps = {
  mode: "create";
  initialData?: never;
} | {
  mode: "edit";
  initialData: SavedJob & {
    company: string;
    companyUrl?: string;
    position: string;
    contact: string;
    contactUrl?: string;
    location: string;
    employmentType: typeof kinds[number];
    salaryMin?: string;
    salaryMax?: string;
    notes?: string;
  };
};

const control = "mt-2 w-full rounded-lg bg-card px-3 py-2.5 font-normal text-base text-foreground ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring";
// Keep the native select layout: block puts its arrow on a separate line in Chromium.
const field = `block ${control}`;

export default function JobForm({ mode, initialData, attachmentsOffered }: JobFormProps & { attachmentsOffered: boolean }) {
  const router = useRouter();
  const jobId = initialData?.id;
  const [files, setFiles] = useState<(JobAttachment | File)[]>(attachmentsOffered ? initialData?.attachments ?? [] : []);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checking || submitting) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/jobs/submit", {
        method: "POST",
        headers: { "X-Waterloo-Job": "save" },
        body: jobSubmission(fields, files, initialData),
      });
      if (response.status === 401) {
        router.push("/login?next=/post-job");
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) {
        posthog.capture("job_form_submission_failed", { mode, jobId, error: result.error });
        setError(result.error || "Could not save the job.");
        setSubmitting(false);
        return;
      }
      posthog.capture("job_form_submitted", {
        mode, jobId, company: fields.company, position: fields.position,
        employmentType: fields.employmentType,
        has_salary_range: !!(fields.salaryMin || fields.salaryMax),
      });
      router.replace("/my-jobs");
      router.refresh();
    } catch {
      setError("Could not confirm the save. Check My submissions before retrying.");
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-header text-h3 tracking-tight-02">{mode === "edit" ? "Edit job" : "Post a job"}</h1>
        <Link href="/my-jobs" className="text-sm underline underline-offset-4">My submissions</Link>
      </header>
      <form method="post" onSubmit={handleSubmit} className="space-y-5">
        <fieldset disabled={submitting} className="grid min-w-0 gap-4 text-sm font-medium text-muted-foreground sm:grid-cols-2">
          <label>
            Company *
            <input name="company" defaultValue={initialData?.company} required className={field} />
          </label>
          <label>
            Company website
            <input name="companyUrl" type="url" defaultValue={initialData?.companyUrl} className={field} />
          </label>
          <label className="sm:col-span-2">
            Position *
            <input name="position" defaultValue={initialData?.position} required className={field} />
          </label>
          <label>
            Location *
            <input name="location" defaultValue={initialData?.location} required className={field} />
          </label>
          <label>
            Employment type *
            <select name="employmentType" defaultValue={initialData?.employmentType ?? "FULL_TIME"} required className={control}>
              {kinds.map(type => <option key={type} value={type}>{formatEmploymentType(type)}</option>)}
            </select>
          </label>
          <label>
            Hiring contact *
            <input name="contact" defaultValue={initialData?.contact} required className={field} />
          </label>
          <label>
            Application link
            <input name="contactUrl" type="url" defaultValue={initialData?.contactUrl} className={field} />
          </label>
          <label>
            Minimum salary
            <input name="salaryMin" defaultValue={initialData?.salaryMin} className={field} />
          </label>
          <label>
            Maximum salary
            <input name="salaryMax" defaultValue={initialData?.salaryMax} className={field} />
          </label>
          <label className="sm:col-span-2">
            Job description
            <textarea name="notes" defaultValue={initialData?.notes} rows={4} className={field} />
          </label>
        </fieldset>
        {attachmentsOffered && <JobAttachments files={files} disabled={submitting || checking} onChange={setFiles} onChecking={setChecking} />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button
          type="submit"
          disabled={submitting || checking}
          className="w-full rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {submitting ? "Submitting…" : mode === "edit" ? "Resubmit for review" : "Submit for review"}
        </button>
      </form>
    </main>
  );
}
