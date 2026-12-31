"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatArchiveDate } from "@/lib/jobs/archive";

export type ArchivedJobRow = {
  id: string;
  position: string;
  company: string;
  archivedAt: string;
  archiveReason: string;
};

export function ArchivedJobList({ jobs }: { jobs: ArchivedJobRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      {jobs.map(job => {
        const expanded = open === job.id;
        const panel = job.id + "-reason";
        return (
          <div key={job.id} className="ph-no-capture border-t border-border">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panel}
              onClick={() => setOpen(expanded ? null : job.id)}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-3 text-left hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-x-4"
            >
              <span className="min-w-0">
                <span className="block break-words text-base font-semibold">{job.position}</span>
                <span className="block break-words text-sm text-muted-foreground">{job.company}</span>
              </span>
              <time dateTime={job.archivedAt} className="col-start-1 row-start-2 text-left text-sm text-muted-foreground sm:col-start-2 sm:row-start-1 sm:text-right">
                {formatArchiveDate(new Date(job.archivedAt))}
              </time>
              <ChevronDown aria-hidden className={"col-start-2 row-span-2 row-start-1 size-4 justify-self-end text-muted-foreground sm:col-start-3 sm:row-span-1 " + (expanded ? "rotate-180" : "")} />
            </button>
            <p id={panel} hidden={!expanded} className="break-words px-2 pb-4 text-sm leading-6">{job.archiveReason}</p>
          </div>
        );
      })}
    </div>
  );
}
