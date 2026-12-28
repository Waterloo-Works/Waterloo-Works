import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getJobs } from "@/app/actions/jobs";
import ExploreHeader from "@/components/ExploreHeader";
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

  const sections = jobSections(jobs);

  const bookmarked = await getBookmarkedJobIds();

  return (
    <div className="mx-auto w-full max-w-[1640px] px-4 pb-10 pt-3 md:px-7 md:pt-5 xl:px-10">
      <script dangerouslySetInnerHTML={{ __html: captureSnippet }} />
      <ExploreHeader />
      <nav aria-label="Quick searches" className="mt-5 flex flex-wrap gap-2">
        {quickSearches.map(s => (
          <Link key={s.label} href={{ pathname: "/job-search", query: s.query }}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm hover:bg-muted">
            {s.label}
          </Link>
        ))}
      </nav>

      <div className="mt-8 space-y-8 md:space-y-10">
        {sections.map(({ title, href, jobs: matches, cards }) => (
          <section key={title} className="space-y-3 md:space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-header text-2xl tracking-tight-02 text-foreground md:text-3xl">
                <Link href={href} className="hover:underline underline-offset-4">
                  {title}
                </Link>
              </h2>
              <Link href={href} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground hover:text-foreground">
                See all {matches.length} <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
              {cards.map((job) => (
                <JobPreviewCard key={job.id} job={job} initialBookmarked={bookmarked.has(job.id)} />
              ))}
            </div>
          </section>
        ))}
        <p className="text-sm text-muted-foreground">
          Not what you&apos;re looking for? <Link href="/feedback" className="underline">Let us know!</Link>
        </p>
      </div>
    </div>
  );
}

const allJobsQuery = { focus: "all" };
const quickSearches = [
  { label: "All jobs", query: allJobsQuery },
  { label: "Internships", query: { type: "INTERNSHIP" } },
  { label: "Full-time", query: { type: "FULL_TIME" } },
];

type Jobs = Awaited<ReturnType<typeof getJobs>>;
type Job = Jobs[number];

// Regional counts use the same city filters and Engineering default as the linked Jobs search.
const regions = [
  { region: "San Francisco", cities: ["san francisco", "palo alto", "san mateo", "san jose", "oakland", "berkeley", "mountain view", "menlo park", "redwood city", "cupertino", "sunnyvale", "santa clara", "fremont"] },
  { region: "New York", cities: ["new york", "brooklyn", "manhattan", "queens", "bronx", "staten island"] },
  { region: "Toronto", cities: ["toronto", "mississauga", "scarborough", "north york", "etobicoke", "markham", "vaughan", "richmond hill", "brampton"] },
  { region: "Remote", cities: ["remote"] },
];
const cardsPerSection = 3;

function jobSections(jobs: Jobs) {
  // A role in two cities counts in both, but its card is shown once: later sections pick roles not
  // shown above, and repeat only when they have nothing new.
  const shown = new Set<string>();
  const sections = regions.flatMap(({ region, cities }) => {
    // Only cities that listings actually name go in the link, so the Jobs page's filters stay readable.
    const named = cities.filter(city => jobs.some(job => atLocation(job, city)));
    const query: Record<string, string> = region === "Remote" ? { remote: "true" } : { loc: named.join(",") };
    const params = new URLSearchParams(query);
    const found = named.length ? resultsFor(jobs, filtersFrom(params)) : [];
    if (!found.length) return [];
    const ranked = rankJobs(found);
    const fresh = ranked.filter(job => !shown.has(job.id));
    const cards = (fresh.length ? fresh : ranked).slice(0, cardsPerSection);
    for (const job of cards) shown.add(job.id);
    const title = region === "Remote" ? "Remote jobs" : `Job picks in ${region}`;
    return [{ title, href: { pathname: "/job-search", query }, jobs: found, cards }];
  });

  if (sections.length || !jobs.length) return sections;
  return [{
    title: "Job picks",
    href: { pathname: "/job-search", query: allJobsQuery },
    jobs,
    cards: rankJobs(jobs).slice(0, cardsPerSection),
  }];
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
