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
        {/* One wrapper fades in whichever result SavedList returns: signed out, empty or the grid. */}
        <div className="motion-safe:animate-view-in"><SavedList /></div>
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
          <Link href="/explore" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground transition-colors hover:bg-muted">Back to Explore</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
      {jobs.map(job => <SavedJobCard key={job.id} job={job} />)}
    </div>
  );
}

// Same surface, border, grid and type scale as Explore's JobPreviewCard, so a saved job looks as it
// did where it was saved. The employment type is a chip and the details stay on one line.
function SavedJobCard({ job }: { job: Awaited<ReturnType<typeof getJobs>>[number] }) {
  const pay = job.salaryMin && job.salaryMax ? `${job.salaryMin} - ${job.salaryMax}`
    : job.salaryMin ? `${job.salaryMin}+` : job.salaryMax ? `Up to ${job.salaryMax}` : "";
  const details = [job.location, pay, timeAgo(job.createdAt)].filter(Boolean).join(" · ");
  return (
    <article className="relative flex h-full flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3 transition-colors hover:border-sidebar-primary/60">
      <div className="flex items-center gap-2.5">
        <FaviconImage src={job.companyImageUrl} company={job.company} alt="" className="size-8" />
        <span className="min-w-0 truncate text-sm text-muted-foreground">{job.company}</span>
        <span className="ml-auto shrink-0 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
          {formatEmploymentType(job.employmentType)}
        </span>
      </div>
      <h3 className="text-balance font-header text-xl leading-tight tracking-tight-02">
        <Link href={{ pathname: "/job-search", query: { selected: job.id } }}
          aria-label={job.position + " at " + job.company}
          className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-foreground">
          {job.position}
        </Link>
      </h3>
      <p title={details} className="mt-auto truncate pt-1 text-[13px] leading-5 text-muted-foreground">{details}</p>
    </article>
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
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Sign in</Link>
        <Link href="/job-search" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground transition-colors hover:bg-muted">Browse jobs</Link>
      </div>
    </div>
  );
}

// The skeleton waits 400ms to appear, so a quick load fades the list in once instead of blinking
// from skeleton to blank to list.
function SavedSkeleton() {
  return (
    <div className="grid gap-3 motion-safe:animate-view-in-late sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex animate-pulse flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-muted" />
            <div className="h-4 w-24 rounded bg-muted" />
            <div className="ml-auto h-6 w-16 rounded-full bg-muted" />
          </div>
          <div className="h-6 w-3/4 rounded bg-muted" />
          <div className="mt-1 h-4 w-2/3 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
