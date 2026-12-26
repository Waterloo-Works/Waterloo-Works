import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Sparkles } from "lucide-react";
import { getJobs } from "@/app/actions/jobs";
import FaviconImage from "@/components/FaviconImage";
import BookmarkButton from "@/components/BookmarkButton";
import { getBookmarkedJobIds } from "@/app/actions/bookmarks";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
export const dynamic = "force-dynamic";
import { timeAgo } from "@/lib/timeAgo";
import { atLocation, filtersFrom, resultsFor } from "@/lib/search/directory";
import { collectionCard, listingMetadata } from "@/lib/listingBrand";

export const metadata = listingMetadata(collectionCard("explore")!, "/explore");

export default async function ExplorePage() {
  const jobs = await getJobs().catch(() => null);
  if (!jobs) return <p role="alert" className="p-8">Jobs are temporarily unavailable. Please refresh in a moment.</p>;
  const captureSnippet = `try{window.posthog&&window.posthog.capture('explore_loaded')}catch{}`;

  const regions = groupJobsByRegion(jobs);

  const bookmarked = await getBookmarkedJobIds();

  return (
    <div className="mx-auto w-full max-w-[1640px] px-4 pb-10 pt-3 md:px-7 md:pt-5 xl:px-10">
      <script dangerouslySetInnerHTML={{ __html: captureSnippet }} />
      <header className="relative isolate flex min-h-[150px] flex-col items-start justify-center gap-4 overflow-hidden rounded-2xl border px-5 py-5 md:min-h-[clamp(160px,20vh,226px)] md:px-8">
        <div aria-hidden data-glisse-backdrop="" className="pointer-events-none absolute inset-0 -z-10">
          <Image src="/hero.png" unoptimized alt="" fill priority className="object-cover object-[center_30%]" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/90 via-[27%] to-transparent to-[90%] md:to-[66%]" />
          <div className="absolute inset-0 hidden bg-background/30 dark:block" />
        </div>
        <h1 className="font-header text-4xl tracking-tight-04 md:text-h2">Explore</h1>
        <Link href="/agents?connect=ai" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90">
          <Sparkles size={16} aria-hidden/> Connect your AI
        </Link>
      </header>
      <nav aria-label="Quick searches" className="mt-5 flex flex-wrap gap-2">
        {quickSearches.map(s => (
          <Link key={s.label} href={{ pathname: "/job-search", query: s.query }}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm hover:bg-muted">
            {s.label}
          </Link>
        ))}
      </nav>

      {regions.length === 0 ? <EmptyState /> : (
        <div className="mt-8 space-y-8 md:space-y-10">
          {regions.map(({ region, href, jobs: regionJobs, cards }) => (
            <section key={region} className="space-y-3 md:space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-header text-2xl tracking-tight-02 text-foreground md:text-3xl">
                  <Link href={href} className="hover:underline underline-offset-4">
                    {region === "Remote" ? "Remote jobs" : `Job picks in ${region}`}
                  </Link>
                </h2>
                <Link href={href} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground hover:text-foreground">
                  See all {regionJobs.length} <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
                {cards.map((job) => (
                  <JobPreviewCard key={job.id} job={job} initialBookmarked={bookmarked.has(job.id)} />)
                )}
              </div>
            </section>
          ))}
          <p className="text-sm text-muted-foreground">
            Not what you&apos;re looking for? <Link href="/feedback" className="underline">Let us know!</Link>
          </p>
        </div>
      )}
    </div>
  );
}

const quickSearches = [
  { label: "All jobs", query: { focus: "all" } },
  { label: "Internships", query: { type: "INTERNSHIP" } },
  { label: "Full-time", query: { type: "FULL_TIME" } },
];

type Jobs = Awaited<ReturnType<typeof getJobs>>;
type Job = Jobs[number];

// Each section is the search its link opens: the cities a section covers, with the Engineering
// default, run through the same filters as the Jobs page, so "See all N" is the number that page shows.
const sections = [
  { region: "San Francisco", cities: ["san francisco", "palo alto", "san mateo", "san jose", "oakland", "berkeley", "mountain view", "menlo park", "redwood city", "cupertino", "sunnyvale", "santa clara", "fremont"] },
  { region: "New York", cities: ["new york", "brooklyn", "manhattan", "queens", "bronx", "staten island"] },
  { region: "Toronto", cities: ["toronto", "mississauga", "scarborough", "north york", "etobicoke", "markham", "vaughan", "richmond hill", "brampton"] },
  { region: "Remote", cities: ["remote"] },
];
function groupJobsByRegion(jobs: Jobs) {
  // A role in two cities counts in both, but its card is shown once: later sections pick roles not
  // shown above, and repeat only when they have nothing new.
  const shown = new Set<string>();
  return sections.flatMap(({ region, cities }) => {
    // Only cities that listings actually name go in the link, so the Jobs page's filters stay readable.
    const named = cities.filter(city => jobs.some(job => atLocation(job, city)));
    const query: Record<string, string> = region === "Remote" ? { remote: "true" } : { loc: named.join(",") };
    const params = new URLSearchParams(query);
    const found = named.length ? resultsFor(jobs, filtersFrom(params)) : [];
    if (!found.length) return [];
    const ranked = rankJobs(found);
    const fresh = ranked.filter(job => !shown.has(job.id));
    const cards = (fresh.length ? fresh : ranked).slice(0, 3);
    for (const job of cards) shown.add(job.id);
    return [{ region, href: { pathname: "/job-search", query }, jobs: found, cards }];
  });
}

// Lightweight ranking to prioritize relevant engineering roles.
function rankJobs(jobs: Job[]): Job[] {
  const now = Date.now();
  const positive: { pattern: RegExp; weight: number }[] = [
    { pattern: /(software|engineer|developer)/i, weight: 8 },
    { pattern: /(full[-\s]?stack)/i, weight: 6 },
    { pattern: /(frontend|front[-\s]?end)/i, weight: 5 },
    { pattern: /(backend|back[-\s]?end)/i, weight: 5 },
    { pattern: /(ml|machine learning|ai)/i, weight: 6 },
    { pattern: /(data engineer|platform|infrastructure|sre|security)/i, weight: 4 },
    { pattern: /(ios|android|mobile|web)/i, weight: 3 },
  ];
  const negative: { pattern: RegExp; weight: number }[] = [
    { pattern: /(operations|ops\b|customer|support|sales|marketing)/i, weight: 7 },
    { pattern: /(researcher|research)/i, weight: 5 },
    { pattern: /(associate|assistant)/i, weight: 3 },
  ];

  const score = (j: Job) => {
    let s = 0;
    const title = `${j.position} ${j.company}`;
    for (const r of positive) if (r.pattern.test(title)) s += r.weight;
    for (const r of negative) if (r.pattern.test(title)) s -= r.weight;
    // Recency boost: within 45 days gets up to +6
    const days = Math.max(0, Math.floor((now - new Date(j.createdAt).getTime()) / 86400000));
    s += Math.max(0, 6 - Math.floor(days / 8));
    // Full-time slightly preferred
    if (j.employmentType === "FULL_TIME") s += 2;
    // Salary presence implies stronger listing
    if (j.salaryMin || j.salaryMax) s += 1;
    return s;
  };

  return [...jobs].sort((a, b) => score(b) - score(a));
}

function JobPreviewCard({
  job,
  initialBookmarked,
}: {
  job: Awaited<ReturnType<typeof getJobs>>[number];
  initialBookmarked: boolean;
}) {
  const compText = job.salaryMin && job.salaryMax
    ? `${job.salaryMin} - ${job.salaryMax}`
    : job.salaryMin
    ? `${job.salaryMin}+`
    : job.salaryMax
    ? `Up to ${job.salaryMax}`
    : undefined;

  return (
    <article className="relative flex h-full flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3 transition-colors hover:border-sidebar-primary/60">
      <div className="flex items-center gap-2.5">
        <FaviconImage src={job.companyImageUrl} company={job.company} alt="" className="size-8" />
        <span className="min-w-0 truncate text-sm text-muted-foreground">{job.company}</span>
        <div className="relative z-10 -mr-1 ml-auto">
          <BookmarkButton jobId={job.id} initial={initialBookmarked} />
        </div>
      </div>
      <h3 className="text-balance font-header text-xl leading-tight tracking-tight-02">
        <Link href={{ pathname: "/job-search", query: { selected: job.id } }}
          aria-label={job.position + " at " + job.company}
          className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-foreground">
          {job.position}
        </Link>
      </h3>
      <div className="mt-auto pt-1 text-sm leading-5 text-muted-foreground">
        {job.location && <p>{job.location}</p>}
        <p className="text-[13px]">
          {compText ? `${compText} · ` : ""}{formatEmploymentType(job.employmentType)} · {timeAgo(job.createdAt)}
        </p>
      </div>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-20">
      <div className="inline-block h-16 w-16 rounded-full bg-muted mb-4" />
      <h3 className="font-header text-xl text-foreground mb-2">No listings yet</h3>
      <p className="font-body text-muted-foreground">Check back soon for fresh roles.</p>
    </div>
  );
}
