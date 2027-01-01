"use client";

import { parseJobShortlist } from "@/lib/mcp/jobLinks";
import { companyKey } from "@/lib/company";
import { jobCard, touchIcon } from "@/lib/listingBrand";
import posthog from "posthog-js";
import { useEffect, useLayoutEffect, useMemo, useState, useDeferredValue, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Sheet } from "glisse";
import { TourGate } from "@/components/TourGate";
import { SearchHeader } from "./SearchHeader";
import { filterByRole } from "@/lib/search/rolePresets";
import { changeSearch, clearedFilters, didYouMean, filterDirectory, filtersFrom, groupDirectory, locationOptions, optionCounts, removals, savedTab, type Changes } from "@/lib/search/directory";
import { rememberSearch } from "@/lib/search/lastSearch";
import { listName } from "@/lib/search/listName";
import { restoreLostFocus } from "@/lib/nearbyFocus";
import { tagCluster, tagClusters } from "@/lib/search/tagClusters";
import { JobDirectory, type Job } from "./JobDirectory";
import { JobDetail, type Team } from "./JobDetail";
import { JobPanesSkeleton } from "./JobSearchSkeleton";
import { useBookmarkedIds } from "@/hooks/useBookmarks";
import { ArchiveReadRetry } from "@/components/ArchiveReadRetry";
import { ArchivedSavedCard } from "@/components/ArchivedSavedCard";
import type { ArchiveSummary } from "@/lib/jobs/archive";

function queryKey(params: URLSearchParams) {
  return [...params.entries()].map(([key, value]) => key + "=" + value).sort().join("&");
}

function listKey(tab: string | null, shortlist: string | null, { q, focus, loc, tags, type }: ReturnType<typeof filtersFrom>) {
  return JSON.stringify([savedTab(tab), shortlist, q, [...focus], [...loc], [...tags], [...type]]);
}
const listAt = (params: URLSearchParams) => listKey(params.get("tab"), params.get("shortlist"), filtersFrom(params));

export default function JobSearchClient({ jobs, teams, archived = [], archiveFailed = false }: {
  teams: Team[]; jobs: Job[]; archived?: ArchiveSummary[]; archiveFailed?: boolean;
}) {
  const sp = useSearchParams();
  const [isMobile, setIsMobile] = useState<boolean>();
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => rememberSearch(window.location.search), []);

  const tab = savedTab(sp.get("tab")) ? "saved" : "search";
  const shortlist = sp.get("shortlist");
  const [filters, setFilters] = useState(() => filtersFrom(sp));
  const [selectedId, setSelectedId] = useState(sp.get("selected"));
  const [picked, setPicked] = useState<{ id: string; token: number } | null>(null);
  const wrote = useRef(queryKey(new URLSearchParams(sp.toString())));
  const query = useDeferredValue(filters.q);
  const directoryKey = listKey(tab, shortlist, { ...filters, q: query });
  // The list that the last clear asked for comes last. The words and the address reach the page a moment after the filters, and
  // until then a list named by an earlier clear keeps its name, so only the new one is read out.
  const [cleared, setCleared] = useState<string[]>([]);
  const { data } = useBookmarkedIds();
  const bookmarkedIds = useMemo(() => new Set(data?.ids ?? []), [data]);
  const availableTags = useMemo(() => {
    const source = tab === "saved" ? [...jobs, ...archived] : jobs;
    const present = new Set(source.flatMap(job => job.tags.map(tagCluster)));
    return tagClusters.filter(({ value }) => present.has(value) || filters.tags.has(value));
  }, [jobs, archived, tab, filters.tags]);

  // A phone opens a job from the list in its own history entry, marked so that Back, Forward and
  // Close step between the same results and the sheet. Desktop and shared links keep one entry.
  const sheetEntry = "jobSearchSheet";
  const inSheetEntry = () => window.history.state?.[sheetEntry] === true;
  function update(changes: Changes, push = false) {
    const url = new URL(window.location.href);
    changeSearch(url.searchParams, changes);
    if (Object.keys(changes).some(key => key !== "selected")) setFilters(filtersFrom(url.searchParams));
    setSelectedId(url.searchParams.get("selected"));
    wrote.current = queryKey(url.searchParams);
    const sheet = !!url.searchParams.get("selected") && (push || inSheetEntry());
    window.history[push ? "pushState" : "replaceState"](sheet ? { [sheetEntry]: true } : null, "", url);
    rememberSearch(url.search);
    return url.searchParams;
  }
  function followAddress(params: URLSearchParams) {
    setFilters(filtersFrom(params));
    setSelectedId(params.get("selected"));
    setPicked(null);
    setCleared(lists => lists.at(-1) === listAt(params) ? lists : []);
    wrote.current = queryKey(params);
  }
  const follow = useRef(followAddress);
  follow.current = followAddress;
  function closeSheet() {
    if (inSheetEntry()) window.history.back();
    else update({ selected: "" });
  }

  const address = sp.toString();
  useEffect(() => {
    const params = new URLSearchParams(address);
    if (wrote.current === queryKey(params)) return;
    follow.current(params);
  }, [address]);
  useEffect(() => {
    function restore() {
      follow.current(new URLSearchParams(window.location.search));
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const base = useMemo(() => {
    let rows = jobs;
    if (shortlist !== null) {
      const byId = new Map(jobs.map(job => [job.id, job]));
      rows = parseJobShortlist(shortlist).flatMap(id => byId.get(id) ?? []);
    }
    return tab === "saved" ? rows.filter(job => bookmarkedIds.has(job.id)) : rows;
  }, [jobs, shortlist, tab, bookmarkedIds]);
  const archiveRows = useMemo(() => {
    if (tab !== "saved") return [];
    if (shortlist === null) return archived;
    const allowed = new Set(parseJobShortlist(shortlist));
    return archived.filter(row => allowed.has(row.id));
  }, [archived, shortlist, tab]);
  const facetRows = useMemo(
    () => tab === "saved" ? [...base, ...archiveRows] : base,
    [base, archiveRows, tab],
  );

  const { results, counts, folders } = useMemo(() => {
    const current = { ...filters, q: query };
    const filtered = filterByRole(filterDirectory(base, current), filters.focus);
    const counts = tab === "saved"
      ? filterByRole(filterDirectory(facetRows, current), filters.focus).counts
      : filtered.counts;
    return { results: filtered.results, counts, folders: groupDirectory(filtered.results, shortlist !== null) };
  }, [base, facetRows, filters, query, shortlist, tab]);

  function onChange(changes: Changes) {
    setPicked(null);
    setCleared([]);
    return update({ ...changes, selected: "" });
  }
  const page = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  // For a button that clears part of the search, and may leave the page with it.
  function clear(changes: Changes) {
    const next = listAt(onChange(changes));
    setCleared([...cleared.filter(key => key === directoryKey), next]);
  }
  function clearFilters() {
    posthog.capture("job_search_filters_cleared");
    clear(clearedFilters);
  }
  function clearQuery() {
    clear({ q: "" });
  }
  // Each list is drawn anew. Saved has none when every match is archived. The focus moves in the same step as the drawing, because
  // a screen reader that first hears that nothing has the focus can skip the status line.
  useLayoutEffect(() => {
    if (cleared.at(-1) !== directoryKey) return;
    restoreLostFocus([list.current ?? page.current!.querySelector("h1")!], document.activeElement, document.body,
      place => place.focus({ preventScroll: true }));
  }, [cleared, directoryKey]);
  // Only a pick from the visible list adds the phone's sheet entry. A related job picked inside an open
  // sheet, including one opened by a shared link, replaces it, so Close never reopens an older job.
  function onListSelect(id: string) {
    onSelect(id, !!isMobile && !selectedJob && !inSheetEntry());
  }
  function onSelect(id: string, push = false) {
    setPicked(current => ({ id, token: (current?.token ?? 0) + 1 }));
    update({ selected: id }, push);
    const job = results.find(j => j.id === id);
    if (job) posthog.capture("job_search_result_selected", {
      job_id: job.id, job_position: job.position, job_company: job.company,
    });
  }

  const options = useMemo(() => ({
    counts: optionCounts(facetRows, { ...filters, q: query }), locations: locationOptions(facetRows, filters.loc),
  }), [facetRows, filters, query]);
  const empty = useMemo(() => results.length ? null : {
    removals: removals(facetRows, { ...filters, q: query }),
    suggestion: query.trim() ? didYouMean(facetRows, query) : null,
  }, [results.length, facetRows, filters, query]);

  const namedJob = selectedId ? jobs.find(job => job.id === selectedId) : undefined;
  const missingJob = Boolean(selectedId) && !namedJob;
  const selectedJob = namedJob;
  // The phone's sheet keeps showing its job while it slides closed, rather than emptying and collapsing first.
  const [sheetJob, setSheetJob] = useState(selectedJob);
  if (selectedJob && selectedJob !== sheetJob) setSheetJob(selectedJob);
  useEffect(() => {
    const card = selectedJob && jobCard(selectedJob);
    document.title = (card?.title ?? "Job search") + " | Waterloo.app";
    const icons = [
      ["icon", card?.icon ?? "/favicon.ico"],
      ["apple-touch-icon", touchIcon(card?.icon ?? null)],
    ].map(([rel, href]) => {
      const el = document.createElement("link");
      el.rel = rel;
      el.href = href;
      document.head.appendChild(el);
      return el;
    });
    return () => icons.forEach(icon => icon.remove());
  }, [selectedJob]);

  const displayJob = namedJob ?? (selectedId || isMobile !== false ? undefined : folders[0]?.[0]);
  const gone = <p className="border-b border-border px-4 py-2 text-sm text-muted-foreground">This job is no longer listed.</p>;
  const widePanes = isMobile === false && (folders.length > 0 || Boolean(selectedId));
  const detailFor = (job: Job) => {
    const related = folders.find(group => group.some(j => j.id === job.id)) ?? [];
    return <JobDetail key={job.id} job={job}
      initialSaved={bookmarkedIds.has(job.id)} onSelect={onSelect} focusToken={picked?.id === job.id ? picked.token : 0}
      team={teams.find(t => companyKey(t.name) === companyKey(job.company))}
      related={related.filter(other => other.id !== job.id).slice(0, 3)}
    />;
  };
  const detail = displayJob && detailFor(displayJob);
  const filtersActive = !!(filters.type.size || filters.focus.size || filters.loc.size || filters.tags.size);
  const savedArchive = tab === "saved"
    ? filterByRole(filterDirectory(archiveRows, { ...filters, q: query }), filters.focus).results
    : [];
  const hideEmptyDirectory = tab === "saved" && !folders.length && (savedArchive.length > 0 || archiveFailed);
  // The list gets the words it was drawn for. With newer ones, a button that clears them would leave before its new list is here,
  // and the focus would be on nothing in between.
  const directory = hideEmptyDirectory ? null : <JobDirectory key={directoryKey} list={list}
    folders={folders} bookmarkedIds={bookmarkedIds} selectedId={displayJob?.id}
    onSelect={onListSelect} onClear={clearFilters} onClearQuery={clearQuery}
    filtered={filtersActive} query={query} empty={empty} onChange={clear} />;
  const archivedList = savedArchive.length > 0 && <div className="grid grid-cols-1 gap-3 px-3 py-3 sm:grid-cols-2">
    {savedArchive.map(job => <ArchivedSavedCard key={job.id} job={job} />)}
  </div>;
  const companyCount = tab === "saved"
    ? groupDirectory([...folders.flat(), ...savedArchive]).length
    : folders.length;
  // Public search keeps this list as the scroll owner. Archives join it only inside the shared scroller below.
  const savedResults = <>
    {!hideEmptyDirectory && !widePanes && (isMobile !== false || !folders.length) && <div className={"min-h-32 min-w-0" + (savedArchive.length ? " shrink-0" : " flex-1") + (folders.length ? " md:hidden" : "")}>{directory}</div>}
    {/* Until hydration tells the layouts apart, a wide screen shows the panes' placeholders, not an empty body. */}
    {isMobile === undefined && folders.length > 0 && <JobPanesSkeleton className="max-md:hidden" />}
    {widePanes && (
      <ResizablePanelGroup direction="horizontal" className="min-h-32 flex-1 bg-background">
        <ResizablePanel defaultSize={36} minSize={28} maxSize={50} className="min-w-[220px] border-r border-border">
          {directory}
        </ResizablePanel>
        <ResizableHandle withHandle aria-label="Resize job list" />
        <ResizablePanel defaultSize={64} minSize={40} className="min-w-0">
          <div key={displayJob?.id ?? (missingJob ? "gone" : "empty")} className="h-full overflow-y-auto">{detail ?? (missingJob ? gone : null)}</div>
        </ResizablePanel>
      </ResizablePanelGroup>
    )}
  </>;

  return (
    <div ref={page} className="flex h-[calc(100svh-3.5rem)] flex-col lg:h-svh">
      <SearchHeader filters={filters} counts={counts} options={options} availableTags={availableTags}
        onClear={clearFilters} onChange={changes => { (changes.q === "" || changes.tab === "" ? clear : onChange)(changes); }}
        listed={cleared.includes(directoryKey) && listName(tab === "saved" ? "saved jobs" : "jobs", { shortlist: shortlist !== null, words: query, filters: filtersActive })}
        resultCount={results.length + savedArchive.length} companyCount={companyCount} tab={tab} />
      {shortlist !== null && (
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-2 text-sm">
          <span>Job shortlist</span>
          <button type="button" className="rounded-md px-2 py-1 text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
            onClick={() => clear({ shortlist: "" })}>Show all jobs</button>
        </div>
      )}
      {tab === "saved" && archiveFailed && <div className="border-b border-border px-4 py-2"><ArchiveReadRetry /></div>}
      {missingJob && isMobile === true && gone}
      {savedArchive.length > 0 ? (
        <div key={directoryKey} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className={folders.length
            ? "max-h-[min(12rem,35svh)] shrink-0 overflow-y-auto border-b border-border"
            : "min-h-0 flex-1 overflow-y-auto"}>{archivedList}</div>
          {savedResults}
        </div>
      ) : savedResults}
      {isMobile && (
        <Sheet aria-label={namedJob?.position ?? "Job details"} closeButton open={!!namedJob}
          onOpenChange={open => { if (!open) closeSheet(); }}>
          {selectedJob ? detail : sheetJob && detailFor(sheetJob)}
        </Sheet>
      )}
      {isMobile !== undefined && <TourGate replay={sp.get("onboarding") === "forced"} />}
    </div>
  );
}
