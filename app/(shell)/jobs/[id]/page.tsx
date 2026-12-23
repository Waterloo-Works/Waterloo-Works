import { markdownUrl } from "@/lib/postings/links";
import { notFound } from "next/navigation";
import { getBookmarkedJobIds } from "@/app/actions/bookmarks";
import { JobDetail } from "@/components/job-search/JobDetail";
import { PageViewTracker } from "@/components/PageViewTracker";
import { jobCard, jobPath, listingMetadata } from "@/lib/listingBrand";
import { publicPosting } from "@/lib/publicListings";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string; slug?: string }> };

export async function generateMetadata({ params }: Props) {
  const { id, slug } = await params;
  const data = await publicPosting(id, slug);
  if (!data) notFound();
  const metadata = listingMetadata(jobCard(data.job), jobPath(data.job.id, data.team?.slug));
  return { ...metadata, alternates: { ...metadata.alternates, types: { "text/markdown": markdownUrl(data.job.id) } } };
}

export default async function JobPage({ params }: Props) {
  const { id, slug } = await params;
  const [data, saved] = await Promise.all([publicPosting(id, slug), getBookmarkedJobIds()]);
  if (!data) notFound();
  const { job } = data;
  return <main className="mx-auto w-full max-w-3xl px-5 py-6 md:px-0">
    <PageViewTracker pageType="job" metadata={{ job_title: job.position, company: job.company,
      location: job.location, employment_type: job.employmentType }} />
    <JobDetail {...data} initialSaved={saved.has(job.id)} />
  </main>;
}
