import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-md bg-primary/10 motion-safe:animate-pulse", className)}
      {...props}
    />
  )
}

// One line of text. The box keeps the line's real height, so the words that replace it land in
// place; the bar inside stands for the words.
function SkeletonLine({ box, bar }: { box: string; bar: string }) {
  return <div className={cn("flex items-center", box)}><Skeleton className={bar} /></div>
}

export { Skeleton, SkeletonLine }
