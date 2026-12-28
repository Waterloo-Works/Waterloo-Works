"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { listingLink } from "@/lib/referral";

export default function ShareButton({ jobId, jobTitle, path }: {
  jobId: string;
  jobTitle: string;
  path?: string;
}) {
  const [manualLink, setManualLink] = useState("");
  const url = () => window.location.origin + (path ? path + "?ref=waterloo.app" : listingLink(jobId));

  // The phone sheet traps focus, so a portalled fallback cannot receive the selection.
  return <>
    <CopyButton value={url} label={`Copy link to ${jobTitle}`} onFallback={setManualLink} />
    {manualLink && <textarea autoFocus readOnly rows={3} value={manualLink} aria-label="Job link"
      onFocus={event => event.currentTarget.select()} onBlur={() => setManualLink("")}
      className="min-w-0 basis-full resize-none break-all rounded-md border bg-background p-2 text-sm [field-sizing:content]" />}
  </>;
}
