"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CopyButton } from "@/components/CopyButton";
import { draftPrompt } from "@/lib/drafts/guide";
import { DraftStep } from "./DraftStep";

export function DraftCopy() {
  const field = useRef<HTMLParagraphElement>(null);
  const [blocked, setBlocked] = useState(false);

  function select() {
    // The prompt has to be on the page before it can be selected.
    flushSync(() => setBlocked(true));
    if (field.current) window.getSelection()?.selectAllChildren(field.current);
  }

  return <>
    <DraftStep n={1}>
      {/* CopyButton reports only failure. It reads the value on each press, so a retry starts hidden. */}
      <CopyButton value={() => { setBlocked(false); return draftPrompt; }} label="Copy the prompt for your AI" onFallback={select}
        className="w-60 border bg-card px-5 text-sm font-medium">Prompt for your AI</CopyButton>
    </DraftStep>
    {blocked && <p ref={field} className="select-all whitespace-pre-line break-words text-sm text-muted-foreground">{draftPrompt}</p>}
  </>;
}
