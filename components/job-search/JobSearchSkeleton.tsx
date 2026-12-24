import { BriefcaseBusiness, ChevronDown, MapPin, Tags } from "lucide-react";
import { Skeleton, SkeletonLine as Line } from "@/components/ui/skeleton";
import { CampusGoose } from "@/components/CampusGoose";

// Placeholders laid out like SearchHeader, JobDirectory and JobDetail (same paddings, line heights and
// 36% list pane), so the real page replaces them in place instead of jumping to another layout. Words
// that never change, like the title and the filter names, are drawn for real.

const filters = [["Location", MapPin], ["Job type", BriefcaseBusiness], ["Tags", Tags]] as const;

// The list pane is narrow on wide screens and often wraps a job title onto a second line, so the first
// row stands for one that does.
function Folder({ open }: { open?: boolean }) {
  return <li className="py-1">
    <div className="flex min-h-12 items-center gap-2.5 px-2 py-2">
      <Skeleton className="size-4" />
      <Skeleton className="size-7 rounded-lg" />
      <Skeleton className="h-4 w-28 flex-1 sm:max-w-32" />
      <Skeleton className="mr-2 h-3.5 w-5" />
    </div>
    {open && <ul className="mb-2 ml-4 space-y-0.5 border-l border-border pl-3">
      {["w-4/5", "w-3/5", "w-2/3", "w-1/2"].map((width, row) => <li key={width} className="py-2.5 pl-3 pr-1">
        <Line box="h-[19px]" bar={"h-3.5 " + width} />
        {row === 0 && <Line box="h-[19px] max-md:hidden" bar="h-3.5 w-1/4" />}
        <Line box="mt-1 h-5" bar="h-3 w-3/5" />
      </li>)}
    </ul>}
  </li>;
}

function Detail() {
  return <div className="mx-auto w-full max-w-3xl md:p-7 xl:p-10">
    <div className="flex items-center gap-3">
      <Skeleton className="size-12 rounded-lg" />
      <div className="flex-1">
        <Line box="h-[19px]" bar="h-4 w-24" />
        <Line box="mt-1 h-4" bar="h-3 w-36" />
      </div>
      <div className="flex items-center gap-1"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-9 w-20 rounded-full" /></div>
    </div>
    <div className="mt-6"><Line box="h-9" bar="h-7 w-4/5" /><Line box="h-9" bar="h-7 w-1/2" /></div>
    <Line box="mt-3 h-[26px]" bar="h-4 w-2/3" />
    <div className="mt-4 flex gap-5"><Line box="h-5" bar="h-3.5 w-40" /><Line box="h-5" bar="h-3.5 w-20" /><Line box="h-5" bar="h-3.5 w-20" /></div>
    <Skeleton className="mt-4 h-[26px] w-24 rounded-full" />
    <div className="mt-5 flex items-center gap-4"><Skeleton className="h-11 w-32 rounded-full" /><Line box="h-5" bar="h-3.5 w-24" /></div>
    <div className="mt-7 border-t border-border pt-6">
      <Line box="h-8" bar="h-6 w-40" />
      <Line box="mt-2 h-[26px]" bar="h-4 w-3/4" />
    </div>
    <Line box="mb-3 mt-7 h-8" bar="h-6 w-44" />
    <div className="divide-y divide-border rounded-2xl border border-border bg-card">
      {["w-1/3", "w-2/5", "w-1/4"].map(width => <div key={width} className="px-4 py-3">
        <Line box="h-5" bar={"h-3.5 " + width} /><Line box="mt-1 h-5" bar="h-3 w-1/2" />
      </div>)}
    </div>
  </div>;
}

export function JobPanesSkeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={"flex min-h-0 flex-1 " + className}>
    <div className="w-full overflow-hidden px-2 py-2 sm:px-3 md:w-[36%] md:min-w-[220px] md:border-r md:border-border">
      <ul className="divide-y divide-border">
        <Folder open /><Folder /><Folder /><Folder />
      </ul>
    </div>
    <div className="hidden min-w-0 flex-1 overflow-hidden md:block"><Detail /></div>
  </div>;
}

export function JobSearchSkeleton() {
  return (
    <div role="status" data-skeleton className="flex h-[calc(100svh-3.5rem)] flex-col lg:h-svh">
      <span className="sr-only">Loading jobs…</span>
      <div aria-hidden className="shrink-0 border-b border-border px-3 pb-3 pt-2 sm:px-5 md:px-6 md:pt-3">
        <div className="mb-2 flex items-center gap-2 sm:mb-3 sm:gap-3">
          <p className="font-header text-3xl tracking-tight-04 md:text-h3">Jobs</p>
          <Line box="h-4 sm:h-5" bar="h-3 w-28 sm:h-3.5 sm:w-36" />
          <CampusGoose scene="search" className="ml-auto hidden w-20 sm:block md:w-24 xl:w-32" />
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Skeleton className="h-10 rounded-full md:flex-1" />
          <div className="flex items-center gap-1.5 max-md:[&>div]:grow sm:gap-2">
            {filters.map(([label, Icon]) => (
              <div key={label} className="flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-2 text-sm sm:px-3 md:min-h-11">
                <Icon size={15} className="hidden shrink-0 sm:block" />
                <span className="max-w-36 truncate">{label}</span>
                <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <JobPanesSkeleton />
    </div>
  );
}
