"use client";

import { parseJobShortlist } from "@/lib/mcp/jobLinks";
import { jobCard, touchIcon } from "@/lib/listingBrand";
import posthog from 'posthog-js';
import React, { useEffect, useMemo, useState, useCallback, useDeferredValue } from "react";
import { useSearchParams } from "next/navigation";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Sheet } from "glisse";
import { TourGate } from "@/components/TourGate";
import { SearchHeader } from "./SearchHeader";
import { filterByRole, selectedRoles } from "@/lib/search/rolePresets";
import FaviconImage from "../FaviconImage";
import { JobDetail, type Team } from "./JobDetail";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { timeAgo } from "@/lib/timeAgo";
import Fuse, { type IFuseOptions } from "fuse.js";
import { fuseOptions, type SearchDoc } from "@/lib/search/fuseConfig";
import { normalizeJob } from "@/lib/search/normalize";
import BookmarkButton from "@/components/BookmarkButton";
import { useBookmarkedIds } from "@/hooks/useBookmarks";
import { useSession } from "@/providers/SessionProvider";
import { JobCheckbox } from "@/components/job-search/JobCheckbox";
import { BatchApplyModal } from "@/components/job-search/BatchApplyModal";
import { checkApplicationStatus } from "@/app/actions/applications";
import { ApplicationStatus } from "@prisma/client";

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
  const shortlistParam = sp.get("shortlist");
  const shortlistIds = useMemo(() => parseJobShortlist(shortlistParam), [shortlistParam]);
  // Local filter state for snappy client-side updates
  const [tab, setTabState] = useState((sp.get("tab") || "search").toLowerCase());
  const [q, setQ] = useState(sp.get("q") || "");
  const dq = useDeferredValue(q);
  const [typeCsv, setTypeCsv] = useState(sp.get("type") || "");
  const [locCsv, setLocCsv] = useState(sp.get("loc") || "");
  const [remote, setRemote] = useState(sp.get("remote") === "true");
  const [tagsCsv, setTagsCsv] = useState(sp.get("tags") || "");

  const [focus, setFocus] = useState(() => selectedRoles(sp.get("focus")));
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

  const availableTags = useMemo(() =>
    [...new Set([...jobs.flatMap(job => job.tags), ...selectedTags])].sort(),
    [jobs, selectedTags]);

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
    window.history.replaceState(null, "", url);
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

  const base = useMemo(() => {
    let visibleJobs = jobs;
    if (shortlistParam !== null) {
      const byId = new Map(jobs.map(job => [job.id, job]));
      visibleJobs = shortlistIds.flatMap(id => {
        const job = byId.get(id);
        return job ? [job] : [];
      });
    }
    return tab === "saved" ? visibleJobs.filter(job => bookmarkedIds.has(job.id)) : visibleJobs;
  }, [tab, jobs, bookmarkedIds, shortlistIds, shortlistParam]);
  const filtered = useMemo(() => filterJobs(base), [base, filterJobs]);

  // Fuse fuzzy search on top of filtered list
  const matches = useMemo(() => {
    const query = dq.trim().toLowerCase();
    if (query.length < 2) return filtered;
    // Normalize objects for Fuse
    type JobDoc = Job & SearchDoc;
    const dataset: JobDoc[] = filtered.map((j) => normalizeJob(j) as JobDoc);
    const fuse = new Fuse<JobDoc>(dataset, fuseOptions as IFuseOptions<JobDoc>);
    const hits = fuse.search(query);
    return hits.map((h) => h.item as Job);
  }, [filtered, dq]);

  const { results, counts } = useMemo(() => filterByRole(matches, focus), [matches, focus]);
  const clearFilters = () => {
    posthog.capture("job_search_filters_cleared");
    setQ("");
    setFocus(selectedRoles(null));
    setLocCsv("");
    setTagsCsv("");
    setTypeCsv("");
    setRemote(false);
    quietlySyncQuery({q: "", focus: "", type: "", loc: "", tags: "", remote: ""});
  };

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

  const quietlySyncSelected = (id?: string) => quietlySyncQuery({ selected: id });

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


  // Selection uses replaceState, so Next won't run generateMetadata again until navigation.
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

  const displayJob = selectedJob || (!isMobile && !batchMode ? results[0] : undefined);
  const detail = displayJob && <JobDetail key={displayJob.id} job={displayJob}
    initialSaved={bookmarkedIds.has(displayJob.id)} onSelect={onSelect}
    team={teams.find(t => t.name === displayJob.company)}
    related={results.filter(other => other.id !== displayJob.id && other.company === displayJob.company).slice(0,3)}
  />;
  return (
    <>
      <div className="flex h-[calc(100svh-3.5rem)] flex-col lg:h-svh" suppressHydrationWarning>
        <SearchHeader
          focus={focus}
          counts={counts}
          availableTags={availableTags}
          onClear={clearFilters}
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
            if (next.focus !== undefined) setFocus(selectedRoles(next.focus));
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
        {shortlistParam !== null && (
          <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-2 text-sm">
            <span>Job shortlist</span>
            <button
              type="button"
              className="rounded-md px-2 py-1 text-muted-foreground underline underline-offset-2 hover:text-foreground"
              onClick={() => quietlySyncQuery({ shortlist: undefined })}
            >
              Show all jobs
            </button>
          </div>
        )}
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
                <div className="px-6 py-16 text-center">
                  <h2 className="font-header text-2xl">No matching jobs</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Try a different role or a broader search.</p>
                  <button className="mt-3 min-h-11 text-sm underline underline-offset-4" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="m-auto p-8 text-center text-muted-foreground">Select a job to view details</div>
              )}
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      )}

      {isMobile && (
        <Sheet aria-label={selectedJob?.position ?? "Job details"} closeButton
          open={!!selectedJob}
          onOpenChange={open => {
            if (!open) {
              setSelectedId(undefined);
              quietlySyncSelected(undefined);
            }
          }}
        >
          {detail}
        </Sheet>
      )}
      </div>

      {mounted && <TourGate replay={sp.get("onboarding") === "forced"} />}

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
    if (root && !selectedId) root.scrollTop = 0;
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
          data-selected={selectedId === j.id}
          className={
            "relative w-full rounded-2xl border px-3 py-3 md:px-4 md:py-4 text-left transition-colors " +
            (batchMode ? "" : "cursor-pointer ") +
            (selectedId === j.id ? "border-[#bf8a5b] bg-[#fbefdb] dark:border-[#c69d81] dark:bg-[#3d3026]" : "border-transparent hover:border-border hover:bg-card")
          }
        >
          {!batchMode && (
            <button type="button" onClick={() => onSelect(j.id)}
              aria-label={j.position + " at " + j.company}
              aria-current={selectedId === j.id ? "true" : undefined}
              className="absolute inset-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            />
          )}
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
            <FaviconImage company={j.company} src={j.companyImageUrl} alt="" className="size-9"/>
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
              <div className="relative ml-auto" data-tour="bookmark-button">
                <BookmarkButton jobId={j.id} initial={bookmarkedIds.has(j.id)} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
