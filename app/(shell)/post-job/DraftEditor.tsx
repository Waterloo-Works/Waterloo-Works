"use client";

import { useRef, useState } from "react";
import { ArrowUpRight, ClipboardPaste, Download } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { payText } from "@/lib/postings/pay";
import { parseDraft, readLocal, readReply, retiredContact, validInbox, type Draft } from "@/lib/drafts/policy";

// Far above the 8 KB the server takes, to leave room for the prose around a draft.
const maxInput = 65536;

function download(draft: Draft, email: string) {
  const file = email ? { ...draft, contactEmail: email } : draft;
  const blob = new Blob([JSON.stringify(file, null, 2) + "\n"], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "job-draft.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function DraftEditor({ employer }: { employer: string | null }) {
  const [email, setEmail] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  // Only what the checker said about a draft is worth sending back to the AI.
  const [fixable, setFixable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const reading = useRef(false);

  function reset() {
    setEmail("");
    setErrors([]);
    setFixable(false);
    setConfirmed(false);
    setDraft(null);
  }

  function refuse(found: string[], sendBack = true) {
    setErrors(found);
    setFixable(sendBack);
  }

  // One read and its check at a time, so a slow one cannot replace a draft already confirmed.
  async function load(read: () => Promise<void>) {
    if (reading.current) return;
    reading.current = true;
    setBusy(true);
    reset();
    try { await read(); }
    finally { reading.current = false; setBusy(false); }
  }

  async function check(text: string, parse: (text: string) => unknown, miss: string) {
    try {
      let input: unknown;
      try { input = parse(text); }
      catch { refuse([miss], false); return; }
      // Check the shape locally before any draft content leaves this tab.
      const local = readLocal(input);
      const parsed = parseDraft(local.fields);
      // A retired hiring contact has no vacancy for an AI to turn into a job.
      if ("errors" in parsed) { refuse(parsed.errors, !retiredContact(local.fields)); return; }
      const response = await fetch("/api/job-drafts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        cache: "no-store", redirect: "error", credentials: "same-origin", body: JSON.stringify(parsed.draft),
      });
      const result = await response.json();
      if (!response.ok) { refuse(result.errors ?? ["Sign in again to check a draft."], response.status === 422); return; }
      if (result.status !== "draft") throw new Error();
      setEmail(local.email);
      setDraft(result.draft);
    } catch { refuse(["The check did not finish. Try again."], false); }
  }

  async function takeReply(reply: string) {
    if (reply.length > maxInput) return refuse(["That’s too long for one draft. Copy only your AI’s reply."], false);
    await check(reply, readReply, "No job draft found. Copy your AI’s whole reply, then paste.");
  }

  const paste = () => load(async () => {
    let reply: string;
    // A browser may refuse to hand over the clipboard; a box to paste into still works then.
    try { reply = await navigator.clipboard.readText(); }
    catch { setBlocked(true); return; }
    await takeReply(reply);
  });

  const openFile = (file: File) => load(async () => {
    if (file.size > maxInput) return refuse(["That file is too big to be a draft."], false);
    let text: string;
    try { text = await file.text(); }
    catch { return refuse(["Couldn’t open that file. Choose it again."], false); }
    await check(text, JSON.parse, "That file isn’t a saved draft.");
  });

  // The pay rules are written for the AI and run long, so they stay folded until asked for.
  const long = errors.some(error => error.length > 150);
  const list = <ul className="list-disc space-y-1 pl-5 text-red-800 dark:text-red-300">
    {errors.map(error => <li key={error}>{error}</li>)}
  </ul>;
  const byEmail = draft?.applyByEmail === true;
  const ready = !!draft && (!byEmail || validInbox(email, draft.companyUrl));
  return <section className="ph-no-capture ph-mask mt-7 space-y-3 border-t pt-6" aria-labelledby="review" data-private>
    <h2 id="review" className="font-header text-2xl">{employer ? "Draft for " + employer : "Check a draft"}</h2>
    {!draft ? <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" disabled={busy} onClick={paste}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
          <ClipboardPaste size={16} aria-hidden />{busy ? "Checking…" : "Paste AI reply"}
        </button>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded text-sm underline underline-offset-4 focus-within:ring-2 focus-within:ring-ring">
          Open a saved draft
          <input type="file" accept=".json,application/json" disabled={busy} className="sr-only"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) openFile(file);
            }} />
        </label>
      </div>
      {blocked && <textarea aria-label="Your AI’s reply" placeholder="Paste your AI’s reply here" rows={2} readOnly={busy}
        spellCheck={false} autoComplete="off" autoCapitalize="off" value=""
        className="block w-full resize-none rounded-2xl border bg-card p-4 placeholder:text-muted-foreground focus-visible:outline-offset-2"
        onChange={e => load(() => takeReply(e.target.value))} />}
      {errors.length > 0 && <div role="alert" className="space-y-1 text-sm">
        {long ? <>
          <p>Your AI’s reply needs a fix.</p>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 underline underline-offset-4">What’s wrong</summary>
            {list}
          </details>
        </> : list}
        {fixable && <CopyButton label="Copy fixes for your AI" className="-ml-3 size-auto min-h-11 px-3 font-medium"
          value={() => "Fix the job draft and reply with the whole JSON object in one code block.\n- " + errors.join("\n- ")}>
          Fixes for your AI
        </CopyButton>}
      </div>}
    </> : <>
      <article className="space-y-3 rounded-2xl border bg-card p-5 text-sm">
        <div role="status" className="text-muted-foreground">Draft only · Nothing submitted</div>
        <h3 className="break-words font-header text-2xl">{draft.position}</h3>
        <p className="break-words">{draft.company} · {draft.location} · {formatEmploymentType(draft.employmentType)}</p>
        {payText(draft) && <p className="break-words font-medium">{payText(draft)}</p>}
        <p className="break-words border-t pt-3"><strong className="block">What you’ll do</strong>{draft.responsibility}</p>
        <p className="break-words"><strong className="block">What you’ll need</strong>{draft.requirement}</p>
        {draft.applyUrl && <a href={draft.applyUrl + "?ref=waterloo.app"} rel="noreferrer noopener" target="_blank"
          className="inline-flex min-h-11 max-w-full items-center gap-1 underline underline-offset-4">
          <span className="break-all">Check source on {new URL(draft.applyUrl).hostname}</span><ArrowUpRight size={16} aria-hidden />
        </a>}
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
        {byEmail ? "The employer confirmed the role is open, these details match and applications go to this inbox." :
          "I checked the original posting. The role is open and these details match."}
      </label>
      <div className="flex flex-wrap items-center gap-5">
        <button type="button" disabled={!ready || !confirmed} onClick={() => download(draft, byEmail ? email : "")}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
          <Download size={16} aria-hidden />Download draft
        </button>
        <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={reset}>Start over</button>
      </div>
      <p className="text-xs text-muted-foreground">Nothing is saved. Download a copy before you leave.</p>
    </>}
  </section>;
}
