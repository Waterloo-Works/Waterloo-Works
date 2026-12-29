"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CopyButton } from "@/components/CopyButton";
import { draftPrompt } from "@/lib/drafts/guide";

export function DraftCopy() {
  const field = useRef<HTMLParagraphElement>(null);
  const [blocked, setBlocked] = useState(false);

  function select() {
    // The prompt has to be on the page before it can be selected.
    flushSync(() => setBlocked(true));
    if (field.current) window.getSelection()?.selectAllChildren(field.current);
  }

  return <div className="rounded-2xl border bg-card p-2 pl-4 shadow-sm">
    <div className="flex items-center gap-2">
      <p className="min-w-0 flex-1 text-pretty">Paste this into your AI chat with the job details.</p>
      {/* CopyButton reports only failure. It reads the value on each press, so a retry starts hidden. */}
      <CopyButton value={() => { setBlocked(false); return draftPrompt; }} label="Copy job draft prompt" onFallback={select}
        className="bg-primary text-primary-foreground hover:bg-primary/90" />
    </div>
    {blocked && <p ref={field} className="select-all whitespace-pre-line break-words py-3 pr-2 text-sm text-muted-foreground">{draftPrompt}</p>}
  </div>;
}
