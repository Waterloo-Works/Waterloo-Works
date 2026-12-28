"use client";

import { useRef } from "react";
import { CopyButton } from "@/components/CopyButton";
import { draftPrompt, draftURL } from "@/lib/drafts/guide";

export function DraftCopy({ prompt = false }: { prompt?: boolean }) {
  const field = useRef<HTMLParagraphElement>(null);
  const text = prompt ? draftPrompt : draftURL;

  function select() {
    if (field.current) window.getSelection()?.selectAllChildren(field.current);
  }

  return <div className={prompt ? "space-y-4" : "flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-2 pl-4 shadow-sm"}>
    <p ref={field} className={prompt ? "select-all whitespace-pre-line leading-relaxed text-muted-foreground" :
      "min-w-0 flex-1 select-all break-words font-mono text-xs leading-relaxed sm:text-sm"}>{text}</p>
    <CopyButton value={text} label={prompt ? "Copy draft instructions" : "Copy draft guide link"} onFallback={select}
      className="bg-primary text-primary-foreground hover:bg-primary/90" />
  </div>;
}
