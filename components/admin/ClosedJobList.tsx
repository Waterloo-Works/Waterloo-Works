"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { archiveClosedJob, dismissClosedJob } from "@/app/actions/closures";
import { actionError } from "@/lib/actionError";
import type { ReviewResult } from "@/lib/jobs/closureReview";
import type { ActiveClosure } from "@/lib/jobs/closureStore";

type ClosedJob = ActiveClosure & { checked: string };
type Refusal = Extract<ReviewResult, { success: false }>;

export function ClosedJobList({ jobs, preview }: { jobs: ClosedJob[]; preview: boolean }) {
  return (
    <section className="ph-no-capture mb-12">
      <h2 id="closed-jobs" className="mb-4 font-header text-xl font-semibold">Closed on Ashby</h2>
      <ul aria-labelledby="closed-jobs">
        {jobs.map(job => <ClosedJobRow key={job.jobId + job.revision} job={job} preview={preview} />)}
      </ul>
    </section>
  );
}

function ClosedJobRow({ job, preview }: { job: ClosedJob; preview: boolean }) {
  const title = useId();
  const [action, setAction] = useState<"archive" | "dismiss">();
  const [refused, setRefused] = useState<Refusal>();
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function review(next: "archive" | "dismiss") {
    setAction(next);
    setRefused(undefined);
    startTransition(async () => {
      try {
        const result = await (next === "archive" ? archiveClosedJob : dismissClosedJob)(job.jobId, job.revision, job.sourceUrl);
        // A page from another release gets no redrawn list with the answer.
        if (result.success) router.refresh();
        else setRefused(result);
      } catch (error) { setRefused({ success: false, error: actionError(error, `Could not ${next} this job. Try again.`) }); }
    });
  }

  const button = "min-h-11 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9";
  return (
    <li className="ds-divider grid items-center gap-x-6 gap-y-3 py-4 text-sm [overflow-wrap:anywhere] sm:grid-cols-[minmax(0,1fr)_12rem_13rem] sm:py-3">
      <div id={title}>
        <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-base font-semibold hover:underline">
          {job.position} <span aria-hidden className="text-xs font-normal">↗</span>
        </a>
        <p className="text-muted-foreground">{job.company}</p>
      </div>
      {refused?.reopened ? <p role="alert" className="sm:col-span-2">{refused.error}</p> : (
        <>
          <div>
            <p>{job.reason}</p>
            <p className="text-muted-foreground"><time dateTime={job.checkedAt}>{job.checked}</time></p>
          </div>
          <div className="flex gap-2 sm:justify-end">
            <button type="button" aria-describedby={title} disabled={preview || pending} onClick={() => review("dismiss")}
              className={button + " -ml-4 hover:bg-muted sm:ml-0"}>
              Dismiss
            </button>
            <button type="button" aria-describedby={title} disabled={preview || pending} onClick={() => review("archive")}
              className={button + " min-w-24 border border-border hover:bg-muted"}>
              {pending && action === "archive" ? "Checking…" : "Archive"}
            </button>
          </div>
          {refused && <p role="alert" className="sm:col-span-full">{refused.error}</p>}
        </>
      )}
    </li>
  );
}
