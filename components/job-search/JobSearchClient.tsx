"use client";

import posthog from 'posthog-js';
import React, { useEffect, useMemo, useState, useCallback, useDeferredValue } from "react";
import { useSearchParams } from "next/navigation";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerClose } from "@/components/ui/drawer";
import { ChevronDown, Search, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CampusGoose } from "@/components/CampusGoose";
import { CompanyMark, JobDetail, type Team } from "./JobDetail";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { timeAgo } from "@/lib/timeAgo";
import Fuse, { type IFuseOptions } from "fuse.js";
import { fuseOptions, type SearchDoc } from "@/lib/search/fuseConfig";
import { normalizeJob } from "@/lib/search/normalize";
import BookmarkButton from "@/components/BookmarkButton";
import { useBookmarkedIds } from "@/hooks/useBookmarks";
import EmptyState from "@/components/EmptyState";
import { useSession } from "@/providers/SessionProvider";
import { BatchApplyButton } from "@/components/job-search/BatchApplyButton";
import { JobCheckbox } from "@/components/job-search/JobCheckbox";
import { BatchApplyModal } from "@/components/job-search/BatchApplyModal";
import { checkApplicationStatus } from "@/app/actions/applications";
import { ApplicationStatus } from "@prisma/client";
import { GROUPED_JOB_TAGS } from "@/lib/constants/job-tags";

type Job = Awaited<ReturnType<typeof import("@/app/actions/jobs").getJobs>>[number];

type Props = {
  teams: Team[];
  jobs: Job[];
  initialSearchParams: Record<string, string | string[] | undefined>;
};

export default function JobSearchClient({ jobs, teams }: Props) {
  const sp = useSearchParams();
  const { user } = useSession();

  // Mobile drawer for job details (breakpoint detected on client)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px)").matches
      : true
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const selectedParam = sp.get("selected") || undefined;
  // Local filter state for snappy client-side updates
  const [tab, setTabState] = useState((sp.get("tab") || "search").toLowerCase());
  const [q, setQ] = useState(sp.get("q") || "");
  const dq = useDeferredValue(q);
  const [typeCsv, setTypeCsv] = useState(sp.get("type") || "");
  const [locCsv, setLocCsv] = useState(sp.get("loc") || "");
  const [remote, setRemote] = useState(sp.get("remote") === "true");
  const [tagsCsv, setTagsCsv] = useState(sp.get("tags") || "");

  const selectedTypes = useMemo(
    () => new Set(typeCsv.split(",").filter(Boolean)),
    [typeCsv]
  );
  const selectedLocs = useMemo(
    () => new Set(locCsv.split(",").filter(Boolean)),
    [locCsv]
  );
  const selectedTags = useMemo(
    () => new Set(tagsCsv.split(",").filter(Boolean)),
    [tagsCsv]
  );

  // Server-backed bookmarked IDs
  const { data: bmData } = useBookmarkedIds();
  const bookmarkedIds = useMemo(() => new Set(bmData?.ids ?? []), [bmData]);

  // Batch apply mode state
  const [batchMode, setBatchMode] = useState(false);
  const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(new Set());
  const [applicationStatuses, setApplicationStatuses] = useState<Map<string, ApplicationStatus | null>>(new Map());
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [userProfile, setUserProfile] = useState<{ resumeFileName: string | null; resumeUploadedAt: Date | null }>({
    resumeFileName: null,
    resumeUploadedAt: null,
  });

  // Fetch user profile for resume info when entering batch mode
  useEffect(() => {
    if (!user || !batchMode) return;

    fetch('/api/profile')
      .then(res => res.json())
      .then(profile => {
        if (profile && !profile.error) {
          setUserProfile({
            resumeFileName: profile.resumeFileName,
            resumeUploadedAt: profile.resumeUploadedAt ? new Date(profile.resumeUploadedAt) : null,
          });
        }
      })
      .catch(console.error);
  }, [user, batchMode]);

  const quietlySyncQuery = useCallback((next: Record<string, string | undefined>) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    Object.entries(next).forEach(([k, v]) => {
      if (v === undefined || v === "") url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    });
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);

  // Batch mode handlers
  const toggleBatchMode = useCallback(() => {
    const nextMode = !batchMode;
    setBatchMode(nextMode);

    // If exiting batch mode, reset selections and open modal if jobs selected
    if (!nextMode) {
      if (selectedJobIds.size > 0) {
        setShowBatchModal(true);
      } else {
        setSelectedJobIds(new Set());
      }
    } else {
      // Entering batch mode - clear any previous selections
      setSelectedJobIds(new Set());
    }
  }, [batchMode, selectedJobIds]);

  const handleJobSelect = useCallback((jobId: string, checked: boolean) => {
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(jobId);
      else next.delete(jobId);
      return next;
    });
  }, []);

  const handleBatchApplySuccess = useCallback(() => {
    // Reset batch mode and selections
    setBatchMode(false);
    setSelectedJobIds(new Set());
    setShowBatchModal(false);
    // Refresh will happen via the useEffect below
  }, []);

  const filterJobs = useCallback(
    (items: Job[]) => {
      let out = items;
      // Employment type (AND with other groups)
      if (selectedTypes.size) {
        out = out.filter((j) => selectedTypes.has(j.employmentType));
      }

      // Location group behaves as a union (OR): any selected city OR Remote
      const locTokens = new Set<string>(selectedLocs);
      if (remote) locTokens.add("remote");
      if (locTokens.size) {
        out = out.filter((j) => {
          const loc = (j.location || "").toLowerCase();
          for (const token of locTokens) {
            if (token === "remote") {
              if (/(remote|wfh|work from home|distributed|anywhere)/.test(loc)) return true;
            } else if (loc.includes(token.toLowerCase())) {
              return true;
            }
          }
          return false;
        });
      }

      // Tags filter (OR): job must have at least one of the selected tags
      if (selectedTags.size) {
        out = out.filter((j) => {
          const jobTags = j.tags || [];
          return Array.from(selectedTags).some((tag) => jobTags.includes(tag));
        });
      }

      return out;
    },
    [selectedTypes, selectedLocs, remote, selectedTags]
  );

  const base = useMemo(() => (tab === "saved" ? jobs.filter((j) => bookmarkedIds.has(j.id)) : jobs), [tab, jobs, bookmarkedIds]);
  const filtered = useMemo(() => filterJobs(base), [base, filterJobs]);

  // Fuse fuzzy search on top of filtered list
  const results = useMemo(() => {
    const query = dq.trim().toLowerCase();
    if (query.length < 2) return filtered;
    // Normalize objects for Fuse
    type JobDoc = Job & SearchDoc;
    const dataset: JobDoc[] = filtered.map((j) => normalizeJob(j) as JobDoc);
    const fuse = new Fuse<JobDoc>(dataset, fuseOptions as IFuseOptions<JobDoc>);
    const hits = fuse.search(query);
    return hits.map((h) => h.item as Job);
  }, [filtered, dq]);

  // Keep "selected" local for instant switching; sync to URL without RSC refresh.
  const [selectedId, setSelectedId] = useState<string | undefined>(selectedParam);
  useEffect(() => {
    // Intentional deep links should open the job on phones and desktops.
    if (selectedParam !== selectedId) {
      setSelectedId(selectedParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedParam, isMobile]);

  // Ensure selection is valid against current results (do not auto-select on mobile)
  useEffect(() => {

    if (selectedId && !results.some((j) => j.id === selectedId)) {
      setSelectedId(undefined);
      quietlySyncSelected(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results]);

  // Fetch application statuses when results or batch mode changes
  useEffect(() => {
    if (!user || !batchMode) return;

    const jobIds = results.map((j) => j.id);
    if (jobIds.length === 0) return;

    checkApplicationStatus(jobIds).then((statusMap) => {
      setApplicationStatuses(statusMap);
    });
  }, [results, user, batchMode]);

  const selectedJob = useMemo(() => results.find((j) => j.id === selectedId), [results, selectedId]);

  const quietlySyncSelected = (id?: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!id) url.searchParams.delete("selected");
    else url.searchParams.set("selected", id);
    window.history.replaceState(window.history.state, "", url.toString());
  };

  const onSelect = (id: string) => {
    setSelectedId(id);
    quietlySyncSelected(id);
    const job = results.find((j) => j.id === id);
    if (job) {
      posthog.capture('job_search_result_selected', {
        job_id: job.id,
        job_position: job.position,
        job_company: job.company,
      });
    }
  };


  const displayJob = selectedJob || (!isMobile && !batchMode ? results[0] : undefined);
  const detail = displayJob && <JobDetail key={displayJob.id} job={displayJob}
    initialSaved={bookmarkedIds.has(displayJob.id)} onSelect={onSelect}
    team={teams.find(t => t.name === displayJob.company)}
    related={results.filter(other => other.id !== displayJob.id && other.company === displayJob.company).slice(0,3)}
  />;
  const drawerRef = React.useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isMobile && selectedJob && drawerRef.current) {
      // Reset scroll to top when opening a job in the drawer
      drawerRef.current.scrollTop = 0;
    }
  }, [isMobile, selectedJob]);

  return (
    <>
      <div className="flex h-[calc(100svh-3.5rem)] flex-col lg:h-svh" suppressHydrationWarning>
        <Header
          resultCount={results.length}
          tab={tab}
          q={q}
          selectedTypes={selectedTypes}
          selectedLocs={selectedLocs}
          selectedTags={selectedTags}
          remote={remote}
          batchMode={batchMode}
          selectedCount={selectedJobIds.size}
          onBatchToggle={toggleBatchMode}
          onChange={(next) => {
            if (typeof next.tab !== "undefined") setTabState(next.tab);
            if (Object.prototype.hasOwnProperty.call(next, "q")) setQ(next.q || "");
            if (Object.prototype.hasOwnProperty.call(next, "type")) setTypeCsv(next.type || "");
            if (Object.prototype.hasOwnProperty.call(next, "loc")) setLocCsv(next.loc || "");
            if (Object.prototype.hasOwnProperty.call(next, "tags")) setTagsCsv(next.tags || "");
            if (Object.prototype.hasOwnProperty.call(next, "remote")) setRemote(next.remote === "true");
            quietlySyncQuery(next);
            // Ensure filters/search interactions do not open or keep the drawer open on mobile
            if (isMobile) {
              setSelectedId(undefined);
              quietlySyncSelected(undefined);
            }
          }}
        />
        {/* Mobile: list only (default SSR) */}
        {(mounted ? isMobile : true) && (
          <div className="flex min-h-0 flex-1 md:hidden">
            <div className="flex h-full w-full shrink-0 flex-col border-r border-border bg-background">
              <ResultsList
                jobs={results}
                bookmarkedIds={bookmarkedIds}
                selectedId={displayJob?.id}
                onSelect={onSelect}
                batchMode={batchMode}
                selectedJobIds={selectedJobIds}
                applicationStatuses={applicationStatuses}
                onJobSelect={handleJobSelect}
              />
            </div>
          </div>
        )}
        {/* Desktop: resizable split (client-only) */}
        {mounted && !isMobile && (
        <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1 bg-background">
          <ResizablePanel defaultSize={38} minSize={30} maxSize={50} className="min-w-[220px] border-r border-border">
            <div className="flex h-full flex-col">
              <ResultsList
                jobs={results}
                bookmarkedIds={bookmarkedIds}
                selectedId={displayJob?.id}
                onSelect={onSelect}
                batchMode={batchMode}
                selectedJobIds={selectedJobIds}
                applicationStatuses={applicationStatuses}
                onJobSelect={handleJobSelect}
              />
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={62} minSize={40} className="min-w-0">
            <div key={displayJob?.id} className="h-full overflow-y-auto">
              {displayJob ? (
                detail
              ) : results.length === 0 ? (
                <EmptyState
                  title="No jobs found"
                  message="Try adjusting your filters or search terms to see more results."
                  showFeedback={true}
                />
              ) : (
                <div className="m-auto p-8 text-center text-muted-foreground">Select a job to view details</div>
              )}
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      )}

      {/* Mobile Drawer: opens when a job is selected */}
      <Drawer
        open={isMobile && !!selectedJob}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedId(undefined);
            quietlySyncSelected(undefined);
          }
        }}
      >
        <DrawerContent key={selectedId} aria-describedby={undefined}>
          {selectedJob && (
            <div ref={drawerRef} className="w-full -mb-2 pb-2">
              <DrawerHeader className="flex items-center justify-between py-1">
                <DrawerTitle className="sr-only">
                  {selectedJob.position}
                </DrawerTitle>
                <DrawerClose asChild>
                  <button type="button" className="ml-auto rounded-full border border-input bg-background px-3 py-1.5 text-sm text-foreground hover:bg-muted">Close</button>
                </DrawerClose>
              </DrawerHeader>
              <div className="overflow-y-auto flex-1">
                {detail}
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>
      </div>

      {/* Batch Apply Modal */}
      <BatchApplyModal
        isOpen={showBatchModal}
        onClose={() => {
          setShowBatchModal(false);
          setSelectedJobIds(new Set());
        }}
        selectedJobs={results.filter((j) => selectedJobIds.has(j.id))}
        resumeFileName={userProfile.resumeFileName}
        resumeUploadedAt={userProfile.resumeUploadedAt}
        onSuccess={handleBatchApplySuccess}
      />
    </>
  );
}

function Header({
  resultCount,
  tab,
  q,
  selectedTypes,
  selectedLocs,
  selectedTags,
  remote,
  batchMode,
  selectedCount,
  onBatchToggle,
  onChange,
}: {
  resultCount: number;
  tab: "search" | "saved" | string;
  q: string;
  selectedTypes: Set<string>;
  selectedLocs: Set<string>;
  selectedTags: Set<string>;
  remote: boolean;
  batchMode: boolean;
  selectedCount: number;
  onBatchToggle: () => void;
  onChange: (next: Partial<{ tab: "search" | "saved"; q: string; type: string; loc: string; tags: string; remote: string }>) => void;
}) {
  const setTab = (t: "search" | "saved") => onChange({ tab: t });

  const toggleCsv = (key: string, value: string) => {
    const current = key === "type" ? selectedTypes : key === "loc" ? selectedLocs : selectedTags;
    const list = new Set(current);
    if (list.has(value)) list.delete(value);
    else list.add(value);
    onChange({ [key]: Array.from(list).join(",") });
  };

  return (
    <div className="shrink-0 border-b border-border px-4 pb-3 pt-2 md:px-6 md:pt-3">
      <header className="mb-2 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="font-header text-3xl tracking-tight-04 md:text-h3">{tab === "saved" ? "Saved jobs" : "Jobs"}</h1>
          <span aria-live="polite" className="text-sm text-muted-foreground">{resultCount} {resultCount === 1 ? "role" : "roles"}</span>
          {tab === "saved" && <button className="text-sm underline" onClick={()=>setTab("search")}>All jobs</button>}
        </div>
        <CampusGoose scene="search" className="w-24 md:w-32"/>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full md:min-w-[205px] md:flex-1" data-tour="search-input">
          <input
            type="text"
            aria-label="Search jobs"
            value={q}
            placeholder="Search roles, companies or cities"
            onChange={(e) => onChange({ q: e.target.value || undefined })}
            className="h-10 w-full rounded-full border bg-card pl-4 pr-16 text-base text-foreground outline-none focus:ring-2 focus:ring-ring md:text-sm"
          />
          {q && (
            <button
              aria-label="Clear search"
              className="absolute right-9 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
              onClick={() => onChange({ q: undefined })}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            <Search className="h-4 w-4" />
          </div>
        </div>

        <div className="flex w-full items-center gap-2 overflow-x-auto whitespace-nowrap pb-1 md:contents [&>*]:shrink-0">
        {/* Location dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="inline-flex items-center gap-2 h-10 rounded-full border bg-card px-3 text-sm text-foreground hover:bg-muted" data-tour="filters">
              <span>Location{selectedLocs.size + Number(remote) > 0 ? " (" + (selectedLocs.size + Number(remote)) + ")" : ""}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Select locations</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {locationChips.map((l) => (
              <DropdownMenuCheckboxItem
                key={l.value}
                checked={selectedLocs.has(l.value)}
                onCheckedChange={() => toggleCsv("loc", l.value)}
              >
                {l.label}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={remote}
              onCheckedChange={() => onChange({ remote: (!remote).toString() })}
            >
              Remote
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Tags dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="inline-flex items-center gap-2 h-10 rounded-full border bg-card px-3 text-sm text-foreground hover:bg-muted">
              <span>Tags{selectedTags.size > 0 && ` (${selectedTags.size})`}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64 max-h-96 overflow-y-auto">
            {GROUPED_JOB_TAGS.map((group) => (
              <div key={group.category}>
                <DropdownMenuLabel>{group.category}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {group.tags.map((tag) => (
                  <DropdownMenuCheckboxItem
                    key={tag}
                    checked={selectedTags.has(tag)}
                    onCheckedChange={() => toggleCsv("tags", tag)}
                  >
                    {tag}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Commitment pills */}
        {typeChips.map((t) => (
          <Chip
            key={t.value}
            label={t.label}
            active={selectedTypes.has(t.value)}
            onClick={() => toggleCsv("type", t.value)}
          />
        ))}

        <div className="ml-auto flex items-center gap-2">
          <BatchApplyButton
            className="h-10 rounded-full bg-card"
            isActive={batchMode}
            selectedCount={selectedCount}
            onToggle={onBatchToggle}
          />
          <button
            onClick={() => {
              posthog.capture('job_search_filters_cleared');
              onChange({ q: undefined, type: "", loc: "", tags: "", remote: "" });
            }}
            className="h-10 rounded-full border bg-card px-3 text-sm text-foreground hover:bg-muted"
          >
            Clear
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

const typeChips = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "CONTRACT", label: "Contract" },
];

const locationChips = [
  { value: "new york", label: "New York" },
  { value: "san francisco", label: "San Francisco" },
  { value: "toronto", label: "Toronto" },
];

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={
        "inline-flex items-center gap-2 h-10 rounded-full px-3 text-sm " +
        (active
          ? "bg-primary text-primary-foreground"
          : "border bg-card text-foreground hover:bg-muted")
      }
    >
      {label}
    </button>
  );
}

function ResultsList({
  jobs,
  bookmarkedIds,
  selectedId,
  onSelect,
  batchMode,
  selectedJobIds,
  applicationStatuses,
  onJobSelect,
}: {
  jobs: Job[];
  bookmarkedIds: Set<string>;
  selectedId?: string;
  onSelect: (id: string) => void;
  batchMode: boolean;
  selectedJobIds: Set<string>;
  applicationStatuses: Map<string, ApplicationStatus | null>;
  onJobSelect: (jobId: string, checked: boolean) => void;
}) {
  const list = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = list.current;
    const row = root?.querySelector<HTMLElement>('[data-selected="true"]');
    if (root && row) {
      const {top,bottom} = root.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      if (rect.top < top || rect.bottom > bottom) root.scrollTop += rect.top - top - 12;
    }
  }, [selectedId, jobs]);
  return (
    <div ref={list} className="flex-1 space-y-2 overflow-y-auto p-3" aria-label="Job results">
      {!jobs.length && <p className="p-5 text-sm leading-relaxed text-muted-foreground md:hidden">No matching jobs. Try a different search or clear the filters.</p>}
      {jobs.map((j) => (
        <div
          key={j.id}
          role="button"
          tabIndex={0}
          onClick={() => !batchMode && onSelect(j.id)}
          onKeyDown={(e) => {
            if (e.currentTarget === e.target && !batchMode && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onSelect(j.id);
            }
          }}
          data-selected={selectedId === j.id}
          className={
            "w-full rounded-2xl border px-3 py-3 md:px-4 md:py-4 text-left transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring " +
            (batchMode ? "" : "cursor-pointer ") +
            (selectedId === j.id ? "border-[#bf8a5b] bg-[#fbefdb] dark:border-[#c69d81] dark:bg-[#3d3026]" : "border-transparent hover:border-border hover:bg-card")
          }
        >
          <div className="flex items-start gap-3">
            {batchMode && (
              <div onClick={(e) => e.stopPropagation()} className="pt-1">
                <JobCheckbox
                  jobId={j.id}
                  isSelected={selectedJobIds.has(j.id)}
                  applicationStatus={applicationStatuses.get(j.id) || null}
                  onSelect={onJobSelect}
                />
              </div>
            )}
            <CompanyMark name={j.company} />
            <div className="min-w-0 flex-1">
              <div className="font-body text-[13px] text-muted-foreground">{j.company}</div>
              <div className="my-1 font-header text-lg leading-tight tracking-tight-02 text-foreground">{j.position}</div>
              <div className="text-sm text-foreground">
                {j.salaryMin && j.salaryMax ? `${j.salaryMin} - ${j.salaryMax} · ` : ""}
                {formatEmploymentType(j.employmentType)}
              </div>

              <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{j.location} · {timeAgo(j.createdAt)}</div>
            </div>
            {!batchMode && (
              <div onClick={(e) => e.stopPropagation()} className="ml-auto" data-tour="bookmark-button">
                <BookmarkButton jobId={j.id} initial={bookmarkedIds.has(j.id)} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
