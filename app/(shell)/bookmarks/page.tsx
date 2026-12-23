import Link from "next/link";
import { Suspense } from "react";
import { getSavedJobIds } from "@/app/actions/bookmarks";
import { getJobs } from "@/app/actions/jobs";
import FaviconImage from "@/components/FaviconImage";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { timeAgo } from "@/lib/timeAgo";

export const metadata = { title: "Saved" };

export default async function SavedPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <h1 className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Saved</h1>
      <Suspense fallback={<SavedSkeleton />}> 
        {/* Server fragment renders saved jobs */}
        <SavedList />
      </Suspense>
    </div>
  );
}

async function SavedList() {
  const ids = await getSavedJobIds();
  if (!ids) return <SignedOut />;
  const all = ids.size ? await getJobs() : [];
  const jobs = all.filter((j) => ids.has(j.id));

  if (jobs.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="inline-block h-16 w-16 rounded-full bg-muted mb-4" />
        <h3 className="font-header text-xl text-foreground mb-2">No saved jobs yet</h3>
        <p className="font-body text-muted-foreground">Tap the bookmark icon on any job to save it for later.</p>
        <div className="mt-6">
          <Link href="/explore" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">Back to Explore</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3">
      {jobs.map((job: Awaited<ReturnType<typeof getJobs>>[number]) => (
        <article key={job.id} className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <FaviconImage src={job.companyImageUrl} company={job.company} />
            <div className="min-w-0">
              <div className="font-body text-sm text-muted-foreground">{job.company}</div>
              <Link href={{ pathname: "/job-search", query: { selected: job.id } }} className="group block">
                <h3 className="font-header text-lg font-semibold text-foreground group-hover:underline line-clamp-2">{job.position}</h3>
              </Link>
              <div className="font-body text-[15px] text-foreground">
                {job.salaryMin && job.salaryMax ? `${job.salaryMin} - ${job.salaryMax} · ` : ""}
                {formatEmploymentType(job.employmentType)}
              </div>
              <div className="font-body text-sm text-muted-foreground mt-1">{job.location} · {timeAgo(job.createdAt)}</div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

// Saving needs an account, so a signed-out visitor learns that here instead of an empty list.
function SignedOut() {
  return (
    <div className="py-20 text-center">
      <h2 className="mb-2 font-header text-xl text-foreground">Sign in to see your saved jobs</h2>
      <p className="mx-auto max-w-md font-body text-muted-foreground">
        Saved jobs belong to your account. Sign in, then save any job with its bookmark icon to find it here.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={{ pathname: "/login", query: { next: "/bookmarks" } }}
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Sign in</Link>
        <Link href="/job-search" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">Browse jobs</Link>
      </div>
    </div>
  );
}

function SavedSkeleton() {
  return (
    <div className="grid items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="animate-pulse rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-lg bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 bg-muted rounded" />
              <div className="h-5 w-2/3 bg-muted rounded" />
              <div className="h-4 w-1/2 bg-muted rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
