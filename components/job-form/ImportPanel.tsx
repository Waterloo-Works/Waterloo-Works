"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Suggestion } from "@/lib/postings/formFill";
import { checkLink } from "@/lib/postings/jobLink";
import { field, GrowingTextarea, urlArea } from "./fields";

type Props = {
  // True while the form is being saved, when nothing may change under it.
  disabled: boolean;
  onFill: (job: Suggestion) => void;
};

const messages: Record<string, string> = {
  "invalid-link": "Use a public https job link.",
  "not-one-job": "Paste the link to one job, or paste its text.",
  closed: "This job is closed.",
  limited: "Too many links. Try again later.",
};
const failed = "Couldn't read that link. Paste its text instead.";
const textButton = "inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4";

export function ImportPanel({ disabled, onFill }: Props) {
  const [open, setOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [source, setSource] = useState<{ url?: string } | null>(null);
  // Only the latest request may touch the form. Anything that supersedes it aborts it.
  const pending = useRef<AbortController | null>(null);
  // The response arrives renders later, and must reach the form as it is then.
  const fill = useRef(onFill);
  useEffect(() => { fill.current = onFill; });

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
  }
  useEffect(() => { if (disabled) cancel(); }, [disabled]);
  useEffect(() => () => pending.current?.abort(), []);

  async function fillFromLink() {
    cancel();
    setProblem(null);
    const url = checkLink(link.trim())?.href;
    if (!url) return setProblem(messages["invalid-link"]);
    const request = pending.current = new AbortController();
    setBusy(true);
    let status = 0;
    let result: { ok?: boolean; reason?: string; job?: Suggestion; url?: string } = {};
    try {
      const response = await fetch("/api/jobs/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: request.signal,
      });
      status = response.status;
      result = await response.json();
    } catch {
      result = {};
    }
    if (pending.current !== request) return;
    pending.current = null;
    setBusy(false);
    if (status === 401) return setProblem("signed-out");
    if (!result.ok || !result.job) return setProblem(messages[result.reason ?? ""] ?? failed);
    fill.current(result.job);
    setSource({ url: result.url });
  }

  async function fillFromText() {
    cancel();
    setProblem(null);
    const request = pending.current = new AbortController();
    // The reader carries an HTML parser, loaded only for someone who pastes.
    const parser = await import("@/lib/postings/jobText").catch(() => null);
    if (pending.current !== request) return;
    pending.current = null;
    if (!parser) return setProblem("Couldn't read that text. Try again.");
    const job = parser.readJobText(text);
    if (!Object.keys(job).length) return setProblem("Nothing to fill from that text.");
    fill.current(job);
    setSource({});
  }

  const run = () => pasting ? fillFromText() : fillFromLink();

  return (
    // Links and pasted text are unpublished: keep the whole panel out of replay and autocapture.
    <div className="ph-no-capture text-sm font-medium text-muted-foreground">
      <button type="button" aria-expanded={open} className={`${textButton} no-underline`} onClick={() => setOpen(!open)}>
        Fill from a link
        <ChevronDown size={16} aria-hidden className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <fieldset disabled={disabled} className="min-w-0 space-y-2">
          {pasting ? (
            <textarea
              key="text" aria-label="Job text" rows={6} value={text} maxLength={100_000}
              className={`${field} break-words`}
              onChange={event => { cancel(); setText(event.target.value); }}
            />
          ) : (
            <GrowingTextarea
              key="link" {...urlArea} aria-label="Job link" placeholder="https://" value={link} maxLength={2000}
              className={`${field} resize-none overflow-hidden break-all placeholder:text-muted-foreground`}
              onChange={event => {
                urlArea.onChange(event);
                cancel();
                setLink(event.target.value);
              }}
              // Enter would otherwise submit the job form around this box.
              onKeyDown={event => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                if (!busy) run();
              }}
            />
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button" onClick={run} disabled={busy || !(pasting ? text : link).trim()}
              className="min-h-11 rounded-full border border-border bg-card px-5 font-medium text-foreground hover:border-foreground disabled:opacity-50 disabled:hover:border-border"
            >
              {busy ? "Reading…" : "Fill form"}
            </button>
            <button type="button" className={textButton} onClick={() => { cancel(); setProblem(null); setPasting(!pasting); }}>
              {pasting ? "Use a link" : "Paste text"}
            </button>
          </div>
          <div role="status" className="break-words font-normal empty:hidden">
            {problem === "signed-out"
              ? <Link href="/login?next=/post-job" className="inline-flex min-h-11 items-center underline underline-offset-4">Sign in to fill from a link</Link>
              : problem ? <p className="text-red-700 dark:text-red-300">{problem}</p>
              : source && (
                <p className="flex min-h-11 flex-wrap items-center gap-x-1">
                  {source.url ? "Filled from" : "Filled"}
                  {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center break-all underline underline-offset-4">{new URL(source.url).hostname}</a>}
                </p>
              )}
          </div>
        </fieldset>
      )}
    </div>
  );
}
