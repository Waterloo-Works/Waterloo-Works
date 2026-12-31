"use client";

import { referred } from "@/lib/referral";
import { jobPath } from "@/lib/listingBrand";
import { usableApplicationLink } from "@/lib/postings/applicationLink";
import FaviconImage from "../FaviconImage";
import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness, MapPin, Clock3, ArrowRight } from "lucide-react";
import Markdown from "react-markdown";
import posthog from "posthog-js";
import { useEffect, useRef } from "react";
import BookmarkButton from "../BookmarkButton";
import ShareButton from "../ShareButton";
import { BackToResults } from "./BackToResults";
import { JobAttachmentLinks } from "../JobAttachmentLinks";
import { VoiceNotePlayer } from "../VoiceNotePlayer";
import { timeAgo } from "@/lib/timeAgo";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { payText } from "@/lib/postings/pay";

type Job = Awaited<ReturnType<typeof import("@/app/actions/jobs").getJobs>>[number];
export type Team = { name: string; summary: string; slug: string };

export function JobDetail({ job, team, related, initialSaved, onSelect, focusHeading = false }: {
  job: Job & { core?: { reason: string } }; team?: Team; related: Job[]; initialSaved: boolean; onSelect?: (id: string) => void; focusHeading?: boolean;
}) {
  const Heading = onSelect ? "h2" : "h1";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusHeading) return;
    // The DOM types omit focusVisible, which is what shows the ring after a scripted move.
    heading.current?.focus({ focusVisible: true } as FocusOptions);
  }, [focusHeading]);
  const comp = payText(job);
  const url = job.contactUrl && usableApplicationLink(job.contactUrl) ? job.contactUrl : null;
  const address = job.contact.trim();
  const mail = !url && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? `mailto:${address}` : null;
  // A posting that opens with its own About company section already says what the summary would.
  const name = job.company.trim().split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hasAbout = new RegExp("^#{1,6}\\s+about\\s+(?:us|" + name + ")\\b", "im").test(job.notes ?? "");
  return <article aria-label="Job details" className="mx-auto w-full max-w-3xl break-words px-1 pb-4 pt-2 md:p-7 xl:p-10">
    {!onSelect && <BackToResults />}
    <header className="flex flex-wrap items-center gap-3">
      <FaviconImage company={job.company} src={job.companyImageUrl} alt="" className="size-12" />
      <div className="min-w-0 flex-1">
        {team ? <Link href={`/companies/${team.slug}`} className="inline-flex items-center gap-1 font-medium hover:underline">{job.company}<ArrowUpRight size={14}/></Link> : job.company}
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock3 size={12}/> Posted {timeAgo(job.createdAt)}</p>
      </div>
      <BookmarkButton jobId={job.id} initial={initialSaved}/>
      <ShareButton jobId={job.id} jobTitle={job.position} path={onSelect ? undefined : jobPath(job.id, team?.slug)}/>
    </header>
    <Heading ref={heading} tabIndex={-1} className="mt-6 font-header text-3xl tracking-tight-04 outline-none focus-visible:outline-primary lg:text-h3">{job.position}</Heading>
    {job.core && <p className="mt-3 text-base leading-relaxed">{job.core.reason}</p>}
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {job.location && <span className="inline-flex items-center gap-1.5"><MapPin size={15}/>{job.location}</span>}
      <span className="inline-flex items-center gap-1.5"><BriefcaseBusiness size={15}/>{formatEmploymentType(job.employmentType)}</span>
      {comp && <span>{comp}</span>}
    </div>
    {job.tags?.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">
      {job.tags.map(tag => <span key={tag} className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">{tag}</span>)}
    </div>}
    {(url || mail || (!url && address) || onSelect) && <div className="mt-5 flex flex-wrap items-center gap-4">
      {url && <div data-tour="apply-button">
      <a href={referred(url)} target="_blank" rel="noopener noreferrer"
        onClick={() => posthog.capture("job_apply_clicked",{job_id:job.id, job_position:job.position, job_company:job.company})}
        className="inline-flex items-center gap-3 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
        {job.contact || "Apply now"} <ArrowUpRight size={16}/>
      </a>
      </div>}
      {mail && <a href={mail} className="text-sm underline underline-offset-4">{address}</a>}
      {!url && !mail && address && <p className="text-sm">{job.contact}</p>}
      {onSelect && <Link href={jobPath(job.id, team?.slug) + "?ref=waterloo.app"}
        className="text-sm underline underline-offset-4">Full description</Link>}
    </div>}
    {team?.summary && !hasAbout && <section className="mt-7 border-t pt-6">
      <h3 className="font-header text-2xl tracking-tight-02">About {job.company}</h3>
      <p className="mt-2 leading-relaxed text-muted-foreground">{team.summary}</p>
    </section>}
    {job.notes && <section className="prose prose-base mt-6 max-w-none dark:prose-invert prose-headings:[font-family:'205_Tf_Exposure_0',Georgia,serif] prose-headings:text-2xl prose-headings:font-normal prose-headings:tracking-tight-02 prose-li:marker:text-foreground prose-headings:text-foreground prose-p:leading-relaxed prose-p:text-foreground">
      <Markdown components={{ a: ({ href, children }) => <a href={href ? referred(href) : undefined} rel="noopener noreferrer">{children}</a> }}>{job.notes}</Markdown>
    </section>}
    <JobAttachmentLinks files={job.attachments} />
    {job.voiceNoteUrl && <div className="mt-7">
      <h3 className="mb-4 font-header text-2xl">From the hiring team</h3>
      <VoiceNotePlayer url={job.voiceNoteUrl} authorName={job.company} context="employer_intro" jobId={job.id}/>
    </div>}
    {related.length > 0 && <section className="mt-7">
      <h3 className="mb-3 font-header text-2xl tracking-tight-02">More at {job.company}</h3>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {related.map(other => <Link key={other.id} href={jobPath(other.id, team?.slug)}
          onClick={event => {
            if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onSelect(other.id);
          }}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted">
          <span><span className="block text-sm font-medium">{other.position}</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{[formatEmploymentType(other.employmentType),other.location].filter(Boolean).join(" · ")}</span>
          </span><ArrowRight size={16} className="shrink-0 text-muted-foreground"/>
        </Link>)}
      </div>
    </section>}
  </article>;
}
