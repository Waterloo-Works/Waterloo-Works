"use client";

import { Check, Copy } from "lucide-react";
import { useCopy, type CopyValue } from "@/hooks/useCopy";
import { cn } from "@/lib/utils";

const icon = "col-start-1 row-start-1 size-4 transition duration-200 ease-out motion-reduce:transition-none";

const feedback = {
  Copy: "",
  Copied: "Copied",
  Selected: "Selected for manual copying.",
  Blocked: "Allow clipboard access and try again.",
};

// onFallback must leave the text selected for manual copying. Omit it for secrets.
export function CopyButton({ value, label, onFallback, children, className }: {
  value: CopyValue;
  label: string;
  onFallback?: (text: string) => void;
  children?: string;
  className?: string;
}) {
  const [status, copy] = useCopy(value, onFallback);
  const done = status === "Copied";
  return <>
    <button type="button" onClick={copy} aria-label={label} title={label}
      className={cn("inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-full hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <span aria-hidden className="grid">
        <Copy className={cn(icon, done && "scale-50 opacity-0")} />
        <Check className={cn(icon, !done && "scale-50 opacity-0")} />
      </span>
      {children}
    </button>
    <span aria-live="polite" className={status === "Blocked" ? "basis-full text-sm text-red-700 dark:text-red-300" : "sr-only"}>
      {feedback[status]}
    </span>
  </>;
}
