import Link from "next/link";
import { redirect } from "next/navigation";
import { getMyJobs } from "@/app/actions/jobs";
import FaviconImage from "@/components/FaviconImage";
import { visibleAttachments } from "@/lib/postings/attachments";
import { JobAttachmentLinks } from "@/components/JobAttachmentLinks";
import { JobDescription } from "@/components/JobDescription";
import { submissionDescription } from "@/lib/postings/parse";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { payText } from "@/lib/postings/pay";
import { posterListing } from "@/lib/jobs/archive";
import { torontoDate } from "@/lib/torontoDate";

export const metadata = { title: "My job submissions | Waterloo.app" };

export default async function MyJobsPage() {
  const jobs = await getMyJobs();
  if (!jobs) redirect("/login");

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-5 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-header text-h2 tracking-tight-04">My job submissions</h1>
        <Link href="/post-job" className="rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Post a job
        </Link>
      </header>
      {/* A listing can be unpublished: keep it out of session replay and autocapture. */}
      {jobs.map(job => {
        const view = posterListing({
          status: job.status,
          reviewerName: job.reviewer?.fullName || job.reviewer?.email.split("@")[0] || null,
          rejectionReason: job.rejectionReason,
          contactUrl: job.contactUrl,
        });
        return (
        <article key={job.id} className="ph-no-capture ds-card break-words">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <FaviconImage src={job.companyImageUrl} company={job.company} alt="" />
              <div className="min-w-0">
                {job.companyUrl ? (
                  <a href={job.companyUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4">
                    {job.company}
                  </a>
                ) : <p className="text-sm">{job.company}</p>}
                <h2 className="mt-1 font-header text-h3 tracking-tight-02">{job.position}</h2>
              </div>
            </div>
            <p className="text-sm font-medium">
              {view.label}
              {view.reviewer && ` by ${view.reviewer}`}
            </p>
          </header>
          {view.rejectionReason && (
            <p className="mt-3 whitespace-pre-wrap text-sm text-red-700 dark:text-red-300">{view.rejectionReason}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span>{job.location}</span>
            <span>{formatEmploymentType(job.employmentType)}</span>
            {payText(job) && <span>{payText(job)}</span>}
            {view.showContact && (
              <span>
                Contact: {view.contactUrl ? (
                  <a href={view.contactUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    {job.contact}
                  </a>
                ) : job.contact}
              </span>
            )}
          </div>
          <JobDescription markdown={submissionDescription(job.notes)} heading="h3" />
          <JobAttachmentLinks files={visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY)} />
          <footer className="ds-divider mt-5 flex items-center justify-between gap-3 pt-3 text-sm">
            <span className="text-muted-foreground">Submitted {torontoDate.format(job.createdAt)}</span>
            <Link href={`/jobs/${job.id}/edit`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">Edit</Link>
          </footer>
        </article>
        );
      })}
    </main>
  );
}
