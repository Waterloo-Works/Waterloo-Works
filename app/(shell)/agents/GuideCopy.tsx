"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";

export function GuideCopy({ value }: { value: string }) {
  const [manual, setManual] = useState("");
  return <>
    {/* The 44px target overlaps the link by 6px so a near miss copies; the margin keeps the icon in place. */}
    <CopyButton value={value} label="Copy agent guide link" onFallback={setManual}
      className="-m-1.5 text-muted-foreground hover:bg-muted" />
    {manual && <textarea autoFocus readOnly rows={2} value={manual} aria-label="Agent guide link"
      onFocus={event => event.currentTarget.select()} onBlur={() => setManual("")}
      className="min-w-0 basis-full resize-none break-all rounded-md border bg-background p-2 font-mono text-xs [field-sizing:content]" />}
  </>;
}
