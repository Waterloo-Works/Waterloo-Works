import Link from "next/link";
import { prisma } from "@/utils/prisma";
import { PageViewTracker } from "@/components/PageViewTracker";
import FaviconImage from "@/components/FaviconImage";
import { getFaviconUrl } from "@/lib/favicon";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Companies | Waterloo.app",
  description: "Browse company profiles, career pages and current openings.",
};

export default async function CompaniesIndexPage() {
  const [companies, counts] = await Promise.all([
    prisma.company.findMany({ orderBy: { name: "asc" } }),
    prisma.job.groupBy({ by: ["company"], where: { status: "APPROVED" }, _count: true }),
  ]);
  const totals = new Map(counts.map(row => [row.company, row._count]));
  const profiles = companies.map(c => ({ ...c, count: totals.get(c.name) ?? 0 }))
    .sort((a, b) => b.count - a.count);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <PageViewTracker pageType="companies_index" metadata={{ total_companies: profiles.length }} />
      <h1 className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Companies</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {profiles.map(company => (
          <Link key={company.slug} href={`/companies/${company.slug}`}
            className="flex flex-col gap-3 rounded-2xl border bg-background p-6 hover:shadow-md">
            <div className="flex items-center gap-2.5">
              <FaviconImage src={getFaviconUrl(company.website)} company={company.name} alt="" className="h-7 w-7 p-1" />
              <h2 className="text-2xl font-semibold">{company.name}</h2>
            </div>
            <p className="text-muted-foreground leading-normal">{company.summary}</p>
            <span className="mt-auto pt-2 text-sm font-medium">
              {company.count ? company.count + (company.count === 1 ? " opening" : " openings") : "Company profile"} →
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
