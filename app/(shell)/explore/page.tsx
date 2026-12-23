import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getJobs } from "@/app/actions/jobs";
import FaviconImage from "@/components/FaviconImage";
import BookmarkButton from "@/components/BookmarkButton";
import { getBookmarkedJobIds } from "@/app/actions/bookmarks";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
export const dynamic = "force-dynamic";
import { timeAgo } from "@/lib/timeAgo";
import { collectionCard, listingMetadata } from "@/lib/listingBrand";

export const metadata = listingMetadata(collectionCard("explore")!, "/explore");

export default async function ExplorePage() {
  const jobs = await getJobs().catch(() => null);
  if (!jobs) return <p role="alert" className="p-8">Jobs are temporarily unavailable. Please refresh in a moment.</p>;
  const captureSnippet = `try{window.posthog&&window.posthog.capture('explore_loaded')}catch{}`;

  const regions = groupJobsByRegion(jobs);

  const bookmarked = await getBookmarkedJobIds();

  const dmRecipientId = process.env.NEXT_PUBLIC_X_DM_RECIPIENT_ID;
  const dmHref = dmRecipientId
    ? `https://x.com/messages/compose?recipient_id=${dmRecipientId}`
    : "https://x.com/onlychans1";

  return (
    <div className="mx-auto w-full max-w-[1640px] px-4 pb-10 pt-6 md:px-7 md:pt-10 xl:px-10">
      <script dangerouslySetInnerHTML={{ __html: captureSnippet }} />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-header text-4xl tracking-tight-04 md:text-h2">Explore</h1>
        <nav aria-label="Quick searches" className="flex flex-wrap gap-2">
          {quickSearches.map(s => (
            <Link key={s.label} href={{ pathname: "/job-search", query: s.query }}
              className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm hover:bg-muted">
              {s.label}
            </Link>
          ))}
        </nav>
      </header>

      {Object.keys(regions).length === 0 ? <EmptyState /> : (
        <div className="mt-8 space-y-8 md:space-y-10">
          {Object.entries(regions).map(([region, regionJobs]) => (
            <section key={region} className="space-y-3 md:space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-header text-2xl tracking-tight-02 text-foreground md:text-3xl">
                  <Link href={regionHref(region)} className="hover:underline underline-offset-4">
                    {region === "Remote" ? "Remote jobs" : `Job picks in ${region}`}
                  </Link>
                </h2>
                <Link href={regionHref(region)} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground hover:text-foreground">
                  See all {regionJobs.length} <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
                {rankJobs(regionJobs).slice(0, 3).map((job) => (
                  <JobPreviewCard key={job.id} job={job} initialBookmarked={bookmarked.has(job.id)} />)
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

const regionHref = (region: string) => region === "Remote"
  ? { pathname: "/job-search", query: { remote: "true" } }
  : { pathname: "/job-search", query: { loc: region.toLowerCase() } };

const quickSearches = [
  { label: "All jobs", query: {} },
  { label: "Internships", query: { type: "INTERNSHIP" } },
  { label: "Full-time", query: { type: "FULL_TIME" } },
];

type Jobs = Awaited<ReturnType<typeof getJobs>>;
type Job = Jobs[number];

function groupJobsByRegion(jobs: Jobs): Record<string, Job[]> {
  const ORDER = ["San Francisco", "New York", "Toronto", "Remote"] as const;
  const buckets: Record<string, Job[]> = {
    "San Francisco": [],
    "New York": [],
    "Toronto": [],
    Remote: [],
  };

  const add = (key: typeof ORDER[number], job: Job) => {
    buckets[key].push(job);
  };

  for (const job of jobs) {
    const loc = (job.location || "").toLowerCase();
    if (/(remote|anywhere|work from home|wfh|distributed)/.test(loc)) {
      add("Remote", job);
      continue;
    }
    if (/(san francisco|\bsf\b|bay area|san mateo|palo alto|san jose|oakland|berkeley|mountain view|menlo park|redwood city|cupertino|sunnyvale|santa clara|fremont)/.test(loc)) {
      add("San Francisco", job);
      continue;
    }
    if (/(new york|nyc|brooklyn|manhattan|queens|bronx|staten island)/.test(loc)) {
      add("New York", job);
      continue;
    }
    if (/(toronto|gta|mississauga|scarborough|north york|etobicoke|markham|vaughan|richmond hill|brampton)/.test(loc)) {
      add("Toronto", job);
      continue;
    }
    // Ignore other regions for the Explore page by design
  }

  // Return only non-empty buckets, in the desired order
  const result: Record<string, Job[]> = {};
  for (const key of ORDER) {
    if (buckets[key].length > 0) result[key] = buckets[key];
  }
  return result;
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
