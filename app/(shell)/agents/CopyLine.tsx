"use client";

import { useRef } from "react";
import { CopyButton } from "@/components/CopyButton";

export function CopyLine({ value, label }: { value: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  function select() {
    field.current?.focus();
    field.current?.select();
  }

  return <div className="flex items-center gap-2 rounded-2xl border bg-card p-1.5 pl-4 shadow-sm">
    <input ref={field} readOnly aria-label={label} value={value} onFocus={event => event.currentTarget.select()}
      className="min-w-0 flex-1 rounded-md bg-transparent py-2 font-mono text-xs sm:text-sm" />
    <CopyButton value={value} label={"Copy " + label} onFallback={select} className="bg-primary text-primary-foreground hover:bg-primary/90" />
  </div>;
}
