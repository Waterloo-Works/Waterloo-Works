"use client";

import { useRouter } from "next/navigation";
import { unconfirmed } from "@/lib/jobs/unconfirmed";
import posthog from "posthog-js";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { kinds } from "@/lib/listings";
import { adoptedSaved, jobSubmission, openedSaved, type JobAttachment, type SavedJob } from "@/lib/postings/attachments";
import { examplePosting } from "@/lib/postings/examplePosting";
import { formFill, type Suggestion } from "@/lib/postings/formFill";
import { checkJobForm, keepsPay, type JobErrors, type JobValues } from "@/lib/postings/jobForm";
import { groupAmount, legacyPay, type Cash, type Equity } from "@/lib/postings/pay";
import { control, Field, field, GrowingTextarea, lineArea, SignInLink, SubmissionsLink, urlArea } from "./job-form/fields";
import { ImportPanel } from "./job-form/ImportPanel";
import { PayFields } from "./job-form/PayFields";
import { JobAttachments } from "./JobAttachments";

export function formNotice(error: string) {
  if (error === "signed-out") return <SignInLink>Sign in to submit</SignInLink>;
  const label = "My submissions";
  const at = error === unconfirmed.save ? error.indexOf(label) : -1;
  if (at < 0) return error;
  return <>{error.slice(0, at)}<SubmissionsLink>{label}</SubmissionsLink>{error.slice(at + label.length)}</>;
}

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
    salaryMin: string | null;
    salaryMax: string | null;
    cash: Cash | null;
    equity: Equity | null;
    notes?: string;
  };
};

// What the pay inputs start with. Old free text is never parsed into them.
function initialPay(saved?: { cash: Cash | null; equity: Equity | null }): JobValues {
  if (!saved) {
    return { currency: "CAD", period: "YEAR", salaryMin: examplePosting.salaryMin, salaryMax: examplePosting.salaryMax };
  }
  const { cash, equity } = saved;
  return {
    currency: cash?.currency ?? "CAD", period: cash?.period ?? "YEAR",
    salaryMin: cash?.min ? groupAmount(cash.min) : "", salaryMax: cash?.max ? groupAmount(cash.max) : "",
    minPct: equity?.minPct ?? "", maxPct: equity?.maxPct ?? "",
  };
}

const payNames = ["currency", "period", "salaryMin", "salaryMax", "minPct", "maxPct"];

// What scrolls to the top for a focused error. The first row and the amounts would otherwise leave
// the page heading or the currency selects half under the fixed phone header.
function errorAnchor(form: HTMLFormElement, invalid: HTMLInputElement | null) {
  // An open import panel sits between the heading and the first row, and would push that row under the keyboard.
  const first = invalid?.name === "company" || invalid?.name === "companyUrl";
  if (first && !form.querySelector("[data-import-open]")) return form.previousElementSibling;
  if (invalid?.name === "salaryMin" || invalid?.name === "salaryMax") return invalid.closest("[data-pay]");
  return invalid?.closest("[data-field]");
}

function readValues(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form)) as Record<string, string>;
}

export default function JobForm({ mode, initialData, attachmentsOffered }: JobFormProps & { attachmentsOffered: boolean }) {
  const router = useRouter();
  const jobId = initialData?.id;
  const [opened, setOpened] = useState(() => openedSaved(initialData, attachmentsOffered));
  const [files, setFiles] = useState<(JobAttachment | File)[]>(attachmentsOffered ? initialData?.attachments ?? [] : []);
  useEffect(() => {
    const adopted = adoptedSaved(opened, initialData, files.length, attachmentsOffered);
    if (!adopted) return;
    setOpened(adopted);
    setFiles(adopted.attachments);
  }, [attachmentsOffered, initialData, files.length, opened]);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [savedPay] = useState(() => initialPay(initialData));
  const legacy = initialData && !initialData.cash ? legacyPay(initialData) : null;
  const [equity, setEquity] = useState(!!initialData?.equity);
  const [cleared, setCleared] = useState(false);
  const [values, setValues] = useState<JobValues>(savedPay);
  // Submitting shows every error. Before that, only pay fields a person has left, never the untouched example.
  const [tried, setTried] = useState(false);
  const [visited, setVisited] = useState<string[]>([]);
  const errors: JobErrors = tried ? checkJobForm(values, { create: mode === "create", equity }).errors : Object.fromEntries(
    Object.entries(checkJobForm(values, { create: false, equity }).errors).filter(([name]) => visited.includes(name)));
  // Fields the person has changed, which no later fill may overwrite.
  const touched = useRef(new Set<string>());
  const touch = (...names: string[]) => names.forEach(name => name && touched.current.add(name));
  function applyFill(job: Suggestion) {
    const form = formRef.current;
    if (!form) return;
    const fill = formFill(job, touched.current);
    // The equity inputs must exist before their values are written.
    if (fill.equity !== null) flushSync(() => setEquity(fill.equity!));
    for (const [name, value] of Object.entries(fill.values)) {
      const input = form.elements.namedItem(name) as HTMLInputElement | null;
      if (input) input.value = value;
    }
    setValues({ ...values, ...readValues(form) });
  }
  // The inputs stay uncontrolled. This copy drives the errors, the sliders and Clear pay.
  function refresh() {
    if (formRef.current) setValues({ ...values, ...readValues(formRef.current) });
  }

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
    const raw = readValues(form);
    const entry = checkJobForm(raw, { create: mode === "create", equity });
    if (Object.keys(entry.errors).length) {
      // Render the errors now: phones only open the keyboard for focus() inside the tap.
      flushSync(() => {
        setValues(raw);
        setTried(true);
        setError(null);
      });
      const invalid = form.querySelector<HTMLInputElement>('[aria-invalid="true"]');
      invalid?.focus({ preventScroll: true });
      errorAnchor(form, invalid)?.scrollIntoView({ block: "start" });
      return;
    }
    const { currency: _currency, period: _period, minPct: _minPct, maxPct: _maxPct, ...details } = raw;
    const cash = mode === "edit" && keepsPay(raw, savedPay, cleared) ? "keep" : entry.cash;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/jobs/submit", {
        method: "POST",
        headers: { "X-Waterloo-Job": "save" },
        body: jobSubmission({ ...details, cash, equity: entry.equity }, files, opened),
      });
      if (response.status === 401) {
        setError("signed-out");
        setSubmitting(false);
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) {
        posthog.capture("job_form_submission_failed", { mode, jobId, error: result.error });
        setError(result.error || unconfirmed.save);
        setSubmitting(false);
        return;
      }
      posthog.capture("job_form_submitted", {
        mode, jobId, company: raw.company, position: raw.position,
        employmentType: raw.employmentType,
        has_salary_range: cash === "keep" ? !!legacy || !!initialData?.cash : !!cash,
      });
      router.replace("/my-jobs");
      router.refresh();
    } catch {
      setError(unconfirmed.save);
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-6">
      <header className="mb-6 flex scroll-mt-20 flex-wrap items-center justify-between gap-3">
        <h1 className="font-header text-h3 tracking-tight-02">{mode === "edit" ? "Edit job" : "Post a job"}</h1>
        <span className="inline-flex min-h-11 items-center text-sm">
          <SubmissionsLink>My submissions</SubmissionsLink>
        </span>
      </header>
      <form
        ref={formRef}
        method="post"
        noValidate
        onSubmit={handleSubmit}
        onInput={event => {
          touch((event.target as unknown as HTMLInputElement).name);
          refresh();
        }}
        onBlur={event => {
          const { name } = event.target as unknown as HTMLInputElement;
          if (!payNames.includes(name) || visited.includes(name)) return;
          setVisited([...visited, name]);
          refresh();
        }}
        // Everything here is unpublished: keep the form out of session replay and autocapture.
        className="ph-no-capture space-y-5"
      >
        {mode === "create" && <ImportPanel disabled={submitting} onFill={applyFill} />}
        <fieldset disabled={submitting} className="grid min-w-0 items-start gap-4 text-sm font-medium text-muted-foreground sm:grid-cols-2">
          <Field name="company" label="Company *" error={errors.company}>
            {props => <GrowingTextarea {...props} {...lineArea} required maxLength={300} className={`${field} resize-none overflow-hidden break-words`} {...exampleField("company", initialData?.company)} />}
          </Field>
          <Field name="companyUrl" label="Company website" error={errors.companyUrl}>
            {props => <GrowingTextarea {...props} {...urlArea} maxLength={2048} className={`${field} resize-none overflow-hidden break-all`} {...exampleField("companyUrl", initialData?.companyUrl)} />}
          </Field>
          <Field name="position" label="Position *" error={errors.position} className="sm:col-span-2">
            {props => <GrowingTextarea {...props} {...lineArea} required maxLength={300} className={`${field} resize-none overflow-hidden break-words`} {...exampleField("position", initialData?.position)} />}
          </Field>
          <Field name="location" label="Location *" error={errors.location}>
            {props => <GrowingTextarea {...props} {...lineArea} required maxLength={300} className={`${field} resize-none overflow-hidden break-words`} {...exampleField("location", initialData?.location)} />}
          </Field>
          <Field name="employmentType" label="Employment type *" error={errors.employmentType}>
            {props => (
              <select {...props} defaultValue={initialData?.employmentType ?? examplePosting.employmentType} required className={control}>
                {mode === "create" && <option value="">Choose</option>}
                {kinds.map(type => <option key={type} value={type}>{formatEmploymentType(type)}</option>)}
              </select>
            )}
          </Field>
          <Field name="contact" label="Hiring contact *" error={errors.contact}>
            {props => <input {...props} required maxLength={300} className={field} {...exampleField("contact", initialData?.contact)} />}
          </Field>
          <Field name="contactUrl" label="Application link" error={errors.contactUrl}>
            {props => <GrowingTextarea {...props} {...urlArea} maxLength={2048} className={`${field} resize-none overflow-hidden break-all`} {...exampleField("contactUrl", initialData?.contactUrl)} />}
          </Field>
          <PayFields
            initial={savedPay}
            values={values}
            errors={errors}
            savedText={cleared ? null : legacy}
            canClear={!!(values.salaryMin || values.salaryMax || (legacy && !cleared))}
            onClear={() => {
              const inputs = formRef.current?.elements;
              for (const name of ["salaryMin", "salaryMax"]) (inputs?.namedItem(name) as HTMLInputElement).value = "";
              setCleared(true);
              touch("salaryMin", "salaryMax");
              refresh();
            }}
            equity={equity}
            onEquity={offered => {
              // Focus must follow inside the same tap, so the inputs have to exist on return.
              flushSync(() => setEquity(offered));
              touch("equity");
              refresh();
            }}
            onSlide={name => {
              touch(name);
              refresh();
            }}
            example={name => mode === "create" ? exampleField(name) : { defaultValue: savedPay[name] }}
          />
          <Field name="notes" label="Job description" error={errors.notes} className="sm:col-span-2">
            {props => <GrowingTextarea {...props} rows={5} maxLength={100_000} className={`${field} resize-none overflow-hidden break-words`} {...exampleField("notes", initialData?.notes)} />}
          </Field>
        </fieldset>
        {attachmentsOffered && <JobAttachments files={files} disabled={submitting || checking} onChange={setFiles} onChecking={setChecking} />}
        {/* --destructive is a fill red and reads below 4.5:1 as text on the page in both themes. */}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {formNotice(error)}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || checking}
          className="min-h-11 w-full rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {submitting ? "Submitting…" : mode === "edit" ? "Resubmit for review" : "Submit for review"}
        </button>
      </form>
    </main>
  );
}
