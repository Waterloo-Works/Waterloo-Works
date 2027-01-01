import Link from "next/link";
import { Suspense } from "react";
import { getSavedJobIds } from "@/app/actions/bookmarks";
import { getJobs } from "@/app/actions/jobs";
import { ArchiveReadRetry } from "@/components/ArchiveReadRetry";
import { ArchivedSavedCard } from "@/components/ArchivedSavedCard";
import FaviconImage from "@/components/FaviconImage";
import { SavedListSkeleton } from "@/components/PageSkeletons";
import SavedSignedOut from "@/components/SavedSignedOut";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { privateArchivedBookmarks } from "@/lib/jobs/savedArchive";
import { omitArchived, savedListShape } from "@/lib/jobs/archive";
import { timeAgo } from "@/lib/timeAgo";
import { payText } from "@/lib/postings/pay";

export const metadata = { title: "Saved" };

export default async function SavedPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <h1 tabIndex={-1} className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Saved</h1>
      <Suspense fallback={<SavedListSkeleton />}>
        <SavedList />
      </Suspense>
    </div>
  );
}

async function SavedList() {
  let ids: Set<string> | null;
  try {
    ids = await getSavedJobIds();
  } catch {
    return <ArchiveReadRetry jobs="Saved jobs" />;
  }
  if (!ids) return <SavedSignedOut />;
  const [all, archived] = await Promise.all([
    ids.size ? getJobs() : Promise.resolve([]),
    privateArchivedBookmarks(),
  ]);
  const archivedJobs = archived.ok ? archived.jobs : [];
  const jobs = omitArchived(all.filter((j) => ids.has(j.id)), archivedJobs);
  const shape = savedListShape(jobs.length, archivedJobs.length);

  if (archived.ok && shape.showEmpty) {
    return (
      <div className="text-center py-20">
        <h3 className="font-header text-xl text-foreground mb-2">No saved jobs yet</h3>
        <p className="font-body text-muted-foreground">Tap the bookmark icon on any job to save it for later.</p>
        <div className="mt-6">
          <Link href="/explore" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground transition-colors hover:bg-muted">Back to Explore</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!archived.ok && <ArchiveReadRetry />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
        {shape.showApproved && jobs.map(job => <SavedJobCard key={job.id} job={job} />)}
        {shape.showArchived && archivedJobs.map(job => <ArchivedSavedCard key={job.id} job={job} />)}
      </div>
    </div>
  );
}

// Same surface, border, grid and type scale as Explore's JobPreviewCard, so a saved job looks as it
// did where it was saved. The employment type is a chip. Pay and location wrap in full.
function SavedJobCard({ job }: { job: Awaited<ReturnType<typeof getJobs>>[number] }) {
  const pay = payText(job);
  const details = [job.location, timeAgo(job.createdAt)].filter(Boolean).join(" · ");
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
      <div className="mt-auto pt-1 text-[13px] leading-5 text-muted-foreground">
        {pay && <p className="break-words">{pay}</p>}
        <p className="break-words">{details}</p>
      </div>
    </article>
  );
}
