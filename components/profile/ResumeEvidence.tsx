"use client";

import { useState } from "react";
import { search } from "@/lib/resume/review/index";
import type { Preview } from "@/lib/resume/review/choices";
import { eligible, enrich } from "@/lib/resume/review/enrich";

function EmployerSite({ company, links }: { company: string; links: Preview["links"] }) {
  const [status, setStatus] = useState("");
  const [url, setUrl] = useState("");
  async function lookup() {
    setStatus("Looking up website…");
    const match = await enrich(
      {
        name: "Epochal",
        async search() {
          const r = await fetch("/api/profile/resume/employer", {
            method: "POST",
            headers: { "X-Waterloo-Profile": "employer" },
            body: company,
          });
          if (!r.ok) throw new Error();
          const { websites } = (await r.json()) as { websites: string[] };
          return websites.map((url) => ({ url, title: company }));
        },
      },
      company,
      links,
    );
    if (match.website) {
      setUrl(match.website);
      setStatus(match.basis === "resume_link" ? "Matches your resume" : "Suggested website");
    } else setStatus(match.status === "unavailable" ? "Lookup unavailable" : "No clear match");
  }
  if (!eligible(company)) return null;
  return (
    <div className="mt-1 text-xs text-muted-foreground" aria-live="polite">
      {status && <span>{status} </span>}
      {url ? (
        <a className="underline" href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>
      ) : (
        <button
          type="button"
          disabled={status.startsWith("Looking")}
          className="underline underline-offset-2"
          onClick={lookup}
        >
          Look up {company} with Epochal
        </button>
      )}
    </div>
  );
}

export function ResumeEvidence({ review, links }: Preview) {
  const [query, setQuery] = useState("");
  const ids = query.trim() ? search(review.index, query) : review.lines.map((l) => l.id);
  return (
    <div className="space-y-3 text-sm">
      {!!review.workHistory.length && (
        <details className="rounded-lg border bg-card px-4 py-3">
          <summary className="cursor-pointer font-medium">
            Work history ({review.workHistory.length})
          </summary>
          <p className="mt-3 text-xs text-muted-foreground">
            Website lookups send only the employer name to Epochal. Results stay in this review.
          </p>
          {review.workHistory.map((job, i) => (
            <div className="mt-3 border-t pt-3" key={i}>
              <p className="font-medium">
                {job.company} · {job.position}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {[job.location, job.startDate + " – " + job.endDate].filter(Boolean).join(" · ")}
              </p>
              <EmployerSite company={job.company} links={links} />
              {job.highlights && (
                <ul className="ml-4 mt-2 list-disc space-y-1 text-foreground">
                  {job.highlights.map((point, k) => (
                    <li key={k}>{point.text}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </details>
      )}
      {!!review.projects.length && (
        <details className="rounded-lg border bg-card px-4 py-3">
          <summary className="cursor-pointer font-medium">Projects ({review.projects.length})</summary>
          {review.projects.map((p, i) => (
            <p className="mt-3" key={i}>
              <strong>{p.name}</strong> · {p.description}
            </p>
          ))}
        </details>
      )}
      <details className="rounded-lg border bg-card px-4 py-3">
        <summary className="cursor-pointer font-medium">Search resume text</summary>
        <input
          type="search"
          value={query}
          aria-label="Search resume text"
          onChange={(e) => setQuery(e.target.value)}
          className="mt-3 w-full rounded-md border border-input bg-background p-2 text-foreground placeholder:text-muted-foreground"
          placeholder="Search skills, companies or keywords"
        />
        <div className="mt-2 max-h-60 divide-y overflow-auto">
          {!ids.length && <p className="py-3 text-muted-foreground">No matching lines.</p>}
          {ids.slice(0, 200).map((id) => (
            <div className="py-2" key={id}>
              <div className="text-xs text-muted-foreground">
                {review.lines[id].section} · Line {id + 1}
              </div>
              {review.lines[id].text}
            </div>
          ))}
          {ids.length > 200 && <p>Showing the first 200 matches. Narrow your search to see more.</p>}
        </div>
      </details>
    </div>
  );
}
