"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";

export function GuideCopy({ value }: { value: string }) {
  const [manual, setManual] = useState("");
  return <>
    {/* Vertical and right margins keep the 44px target from growing the row. It starts at the link's edge so the hover circle does not cover the text. */}
    <CopyButton value={value} label="Copy agent guide link" onFallback={setManual}
      className="-my-1.5 -mr-1.5 text-muted-foreground hover:bg-muted" />
    {manual && <textarea autoFocus readOnly rows={2} value={manual} aria-label="Agent guide link"
      onFocus={event => event.currentTarget.select()} onBlur={() => setManual("")}
      className="min-w-0 basis-full resize-none break-all rounded-md border bg-background p-2 font-mono text-xs [field-sizing:content]" />}
  </>;
}
