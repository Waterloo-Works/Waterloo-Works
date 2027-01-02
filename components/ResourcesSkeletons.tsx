import { ResourcesArt } from "@/components/CampusGoose";
import { goodsGrid } from "@/components/GoodsList";
import { Skeleton, SkeletonLine as Line } from "@/components/ui/skeleton";

// The loading views of Resources. See components/PageSkeletons.tsx, which draws them.

const rows = [["w-28", "w-11/12"], ["w-36", "w-4/5"], ["w-24", "w-full"], ["w-40", "w-3/4"], ["w-32", "w-5/6"], ["w-28", "w-2/3"]];

function Rows() {
  return <div className={goodsGrid}>
    {rows.map(([name, description]) => <div key={name + description} className="px-3 py-2.5">
      <Line box="h-[19px]" bar={"h-4 " + name} />
      <Line box="mt-0.5 h-[21px]" bar={"h-3 " + description} />
      <Line box="h-[21px]" bar="h-3 w-1/3" />
    </div>)}
  </div>;
}

const list = "mx-auto max-w-4xl px-5 py-9 sm:px-10 sm:py-16";

export function ResourcesSkeleton() {
  return <div data-skeleton role="status" className={list}>
    <span className="sr-only">Loading resources…</span>
    <div aria-hidden>
      <header className="mb-6 flex items-center justify-between gap-3">
        <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Resources</h1>
        <ResourcesArt className="w-20 shrink-0 sm:w-28" />
      </header>
      <div className="mb-10 flex flex-wrap gap-2">
        {["w-[72px]", "w-[92px]", "w-[66px]", "w-[84px]", "w-[118px]", "w-[90px]", "w-[94px]"].map(width =>
          <Skeleton key={width} className={"h-11 rounded-full " + width} />)}
      </div>
      <Line box="mb-3 mt-10 h-8" bar="h-6 w-32" />
      <Rows />
    </div>
  </div>;
}

/** A category's page and a tag's page. */
export function GoodsPageSkeleton() {
  return <div data-skeleton role="status" className={list}>
    <span className="sr-only">Loading resources…</span>
    <span className="text-muted-foreground">← Resources</span>
    <div aria-hidden>
      <Line box="mb-6 mt-6 h-10 sm:h-12" bar="h-8 w-48 sm:h-9" />
      <Rows />
    </div>
  </div>;
}

export function GoodSkeleton() {
  return <div data-skeleton role="status" className="mx-auto max-w-3xl px-5 py-9 sm:px-10 sm:py-16">
    <span className="sr-only">Loading resource…</span>
    <div aria-hidden>
      <Line box="h-[19px]" bar="h-4 w-24" />
      <Line box="mb-4 mt-6 h-10 sm:h-12" bar="h-8 w-56 sm:h-9" />
      <Line box="h-[27px]" bar="h-4 w-11/12" />
      <div className="mt-3">
        <Line box="h-7" bar="h-4 w-full" />
        <Line box="h-7" bar="h-4 w-2/3" />
      </div>
      <Skeleton className="mt-6 h-11 w-44 rounded-full" />
    </div>
  </div>;
}
