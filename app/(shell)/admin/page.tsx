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
      salaryMin: true, salaryMax: true, notes: true, voiceNoteUrl: true,
      createdAt: true, updatedAt: true,
      attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      poster: { select: { fullName: true, email: true } },
    },
  });

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8">
        <h1 className="font-header text-3xl md:text-4xl font-semibold tracking-tight text-foreground mb-2">Admin Dashboard</h1>
        <p className="font-body text-muted-foreground">Review and approve job submissions</p>
      </div>

      <div>
        <h2 className="text-xl font-header font-semibold text-foreground mb-4">Pending Submissions ({pendingJobs.length})</h2>

        {pendingJobs.length === 0 ? (
          <div className="text-center py-20 rounded-2xl bg-card ring-1 ring-border">
            <div className="inline-block w-16 h-16 bg-muted rounded-full mb-4" />
            <h3 className="font-header text-xl text-foreground mb-2">No pending submissions</h3>
            <p className="font-body text-muted-foreground">All job submissions have been reviewed</p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingJobs.map((job) => (
              <div key={job.id} className="rounded-2xl bg-card p-6 ring-1 ring-border shadow-sm">
                <div className="space-y-4">
                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
                    <div className="flex items-start gap-3 sm:flex-1">
                      <FaviconImage src={getFaviconUrl(job.companyUrl)} company={job.company} />
                      <h3 className="font-header text-xl md:text-2xl font-semibold text-foreground">{job.position}</h3>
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

                    {(job.salaryMin || job.salaryMax) && (
                      <div>
                        <div className="text-sm text-muted-foreground mb-1">Salary Range</div>
                        <div className="text-foreground">
                          {job.salaryMin && job.salaryMax
                            ? `${job.salaryMin} - ${job.salaryMax}`
                            : job.salaryMin
                            ? `${job.salaryMin}+`
                            : job.salaryMax
                            ? `Up to ${job.salaryMax}`
                            : null}
                        </div>
                      </div>
                    )}
                  </div>

                    {job.notes && <p className="whitespace-pre-wrap text-sm">{job.notes}</p>}
                    <JobAttachmentLinks files={visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY)} />
                    {job.voiceNoteUrl && (
                      <p className="break-all text-sm">Recording URL: {job.voiceNoteUrl}</p>
                    )}

                    <div className="pt-4 border-t border-border flex items-center justify-between">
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
        )}
      </div>
    </main>
  );
}
