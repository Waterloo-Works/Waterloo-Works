import Link from "next/link";
import { JobAttachmentLinks } from "@/components/JobAttachmentLinks";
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
        <h1 tabIndex={-1} className="font-header text-3xl font-semibold tracking-tight text-foreground md:text-4xl">Admin Dashboard</h1>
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
                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
                    <div className="flex items-start gap-3 sm:flex-1">
                      <FaviconImage src={getFaviconUrl(job.companyUrl)} company={job.company} />
                      <h3 id={`pending-${job.id}`} tabIndex={-1} className="font-header text-xl md:text-2xl font-semibold text-foreground">{job.position}</h3>
                    </div>
                    <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium">Pending Review</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Company</div>
                      {job.companyUrl ? (
                        <a href={job.companyUrl} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline flex items-center gap-1">
                          {job.company}
                          <span className="text-xs">↗</span>
                        </a>
                      ) : (
                        <div className="text-foreground">{job.company}</div>
                      )}
                    </div>

                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Contact Name</div>
                      {job.contactUrl ? (
                        <a href={job.contactUrl} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline flex items-center gap-1">
                          {job.contact}
                          <span className="text-xs">↗</span>
                        </a>
                      ) : (
                        <div className="text-foreground">{job.contact}</div>
                      )}
                    </div>

                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Location</div>
                      <div className="text-foreground">{job.location}</div>
                    </div>

                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Employment Type</div>
                      <div className="text-foreground">{formatEmploymentType(job.employmentType)}</div>
                    </div>

                    {payText(job) && (
                      <div>
                        <div className="text-sm text-muted-foreground mb-1">Pay</div>
                        <div className="break-words text-foreground">{payText(job)}</div>
                      </div>
                    )}
                  </div>

                    {job.tags.length > 0 && (
                      <ul aria-label="Tags" className="flex flex-wrap gap-2">
                        {job.tags.map((tag, index) => (
                          <li key={index} className="ds-chip max-w-full [overflow-wrap:anywhere]">{tag}</li>
                        ))}
                      </ul>
                    )}
                    {payReview(job) && <p className="text-sm font-medium text-amber-900 dark:text-amber-200">{payReview(job)}</p>}
                    {job.notes && <p className="whitespace-pre-wrap text-sm">{job.notes}</p>}
                    <JobAttachmentLinks files={visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY)} />
                    {job.voiceNoteUrl && (
                      <p className="break-all text-sm">Recording URL: {job.voiceNoteUrl}</p>
                    )}

                    <div className="pt-4 border-t border-border flex items-start justify-between">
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
