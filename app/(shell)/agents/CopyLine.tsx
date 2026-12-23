"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "glisse";

export function useCopy(value: string, select: () => void) {
  const [status, setStatus] = useState("Copy");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      select();
      setStatus("Selected");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), 2200);
  }

  return [status, copy] as const;
}

export function CopyLine({ value, label }: { value: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [status, copy] = useCopy(value, () => {
    field.current?.focus();
    field.current?.select();
  });

  return <div className="flex items-center gap-2 rounded-2xl border bg-card p-1.5 pl-4 shadow-sm">
    <input ref={field} readOnly aria-label={label} value={value} onFocus={event => event.currentTarget.select()}
      className="min-w-0 flex-1 rounded-md bg-transparent py-2 font-mono text-xs sm:text-sm" />
    <Button size="lg" variant="filled" className="min-w-20" aria-label={"Copy " + label} onClick={copy}>
      <span aria-live="polite">{status}</span>
    </Button>
  </div>;
}
