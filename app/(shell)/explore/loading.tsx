import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" className="mx-auto w-full max-w-[1640px] px-4 pb-10 pt-3 md:px-7 md:pt-5 xl:px-10">
      <span className="sr-only">Loading jobs…</span>
      <Skeleton className="min-h-[150px] w-full rounded-2xl md:min-h-[clamp(160px,20vh,226px)]" />
      <div className="mt-5 flex gap-2">
        {Array.from({length: 3}, (_, i) => <Skeleton key={i} className="h-11 w-28 rounded-full" />)}
      </div>
      <Skeleton className="mb-4 mt-8 h-8 w-60" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4">
        {Array.from({length: 3}, (_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
      </div>
    </div>
  );
}
