"use client";

import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, SearchField, Select } from "glisse";
import { MapPin } from "lucide-react";
import BookmarkButton from "@/components/BookmarkButton";
import FaviconImage from "@/components/FaviconImage";
import { counted } from "@/lib/counted";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { listName } from "@/lib/search/listName";
import { normalizeText } from "@/lib/search/normalize";
import { torontoShort } from "@/lib/torontoDate";

type Job = Pick<Awaited<ReturnType<typeof import("@/app/actions/jobs").getJobs>>[number],
  "id" | "company" | "position" | "companyImageUrl" | "location" | "employmentType" | "tags" | "createdAt">;
type Filters = { q: string; city: string; type: string };
const empty = { q: "", city: "", type: "" };

function locations(job: Job) {
  return job.location.split(/[·;]/).map(part => part.split(",")[0].trim())
    .map(city => /^remote\b/i.test(city) ? "Remote" : city).filter(Boolean);
}

export function BoardList({ jobs, saved }: { jobs: Job[]; saved: Set<string> }) {
  // A cached Board can reopen with a more recent query than its server render.
  const params = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => ({
    q: params.get("q") ?? "",
    city: params.get("city") ?? "",
    type: params.get("type") ?? "",
  }));
  const [cleared, setCleared] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const cities = useMemo(() => [...new Set(jobs.flatMap(locations))].sort(), [jobs]);
  const types = useMemo(() => [...new Set(jobs.map(job => job.employmentType))].sort(), [jobs]);

  function update(change: Partial<Filters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    setCleared(!Object.values(change).some(Boolean));
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(next)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    // Let Next copy its own history state and update the router's search params.
    window.history.replaceState(null, "", url);
  }
  // The pressed button leaves the page. The results stay, and a key still held down opens no job there. The new total is drawn
  // before the focus moves, because a screen reader reads it with the results.
  function clear() {
    flushSync(() => update(empty));
    list.current!.focus({ preventScroll: true });
  }

  const words = normalizeText(filters.q).split(/\s+/).filter(Boolean);
  const results = jobs.filter(job => {
    if (filters.type && filters.type !== job.employmentType) return false;
    if (filters.city && !locations(job).includes(filters.city)) return false;
    const haystack = normalizeText([job.company, job.position, job.location, ...job.tags].join(" "));
    return words.every(word => haystack.includes(word));
  });
  const filtered = !!(filters.q || filters.city || filters.type);

  return (
    <section className="mx-auto max-w-[1360px] px-4 pb-12 pt-2 md:px-8" aria-label="Job board">
      <div role="search" className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,19%)_minmax(10rem,18%)]">
        <SearchField size="lg" aria-label="Search jobs" placeholder="Search"
          className="col-span-2 min-w-0 !max-w-none sm:col-span-1" value={filters.q} onValueChange={q => update({ q })} />
        <Select size="lg" aria-label="Location" className="min-w-0" value={filters.city} onValueChange={city => update({city})}
          items={[{value:"",label:"All locations"}, ...cities.map(value => ({value, label: value}))]} />
        <Select size="lg" aria-label="Job type" className="min-w-0" value={filters.type} onValueChange={type => update({type})}
          items={[{value:"",label:"All job types"}, ...types.map(value => ({value, label: formatEmploymentType(value)}))]} />
      </div>
      <div className="flex min-h-14 items-center justify-between gap-3 text-sm">
        <p id="job-totals" className="font-medium tabular-nums" aria-live="polite" aria-atomic="true">
          {cleared && <span className="sr-only">{listName("openings", { words: filters.q, filters: !!(filters.city || filters.type) })}, </span>}
          {(filtered || results.length > 0) && counted(results.length, "opening", "openings")}
        </p>
        {filtered && <button className="min-h-11 underline underline-offset-4" onClick={clear}>Clear filters</button>}
      </div>
      {/* VoiceOver can skip the line above when the focus arrives here at the same moment, so the results are described by it too. */}
      <div ref={list} role="group" aria-label="Job results" aria-describedby="job-totals" tabIndex={-1} className="outline-offset-2 focus-visible:outline-primary">{results.length ? (
        <ul className="divide-y border-y">
          {results.map(job => <li key={job.id} className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-1 py-3 hover:bg-muted/70 md:grid-cols-[auto_minmax(0,1fr)_25%_7rem_4rem_auto] md:px-2 md:py-4">
            <div className="col-start-1 row-start-1 self-start md:self-center">
              <FaviconImage src={job.companyImageUrl} alt="" company={job.company} className="size-10"/>
            </div>
            <div className="col-start-2 row-start-1">
              <Link href={{pathname:"/job-search",query:{selected:job.id}}} prefetch={false}
                aria-label={job.position + " at " + job.company}
                className="text-base font-semibold leading-snug after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-foreground md:text-lg">
                {job.position}
              </Link>
              <p className="mt-0.5 text-sm text-muted-foreground">{job.company}</p>
            </div>
            <p className="col-start-2 row-start-2 flex items-center gap-2 text-sm leading-snug text-muted-foreground md:col-start-3 md:row-start-1">
              <MapPin aria-hidden className="hidden size-4 shrink-0 md:block" />{job.location}
            </p>
            <span className="col-start-2 row-start-3 mt-1 w-fit rounded-lg bg-muted px-2 py-1 text-xs md:col-start-4 md:row-start-1 md:mt-0">
              {formatEmploymentType(job.employmentType)}
            </span>
            <time className="col-start-3 row-start-3 text-right text-xs tabular-nums text-muted-foreground md:col-start-5 md:row-start-1 md:text-sm" dateTime={job.createdAt.toISOString()}>
              {torontoShort.format(job.createdAt)}
            </time>
            <div className="relative col-start-3 row-start-1 justify-self-end md:col-start-6">
              <BookmarkButton jobId={job.id} initial={saved.has(job.id)} />
            </div>
          </li>)}
        </ul>
      ) : filtered && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-5 py-12 text-center">
          <h2 className="font-header text-2xl">No jobs match those filters</h2>
          <Button size="lg" onClick={clear}>Show all openings</Button>
        </div>
      )}</div>
    </section>
  );
}
