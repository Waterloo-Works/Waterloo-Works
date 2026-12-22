"use client";

import { Button, SearchField } from "glisse";
import { Check, ChevronDown, CodeXml, Microscope, Workflow } from "lucide-react";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CampusGoose } from "@/components/CampusGoose";
import { roles, type Role } from "@/lib/search/rolePresets";
import { BatchApplyButton } from "./BatchApplyButton";

const presets = {
  engineering: { label: "Engineering", icon: CodeXml, tint: "#326150", surface: "!bg-[#ecf4ee] dark:!bg-[#233c33]" },
  ops: { label: "Ops", icon: Workflow, tint: "#8b4926", surface: "!bg-[#fbefdf] dark:!bg-[#462f23]" },
  research: { label: "Research", icon: Microscope, tint: "#604e83", surface: "!bg-[#f2eef9] dark:!bg-[#373046]" },
};

const locations = [
  { value: "new york", label: "New York" },
  { value: "san francisco", label: "San Francisco" },
  { value: "toronto", label: "Toronto" },
  { value: "remote", label: "Remote" },
];
const types = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "CONTRACT", label: "Contract" },
];

type Facet = {
  name: string;
  choices: { value: string; label: string }[];
  selected: ReadonlySet<string>;
  toggle: (value: string) => void;
};

function FilterMenu({ label, facets }: { label: string; facets: Facet[] }) {
  const count = facets.reduce((n, facet) => n + facet.selected.size, 0);
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button size="lg">
        {label}{count > 0 && <span className="tabular-nums">({count})</span>}
        <ChevronDown aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="max-h-[min(60svh,24rem)] w-60 overflow-y-auto rounded-2xl p-2">
      {facets.map(({ name, choices, selected, toggle }, index) => <div key={name}>
        {index > 0 && <DropdownMenuSeparator />}
        <DropdownMenuLabel className="text-xs text-muted-foreground">{name}</DropdownMenuLabel>
        {choices.map(({value, label}) => (
          <DropdownMenuCheckboxItem key={value} className="min-h-10 rounded-xl"
            checked={selected.has(value)} onSelect={event => event.preventDefault()}
            onCheckedChange={() => toggle(value)}>
            {label}
          </DropdownMenuCheckboxItem>
        ))}
      </div>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function toggled<T extends string>(values: ReadonlySet<T>, key: T) {
  const next = new Set(values);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return [...next].join(",");
}

type Props = {
  resultCount: number;
  tab: string;
  q: string;
  focus: ReadonlySet<Role>;
  counts: Record<Role, number>;
  selectedTypes: Set<string>;
  selectedLocs: Set<string>;
  selectedTags: Set<string>;
  availableTags: string[];
  remote: boolean;
  batchMode: boolean;
  selectedCount: number;
  onBatchToggle: () => void;
  onClear: () => void;
  onChange: (next: Partial<Record<"tab" | "q" | "type" | "loc" | "tags" | "remote" | "focus", string>>) => void;
};

export function SearchHeader({
  resultCount, tab, q, selectedTypes, selectedLocs, selectedTags, remote,
  batchMode, selectedCount, focus, counts, availableTags, onBatchToggle, onClear, onChange,
}: Props) {
  const facets: Facet[] = [
    { name: "Location", choices: locations, selected: remote ? new Set([...selectedLocs, "remote"]) : selectedLocs,
      toggle: value => onChange(value === "remote" ? { remote: remote ? "" : "true" } : { loc: toggled(selectedLocs, value) }) },
    { name: "Job type", choices: types, selected: selectedTypes,
      toggle: value => onChange({ type: toggled(selectedTypes, value) }) },
    { name: "Tags", choices: availableTags.map(value => ({ label: value, value })), selected: selectedTags,
      toggle: value => onChange({ tags: toggled(selectedTags, value) }) },
  ];
  const active = !!(focus.size || q || facets.some(facet => facet.selected.size));
  return (
    <div className="shrink-0 border-b px-3 pb-3 pt-2 sm:px-5 md:px-6 md:pt-3">
      <header className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-baseline gap-2.5">
          <h1 className="font-header text-3xl tracking-tight-04 md:text-h3">{tab === "saved" ? "Saved jobs" : "Jobs"}</h1>
          <span role="status" aria-atomic="true" className="min-w-[4rem] text-sm tabular-nums text-muted-foreground">
            {resultCount} {resultCount === 1 ? "role" : "roles"}
          </span>
          {tab === "saved" && <button className="text-sm underline" onClick={() => onChange({ tab: "search" })}>All jobs</button>}
        </div>
        <div data-tour="role-presets" role="group" aria-label="Role focus, select one or more"
          className="order-last flex w-full gap-1.5 sm:gap-2 md:order-none md:w-auto">
          {roles.map(role => {
            const { label, icon: Icon, tint, surface } = presets[role];
            const active = focus.has(role);
            return <Button key={role} size="lg" aria-pressed={active} aria-label={label}
              title={label + " · " + counts[role] + (counts[role] === 1 ? " role" : " roles")}
              variant={active ? "filled" : "glass"} tint={active ? tint : undefined}
              className={`!min-h-11 !gap-1.5 !rounded-2xl !px-2 !font-semibold max-md:grow max-sm:!text-xs sm:!px-3.5 ${active ? "" : surface}`}
              onClick={() => onChange({focus: toggled(focus, role)})}>
              <span className="hidden min-[440px]:block" aria-hidden>
                {active ? <Check size={17} strokeWidth={2.6} /> : <Icon size={17} />}
              </span>
              {label}
              <span className="min-w-[2ch] text-xs font-normal tabular-nums">
                {active && <Check aria-hidden size={15} className="min-[440px]:hidden" />}
                <span className={active ? "max-[439px]:hidden" : ""}>{counts[role]}</span>
              </span>
            </Button>;
          })}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {active && <button onClick={onClear} aria-label="Clear all filters"
            className="min-h-11 text-sm underline underline-offset-4 hover:text-muted-foreground">Clear</button>}
          <CampusGoose scene="search" className="w-20 max-[360px]:hidden md:w-24 xl:w-32"/>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full min-w-0 sm:flex-1" data-tour="search-input">
          <SearchField size="lg" aria-label="Search jobs" className="w-full !max-w-none"
            value={q} placeholder="Search roles, companies or cities"
            onValueChange={value => onChange({ q: value })} />
        </div>
        <div data-tour="job-filters" className="md:hidden"><FilterMenu label="Filters" facets={facets} /></div>
        <div data-tour="job-filters" className="hidden items-center gap-2 md:flex">
          {facets.map(facet => <FilterMenu key={facet.name} label={facet.name} facets={[facet]} />)}
        </div>
        <BatchApplyButton className={batchMode ? "h-10 rounded-full" : "h-10 rounded-full bg-card"}
          isActive={batchMode} selectedCount={selectedCount} onToggle={onBatchToggle} />
      </div>
    </div>
  );
}
