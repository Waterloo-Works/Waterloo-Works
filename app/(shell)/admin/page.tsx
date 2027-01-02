import Link from "next/link";
import { JobAttachmentLinks } from "@/components/JobAttachmentLinks";
import { JobDescription } from "@/components/JobDescription";
import { submissionDescription } from "@/lib/postings/parse";
import { getFaviconUrl } from "@/lib/favicon";
import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { prisma } from "@/utils/prisma";
import FaviconImage from "@/components/FaviconImage";
import ApprovalButtons from "./ApprovalButtons";
import { visibleAttachments } from "@/lib/postings/attachments";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { timeAgo } from "@/lib/timeAgo";
import { paySelect, payReview, payText, publicPay } from "@/lib/postings/pay";
import { RECENT_DECISION_STATUSES, showArchivedLink } from "@/lib/jobs/archive";
import { ArchiveReadRetry } from "@/components/ArchiveReadRetry";
import { archivedJobExists } from "@/lib/jobs/savedArchive";
import { ClosedJobList } from "@/components/admin/ClosedJobList";
import { closuresForAdmin } from "@/lib/jobs/closureAdmin";

export const metadata = { title: "Admin | Waterloo.app" };

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userRecord = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isAdmin: true },
  });
  if (!userRecord?.isAdmin) redirect("/explore");

  const pendingJobs = await prisma.job.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, position: true, company: true, companyUrl: true,
      contact: true, contactUrl: true, location: true, employmentType: true,
      tags: true, ...paySelect, notes: true, voiceNoteUrl: true,
      createdAt: true, updatedAt: true,
      attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      poster: { select: { fullName: true, email: true } },
    },
  });

  // Resolve the replacement list before returning the page so the last decision swaps out the whole queue.
  const recentJobs = pendingJobs.length === 0 ? await getRecentlyUpdatedJobs() : null;
  const [archived, closures] = await Promise.all([archivedJobExists(), closuresForAdmin()]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        {/* ApprovalButtons and ClosedJobList move the focus to this heading or a remaining job when a decision removes one. */}
        <h1 tabIndex={-1} className="font-header text-3xl font-semibold tracking-tight text-foreground outline-offset-4 md:text-4xl">Admin</h1>
        {archived.ok && showArchivedLink(archived.exists ? 1 : 0) && (
          <Link href="/admin/archived" className="text-sm underline underline-offset-4">Archived jobs</Link>
        )}
        {!archived.ok && <ArchiveReadRetry />}
      </div>

      {recentJobs === null && (
        <div className="mb-12">
          <h2 className="text-xl font-header font-semibold text-foreground mb-4">Pending Submissions ({pendingJobs.length})</h2>
          <div className="space-y-4">
            {pendingJobs.map(publicPay).map((job) => (
              <div key={job.id} className="ph-no-capture rounded-2xl bg-card p-6 ring-1 ring-border shadow-sm">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <FaviconImage src={getFaviconUrl(job.companyUrl)} company={job.company} />
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h3 id={`pending-${job.id}`} tabIndex={-1} className="font-header text-xl md:text-2xl font-semibold text-foreground outline-offset-4">{job.position}</h3>
                      <p className="mt-1">
                        {job.companyUrl ? (
                          <a href={job.companyUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                            {job.company} <span className="text-xs">↗</span>
                          </a>
                        ) : job.company}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap gap-x-6 gap-y-1">
                      <p>{job.location}</p>
                      <p>{formatEmploymentType(job.employmentType)}</p>
                      {payText(job) && <p>{payText(job)}</p>}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <p className="text-sm text-muted-foreground">Contact Name</p>
                      <p>
                        {job.contactUrl ? (
                          <a href={job.contactUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                            {job.contact} <span className="text-xs">↗</span>
                          </a>
                        ) : job.contact}
                      </p>
                    </div>
                  </div>

                    {job.tags.length > 0 && (
                      <ul aria-label="Tags" className="flex flex-wrap gap-2">
                        {job.tags.map((tag, index) => (
                          <li key={index} className="ds-chip max-w-full [overflow-wrap:anywhere]">{tag}</li>
                        ))}
                      </ul>
                    )}
                    {payReview(job) && <p className="text-sm font-medium text-amber-900 dark:text-amber-200">{payReview(job)}</p>}
                    <JobDescription markdown={submissionDescription(job.notes)} heading="h4" />
                    <JobAttachmentLinks files={visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY)} />
                    {job.voiceNoteUrl && (
                      <p className="break-all text-sm">Recording URL: {job.voiceNoteUrl}</p>
                    )}

                  <div className="pt-4 border-t border-border flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Submitted {timeAgo(job.createdAt)}</span>
                      {job.poster && (
                        <span className="text-xs text-muted-foreground">by {job.poster.fullName || job.poster.email.split("@")[0]}</span>
                      )}
                    </div>
                    <ApprovalButtons jobId={job.id} revision={job.updatedAt.toISOString()} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {!closures.ok && <div className="mb-12"><ArchiveReadRetry jobs="Closed jobs" /></div>}
      {closures.ok && closures.jobs.length > 0 && (
        <ClosedJobList jobs={closures.jobs} preview={process.env.NEXT_PUBLIC_IS_PREVIEW === "1"} />
      )}
      {recentJobs !== null && <RecentlyUpdated jobs={recentJobs} />}
    </main>
  );
}

function getRecentlyUpdatedJobs() {
  return prisma.job.findMany({
    where: { status: { in: [...RECENT_DECISION_STATUSES] } },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 10,
    select: {
      id: true, position: true, company: true, status: true, updatedAt: true,
      reviewer: { select: { fullName: true, email: true } },
    },
  });
}

function RecentlyUpdated({ jobs }: { jobs: Awaited<ReturnType<typeof getRecentlyUpdatedJobs>> }) {
  if (!jobs.length) {
    // Preview serves the draft editor instead of the posting form at /post-job.
    const preview = process.env.NEXT_PUBLIC_IS_PREVIEW === "1";
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
        <Link href="/post-job" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-primary-foreground hover:bg-primary/90">
          {preview ? "Draft the first job with AI" : "Post the first job"}
        </Link>
        {!preview && (
          <Link href="/agents/api" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-muted-foreground">
            Submit with AI
          </Link>
        )}
      </div>
    );
  }

  return (
    // A rejected listing can hold details that were never published, even one approved before.
    <section className="ph-no-capture">
      <h2 id="recently-updated" className="mb-4 font-header text-xl font-semibold">Recently updated</h2>
      <ol aria-labelledby="recently-updated">
        {jobs.map((job) => {
          const reviewer = job.reviewer?.fullName?.trim() || job.reviewer?.email.split("@")[0];
          return (
            <li
              key={job.id}
              itemScope
              className="ds-divider grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 text-sm [overflow-wrap:anywhere] sm:grid-cols-[1fr_8rem_12rem] sm:gap-x-6 sm:py-3"
            >
              <div>
                <p itemProp="position" className="text-base font-semibold">{job.position}</p>
                <p itemProp="company" className="text-muted-foreground">{job.company}</p>
              </div>
              <div className="font-semibold sm:text-center">
                {job.status === "APPROVED" ? (
                  <span itemProp="decision" className="text-emerald-700 dark:text-emerald-300">Approved</span>
                ) : (
                  <span itemProp="decision" className="text-red-700 dark:text-red-300">Rejected</span>
                )}
              </div>
              <div className="col-span-2 flex flex-wrap gap-x-4 sm:col-span-1 sm:block sm:text-right">
                {reviewer && (
                  <p><span className="sr-only">Reviewed by </span><span itemProp="reviewer">{reviewer}</span></p>
                )}
                <p className="ml-auto text-muted-foreground">
                  Updated <time itemProp="updatedAt" dateTime={job.updatedAt.toISOString()}>{timeAgo(job.updatedAt)}</time>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
