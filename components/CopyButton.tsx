"use client";

import { Check, Copy } from "lucide-react";
import { useCopy } from "@/hooks/useCopy";
import { cn } from "@/lib/utils";

const icon = "col-start-1 row-start-1 size-4 transition duration-200 ease-out motion-reduce:transition-none";

/**
 * A copy icon that turns into a check for 1.5s once the text is on the clipboard.
 * `onFallback` runs when the browser refuses the clipboard and must leave the text selected.
 * Without `showLabel` the button is icon-only and `label` becomes its accessible name.
 */
export function CopyButton({ value, label, onFallback, showLabel = false, className }: {
  value: string;
  label: string;
  onFallback: () => void;
  showLabel?: boolean;
  className?: string;
}) {
  const [status, copy] = useCopy(value, onFallback, 1500);
  const done = status === "Copied";
  return <>
    <button type="button" onClick={copy} aria-label={showLabel ? undefined : label} title={showLabel ? undefined : label}
      className={cn("inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <span aria-hidden className="grid">
        <Copy className={cn(icon, done && "scale-50 opacity-0")} />
        <Check className={cn(icon, !done && "scale-50 opacity-0")} />
      </span>
      {showLabel && label}
    </button>
    <span aria-live="polite" className="sr-only">
      {done ? "Copied" : status === "Selected" ? "Selected. Copy it with your keyboard." : ""}
    </span>
  </>;
}
