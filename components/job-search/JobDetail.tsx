"use client";

import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness, MapPin, Clock3, ArrowRight } from "lucide-react";
import Markdown from "react-markdown";
import posthog from "posthog-js";
import BookmarkButton from "../BookmarkButton";
import ShareButton from "../ShareButton";
import { VoiceNotePlayer } from "../VoiceNotePlayer";
import { timeAgo } from "@/lib/timeAgo";
import { formatEmploymentType } from "@/lib/formatEmploymentType";

type Job = Awaited<ReturnType<typeof import("@/app/actions/jobs").getJobs>>[number];
export type Team = { name: string; summary: string; slug: string };

export function CompanyMark({ name, large = false }: { name: string; large?: boolean }) {
  const colors = [
    "bg-[#f8e5d7] text-[#83442b]", "bg-[#e2ecde] text-[#355d45]",
    "bg-[#e4ebf8] text-[#354f80]", "bg-[#ece2f6] text-[#5a4278]",
  ];
  const index = Array.from(name).reduce((n,c) => n + c.charCodeAt(0), 0) % colors.length;
  return <span aria-hidden className={`inline-grid shrink-0 place-items-center rounded-xl font-header italic ${large ? "size-12 text-3xl" : "size-9 text-xl"} ${colors[index]}`}>{name.slice(0,1)}</span>;
}

export function JobDetail({ job, team, related, initialSaved, onSelect }: {
  job: Job; team?: Team; related: Job[]; initialSaved: boolean; onSelect: (id: string) => void;
}) {
  const comp = job.salaryMin && job.salaryMax ? `${job.salaryMin} – ${job.salaryMax}`
    : job.salaryMin ? `${job.salaryMin}+` : job.salaryMax ? `Up to ${job.salaryMax}` : null;
  const url = job.contactUrl && /^(https?:\/\/|mailto:)/i.test(job.contactUrl) ? job.contactUrl : null;
  return <article className="mx-auto w-full max-w-3xl break-words p-5 pt-4 md:p-7 xl:p-10">
    <header className="flex flex-wrap items-center gap-3">
      <CompanyMark name={job.company} large />
      <div className="min-w-0 flex-1">
        {team ? <Link href={`/companies/${team.slug}`} className="inline-flex items-center gap-1 font-medium hover:underline">{job.company}<ArrowUpRight size={14}/></Link> : job.company}
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock3 size={12}/> Posted {timeAgo(job.createdAt)}</p>
      </div>
      <div className="flex items-center gap-1">
        <BookmarkButton jobId={job.id} initial={initialSaved}/>
        <ShareButton jobId={job.id} jobTitle={job.position}/>
      </div>
    </header>
    <h2 className="mt-6 font-header text-3xl tracking-tight-04 lg:text-h3">{job.position}</h2>
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {job.location && <span className="inline-flex items-center gap-1.5"><MapPin size={15}/>{job.location}</span>}
      <span className="inline-flex items-center gap-1.5"><BriefcaseBusiness size={15}/>{formatEmploymentType(job.employmentType)}</span>
      {comp && <span>{comp}</span>}
    </div>
    {job.tags?.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">
      {job.tags.map(tag => <span key={tag} className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">{tag}</span>)}
    </div>}
    {url && <div className="mt-5" data-tour="apply-button">
      <a href={url} target="_blank" rel="noopener noreferrer"
        onClick={() => posthog.capture("job_apply_clicked",{job_id:job.id, job_position:job.position, job_company:job.company})}
        className="inline-flex items-center gap-3 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
        {job.contact || "Apply now"} <ArrowUpRight size={16}/>
      </a>
    </div>}
    {team?.summary && <section className="mt-7 border-t pt-6">
      <h3 className="font-header text-2xl tracking-tight-02">About {job.company}</h3>
      <p className="mt-2 leading-relaxed text-muted-foreground">{team.summary}</p>
    </section>}
    {job.notes && <section className="prose prose-sm mt-6 max-w-none dark:prose-invert prose-headings:font-header prose-headings:text-2xl prose-headings:text-foreground prose-p:leading-relaxed prose-p:text-foreground">
      <Markdown>{job.notes}</Markdown>
    </section>}
    {job.voiceNoteUrl && <div className="mt-7">
      <h3 className="mb-4 font-header text-2xl">From the hiring team</h3>
      <VoiceNotePlayer url={job.voiceNoteUrl} authorName={job.company} context="employer_intro" jobId={job.id}/>
    </div>}
    {related.length > 0 && <section className="mt-7">
      <h3 className="mb-3 font-header text-2xl tracking-tight-02">More at {job.company}</h3>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {related.map(other => <button type="button" key={other.id} onClick={()=>onSelect(other.id)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted">
          <span><span className="block text-sm font-medium">{other.position}</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{[formatEmploymentType(other.employmentType),other.location].filter(Boolean).join(" · ")}</span>
          </span><ArrowRight size={16} className="shrink-0 text-muted-foreground"/>
        </button>)}
      </div>
    </section>}
  </article>;
}
