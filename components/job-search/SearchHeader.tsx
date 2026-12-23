"use client";

import { SearchField } from "glisse";
import { BriefcaseBusiness, ChevronDown, Info, MapPin, Tags, type LucideIcon } from "lucide-react";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CampusGoose } from "@/components/CampusGoose";
import { type Changes, type filtersFrom, type optionCounts, type locationOptions } from "@/lib/search/directory";
import { roles, type Role } from "@/lib/search/rolePresets";

const roleNames = { engineering: "Engineering", ops: "Ops", research: "Research" };
const types = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "OTHER", label: "Other" },
];

type Facet = {
  name: string;
  choices: readonly { value: string; label: string; count?: number }[];
  selected: ReadonlySet<string>;
  change: (csv: string) => void;
};

function FilterMenu({ label, icon: Icon, facets }: { label: string; icon: LucideIcon; facets: Facet[] }) {
  const values = facets.flatMap(f => [...f.selected].map(v => f.choices.find(c => c.value === v)?.label ?? v));
  const summary = values[0] ?? label;
  return <DropdownMenu>
    <DropdownMenuTrigger aria-label={values.length ? label + ", " + values.join(", ") : label}
      className={"flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full border px-2 text-sm transition-colors hover:bg-muted sm:px-3 md:min-h-11 " +
        (values.length ? "border-primary/40 bg-primary/10" : "border-border bg-card")}>
      <Icon size={15} className="hidden shrink-0 sm:block" aria-hidden />
      <span className="max-w-36 truncate">{summary === "San Francisco" ?
        <><span className="sm:hidden">SF</span><span className="hidden sm:inline">San Francisco</span></> : summary}</span>
      {values.length > 1 && <span className="shrink-0 text-xs">+{values.length - 1}</span>}
      <ChevronDown aria-hidden size={14} className="shrink-0 text-muted-foreground" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-h-[min(70svh,28rem)] w-60 overflow-y-auto rounded-2xl p-2">
      {facets.map(({ name, choices, selected, change }, index) => <div key={name}>
        {index > 0 && <DropdownMenuSeparator />}
        <DropdownMenuLabel className="text-xs text-muted-foreground">{name}</DropdownMenuLabel>
        <DropdownMenuCheckboxItem checked={!selected.size} onSelect={event => event.preventDefault()}
          onCheckedChange={() => change("")} className="min-h-9 cursor-pointer rounded-lg">
          All {name.toLowerCase()}
        </DropdownMenuCheckboxItem>
        {choices.map(({value, label, count}) => (
          <DropdownMenuCheckboxItem key={value} className="min-h-9 cursor-pointer rounded-lg"
            checked={selected.has(value)} onSelect={event => event.preventDefault()}
            onCheckedChange={() => {
              const next = new Set(selected);
              if (!next.delete(value)) next.add(value);
              change([...next].join(","));
            }}>
            {label}
            {count !== undefined && <span className="ml-auto text-xs tabular-nums text-muted-foreground">{count}</span>}
          </DropdownMenuCheckboxItem>
        ))}
      </div>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

// An option that would find nothing is left out, unless it is already picked and so must stay clearable.
function offered<T extends { value: string }>(choices: T[], counts: Record<string, number>, selected: ReadonlySet<string>) {
  return choices.flatMap(choice => {
    const count = counts[choice.value] ?? 0;
    return count || selected.has(choice.value) ? [{ ...choice, count }] : [];
  });
}

export type Options = { counts: ReturnType<typeof optionCounts>; locations: ReturnType<typeof locationOptions> };

type Props = {
  options: Options;
  resultCount: number;
  companyCount: number;
  tab: string;
  filters: ReturnType<typeof filtersFrom>;
  counts: Record<Role, number>;
  availableTags: readonly { value: string; label: string }[];
  onClear: () => void;
  onChange: (next: Changes) => void;
};

export function SearchHeader({ options, resultCount, companyCount, tab, filters, counts, availableTags, onClear, onChange }: Props) {
  const { q, type, focus, loc, tags } = filters;
  // Clear drops filters only; the search field's own clear button and Escape remove the text.
  const active = type.size || focus.size || loc.size || tags.size;
  return (
    <div className="shrink-0 border-b px-3 pb-3 pt-2 sm:px-5 md:px-6 md:pt-3">
      <header className="mb-2 flex items-center gap-2 sm:mb-3 sm:gap-3">
        <h1 className="font-header text-3xl tracking-tight-04 md:text-h3">{tab === "saved" ? "Saved jobs" : "Jobs"}</h1>
        <div className="flex items-center text-xs text-muted-foreground sm:text-sm">
          <span role="status" aria-atomic="true" className="tabular-nums">
            {resultCount} {resultCount === 1 ? "role" : "roles"} · {companyCount} {companyCount === 1 ? "company" : "companies"}
          </span>
          <Popover>
            <PopoverTrigger aria-label="How jobs are sorted" className="rounded-full p-2 transition-colors hover:text-foreground"><Info size={15} /></PopoverTrigger>
            <PopoverContent align="start" className="rounded-2xl text-sm leading-relaxed">
              <p className="font-medium">How jobs are sorted</p>
              <p className="mt-1">We sort companies by their top matching role. We look for a system and a specific constraint in the work, like a compute fleet and its capacity.</p>
              <p className="mt-2">Cloud infrastructure comes first, then networking, data platforms, distributed systems, robotics and electronics. Other engineering jobs follow, then other roles. Ties sort by title and job ID.</p>
              <p className="mt-2 text-muted-foreground">Shared shortlists keep their own order within each company.</p>
            </PopoverContent>
          </Popover>
        </div>
        {tab === "saved" && <button className="text-sm underline" onClick={() => onChange({ tab: "" })}>All jobs</button>}
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {!!active && <button onClick={onClear} aria-label="Clear filters"
            className="min-h-11 text-sm underline underline-offset-4 transition-colors hover:text-muted-foreground">Clear</button>}
          <CampusGoose scene="search" className="hidden w-20 sm:block md:w-24 xl:w-32"/>
        </div>
      </header>
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="min-w-0 md:flex-1" data-tour="search-input">
          <SearchField size="lg" aria-label="Search jobs" className="w-full !max-w-none"
            value={q} placeholder="Search roles, companies or cities"
            onValueChange={value => onChange({ q: value })} />
        </div>
        <div data-tour="job-filters" className="flex items-center gap-1.5 max-md:[&>button]:grow sm:gap-2">
          <FilterMenu label="Location" icon={MapPin} facets={[
            { name: "Locations", choices: offered(options.locations, options.counts.loc, loc), selected: loc, change: loc => onChange({ loc }) },
          ]} />
          <FilterMenu label="Job type" icon={BriefcaseBusiness} facets={[
            { name: "Roles", choices: roles.filter(value => counts[value] || focus.has(value)).map(value => ({value, label: roleNames[value], count: counts[value]})),
              selected: focus, change: focus => onChange({ focus }) },
            { name: "Employment types", choices: offered(types, options.counts.type, type), selected: type, change: type => onChange({ type }) },
          ]} />
          <FilterMenu label="Tags" icon={Tags} facets={[
            { name: "Tags", choices: availableTags, selected: tags, change: tags => onChange({ tags }) },
          ]} />
        </div>
      </div>
    </div>
  );
}
