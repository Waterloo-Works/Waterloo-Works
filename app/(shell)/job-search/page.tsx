import { publicCompanies, publicJobs } from "@/lib/publicListings";
import { collectionCard, jobCard, listingMetadata } from "@/lib/listingBrand";
import { Suspense } from "react";
import JobSearchClient from "@/components/job-search/JobSearchClient";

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

export default async function JobSearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <Suspense fallback={<JobSearchSkeleton />}> 
      <JobSearchContent initialSearchParams={sp} />
    </Suspense>
  );
}

async function JobSearchContent({ initialSearchParams }: { initialSearchParams: Record<string, string | string[] | undefined> }) {
  const [jobs, teams] = await Promise.all([
    publicJobs().catch(() => null),
    publicCompanies().catch(() => []),
  ]);
  if (!jobs) return <p role="alert" className="p-8">Jobs are temporarily unavailable. Please refresh in a moment.</p>;
  return <JobSearchClient teams={teams} jobs={jobs} initialSearchParams={initialSearchParams} />;
}

function JobSearchSkeleton() {
  return (
    <div className="flex h-[calc(100svh-3.5rem)] lg:h-svh">
      <div className="w-[360px] border-r border-border bg-card">
        <div className="border-b border-border p-3">
          <div className="mb-3 flex gap-2">
            <div className="h-7 w-16 rounded-full bg-muted" />
            <div className="h-7 w-16 rounded-full bg-muted" />
          </div>
          <div className="h-9 w-full rounded-xl bg-muted" />
        </div>
        <div className="space-y-0">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="border-b border-zinc-100 px-3 py-4">
              <div className="h-4 w-1/2 bg-muted rounded" />
              <div className="mt-2 h-5 w-3/4 bg-muted rounded" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex-1">
        <div className="m-auto max-w-3xl p-8">
          <div className="h-6 w-1/3 bg-muted rounded" />
          <div className="mt-4 h-4 w-1/2 bg-muted rounded" />
          <div className="mt-6 space-y-2 rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="h-5 w-1/4 bg-muted rounded" />
            <div className="h-4 w-1/2 bg-muted rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}
