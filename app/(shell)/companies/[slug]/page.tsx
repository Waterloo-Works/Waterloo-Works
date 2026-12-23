import { referred } from "@/lib/referral";
import FaviconImage from "@/components/FaviconImage";
import { companyCard, jobPath, listingMetadata } from "@/lib/listingBrand";
import { companyListing } from "@/lib/publicListings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { PageViewTracker } from "@/components/PageViewTracker";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const data = await companyListing((await params).slug);
  if (!data) notFound();
  const { company, jobs, icon } = data;
  return listingMetadata(companyCard(company, jobs.length, icon), "/companies/" + encodeURIComponent(company.slug));
}

export default async function CompanyPage({ params }: Props) {
  const data = await companyListing((await params).slug);
  if (!data) notFound();
  const { company, jobs, icon } = data;

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <PageViewTracker pageType="company" metadata={{ company_name: company.name, job_count: jobs.length }} />
      <Link href="/companies" className="text-muted-foreground hover:underline">← All companies</Link>
      <h1 className="flex items-center gap-3 font-header text-4xl sm:text-h2 tracking-tight-04 mt-8">
              <FaviconImage src={icon} alt="" company={company.name} className="size-12"/>
              {company.name}
            </h1>
      <p className="text-lg my-4 leading-normal">{company.summary}</p>
      <div className="flex gap-6 mb-10">
        <a className="underline" href={referred(company.website)} rel="noopener noreferrer" target="_blank">Website ↗</a>
        {company.careersUrl && <a className="underline" href={referred(company.careersUrl)} rel="noopener noreferrer" target="_blank">Careers ↗</a>}
      </div>
      <a className="mb-6 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4"
        href={"https://preview.waterloo.app/post-job?company=" + encodeURIComponent(company.slug) + "&ref=waterloo.app"}>
        Hiring by email? Draft a contact
      </a>
      <h2 className="font-header text-2xl tracking-tight-02 mb-4">{jobs.length} open {jobs.length === 1 ? "role" : "roles"}</h2>
      {jobs.map(job => (
        <Link className="block py-4 border-t hover:underline" key={job.id}
          href={jobPath(job.id, company.slug)}>
          <h3 className="font-medium text-lg">{job.position}</h3>
          <p className="text-muted-foreground mt-2">{job.location} · {formatEmploymentType(job.employmentType)}</p>
        </Link>
      ))}
      {!jobs.length && <p className="text-muted-foreground">No verified openings listed here yet.</p>}
    </div>
  );
}
