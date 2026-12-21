import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { prisma } from "@/utils/prisma";
import { ResourcesArt } from "@/components/CampusGoose";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resources · Waterloo.app" };

const universityLinks = [
  { title: "Co-op dates and deadlines", url: "https://uwaterloo.ca/co-operative-education/important-dates" },
  { title: "Centre for Career Development", url: "https://uwaterloo.ca/career-development/" },
];

export default async function Resources() {
  const resources = await prisma.resource.findMany({
    where: { published: true },
    orderBy: [{ verified: "desc" }, { publishedAt: "desc" }, { slug: "asc" }],
    select: { name: true, slug: true, description: true, category: true },
  }).catch(() => null);

  return <section className="mx-auto max-w-3xl px-5 py-9 sm:px-10 sm:py-16">
    <header className="mb-8 flex items-center justify-between gap-3">
      <div>
        <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Resources</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">Tools and guides for your next co-op.</p>
      </div>
      <ResourcesArt className="w-20 shrink-0 sm:w-28" />
    </header>
    <h2 className="mb-3 font-header text-2xl tracking-tight-02">University of Waterloo</h2>
    <div className="divide-y overflow-hidden rounded-2xl border bg-card">
      {universityLinks.map(item => <a key={item.url} target="_blank" rel="noopener noreferrer" href={item.url}
        className="flex items-center justify-between gap-4 p-5 hover:bg-muted">{item.title}<ArrowUpRight size={18}/></a>)}
    </div>
    <h2 className="mb-3 mt-8 font-header text-2xl tracking-tight-02">Community picks</h2>
    {resources?.length ? <div className="grid gap-3">
      {resources.map(item => <Link key={item.slug} className="rounded-2xl border bg-card p-5 hover:border-primary"
        href={`/resources/${encodeURIComponent(item.slug)}`}>
        <p className="text-xs text-muted-foreground">{item.category}</p>
        <h3 className="my-2 flex items-center justify-between gap-2 font-header text-xl">{item.name}<ArrowRight size={16}/></h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
      </Link>)}
    </div> : <p role={resources ? "status" : "alert"} className="rounded-2xl border border-dashed p-6 text-muted-foreground">
      {resources ? "No community resources have been published yet." : "Community picks are temporarily unavailable."}
    </p>}
  </section>;
}
