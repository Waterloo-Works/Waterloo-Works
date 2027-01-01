import { collectionCard, listingMetadata } from "@/lib/listingBrand";
import FaviconImage from "@/components/FaviconImage";
import { companyKey } from "@/lib/company";
import { counted } from "@/lib/counted";
import { getFaviconUrl } from "@/lib/favicon";
import Link from "next/link";
import { prisma } from "@/utils/prisma";
import { PageViewTracker } from "@/components/PageViewTracker";

export const dynamic = "force-dynamic";
export const metadata = listingMetadata(collectionCard("companies")!, "/companies");

export default async function CompaniesIndexPage() {
  const [companies, counts] = await Promise.all([
    prisma.company.findMany({ orderBy: { name: "asc" } }),
    prisma.job.groupBy({ by: ["company"], where: { status: "APPROVED" }, _count: true }),
  ]);
  // Posters type one company with different capitals and surrounding spaces.
  const totals = new Map<string, number>();
  for (const row of counts) totals.set(companyKey(row.company), (totals.get(companyKey(row.company)) ?? 0) + row._count);
  const profiles = companies.map(c => ({ ...c, count: totals.get(companyKey(c.name)) ?? 0 }))
    .sort((a, b) => b.count - a.count);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <PageViewTracker pageType="companies_index" metadata={{ total_companies: profiles.length }} />
      <h1 className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Companies</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {profiles.map(company => (
          <Link key={company.slug} href={`/companies/${company.slug}`}
            className="flex flex-col gap-3 rounded-2xl border bg-background p-6 transition-shadow hover:shadow-md">
            <h2 className="flex items-center gap-3 text-2xl font-semibold">
              <FaviconImage src={getFaviconUrl(company.website)} alt="" company={company.name} className="size-9"/>
              {company.name}
            </h2>
            <p className="text-muted-foreground leading-normal">{company.summary}</p>
            {company.count > 0 && (
              <span className="mt-auto pt-2 text-sm font-medium">
                {counted(company.count, "opening", "openings")}
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
