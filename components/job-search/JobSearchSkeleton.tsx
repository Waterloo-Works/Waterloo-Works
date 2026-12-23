// Placeholders laid out like SearchHeader, JobDirectory and JobDetail (same paddings, heights and
// 36% list pane), so the real page replaces them in place instead of jumping to another layout.

function Bar({ className }: { className: string }) {
  return <div className={"rounded-md bg-muted " + className} />;
}

function Folder({ open }: { open?: boolean }) {
  return <li className="py-1">
    <div className="flex min-h-12 items-center gap-2.5 px-2 py-2">
      <Bar className="size-4" />
      <Bar className="size-7 rounded-lg" />
      <Bar className="h-4 w-28 flex-1 sm:max-w-32" />
      <Bar className="mr-2 h-3.5 w-5" />
    </div>
    {open && <ul className="mb-2 ml-4 space-y-0.5 border-l border-border pl-3">
      {["w-4/5", "w-3/5", "w-2/3", "w-1/2"].map(width => <li key={width} className="py-2.5 pl-3 pr-1">
        <Bar className={"h-4 " + width} />
        <Bar className="mt-2.5 h-3 w-3/5" />
      </li>)}
    </ul>}
  </li>;
}

export function JobPanesSkeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={"flex min-h-0 flex-1 " + className}>
    <div className="w-full overflow-hidden px-2 py-2 sm:px-3 md:w-[36%] md:min-w-[220px] md:border-r md:border-border">
      <ul className="divide-y divide-border">
        <Folder open /><Folder /><Folder /><Folder />
      </ul>
    </div>
    <div className="hidden min-w-0 flex-1 overflow-hidden md:block">
      <div className="mx-auto w-full max-w-3xl md:p-7 xl:p-10">
        <div className="flex items-center gap-3">
          <Bar className="size-12 rounded-xl" />
          <div className="flex-1 space-y-2"><Bar className="h-4 w-24" /><Bar className="h-3 w-36" /></div>
          <Bar className="h-9 w-24 rounded-full" />
        </div>
        <div className="mt-6 space-y-2"><Bar className="h-8 w-4/5" /><Bar className="h-8 w-1/2" /></div>
        <Bar className="mt-4 h-4 w-2/3" />
        <div className="mt-5 flex items-center gap-4"><Bar className="h-11 w-32 rounded-full" /><Bar className="h-4 w-24" /></div>
        <Bar className="mb-3 mt-7 h-6 w-40" />
        <div className="divide-y divide-border rounded-2xl border border-border bg-card">
          {["w-1/3", "w-2/5", "w-1/4"].map(width => <div key={width} className="space-y-2 px-4 py-3">
            <Bar className={"h-4 " + width} /><Bar className="h-3 w-1/2" />
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}

export function JobSearchSkeleton() {
  return (
    <div role="status" className="flex h-[calc(100svh-3.5rem)] flex-col lg:h-svh">
      <span className="sr-only">Loading jobs…</span>
      <div aria-hidden className="shrink-0 border-b border-border px-3 pb-3 pt-2 sm:px-5 md:px-6 md:pt-3">
        <div className="mb-2 flex items-center gap-2 sm:mb-3 sm:gap-3">
          <div className="flex h-9 items-center"><Bar className="h-7 w-16 md:w-[4.5rem]" /></div>
          <Bar className="h-4 w-32" />
          <div className="ml-auto hidden aspect-[304/170] w-20 sm:block md:w-24 xl:w-32" />
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Bar className="h-10 rounded-full md:flex-1" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            {["md:w-[7.5rem]", "md:w-[7.5rem]", "md:w-24"].map((width, i) =>
              <div key={i} className={"h-10 grow rounded-full border border-border bg-card md:h-11 md:grow-0 " + width} />)}
          </div>
        </div>
      </div>
      <JobPanesSkeleton />
    </div>
  );
}
