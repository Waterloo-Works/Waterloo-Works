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
    <div className="mt-1 text-xs text-muted-foreground max-lg:text-sm" aria-live="polite">
      {status && <span>{status} </span>}
      {url ? (
        <a className="underline max-lg:inline-block max-lg:py-3" href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>
      ) : (
        <button
          type="button"
          disabled={status.startsWith("Looking")}
          className="text-left underline underline-offset-2 max-lg:min-h-11"
          onClick={lookup}
        >
          Look up {company} with Epochal
        </button>
      )}
    </div>
  );
}

// On phones the three parts are plain rows, so their lines get the full width of the card around them.
const part = "rounded-lg border bg-card px-4 py-3 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:px-0";
const partName = "cursor-pointer font-medium max-lg:-my-3 max-lg:py-3";

export function ResumeEvidence({ review, links }: Preview) {
  const [query, setQuery] = useState("");
  const ids = query.trim() ? search(review.index, query) : review.lines.map((l) => l.id);
  return (
    <div className="space-y-3 text-sm max-sm:space-y-0">
      {!!review.workHistory.length && (
        <details className={part}>
          <summary className={partName}>
            Work history ({review.workHistory.length})
          </summary>
          <p className="mt-3 text-xs text-muted-foreground">
            Lookups send only the employer name to Epochal.
          </p>
          {review.workHistory.map((job, i) => (
            <div className="mt-3 border-t pt-3" key={i}>
              <p className="font-medium">
                {job.company} · {job.position}
              </p>
              <p className="mt-1 text-xs text-muted-foreground max-lg:text-sm">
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
        <details className={part}>
          <summary className={partName}>Projects ({review.projects.length})</summary>
          {review.projects.map((p, i) => (
            <p className="mt-3" key={i}>
              <strong>{p.name}</strong> · {p.description}
            </p>
          ))}
        </details>
      )}
      <details className={part}>
        <summary className={partName}>Search resume text</summary>
        <input
          type="search"
          value={query}
          aria-label="Search resume text"
          onChange={(e) => setQuery(e.target.value)}
          className="mt-3 w-full rounded-md border border-input bg-background p-2 text-foreground max-lg:min-h-11 max-lg:text-base"
        />
        <div className="mt-2 max-h-60 divide-y overflow-auto">
          {!ids.length && <p className="py-3 text-muted-foreground">No matches.</p>}
          {ids.slice(0, 200).map((id, n) => (
            <div className="py-2" key={id}>
              {/* On a phone, a section is named once, above its first line. */}
              <div
                className={`text-xs text-muted-foreground ${n && review.lines[ids[n - 1]].section === review.lines[id].section ? "max-lg:hidden" : ""}`}
              >
                {review.lines[id].section}
              </div>
              {review.lines[id].text}
            </div>
          ))}
          {ids.length > 200 && <p>First 200 matches.</p>}
        </div>
      </details>
    </div>
  );
}
