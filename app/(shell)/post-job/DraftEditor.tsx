"use client";

import { useState } from "react";
import { ArrowUpRight, Download } from "lucide-react";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { parseDraft, readLocal, validInbox, type Draft } from "@/lib/drafts/policy";

function download(draft: Draft, email: string) {
  const file = email ? { ...draft, contactEmail: email } : draft;
  const blob = new Blob([JSON.stringify(file, null, 2) + "\n"], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "job-draft.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function DraftEditor({ employer, initial = "" }: { employer: string | null; initial?: string }) {
  const [text, setText] = useState(initial);
  const [email, setEmail] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  function edit(value: string) {
    setText(value);
    setEmail("");
    setErrors([]);
    setConfirmed(false);
    setDraft(null);
  }

  async function check() {
    setBusy(true);
    setErrors([]);
    try {
      let input: unknown;
      try { input = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")); }
      catch { setErrors(["Paste the JSON object from your AI, without commentary."]); return; }
      // Check the shape locally before any draft content leaves this tab.
      const local = readLocal(input);
      const parsed = parseDraft(local.fields);
      if ("errors" in parsed) { setErrors(parsed.errors); return; }
      const response = await fetch("/api/job-drafts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        cache: "no-store", redirect: "error", credentials: "same-origin", body: JSON.stringify(parsed.draft),
      });
      const result = await response.json();
      if (!response.ok) { setErrors(result.errors ?? ["Sign in again to check a draft."]); return; }
      if (result.status !== "draft") throw new Error();
      setText(JSON.stringify(parsed.draft, null, 2));
      setEmail(local.email);
      setDraft(result.draft);
    } catch { setErrors(["The check did not finish. Your text is still here."]); }
    finally { setBusy(false); }
  }

  const byEmail = draft && ("kind" in draft || draft.applyByEmail === true);
  const ready = !!draft && (!byEmail || validInbox(email, draft.companyUrl));
  return <section className="mt-7 space-y-3 border-t pt-6" aria-labelledby="review">
    <h2 id="review" className="font-header text-2xl">{employer ? "Draft for " + employer : "Check a draft"}</h2>
    {!draft ? <>
      {!text && <button type="button" className="text-sm font-medium underline underline-offset-4"
        onClick={() => edit(JSON.stringify({ kind: "CONTACT", company: employer || "", companyUrl: "" }, null, 2))}>
        Start a general hiring contact
      </button>}
      <label className="block text-sm" htmlFor="draft">Paste the JSON from your AI or a previously downloaded draft.</label>
      <textarea id="draft" spellCheck={false} autoComplete="off" autoCapitalize="off" maxLength={8192}
        className="block w-full rounded-2xl border bg-card p-4 font-mono text-sm leading-relaxed focus-visible:outline-offset-2"
        placeholder="Paste one job draft here" rows={7} value={text} readOnly={busy}
        onChange={e => edit(e.target.value)} />
      {errors.length > 0 && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-red-800 dark:text-red-300">
        {errors.map(error => <li key={error}>{error}</li>)}
      </ul>}
      <div className="flex items-center gap-5">
        <button type="button" disabled={busy || !text.trim()} onClick={check}
          className="min-h-11 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
          {busy ? "Checking…" : "Check draft"}
        </button>
        {text && <button type="button" disabled={busy} className="min-h-11 text-sm underline underline-offset-4" onClick={() => edit("")}>Clear</button>}
      </div>
    </> : <>
      <article className="space-y-3 rounded-2xl border bg-card p-5 text-sm">
        <div role="status" className="text-muted-foreground">Draft only · Nothing submitted</div>
        {"kind" in draft ? <>
          <h3 className="break-words font-header text-2xl">{draft.company}</h3>
          <p>General hiring inquiries only. This contact won’t count as an open role.</p>
        </> : <>
        <h3 className="break-words font-header text-2xl">{draft.position}</h3>
        <p className="break-words">{draft.company} · {draft.location} · {formatEmploymentType(draft.employmentType)}</p>
        <p className="break-words border-t pt-3"><strong className="block">What you’ll do</strong>{draft.responsibility}</p>
        <p className="break-words"><strong className="block">What you’ll need</strong>{draft.requirement}</p>
        {draft.applyUrl && <a href={draft.applyUrl + "?ref=waterloo.app"} rel="noreferrer noopener" target="_blank"
          className="inline-flex min-h-11 max-w-full items-center gap-1 underline underline-offset-4">
          <span className="break-all">Check source on {new URL(draft.applyUrl).hostname}</span><ArrowUpRight size={16} aria-hidden />
        </a>}
        </>}
      </article>
      {byEmail && <div className="space-y-2">
        <label htmlFor="inbox" className="block text-sm font-medium">Company hiring email</label>
        <input id="inbox" type="email" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={254}
          className="w-full rounded-xl border bg-card px-4 py-3" value={email} aria-describedby="info"
          onChange={e => { setEmail(e.target.value.trim()); setConfirmed(false); }} />
        <p id="info" className="text-sm text-muted-foreground">Use a hiring inbox at {new URL(draft.companyUrl).hostname.replace(/^www\./, "")}. The address stays in this tab and your private download.</p>
        {email && !ready && <p role="alert" className="text-sm text-red-700 dark:text-red-300">Use a valid email on the employer’s domain.</p>}
      </div>}
      <label className="flex cursor-pointer items-start gap-3 py-2 text-sm">
        <input className="mt-1 size-4 shrink-0" type="checkbox" disabled={!ready} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        {"kind" in draft ? "The employer welcomes introductions at this inbox." :
          byEmail ? "The employer confirmed this role is open and accepts applications at this inbox." :
          "I checked the original posting. The role is open and these details match."}
      </label>
      <div className="flex flex-wrap items-center gap-5">
        <button type="button" disabled={!ready || !confirmed} onClick={() => download(draft, byEmail ? email : "")}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
          <Download size={16} aria-hidden />Download draft
        </button>
        <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={() => edit(text)}>Edit draft</button>
      </div>
    </>}
    <p className="text-xs text-muted-foreground">Waterloo checks the draft without saving it. Download a copy before leaving this page.</p>
  </section>;
}
