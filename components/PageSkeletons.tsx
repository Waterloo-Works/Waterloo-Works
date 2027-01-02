"use client";

import { usePathname } from "next/navigation";
import { CampusGoose } from "@/components/CampusGoose";
import { DraftStep } from "@/app/(shell)/post-job/DraftStep";
import { Skeleton, SkeletonLine as Line } from "@/components/ui/skeleton";
import ExploreHeader from "@/components/ExploreHeader";
import ExploreQuickSearches from "@/components/ExploreQuickSearches";
import { GoodSkeleton, GoodsPageSkeleton, ResourcesSkeleton } from "@/components/ResourcesSkeletons";
import SavedSignedOut from "@/components/SavedSignedOut";
import { JobSearchSkeleton } from "@/components/job-search/JobSearchSkeleton";
import { useSignedIn } from "@/components/SignedIn";

// Loading views drawn with each page's own container, card classes and line heights, so the page
// replaces its loading view in place. Text that never changes, like a page title, is drawn for real.
// data-skeleton marks a whole-page loading view, whose fade the page continues (lib/skeletonHandoff.ts).

function Loading({ label }: { label: string }) {
  return <span className="sr-only">{label}</span>;
}

const titles = [["w-4/5", "w-1/2"], ["w-3/4"], ["w-5/6", "w-2/5"], ["w-2/3"], ["w-11/12", "w-1/3"], ["w-3/5"]];

// A phone's single column is wider than a desktop card, so fewer titles wrap there: only the third
// card keeps its second line.
function Title({ card }: { card: number }) {
  return <div>{titles[card].map((width, line) =>
    <Line key={width} box={"h-[25px]" + (line && card !== 2 ? " max-sm:hidden" : "")} bar={"h-4 " + width} />)}</div>;
}

// Explore's JobPreviewCard: company row with the bookmark button, title, location and terms.
function ExploreCard({ card }: { card: number }) {
  return (
    <div className="flex h-full flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3">
      <div className="flex items-center gap-2.5">
        <Skeleton className="size-8 rounded-lg" />
        <Skeleton className="h-3.5 w-24" />
        <div className="-mr-1 ml-auto grid size-9 place-items-center"><Skeleton className="size-5" /></div>
      </div>
      <Title card={card} />
      <div className="mt-auto pt-1">
        <Line box="h-5" bar="h-3 w-2/5" />
        <Line box="h-5" bar="h-3 w-3/5" />
      </div>
    </div>
  );
}

function ExploreSkeleton() {
  return (
    <div data-skeleton className="mx-auto w-full max-w-[1640px] px-4 pb-10 pt-3 md:px-7 md:pt-5 xl:px-10">
      <ExploreHeader />
      <ExploreQuickSearches />
      <div role="status" className="mt-8">
        <Loading label="Loading jobs…" />
        <div aria-hidden className="space-y-8 md:space-y-10">
          {["w-64", "w-56"].map(width => (
            <section key={width} className="space-y-3 md:space-y-4">
              <Line box="h-8 md:h-9" bar={"h-6 md:h-7 " + width} />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
                {titles.slice(0, 3).map((lines, card) => <ExploreCard key={lines[0]} card={card} />)}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

// Saved's SavedJobCard: company row with the job type chip, title, one line of details.
export function SavedListSkeleton() {
  const signedIn = useSignedIn();
  if (!signedIn) return <SavedSignedOut />;
  return (
    <div role="status" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
      <Loading label="Loading saved jobs…" />
      {titles.map((lines, card) => (
        <div key={lines[0]} aria-hidden className="flex h-full flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="ml-auto h-[22px] w-16 rounded-full" />
          </div>
          <Title card={card} />
          <Line box="mt-auto h-6 pt-1" bar="h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

function SavedSkeleton() {
  return (
    <div data-skeleton className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <h1 className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Saved</h1>
      <SavedListSkeleton />
    </div>
  );
}

// Name width and summary lines per card. Summaries run two or three lines in the two-column grid, and
// a row takes its taller card's height, so the first row allows three. The single column on a phone
// wraps them to as many as four, which the phone-only lines add.
const companyCards = [
  { name: "w-32", summary: ["w-full", "w-11/12", "w-1/3"], phone: [] },
  { name: "w-24", summary: ["w-full", "w-1/2"], phone: ["w-full", "w-11/12"] },
  { name: "w-36", summary: ["w-11/12", "w-3/5"], phone: ["w-full"] },
  { name: "w-28", summary: ["w-full", "w-2/5"], phone: [] },
];

function Summary({ summary, phone }: { summary: string[]; phone: string[] }) {
  const last = summary.length - 1;
  return <div>
    {summary.slice(0, last).map(width => <Line key={width} box="h-6" bar={"h-3.5 " + width} />)}
    {phone.map(width => <Line key={"phone " + width} box="h-6 md:hidden" bar={"h-3.5 " + width} />)}
    <Line box="h-6" bar={"h-3.5 " + summary[last]} />
  </div>;
}

function CompaniesSkeleton() {
  return (
    <div data-skeleton className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-14">
      <h1 className="mb-6 font-header text-h2 tracking-tight-04 text-foreground">Companies</h1>
      <div role="status" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Loading label="Loading companies…" />
        {companyCards.map(({ name, summary, phone }) => (
          <div key={name} aria-hidden className="flex flex-col gap-3 rounded-2xl border bg-background p-6">
            <div className="flex items-center gap-3">
              <Skeleton className="size-9 rounded-lg" />
              <Line box="h-8" bar={"h-5 " + name} />
            </div>
            <Summary summary={summary} phone={phone} />
            <Line box="mt-auto h-7 pt-2" bar="h-3.5 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

function CompanySkeleton() {
  return (
    <div data-skeleton role="status" className="mx-auto max-w-3xl px-6 py-12">
      <Loading label="Loading company…" />
      <span className="text-muted-foreground">← All companies</span>
      <div aria-hidden>
        <div className="mt-8 flex items-center gap-3">
          <Skeleton className="size-12 rounded-lg" />
          <Line box="h-10 sm:h-12" bar="h-8 w-48 sm:h-9" />
        </div>
        <div className="my-4">
          <Line box="h-[27px]" bar="h-4 w-full" />
          <Line box="h-[27px] sm:hidden" bar="h-4 w-full" />
          <Line box="h-[27px]" bar="h-4 w-2/3" />
        </div>
        <div className="mb-10 flex gap-6"><Line box="h-[19px]" bar="h-4 w-20" /><Line box="h-[19px]" bar="h-4 w-20" /></div>
        <Line box="mb-4 h-8" bar="h-6 w-36" />
        {["w-1/2", "w-2/5", "w-3/5", "w-1/3"].map(width => (
          <div key={width} className="border-t py-4">
            <Line box="h-7" bar={"h-4 " + width} />
            <Line box="mt-2 h-[19.2px]" bar="h-3.5 w-48" />
          </div>
        ))}
      </div>
    </div>
  );
}

// A page without its own loading view: a title, a lead paragraph and a few sections, in the narrow
// column most of them use.
function PageSkeleton() {
  return (
    <div data-skeleton role="status" className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-10 sm:py-10">
      <Loading label="Loading…" />
      <div aria-hidden>
        <Line box="h-10 sm:h-12" bar="h-8 w-56 sm:h-9" />
        <div className="mb-8 mt-3">
          <Line box="h-6" bar="h-3.5 w-full max-w-md" />
          <Line box="h-6" bar="h-3.5 w-2/3 max-w-xs" />
        </div>
        {["w-48", "w-40", "w-52"].map(width => (
          <div key={width} className="border-t py-6">
            <Line box="mb-3 h-8" bar={"h-6 " + width} />
            <Skeleton className="h-24 rounded-2xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

const companyPage = /^\/companies\/[^/]+$/;
const goodsPage = /^\/resources\/(category|tag)\/[^/]+$/;
const goodPage = /^\/resources\/[^/]+$/;

// The title and goose are the page's own, so they do not jump when the list arrives.
function AgentsSkeleton() {
  return (
    <div data-skeleton role="status" className="mx-auto w-full min-w-0 max-w-3xl px-5 py-6 sm:px-10 sm:py-10">
      <Loading label="Loading…" />
      <div aria-hidden>
        <header className="mb-6 grid grid-cols-[1fr_35%] items-center gap-x-4">
          <h1 className="self-center font-header text-4xl tracking-tight-04 sm:text-h2">For agents</h1>
          <CampusGoose scene="search" className="w-full" />
        </header>
        <div className="flex items-center gap-2 rounded-2xl border bg-card p-1.5 pl-4">
          <Line box="h-9 min-w-0 flex-1" bar="h-3.5 w-48" />
          <Skeleton className="size-11 shrink-0 rounded-full" />
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl border bg-card">
          {["w-24", "w-16", "w-20", "w-14", "w-24", "w-28", "w-16", "w-16", "w-28"].map((width, row) => (
            <div key={row} className="flex h-12 items-center gap-3 px-4">
              <Skeleton className="size-6 shrink-0" />
              <Line box="h-5 min-w-0 flex-1" bar={"h-3.5 " + width} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// The title, goose and two steps are on every draft page, whoever is signed in.
function DraftSkeleton() {
  return (
    <div data-skeleton role="status" className="mx-auto w-full min-w-0 max-w-3xl px-5 py-7 leading-relaxed sm:px-10 sm:py-10">
      <Loading label="Loading…" />
      <div aria-hidden>
        <header className="grid grid-cols-[1fr_33%] items-center gap-x-4">
          <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Draft a job</h1>
          <CampusGoose scene="labs" className="w-full" />
        </header>
        <div className="mt-8 space-y-3">
          <DraftStep n={1}><Skeleton className="h-11 w-60 rounded-full" /></DraftStep>
          <DraftStep n={2}><Skeleton className="h-11 w-60 rounded-full" /></DraftStep>
        </div>
      </div>
    </div>
  );
}

function ArchivedJobsSkeleton() {
  return (
    <div data-skeleton role="status" className="mx-auto w-full min-w-0 max-w-6xl px-6 py-12">
      <Loading label="Loading archived jobs" />
      <div aria-hidden>
        <h1 className="font-header text-h3 tracking-tight-02">Archived jobs</h1>
        <div className="mt-6 divide-y divide-border border-t border-border">
          {[0, 1, 2].map(row => (
            <div key={row} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_1rem] sm:items-center sm:gap-3">
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-5 w-40 max-w-full" />
                <Skeleton className="h-4 w-24 max-w-full" />
              </div>
              <Skeleton className="h-4 w-20 max-w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// The loading view for whichever page is on its way. The app router has already moved to the new
// address when a loading view mounts, so the path names the page that is loading.
export function RouteSkeleton() {
  const path = usePathname();
  if (path === "/explore") return <ExploreSkeleton />;
  if (path === "/bookmarks") return <SavedSkeleton />;
  if (path === "/job-search") return <JobSearchSkeleton />;
  if (path === "/companies") return <CompaniesSkeleton />;
  if (companyPage.test(path)) return <CompanySkeleton />;
  if (path === "/resources") return <ResourcesSkeleton />;
  if (goodsPage.test(path)) return <GoodsPageSkeleton />;
  if (goodPage.test(path)) return <GoodSkeleton />;
  if (path === "/agents") return <AgentsSkeleton />;
  if (path === "/admin/archived") return <ArchivedJobsSkeleton />;
  // /post-job is the draft page only on preview; elsewhere it is the posting form.
  const page = path.replace(/\/$/, "");
  if (page === "/draft-job" || (page === "/post-job" && process.env.NEXT_PUBLIC_IS_PREVIEW === "1")) return <DraftSkeleton />;
  return <PageSkeleton />;
}
