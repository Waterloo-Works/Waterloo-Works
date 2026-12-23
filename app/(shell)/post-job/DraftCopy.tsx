"use client";

import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { draftPrompt, draftURL } from "@/lib/drafts/guide";

export function DraftCopy({ prompt = false }: { prompt?: boolean }) {
  const field = useRef<HTMLParagraphElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [state, setState] = useState("");
  const text = prompt ? draftPrompt : draftURL;
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("Copied");
    } catch {
      if (field.current) window.getSelection()?.selectAllChildren(field.current);
      setState("Selected");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(""), 2300);
  }

  return <div className={prompt ? "space-y-4" : "flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-2 pl-4 shadow-sm"}>
    <p ref={field} className={prompt ? "select-all whitespace-pre-line leading-relaxed text-muted-foreground" :
      "min-w-0 flex-1 select-all break-words font-mono text-xs leading-relaxed sm:text-sm"}>{text}</p>
    <button type="button" aria-label={prompt ? "Copy draft instructions" : "Copy draft guide link"} onClick={copy}
      className="inline-flex min-h-11 min-w-24 items-center justify-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
      <Copy size={15} aria-hidden /><span aria-live="polite">{state || (prompt ? "Copy instructions" : "Copy")}</span>
    </button>
  </div>;
}
