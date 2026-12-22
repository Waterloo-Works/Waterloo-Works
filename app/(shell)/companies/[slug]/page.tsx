import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { prisma } from "@/utils/prisma";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { PageViewTracker } from "@/components/PageViewTracker";
import FaviconImage from "@/components/FaviconImage";
import { getFaviconUrl } from "@/lib/favicon";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const findCompany = cache(async (slug: string) => {
  const company = await prisma.company.findUnique({ where: { slug } });
  if (!company) notFound();
  return company;
});

export async function generateMetadata({ params }: Props) {
  const company = await findCompany((await params).slug);
  return { title: company.name + " | Waterloo.app", description: company.summary };
}

export default async function CompanyPage({ params }: Props) {
  const company = await findCompany((await params).slug);
  const jobs = await prisma.job.findMany({
    where: { company: company.name, status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    select: { id: true, position: true, location: true, employmentType: true },
  });

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <PageViewTracker pageType="company" metadata={{ company_name: company.name, job_count: jobs.length }} />
      <Link href="/companies" className="text-muted-foreground hover:underline">← All companies</Link>
      <div className="mt-8 flex items-center gap-3">
        <FaviconImage src={getFaviconUrl(company.website)} company={company.name} alt="" className="h-8 w-8 p-1" />
        <h1 className="font-header text-h2 tracking-tight-04">{company.name}</h1>
      </div>
      <p className="text-lg my-4 leading-normal">{company.summary}</p>
      <div className="flex gap-6 mb-10">
        <a className="underline" href={company.website} rel="noopener noreferrer" target="_blank">Website ↗</a>
        {company.careersUrl && <a className="underline" href={company.careersUrl} rel="noopener noreferrer" target="_blank">Careers ↗</a>}
      </div>
      <h2 className="text-2xl font-semibold mb-4">Open positions ({jobs.length})</h2>
      {jobs.map(job => (
        <Link className="block py-5 border-t hover:underline" key={job.id}
          href={{ pathname: "/job-search", query: { selected: job.id } }}>
          <h3 className="font-medium text-lg">{job.position}</h3>
          <p className="text-muted-foreground mt-2">{job.location} · {formatEmploymentType(job.employmentType)}</p>
        </Link>
      ))}
      {!jobs.length && <p className="text-muted-foreground">No verified openings listed here yet.</p>}
    </div>
  );
}
