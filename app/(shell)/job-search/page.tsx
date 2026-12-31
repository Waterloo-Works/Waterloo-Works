import { publicCompanies, publicJobs, searchDirectory } from "@/lib/publicListings";
import { collectionCard, jobCard, listingMetadata } from "@/lib/listingBrand";
import { omitArchived } from "@/lib/jobs/archive";
import { privateArchivedBookmarks } from "@/lib/jobs/savedArchive";
import { savedTab } from "@/lib/search/directory";
import { Suspense } from "react";
import JobSearchClient from "@/components/job-search/JobSearchClient";
import { JobSearchSkeleton } from "@/components/job-search/JobSearchSkeleton";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  const { selected } = await searchParams;
  if (typeof selected === "string" && selected) {
    const jobs = await publicJobs().catch(() => []);
    const job = jobs.find(item => item.id === selected);
    if (job) return listingMetadata(jobCard(job), "/job-search?selected=" + encodeURIComponent(job.id));
  }
  return listingMetadata(collectionCard("search")!, "/job-search");
}

export default function JobSearchPage({ searchParams }: Props) {
  // The shell fades in its direct child on arrival. This div is that child, so the jobs replace their
  // look-alike skeleton in place instead of fading in a second time from blank.
  return (
    <div>
      <Suspense fallback={<JobSearchSkeleton />}>
        <JobSearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function JobSearchContent({ searchParams }: { searchParams: Props["searchParams"] }) {
  const params = await searchParams;
  const [jobs, teams, archived] = await Promise.all([
    searchDirectory().catch(() => null),
    publicCompanies().catch(() => []),
    savedTab(params.tab) ? privateArchivedBookmarks() : Promise.resolve({ ok: true as const, jobs: [] }),
  ]);
  if (!jobs) return <p role="alert" className="p-8">Jobs are temporarily unavailable. Please refresh in a moment.</p>;
  const archivedJobs = archived.ok ? archived.jobs : [];
  return <JobSearchClient teams={teams.map(({name, summary, slug}) => ({name, summary, slug}))} jobs={omitArchived(jobs, archivedJobs)} archived={archivedJobs} archiveFailed={!archived.ok} />;
}
