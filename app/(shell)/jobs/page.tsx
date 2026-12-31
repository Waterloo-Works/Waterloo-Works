import Link from "next/link";
import { PageViewTracker } from "@/components/PageViewTracker";
import FaviconImage from "@/components/FaviconImage";
import { companyKey } from "@/lib/company";
import { collectionCard, jobPath, listingMetadata } from "@/lib/listingBrand";
import { publicJobs, publicCompanies } from "@/lib/publicListings";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { payText } from "@/lib/postings/pay";

export const dynamic = "force-dynamic";
export const metadata = listingMetadata(collectionCard("jobs")!, "/jobs");

export default async function JobsIndexPage() {
  const [jobs, companies] = await Promise.all([publicJobs(), publicCompanies()]).catch(() => [null, null] as const);
  if (!jobs || !companies) return <p role="alert" className="p-8">Jobs are temporarily unavailable. Please refresh in a moment.</p>;
  const slugs = new Map(companies.map(company => [companyKey(company.name), company.slug]));
  return <div className="mx-auto max-w-3xl px-5 py-10">
    <PageViewTracker pageType="jobs_index" metadata={{ total_jobs: jobs.length }} />
    <h1 className="font-header text-h2 tracking-tight-04">All jobs</h1>
    <p className="mb-6 mt-4 flex flex-wrap gap-5 text-sm underline underline-offset-4">
      <Link href="/job-search">Filter roles</Link><Link href="/agents">For agents</Link>
    </p>
    {jobs.map(job => (
      <Link key={job.id} href={jobPath(job.id, slugs.get(companyKey(job.company)))}
        className="flex items-start gap-4 border-t py-4 hover:bg-muted">
        <FaviconImage src={job.companyImageUrl} company={job.company} alt="" />
        <div className="min-w-0 break-words">
          <h2 className="font-header text-xl tracking-tight-02">{job.position}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {[job.company, job.location, formatEmploymentType(job.employmentType),
              payText(job)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </Link>
    ))}
    {!jobs.length && <p className="text-muted-foreground">No open positions right now.</p>}
  </div>;
}
