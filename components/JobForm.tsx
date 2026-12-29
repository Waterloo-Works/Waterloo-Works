"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { useEffect, useState } from "react";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { kinds } from "@/lib/listings";
import { adoptedSaved, jobSubmission, openedSaved, type JobAttachment, type SavedJob } from "@/lib/postings/attachments";
import { examplePosting, exampleRefusal } from "@/lib/postings/examplePosting";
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
  // Cleared once the saved files are adopted, so a later refresh cannot restore files the poster removed.
  const [hiddenAtOpen, setHiddenAtOpen] = useState(!attachmentsOffered);
  const [opened, setOpened] = useState(() => openedSaved(initialData, attachmentsOffered));
  const [files, setFiles] = useState<(JobAttachment | File)[]>(attachmentsOffered ? initialData?.attachments ?? [] : []);
  useEffect(() => {
    const adopted = adoptedSaved(opened, initialData, files.length, hiddenAtOpen && attachmentsOffered);
    if (!adopted) return;
    setHiddenAtOpen(false);
    setOpened(adopted);
    setFiles(adopted.attachments);
  }, [attachmentsOffered, initialData, files.length, opened, hiddenAtOpen]);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function exampleField(name: keyof typeof examplePosting, saved?: string) {
    if (mode === "edit") return { defaultValue: saved ?? "" };
    return {
      defaultValue: examplePosting[name],
      onFocus: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const input = event.currentTarget;
        if (input.dataset.exampleSeen === "1" || input.value !== examplePosting[name]) return;
        input.dataset.exampleSeen = "1";
        input.dataset.exampleFresh = "1";
        input.select();
      },
      // The click that focuses a field would otherwise drop the selection before typing can replace it.
      onMouseUp: (event: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (event.currentTarget.dataset.exampleFresh !== "1") return;
        event.currentTarget.dataset.exampleFresh = "";
        event.preventDefault();
      },
    };
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checking || submitting) return;
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    const refusal = mode === "create" ? exampleRefusal(raw) : null;
    if (refusal) {
      setError(refusal.message);
      const field = form.elements.namedItem(refusal.field);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/jobs/submit", {
        method: "POST",
        headers: { "X-Waterloo-Job": "save" },
        body: jobSubmission(raw, files, opened),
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
        mode, jobId, company: raw.company, position: raw.position,
        employmentType: raw.employmentType,
        has_salary_range: !!(raw.salaryMin || raw.salaryMax),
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
        <div>
          <h1 className="font-header text-h3 tracking-tight-02">{mode === "edit" ? "Edit job" : "Post a job"}</h1>
          {mode === "create" && <p className="mt-1 text-sm text-muted-foreground">Replace the example with your role.</p>}
        </div>
        <Link href="/my-jobs" className="text-sm underline underline-offset-4">My submissions</Link>
      </header>
      <form method="post" onSubmit={handleSubmit} className="space-y-5">
        <fieldset disabled={submitting} className="grid min-w-0 gap-4 text-sm font-medium text-muted-foreground sm:grid-cols-2">
          <label>
            Company *
            <input name="company" required className={field} {...exampleField("company", initialData?.company)} />
          </label>
          <label>
            Company website
            <input name="companyUrl" type="url" className={field} {...exampleField("companyUrl", initialData?.companyUrl)} />
          </label>
          <label className="sm:col-span-2">
            Position *
            <input name="position" required className={field} {...exampleField("position", initialData?.position)} />
          </label>
          <label>
            Location *
            <input name="location" required className={field} {...exampleField("location", initialData?.location)} />
          </label>
          <label>
            Employment type *
            <select name="employmentType" defaultValue={initialData?.employmentType ?? examplePosting.employmentType} required className={control}>
              {kinds.map(type => <option key={type} value={type}>{formatEmploymentType(type)}</option>)}
            </select>
          </label>
          <label>
            Hiring contact *
            <input name="contact" required className={field} {...exampleField("contact", initialData?.contact)} />
          </label>
          <label>
            Application link
            <input name="contactUrl" type="url" className={field} {...exampleField("contactUrl", initialData?.contactUrl)} />
          </label>
          <label>
            Minimum salary
            <input name="salaryMin" className={field} {...exampleField("salaryMin", initialData?.salaryMin)} />
          </label>
          <label>
            Maximum salary
            <input name="salaryMax" className={field} {...exampleField("salaryMax", initialData?.salaryMax)} />
          </label>
          <label className="sm:col-span-2">
            Job description
            <textarea name="notes" rows={5} className={field} {...exampleField("notes", initialData?.notes)} />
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
