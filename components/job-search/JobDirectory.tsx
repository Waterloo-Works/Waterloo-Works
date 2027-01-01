"use client";

import { useEffect, useId, useState, type RefObject } from "react";
import { ChevronRight } from "lucide-react";
import FaviconImage from "@/components/FaviconImage";
import BookmarkButton from "@/components/BookmarkButton";
import { counted } from "@/lib/counted";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { payText } from "@/lib/postings/pay";
import { markMatches, type Changes, type removals } from "@/lib/search/directory";

const removalLabel = { q: "the search words", loc: "the location", type: "the job type", focus: "the role", tags: "the tags" };
const removalChange = { q: { q: "" }, loc: { loc: "" }, type: { type: "" }, focus: { focus: "" }, tags: { tags: "" } } satisfies Record<string, Changes>;
export type Empty = { removals: ReturnType<typeof removals>; suggestion: string | null } | null;

function Marked({ text, q }: { text: string; q: string }) {
  return <>{markMatches(text, q).map((part, i) => part.hit ? <b key={i} className="font-semibold">{part.text}</b> : part.text)}</>;
}

export type Job = Awaited<ReturnType<typeof import("@/lib/publicListings").searchDirectory>>[number];

type Props = {
  list: RefObject<HTMLElement | null>;
  folders: Job[][];
  selectedId?: string;
  bookmarkedIds: Set<string>;
  onSelect: (id: string) => void;
  onClear: () => void;
  onClearQuery: () => void;
  filtered: boolean;
  query: string;
  empty: Empty;
  onChange: (changes: Changes) => void;
};

export function JobDirectory({ list, folders, selectedId, bookmarkedIds, onSelect, onClear, onClearQuery, filtered, query, empty, onChange }: Props) {
  const id = useId();
  const selected = folders.find(group => group.some(j => j.id === selectedId))?.[0].company;
  // Track what the person collapsed, not what is open, so every company starts open and companies
  // that arrive after mount, such as Saved jobs once bookmarks load on a phone, start open too.
  const [collapsed, setCollapsed] = useState(() => new Set<string>());

  // Opening a job in a folder the person collapsed, from the detail pane, reveals it again.
  useEffect(() => {
    if (selected) setCollapsed(old => {
      if (!old.has(selected)) return old;
      const next = new Set(old);
      next.delete(selected);
      return next;
    });
  }, [selected, selectedId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const root = list.current;
      const row = root?.querySelector<HTMLElement>('[aria-current="true"]');
      if (!root || !row) return;
      const { top, bottom } = root.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      if (rect.top < top || rect.bottom > bottom) root.scrollTop += rect.top - top - 64;
    });
    return () => cancelAnimationFrame(frame);
  }, [list, selectedId, folders]);

  const toggle = (name: string) => {
    setCollapsed(previous => {
      const next = new Set(previous);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  };
  // VoiceOver can skip the status line when the focus arrives here at the same moment, so the results are described by it too.
  return <nav ref={list} aria-label="Job results" aria-describedby={folders.length ? "job-totals" : `job-totals ${id}-none`} tabIndex={-1}
    className="h-full overflow-y-auto overscroll-contain px-2 py-2 outline-offset-[-2px] focus-visible:outline-primary sm:px-3">
    {!folders.length && <div className="px-4 py-8 text-center">
      <p id={`${id}-none`} className="font-header text-xl">No matching jobs</p>
      {empty?.suggestion && <p className="mt-2 text-sm">Did you mean{" "}
        <button onClick={() => onChange({ q: empty.suggestion! })} className="font-medium underline underline-offset-4">{empty.suggestion}</button>?</p>}
      {!!empty?.removals.length && <ul className="mt-3 space-y-1 text-sm">
        {empty.removals.map(({ facet, count }) => <li key={facet}>
          <button onClick={() => onChange(removalChange[facet])} className="min-h-11 underline underline-offset-4">
            Without {removalLabel[facet]}: {counted(count, "role", "roles")}
          </button></li>)}
      </ul>}
      <div className="flex flex-wrap justify-center gap-x-4">
        {filtered && <button onClick={onClear} className="min-h-11 text-sm underline underline-offset-4">Clear filters</button>}
        {!!query && <button onClick={onClearQuery} className="min-h-11 text-sm underline underline-offset-4">Clear search</button>}
      </div>
    </div>}
    <ul className="divide-y divide-border">
      {folders.map((group, index) => {
        const { company, companyImageUrl } = group[0];
        const expanded = !collapsed.has(company);
        const folderId = id + "-" + index;
        return <li key={company} className="py-1">
          <button type="button" onClick={() => toggle(company)} aria-expanded={expanded} aria-controls={folderId}
            data-tour={index === 0 ? "company-folder" : undefined}
            className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-primary">
            <ChevronRight size={16} aria-hidden className={"shrink-0 text-muted-foreground transition-transform " + (expanded ? "rotate-90" : "")} />
            <FaviconImage src={companyImageUrl} company={company} alt="" className="size-7" />
            <span className="min-w-0 flex-1 break-words font-semibold"><Marked text={company} q={query} /></span>
            <span className="pr-2 text-sm tabular-nums text-muted-foreground">{group.length}<span className="sr-only">{group.length === 1 ? " role" : " roles"}</span></span>
          </button>
          <ul id={folderId} hidden={!expanded} className="mb-2 ml-4 space-y-0.5 border-l border-border pl-3">
            {group.map(job => {
              const active = selectedId === job.id;
              return <li key={job.id} className={"relative flex items-start rounded-xl transition-colors " +
                (active ? "bg-accent text-accent-foreground" : "hover:bg-muted/70")}>
                <span aria-hidden className="absolute -left-3 top-5 w-2 border-t border-border" />
                <button type="button" aria-current={active ? "true" : undefined}
                  onClick={() => onSelect(job.id)}
                  className="min-w-0 flex-1 break-words rounded-xl py-2.5 pl-3 pr-1 text-left focus-visible:outline-primary">
                  <span className="block text-sm font-medium leading-snug"><Marked text={job.position} q={query} /><span className="sr-only"> at {job.company}</span></span>
                  <span className={"mt-1 block text-xs leading-relaxed " +
                    (active ? "text-accent-foreground/70 dark:text-muted-foreground" : "text-muted-foreground")}>
                    {formatEmploymentType(job.employmentType)} · <Marked text={job.location} q={query} />
                    {payText(job) && ` · ${payText(job)}`}
                  </span>
                </button>
                <div data-tour="bookmark-button" className="mr-0.5 mt-0.5 shrink-0">
                  <BookmarkButton jobId={job.id} initial={bookmarkedIds.has(job.id)} onAccent={active} />
                </div>
              </li>;
            })}
          </ul>
        </li>;
      })}
    </ul>
  </nav>;
}
